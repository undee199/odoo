import base64
import logging
import uuid
from collections import defaultdict

from lxml import etree

from odoo import _, api, fields, models
from odoo.exceptions import UserError
from odoo.tools import float_repr, html2plaintext

from odoo.addons.l10n_fr_pdp_reports.utils.vat import is_valid_vat


_logger = logging.getLogger(__name__)


class PdpFlow(models.Model):
    """Represent a single Flux 10 payload that will be dispatched to the PDP proxy."""

    _name = "l10n.fr.pdp.flow"
    _description = "French PDP Flow"
    _order = "create_date desc"
    _sql_constraints = [
        (
            "unique_flow_batch",
            "unique(company_id, reporting_date, currency_id, document_type, flow_type, transaction_type, batch_index)",
            "A PDP e-reporting flow already exists for the same configuration.",
        ),
    ]

    TRANSACTION_FLOW_TYPE = "transaction_report"
    FLOW_SYNTAX_FRR = "FRR"
    DEFAULT_FLOW_TYPE = TRANSACTION_FLOW_TYPE
    OPEN_STATES = frozenset({"draft", "building", "ready", "error"})

    TRANSPORT_STATUS_MAPPING = {
        "ACCEPTED": "pending",
        "DELIVERED": "done",
        "ERROR": "error",
    }

    name = fields.Char(
        string="Reference",
        required=True,
        copy=False,
        default=lambda self: self._get_default_name(),
    )
    reporting_date = fields.Date(
        string="Reporting Date",
        required=True,
        help="Date associated with the aggregated reporting period.",
        index=True,
    )
    flow_type = fields.Selection(
        selection=lambda self: self._selection_flow_type(),
        string="Flux Type",
        required=True,
        default=DEFAULT_FLOW_TYPE,
        help="Identify the tax flux that generated this payload.",
    )
    state = fields.Selection(
        selection=[
            ("draft", "Draft"),
            ("building", "Building"),
            ("ready", "Ready"),
            ("pending", "Sent"),
            ("done", "Completed"),
            ("error", "Error"),
        ],
        string="Status",
        required=True,
        default="draft",
        index=True,
    )
    payload = fields.Binary(
        string="Payload",
        attachment=True,
        help="XML payload that is ultimately sent to the PDP API.",
    )
    payload_filename = fields.Char(string="Payload Filename")
    transport_identifier = fields.Char(
        string="Transport Identifier",
        help="Identifier returned by the PDP transport API.",
    )
    transport_status = fields.Char(
        string="Transport Status",
        help="Raw status returned by the PDP transport API.",
    )
    transport_message = fields.Text(
        string="Transport Message",
        help="Additional message or error returned by the PDP transport API.",
    )
    currency_id = fields.Many2one(
        "res.currency",
        string="Currency",
        required=True,
        help="Currency of the aggregated transactions included in the payload.",
    )
    document_type = fields.Selection(
        selection=[("sale", "Sale"), ("refund", "Refund")],
        string="Document Type",
        default="sale",
        required=True,
        help="Indicates whether the flow covers sales or refund transactions.",
    )
    transaction_type = fields.Selection(
        selection=[
            ("b2c", "B2C Domestic"),
            ("international", "International B2B"),
        ],
        string="Transaction Type",
        default="b2c",
        required=True,
        help="Identify whether the flow reports domestic B2C or international transactions.",
        index=True,
    )
    batch_index = fields.Integer(
        string="Batch Index",
        default=1,
        help="Allows splitting large reporting periods into multiple payloads.",
    )
    revision = fields.Integer(
        string="Revision",
        default=0,
        help="Increments every time the payload is rebuilt for the same period.",
        copy=False,
    )
    period_start = fields.Date(
        string="Period Start",
        help="First day covered by this PDP report.",
        copy=False,
    )
    period_end = fields.Date(
        string="Period End",
        help="Last day covered by this PDP report.",
        copy=False,
    )
    periodicity_code = fields.Char(
        string="Periodicity Code",
        help="Identifier of the reporting frequency provided by the PDP Annuaire.",
        copy=False,
    )
    is_correction = fields.Boolean(
        string="Correction Flow",
        help="Set on supplemental flows generated after an initial payload was already sent.",
        copy=False,
    )
    supplement_number = fields.Integer(
        string="Supplement #",
        default=0,
        help="Incremented every time a new correction flow is generated for the same period.",
        copy=False,
    )
    last_send_datetime = fields.Datetime(
        string="Last Send On",
        help="Datetime of the most recent send attempt to the PDP transport.",
    )
    send_datetime = fields.Datetime(
        string="Sent On",
        help="Datetime of the last successful submission to the PDP transport.",
        copy=False,
    )
    attempt_count = fields.Integer(
        string="Send Attempts",
        default=0,
        help="Number of times this flow was sent to the PDP transport.",
    )
    company_id = fields.Many2one(
        "res.company",
        string="Company",
        required=True,
        default=lambda self: self.env.company,
        index=True,
    )
    move_ids = fields.Many2many(
        "account.move",
        "l10n_fr_pdp_flow_move_rel",
        "flow_id",
        "move_id",
        string="Source Moves",
        help="Invoices that produced this flow.",
    )

    def _get_default_name(self):
        """Generate a readable default name."""
        return _("Flow %s") % fields.Date.context_today(self)

    @api.model
    def _selection_flow_type(self):
        return [
            (self.TRANSACTION_FLOW_TYPE, _("Flux 10 - Transaction Report")),
        ]

    @api.model_create_multi
    def create(self, vals_list):
        for vals in vals_list:
            reporting_date = vals.get("reporting_date")
            period_start = vals.get("period_start")
            period_end = vals.get("period_end")
            if reporting_date and not (period_start and period_end):
                vals.setdefault("period_start", reporting_date)
                vals.setdefault("period_end", reporting_date)
        return super().create(vals_list)

    def write(self, vals):
        res = super().write(vals)
        if "reporting_date" in vals and "period_start" not in vals and "period_end" not in vals:
            for flow in self:
                updates = {}
                if not flow.period_start:
                    updates["period_start"] = flow.reporting_date
                if not flow.period_end:
                    updates["period_end"] = flow.reporting_date
                if updates:
                    super(PdpFlow, flow).write(updates)
        return res

    @api.model
    def _get_open_states(self):
        return self.OPEN_STATES

    def _ensure_period_bounds(self):
        for flow in self:
            if not flow.period_start:
                flow.period_start = flow.reporting_date
            if not flow.period_end:
                flow.period_end = flow.reporting_date

    def _set_period(self, period_start, period_end, periodicity_code=None):
        self.write(
            {
                "period_start": period_start,
                "period_end": period_end,
                "periodicity_code": periodicity_code,
            },
        )

    def _synchronize_moves(self, moves):
        """Ensure the flow is linked to the provided moves.

        Returns True when the move set changed and a payload rebuild is required.
        """
        self.ensure_one()
        current_ids = set(self.move_ids.ids)
        target_ids = set(moves.ids)
        if current_ids == target_ids:
            return False
        values = {
            "move_ids": [(6, 0, moves.ids)],
            "payload": False,
            "payload_filename": False,
        }
        if self.state not in ("draft", "error"):
            values["state"] = "draft"
        self.write(values)
        return True

    def action_build_payload(self):
        """Generate the XML payload and mark the flow as ready to send."""
        for flow in self:
            if flow.state not in flow._get_open_states():
                raise UserError(
                    _("Flow %(name)s has already been sent. Create a supplemental flow instead.")
                    % {"name": flow.name},
                )
            flow._ensure_period_bounds()
            flow.write({"state": "building"})
            build_result = flow._build_payload_values()
            new_revision = flow.revision + 1 if flow.revision else 1
            filename = flow._build_filename(revision=new_revision)
            flow.write(
                {
                    "payload": build_result["payload"],
                    "payload_filename": filename,
                    "revision": new_revision,
                    "state": "ready",
                },
            )

    def action_send(self):
        """Send the payload to the PDP REST API."""
        for flow in self:
            if flow.state not in {"ready", "error"} and not flow.payload:
                flow.action_build_payload()
            response = flow._send_to_transport()
            status = flow._map_transport_status(response)
            send_datetime = fields.Datetime.now()
            flow.write(
                {
                    "transport_identifier": response.get("id"),
                    "transport_status": response.get("status"),
                    "transport_message": response.get("message"),
                    "state": status,
                    "last_send_datetime": send_datetime,
                    "send_datetime": send_datetime if status in {"pending", "done"} else flow.send_datetime,
                    "attempt_count": flow.attempt_count + 1,
                },
            )

    def _build_payload_values(self):
        """Build the FRR transaction report payload."""
        self.ensure_one()
        if not self.move_ids:
            raise UserError(_("Nothing to export because the flow is not linked to any invoice."))

        report_vals = self._build_transaction_report_vals()
        self._validate_transaction_report_data(report_vals)
        rendered = self.env["ir.qweb"]._render(
            "l10n_fr_pdp_reports.flux10_transaction_report",
            {
                "flow": self,
                "report": report_vals,
            },
        )
        try:
            document = etree.fromstring(rendered.encode("utf-8"))
        except etree.XMLSyntaxError as err:
            raise UserError(_("Failed to render transaction report: %s") % err) from err
        xml_content = etree.tostring(document, xml_declaration=True, encoding="UTF-8")
        return {
            "payload": base64.b64encode(xml_content),
            "filename": self._build_filename(),
        }

    @classmethod
    def _flow_type_from_format(cls, edi_format):
        # TODO: refine when multiple FRR profiles are supported.
        return cls.TRANSACTION_FLOW_TYPE

    def _build_filename(self, revision=None, extension="xml"):
        self.ensure_one()
        prefix = self.FLOW_SYNTAX_FRR or (self.flow_type or self.TRANSACTION_FLOW_TYPE).upper()
        transaction = self.transaction_type or "unknown"
        document = self.document_type or "sale"
        company_token = self.company_id.id or 0
        period_start = self.period_start or self.reporting_date or fields.Date.context_today(self)
        period_end = self.period_end or period_start
        if period_start == period_end:
            period_fragment = fields.Date.to_string(period_start)
        else:
            period_fragment = f"{fields.Date.to_string(period_start)}-{fields.Date.to_string(period_end)}"
        batch_fragment = f"B{self.batch_index:02d}"
        effective_revision = revision if revision is not None else self.revision
        revision_fragment = f"R{max(effective_revision or 0, 1):02d}"
        correction_fragment = f"_SUP{self.supplement_number:02d}" if self.is_correction else ""
        return (
            f"{prefix.upper()}_{company_token}_{transaction}_{document}_{period_fragment}_"
            f"{batch_fragment}_{revision_fragment}{correction_fragment}.{extension}"
        )

    def _send_to_transport(self):
        """Temporary transport implementation until PDP REST integration arrives."""
        request_payload = self._prepare_transport_request()
        return self._call_transport_gateway(request_payload)

    def _prepare_transport_request(self):
        """Shape the payload expected by the PDP REST API."""
        self.ensure_one()
        return {
            "flowType": "TransactionReport",
            "flowSyntax": self.FLOW_SYNTAX_FRR,
            "companySiret": self.company_id.l10n_fr_siret,
            "documentType": self.document_type,
            "transactionType": self.transaction_type,
            "periodStart": self._format_date(self.period_start)
            if self.period_start
            else False,
            "periodEnd": self._format_date(self.period_end)
            if self.period_end
            else False,
            "reportingDate": self._format_date(self.reporting_date)
            if self.reporting_date
            else False,
            "batchIndex": self.batch_index,
            "revision": self.revision,
            "isCorrection": self.is_correction,
            "supplementNumber": self.supplement_number,
            "periodicity": self.periodicity_code,
            "payload": self.payload,
            "filename": self.payload_filename,
        }

    def _call_transport_gateway(self, request_payload):
        """Placeholder for the future HTTP client integration."""
        # TODO: Replace with REST client when PDP proxy is live (XP Z12-013).
        return {
            "id": str(uuid.uuid4()),
            "status": "ACCEPTED",
            "message": "Transport temporary implementation executed",
            "request": request_payload,
        }

    def _map_transport_status(self, response):
        """Translate PDP transport status to internal state."""
        raw_status = (response or {}).get("status", "").upper()
        return self.TRANSPORT_STATUS_MAPPING.get(
            raw_status, "error" if raw_status else "draft",
        )

    def _build_transaction_report_vals(self):
        self.ensure_one()
        summary_metrics = self._compute_summary_metrics()
        return {
            "document": self._get_report_document_vals(),
            "period": self._get_report_period_vals(),
            "invoices": self._get_invoice_entries(),
            "invoice_payments": self._get_invoice_payment_entries(),
            "transaction_summaries": self._get_transaction_summary_entries(summary_metrics),
            "transaction_payments": self._get_transaction_payment_entries(),
        }

    def _compute_summary_metrics(self):
        currency = self.currency_id or self.company_id.currency_id
        vat_groups = {}
        for move in self.move_ids:
            vat_lines = move.line_ids.filtered("tax_line_id")
            if not vat_lines:
                vat_groups.setdefault(0.0, {"move_ids": set(), "amount_untaxed": 0.0, "amount_tax": 0.0})
                vat_groups[0.0]["move_ids"].add(move.id)
                vat_groups[0.0]["amount_untaxed"] += abs(move.amount_untaxed)
            for vat_line in vat_lines:
                rate = vat_line.tax_line_id.amount or 0.0
                bucket = vat_groups.setdefault(
                    rate,
                    {"move_ids": set(), "amount_untaxed": 0.0, "amount_tax": 0.0},
                )
                bucket["move_ids"].add(vat_line.move_id.id)
                bucket["amount_untaxed"] += abs(vat_line.tax_base_amount)
                bucket["amount_tax"] += abs(vat_line.balance)
        vat_breakdown = sorted(
            (
                {
                    "vat_rate": rate,
                    "transaction_count": len(group["move_ids"]),
                    "amount_untaxed": group["amount_untaxed"],
                    "amount_tax": group["amount_tax"],
                }
                for rate, group in vat_groups.items()
            ),
            key=lambda item: item["vat_rate"],
        )
        return {
            "currency": currency.name if currency else "",
            "transaction_count": len(self.move_ids),
            "amount_untaxed": sum(abs(move.amount_untaxed) for move in self.move_ids),
            "amount_tax": sum(abs(move.amount_tax) for move in self.move_ids),
            "amount_total": sum(abs(move.amount_total) for move in self.move_ids),
            "vat_breakdown": vat_breakdown,
        }

    def _get_report_document_vals(self):
        company = self.company_id
        issue_dt = fields.Datetime.now()
        issue_str = issue_dt.strftime("%Y%m%d%H%M")
        company_siret = company.siret or ""
        company_siren = company_siret[:9]
        return {
            "id": self.name,
            "name": _("Flux 10 Report %s") % self.reporting_date,
            "issue_datetime": issue_str,
            "type_code": "IN" if self.transaction_type == "international" else "TC",
            "sender": {
                "scheme_id": "0238",  # TODO: replace with Annuaire routing scheme
                "id": company_siren or str(company.id),
                "name": company.name,
                "role_code": "WK",
                "email": company.email or "",
            },
            "issuer": {
                "scheme_id": "0002",
                "id": company_siren or str(company.id),
                "name": company.name,
                "role_code": "SE",
                "email": company.email or "",
            },
        }

    def _get_report_period_vals(self):
        date_str = self._format_date(self.reporting_date)
        return {
            "start_date": date_str,
            "end_date": date_str,
        }

    def _get_invoice_entries(self):
        if self.transaction_type != "international":
            return []
        return [self._get_invoice_entry_vals(move) for move in self.move_ids]

    def _get_invoice_entry_vals(self, move):
        currency = move.currency_id or move.company_id.currency_id
        tax_lines = move.line_ids.filtered("tax_line_id")
        tax_subtotals = []
        for tax_line in tax_lines:
            tax = tax_line.tax_line_id
            category_code = "S" if (tax.amount or 0.0) else "E"
            tax_subtotals.append({
                "taxable_amount": abs(tax_line.tax_base_amount),
                "tax_amount": abs(tax_line.balance),
                "tax_percent": tax.amount or 0.0,
                "tax_category_code": category_code,
                "tax_reason": getattr(tax, "l10n_fr_note", False),
            })
        line_entries = []
        for line in move.invoice_line_ids:
            line_entries.append({
                "description": line.name or "",
                "quantity": line.quantity or 0.0,
                "unit_code": getattr(line.product_uom_id, "l10n_fr_pdp_unit_code", None) or "EA",
                "price_unit": line.price_unit or 0.0,
                "line_extension": abs(line.price_subtotal),
            })
        notes = self._get_invoice_notes(move)
        delivery = self._get_delivery_vals(move)
        allowance_charges = self._get_allowance_charge_vals(move)
        return {
            "id": move.name,
            "issue_date": self._format_date(move.invoice_date or move.date),
            "type_code": "381" if move.move_type == "out_refund" else "380",
            "currency": currency.name if currency else "",
            "due_date": self._format_date(move.invoice_date_due) if move.invoice_date_due else "",
            "tax_due_date_type_code": "3",  # TODO: derive from tax configuration
            "seller": self._get_company_party_vals(move.company_id),
            "buyer": self._get_partner_party_vals(move.commercial_partner_id),
            "monetary_total": {
                "tax_exclusive_amount": abs(move.amount_untaxed),
                "tax_amount": abs(move.amount_tax),
            },
            "tax_subtotals": tax_subtotals,
            "lines": line_entries,
            "notes": notes,
            "delivery": delivery,
            "allowance_charges": allowance_charges,
        }

    def _get_transaction_summary_entries(self, summary_metrics):
        if self.transaction_type != "b2c":
            return []
        if not summary_metrics["transaction_count"]:
            return []
        return [
            {
                "date": self._format_date(self.reporting_date),
                "currency": summary_metrics["currency"],
                "tax_due_date_type_code": "3",  # TODO: derive from tax configuration
                "category_code": self._get_transaction_category_code(),
                "tax_exclusive_amount": summary_metrics["amount_untaxed"],
                "tax_total": summary_metrics["amount_tax"],
                "transactions_count": summary_metrics["transaction_count"],
                "vat_breakdown": summary_metrics["vat_breakdown"],
            },
        ]

    def _get_transaction_payment_entries(self):
        if self.transaction_type != "b2c":
            return []
        payments_by_date = defaultdict(float)
        flow_currency = self.currency_id or self.company_id.currency_id
        for move in self.move_ids:
            if move.move_type == "out_receipt":
                payment_date = self._format_date(move.invoice_date or move.date)
                if flow_currency and move.currency_id and move.currency_id != flow_currency:
                    _logger.warning(
                        "Flow %s: payment currency mismatch for receipt %s (currency %s vs flow currency %s)",
                        self.name,
                        move.name,
                        move.currency_id.name,
                        flow_currency.name,
                    )
                payments_by_date[payment_date] += abs(move.amount_total)
                continue
            for partial in move._get_all_reconciled_invoice_partials():
                aml = partial.get("aml")
                if not aml:
                    continue
                amount = partial.get("amount")
                if amount is None:
                    if aml.currency_id and aml.currency_id == (self.currency_id or move.currency_id):
                        amount = abs(aml.amount_currency)
                    else:
                        amount = abs(aml.balance)
                if not amount:
                    continue
                if flow_currency and aml.currency_id and aml.currency_id != flow_currency:
                    _logger.warning(
                        "Flow %s: payment currency mismatch for invoice %s (AML %s currency %s vs flow currency %s)",
                        self.name,
                        move.name,
                        aml.id,
                        aml.currency_id.name,
                        flow_currency.name,
                    )
                payment_date = self._format_date(aml.date)
                payments_by_date[payment_date] += amount
        return [
            {
                "date": date,
                "currency": flow_currency.name if flow_currency else "",
                "amount": amount,
            }
            for date, amount in sorted(payments_by_date.items())
            if amount
        ]

    def _get_invoice_payment_entries(self):
        if self.transaction_type != "international":
            return []
        payments = []
        for move in self.move_ids:
            for partial in move._get_all_reconciled_invoice_partials():
                aml = partial.get("aml")
                if not aml:
                    continue
                amount = partial.get("amount")
                if amount is None:
                    if aml.currency_id and aml.currency_id == (self.currency_id or move.currency_id):
                        amount = abs(aml.amount_currency)
                    else:
                        amount = abs(aml.balance)
                if not amount:
                    continue
                payment = aml.payment_id
                payment_move = aml.move_id
                currency_record = partial.get("currency") or move.currency_id or self.currency_id or self.company_id.currency_id
                flow_currency = self.currency_id or self.company_id.currency_id
                if flow_currency and currency_record and currency_record != flow_currency:
                    _logger.warning(
                        "Flow %s: payment currency mismatch for invoice %s (payment currency %s vs flow currency %s)",
                        self.name,
                        move.name,
                        currency_record.name,
                        flow_currency.name,
                    )
                payments.append({
                    "id": payment.name or payment_move.name or str(partial.get("partial_id")),
                    "invoice_id": move.name,
                    "date": self._format_date(aml.date),
                    "amount": amount,
                    "currency": currency_record.name if currency_record else "",
                    "payment_method": payment.payment_method_line_id.name if payment and payment.payment_method_line_id else False,
                })
        payments.sort(key=lambda vals: (vals["date"], vals["invoice_id"], vals["id"]))
        return payments

    def _get_invoice_notes(self, move):
        notes = []
        payment_term_note = getattr(move.invoice_payment_term_id, "note", False)
        if payment_term_note:
            notes.append({
                "subject": "PMT",
                "content": payment_term_note,
            })
        if move.narration:
            notes.append({
                "subject": "SUR",
                "content": html2plaintext(move.narration).strip(),
            })
        return notes

    def _get_delivery_vals(self, move):
        shipping_partner = move.partner_shipping_id
        if not shipping_partner:
            return {}
        return {
            "date": self._format_date(move.invoice_date or move.date),
            "name": shipping_partner.name or "",
            "line1": shipping_partner.street or "",
            "line2": shipping_partner.street2 or "",
            "city": shipping_partner.city or "",
            "postal_zone": shipping_partner.zip or "",
            "country": (shipping_partner.country_id and shipping_partner.country_id.code) or "",
        }

    def _get_allowance_charge_vals(self, move):
        allowances = []
        for line in move.invoice_line_ids:
            if not line.discount:
                continue
            base_amount = line.price_unit * line.quantity
            amount = abs(base_amount * (line.discount / 100.0))
            if not amount:
                continue
            tax = line.tax_ids[:1]
            allowances.append({
                "is_charge": False,
                "amount": amount,
                "tax_category_code": (tax and getattr(tax, "l10n_fr_code", None)) or "S",
                "tax_percent": tax.amount if tax else 0.0,
            })
        return allowances

    def _validate_transaction_report_data(self, report_vals):
        errors = []
        company_siret = self.company_id.siret
        if not company_siret:
            errors.append(_("Company %s is missing its SIRET.") % self.company_id.display_name)
        if not self.currency_id:
            errors.append(_("Flow %s has no currency defined.") % self.name)
        for invoice in report_vals.get("invoices", []):
            seller = invoice.get("seller", {})
            seller_vat = seller.get("vat")
            if seller_vat and not self._is_valid_vat(seller_vat, seller.get("country")):
                _logger.warning("Flow %s: invalid seller VAT %s", self.name, seller_vat)
            buyer = invoice.get("buyer", {})
            buyer_vat = buyer.get("vat")
            if buyer_vat and not self._is_valid_vat(buyer_vat, buyer.get("country")):
                _logger.warning(
                    "Flow %s: invalid buyer VAT %s for invoice %s",
                    self.name,
                    buyer_vat,
                    invoice.get("id"),
                )
        if errors:
            raise UserError("\n".join(errors))

    def _is_valid_vat(self, vat, country_code=None):
        if not vat:
            return False
        return is_valid_vat(vat, country_code)

    def _format_date(self, value):
        if not value:
            return ""
        if isinstance(value, str):
            value = fields.Date.from_string(value)
        return value.strftime("%Y%m%d")

    def _get_transaction_category_code(self):
        if self.transaction_type == "international":
            return "TPS1"  # TODO: replace with official category code mapping
        return "TLB1"  # TODO: replace with official category code mapping

    def _get_company_party_vals(self, company):
        partner = company.partner_id
        company_siret = company.siret or ""
        return {
            "company_scheme": "0002" if company_siret else False,
            "company_id": company_siret[:9],
            "vat": partner.vat or "",
            "country": (partner.country_id and partner.country_id.code) or "",
        }

    def _get_partner_party_vals(self, partner):
        partner = partner.commercial_partner_id
        return {
            "company_scheme": "0223" if partner.vat else False,
            "company_id": partner.vat or partner.ref or "",
            "vat": partner.vat or "",
            "country": (partner.country_id and partner.country_id.code) or "",
        }

    def _format_amount(self, amount):
        currency = self.currency_id or self.env.company.currency_id
        if currency:
            precision = currency.decimal_places
            rounded = currency.round(amount)
        else:
            precision = 2
            rounded = amount
        return float_repr(rounded, precision)
