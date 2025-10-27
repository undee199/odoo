from odoo import fields, models


class AccountJournal(models.Model):
    _inherit = 'account.journal'

    l10n_hr_mer_proxy_state = fields.Selection(related='company_id.l10n_hr_mer_proxy_state')
    l10n_hr_is_mer_journal = fields.Boolean(string='Journal used for eRacun via MojEracun')

    def l10n_hr_mer_get_new_documents(self):
        edi_users = self.env['account_edi_mojerakun_proxy_client.user'].search([
            ('company_id.l10n_hr_mer_proxy_state', '=', 'receiver'),
            ('company_id', 'in', self.company_id.ids),
            ('proxy_type', '=', 'mojeracun'),
        ])
        edi_users._mer_get_new_documents(undelivered=False, notify=False)   # Parameters set for testing, don't forget to remove!

    def l10n_hr_mer_get_message_status(self):
        edi_users = self.env['account_edi_mojerakun_proxy_client.user'].search([
            ('company_id.l10n_hr_mer_proxy_state', '=', 'receiver'),
            ('company_id', 'in', self.company_id.ids),
            ('proxy_type', '=', 'mojeracun'),
        ])
        edi_users._mer_update_document_status()
