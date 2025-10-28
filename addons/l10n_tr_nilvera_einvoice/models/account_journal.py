from collections import defaultdict

from odoo import api, models


class AccountJournal(models.Model):
    _inherit = 'account.journal'

    @api.depends('is_nilvera_journal', 'l10n_tr_nilvera_api_key', 'type')
    def _compute_show_fetch_in_einvoices_button(self):
        # EXTENDS 'account'
        super()._compute_show_fetch_in_einvoices_button()
        self.filtered(
            lambda j: j.is_nilvera_journal and
                      j.l10n_tr_nilvera_api_key and
                      j.type == 'purchase'
        ).show_fetch_in_einvoices_button = True

    @api.depends('l10n_tr_nilvera_api_key', 'type')
    def _compute_show_refresh_out_einvoices_status_button(self):
        # EXTENDS 'account'
        super()._compute_show_refresh_out_einvoices_status_button()
        self.filtered(
            lambda j: j.l10n_tr_nilvera_api_key and
                      j.type == 'sale'
        ).show_refresh_out_einvoices_status_button = True

    def button_fetch_in_einvoices(self):
        # EXTENDS 'account'
        """ Fetches bills from Nilvera."""
        super().button_fetch_in_einvoices()
        self.env['account.move']._cron_nilvera_get_new_einvoice_purchase_documents()

    def button_refresh_out_einvoices_status(self):
        """ Extends account, to get the status from Nilvera for all processing
        invoices in the active journal and fetches E-Invoice, & E-Archive
        invoices from nilvera.
        """
        super().button_refresh_out_einvoices_status()
        invoices_to_update = self._get_tr_company_invoice_dict()
        for company, invoices in invoices_to_update.items():
            invoices.with_company(company)._l10n_tr_nilvera_get_submitted_document_status()
            self.env['account.move'].with_company(company)._cron_nilvera_get_new_einvoice_sale_documents()
            self.env['account.move'].with_company(company)._cron_nilvera_get_new_earchive_sale_documents()

    def _get_tr_company_invoice_dict(self):
        invoices = self.env['account.move'].search([
            ('journal_id', '=', self.id),
            ('l10n_tr_nilvera_send_status', 'in', ['waiting', 'sent']),
        ])
        company_invoices = defaultdict(lambda: self.env['account.move'])
        for invoice in invoices:
            company_invoices[invoice.company_id] |= invoice
        return company_invoices
