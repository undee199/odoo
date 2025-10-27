from odoo import api, models, _


class AccountPartialReconcile(models.Model):
    _inherit = "account.partial.reconcile"

    @api.model_create_multi
    def create(self, vals_list):
        partials = super().create(vals_list)
        for partial in partials:
            print("--- DEBUG: apr - checking for MER IDs ---")
            if partial.debit_move_id.move_id.l10n_hr_mer_document_id:
                move_line = partial.debit_move_id
                payment_line = partial.credit_move_id
            elif partial.credit_move_id.move_id.l10n_hr_mer_document_id:
                move_line = partial.credit_move_id
                payment_line = partial.debit_move_id
            else:
                # Not a MER move
                continue
            print("--- DEBUG: apr - readout:",
                    move_line.move_id.l10n_hr_mer_document_id,
                    payment_line.date.strftime("%Y-%m-%dT%H:%M:%S"),
                    payment_line.balance,
                    "---")
            response = payment_line.company_id.l10n_hr_mojeracun_user._mer_api_mark_paid(
                move_line.move_id.l10n_hr_mer_document_id,
                payment_line.date.strftime("%Y-%m-%dT%H:%M:%S"),
                abs(payment_line.balance),
                "Z",    # For the moment, set to 'Ostalo' for everything
            )
            print("--- DEBUG: apr - attempting to mark payment:", response.json(), "---")
            # Mark move as partially paid - we can't know if it is fully paid here or call it on partial payment form account.move
            print("--- DEBUG: apr - marking the move as partially paid")
            move_line.move_id.l10n_hr_business_document_status = '2'
            move_line.move_id.company_id.l10n_hr_mojeracun_user._mer_api_update_document_process_status(
                    move_line.move_id.l10n_hr_mer_document_id,
                    2,
                )
        return partials
