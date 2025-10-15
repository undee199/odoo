import logging
from collections import defaultdict, deque

from odoo import api, fields, models

_logger = logging.getLogger(__name__)


class PdpFlowAggregator(models.AbstractModel):
    _name = "l10n.fr.pdp.flow.aggregator"
    _description = "PDP Flow Aggregator"

    @api.model
    def aggregate_moves(self, moves):
        """Group posted invoices into PDP flows by company/date/currency/type."""
        moves = self._filter_eligible_moves(moves)
        if not moves:
            return self.env["l10n.fr.pdp.flow"].browse([])

        grouped = self._group_moves(moves)
        flow_model = self.env["l10n.fr.pdp.flow"]
        aggregated_flows = flow_model.browse([])
        for key, group_moves in grouped.items():
            (
                company_id,
                reporting_date,
                currency_id,
                document_type,
                transaction_type,
                flow_type,
            ) = key
            (
                flows_for_key,
                rebuild_flows,
            ) = self._synchronize_flows_for_group(
                company_id,
                reporting_date,
                currency_id,
                document_type,
                flow_type,
                transaction_type,
                group_moves,
            )
            if rebuild_flows:
                rebuild_flows.action_build_payload()
            aggregated_flows |= flows_for_key
        return aggregated_flows

    @api.model
    def aggregate_from_moves(self, moves):
        """Compatibility wrapper for previous API."""
        return self.aggregate_moves(moves)

    @api.model
    def run_for_company_date(self, company, reporting_date):
        """Cron helper: aggregate flows for a company on a given reporting date."""
        domain = self._get_moves_domain(company, reporting_date)
        moves = self.env["account.move"].search(domain)
        return self.aggregate_moves(moves)

    def _filter_eligible_moves(self, moves):
        """Return the subset of moves that should be reported in Flux 10."""
        open_states = self.env["l10n.fr.pdp.flow"]._get_open_states()
        return moves.filtered(
            lambda move: move.state == "posted"
            and move.is_sale_document(include_receipts=True)
            and (move.invoice_date or move.date)
            and move._get_l10n_fr_pdp_transaction_type()
            and not move.l10n_fr_pdp_flow_ids.filtered(lambda flow: flow.state not in open_states),
        )

    def _group_moves(self, moves):
        """Group invoices according to AFNOR XP Z12-013 rules"""
        grouped = defaultdict(self.env["account.move"].browse)
        flow_type = self.env["l10n.fr.pdp.flow"].TRANSACTION_FLOW_TYPE

        for move in moves:
            reporting_date = move.invoice_date or move.date
            transaction_type = move._get_l10n_fr_pdp_transaction_type()
            base_key = (
                move.company_id.id,
                reporting_date,
                move.currency_id.id,
                self._get_document_type(move),
                transaction_type,
                flow_type,
            )

            grouped[base_key] |= move

        return grouped

    def _get_document_type(self, move):
        """Return a normalized label to distinguish sales from refunds."""
        return "refund" if move.move_type in ("out_refund", "in_refund") else "sale"

    def _get_moves_domain(self, company, reporting_date):
        reporting_date = fields.Date.to_date(reporting_date)
        return self.env["account.move"]._get_l10n_fr_pdp_flow_domain(
            company, reporting_date,
        )

    def _split_batches(self, moves):
        """Split recordset into batches if exceeding the allowed size."""
        company = moves.company_id[:1]
        max_per_flow = self._get_max_moves_per_flow(company)
        if max_per_flow <= 0 or len(moves) <= max_per_flow:
            return [moves]
        batches = []
        for start in range(0, len(moves), max_per_flow):
            batches.append(moves[start : start + max_per_flow])
        return batches

    def _get_period_bounds(self, company_id, reporting_date):
        """Return the (start, end, periodicity_code) tuple for the flow."""
        period_date = fields.Date.to_date(reporting_date)
        # TODO: integrate with PDP Annuaire periodicity when available.
        return period_date, period_date, None

    def _synchronize_flows_for_group(
        self,
        company_id,
        reporting_date,
        currency_id,
        document_type,
        flow_type,
        transaction_type,
        group_moves,
    ):
        flow_model = self.env["l10n.fr.pdp.flow"]
        open_states = flow_model._get_open_states()
        period_start, period_end, periodicity_code = self._get_period_bounds(
            company_id, reporting_date,
        )
        domain = [
            ("company_id", "=", company_id),
            ("reporting_date", "=", reporting_date),
            ("currency_id", "=", currency_id),
            ("document_type", "=", document_type),
            ("flow_type", "=", flow_type),
            ("transaction_type", "=", transaction_type),
        ]
        existing_flows = flow_model.search(domain, order="batch_index asc, supplement_number asc")
        draft_flows = existing_flows.filtered(lambda flow: flow.state in open_states)
        closed_flows = existing_flows - draft_flows
        draft_queue = deque(draft_flows.sorted("batch_index"))
        next_batch_index = max(existing_flows.mapped("batch_index") or [0]) + 1
        next_supplement = 0
        if closed_flows:
            next_supplement = max(closed_flows.filtered(lambda f: f.is_correction).mapped("supplement_number") or [1]) + 1

        rebuild_flows = flow_model.browse([])
        resulting_flows = flow_model.browse([])
        batches = list(self._split_batches(group_moves))
        for batch_moves in batches:
            flow = draft_queue.popleft() if draft_queue else False
            if flow:
                changed = flow._synchronize_moves(batch_moves)
            else:
                flow = flow_model.create(
                    {
                        "company_id": company_id,
                        "reporting_date": reporting_date,
                        "currency_id": currency_id,
                        "document_type": document_type,
                        "flow_type": flow_type,
                        "transaction_type": transaction_type,
                        "batch_index": next_batch_index,
                        "period_start": period_start,
                        "period_end": period_end,
                        "periodicity_code": periodicity_code,
                        "is_correction": bool(closed_flows),
                        "supplement_number": next_supplement if closed_flows else 0,
                        "move_ids": [(6, 0, batch_moves.ids)],
                    },
                )
                changed = True
                next_batch_index += 1
                if closed_flows:
                    next_supplement += 1
            flow._set_period(period_start, period_end, periodicity_code)
            updates = {}
            if flow.state not in open_states:
                updates["state"] = "draft"
            if flow.transaction_type != transaction_type:
                updates["transaction_type"] = transaction_type
            if updates:
                flow.write(updates)
            if changed or not flow.payload:
                rebuild_flows |= flow
            resulting_flows |= flow
            _logger.debug(
                "PDP Flow aggregated: company=%s period=%s-%s currency=%s doc_type=%s "
                "transaction_type=%s batch=%s moves=%s",
                company_id,
                period_start,
                period_end,
                currency_id,
                document_type,
                transaction_type,
                flow.batch_index,
                batch_moves.ids,
            )

        unused_flows = flow_model.browse([flow.id for flow in draft_queue])
        if unused_flows:
            empty_set = self.env["account.move"].browse([])
            for flow in unused_flows:
                flow._synchronize_moves(empty_set)
            unused_flows.unlink()

        return resulting_flows, rebuild_flows

    def _get_max_moves_per_flow(self, company):
        """Return the maximum number of invoices allowed per flow."""
        company = company or self.env.company
        return company.l10n_fr_pdp_max_moves or 200

    @api.model
    def _cron_generate_daily_flows(self):
        """Cron entry point to aggregate PDP flows for each company."""
        companies = self.env["res.company"].search(
            [("l10n_fr_pdp_enabled", "=", True)],
        )
        for company in companies:
            # TODO: Filter companies based on PDP configuration when available.
            _logger.info(
                "Running PDP flow aggregation cron for company %s",
                company.id,
            )
            try:
                self.sudo().with_company(company)._cron_process_company(company)
            except Exception:
                _logger.exception(
                    "Failed to generate PDP flows for company %s",
                    company.id,
                )

    def _cron_process_company(self, company):
        """Aggregate flows for all unreported invoices of the given company."""
        moves = self._get_unprocessed_moves(company)
        if not moves:
            _logger.debug("No new PDP invoices to process for company %s", company.id)
            return self.env["l10n.fr.pdp.flow"].browse([])
        _logger.info(
            "Processing %s unreported invoices for company %s",
            len(moves),
            company.id,
        )
        return self.aggregate_moves(moves)

    def _get_unprocessed_moves(self, company):
        """Return posted invoices that are not yet part of a sent/ready flow."""
        Flow = self.env["l10n.fr.pdp.flow"]
        open_states = Flow._get_open_states()
        sent_states = {"pending", "done"}
        domain = [
            ("company_id", "=", company.id),
            ("state", "=", "posted"),
            ("move_type", "in", ("out_invoice", "out_refund", "out_receipt")),
        ]
        moves = self.env["account.move"].search(domain)
        eligible = moves.filtered(lambda m: m._get_l10n_fr_pdp_transaction_type())
        result = self.env["account.move"].browse([])
        for move in eligible:
            flow_states = move.l10n_fr_pdp_flow_ids.mapped("state")
            if any(state in sent_states for state in flow_states):
                continue
            result |= move
        return result
