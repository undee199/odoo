from odoo import api, fields, models


class AccountMove(models.Model):
    _inherit = "account.move"

    L10N_FR_PDP_STATUS_SELECTION = [
        ("not_applicable", "Outside PDP scope"),
        ("missing", "Not scheduled"),
        ("draft", "Draft flow"),
        ("ready", "Ready to send"),
        ("pending", "Pending transport"),
        ("done", "Sent"),
        ("error", "Error"),
    ]

    l10n_fr_pdp_flow_ids = fields.Many2many(
        "l10n.fr.pdp.flow",
        "l10n_fr_pdp_flow_move_rel",
        "move_id",
        "flow_id",
        string="PDP Flows",
        readonly=True,
        copy=False,
    )
    l10n_fr_pdp_status = fields.Selection(
        selection=L10N_FR_PDP_STATUS_SELECTION,
        string="PDP Status",
        compute="_compute_l10n_fr_pdp_status",
        store=True,
        copy=False,
        help="Lifecycle of the invoice within the French PDP reporting process.",
    )

    @api.depends("state", "move_type", "l10n_fr_pdp_flow_ids.state")
    def _compute_l10n_fr_pdp_status(self):
        flow_model = self.env["l10n.fr.pdp.flow"]
        open_states = flow_model._get_open_states()
        for move in self:
            if move.state != "posted" or not move.is_sale_document(include_receipts=True):
                move.l10n_fr_pdp_status = "not_applicable"
                continue
            flow_states = move.l10n_fr_pdp_flow_ids.mapped("state")
            if not flow_states:
                move.l10n_fr_pdp_status = "missing"
                continue
            if "error" in flow_states:
                move.l10n_fr_pdp_status = "error"
            elif "pending" in flow_states:
                move.l10n_fr_pdp_status = "pending"
            elif "done" in flow_states:
                move.l10n_fr_pdp_status = "done"
            elif any(state in ("ready",) for state in flow_states):
                move.l10n_fr_pdp_status = "ready"
            elif any(state in open_states for state in flow_states):
                move.l10n_fr_pdp_status = "draft"
            else:
                move.l10n_fr_pdp_status = "missing"

    @api.model
    def _get_l10n_fr_pdp_flow_domain(self, company, reporting_date):
        """Domain used to fetch moves eligible for PDP Flux 10 aggregation."""
        reporting_date = fields.Date.to_date(reporting_date)
        return [
            ("company_id", "=", company.id),
            ("state", "=", "posted"),
            ("move_type", "in", ("out_invoice", "out_refund", "out_receipt")),
            "|",
            ("invoice_date", "=", reporting_date),
            "&",
            ("invoice_date", "=", False),
            ("date", "=", reporting_date),
        ]

    def _get_l10n_fr_pdp_transaction_type(self):
        """Identify if the move belongs to Flux 10 (B2C domestic or international)."""
        self.ensure_one()
        partner = self.commercial_partner_id
        company_country = self.company_id.country_id
        partner_country = partner.country_id

        if not partner.vat:
            return "b2c"

        if partner_country and company_country and partner_country != company_country:
            return "international"

        return False
