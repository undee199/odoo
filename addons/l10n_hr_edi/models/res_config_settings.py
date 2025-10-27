from odoo import _, api, fields, models


class ResConfigSettings(models.TransientModel):
    _inherit = 'res.config.settings'

    l10n_hr_mojeracun_user = fields.Many2one(
        comodel_name='account_edi_proxy_client.user',
        compute='_compute_l10n_hr_mojeracun_user',
    )
    l10n_hr_mer_proxy_state = fields.Selection(related='company_id.l10n_hr_mer_proxy_state', readonly=False)
    l10n_hr_mer_username = fields.Char(related='company_id.l10n_hr_mer_username')
    l10n_hr_mer_purchase_journal_id = fields.Many2one(related='company_id.l10n_hr_mer_purchase_journal_id', readonly=False)
    l10n_hr_mer_proxy_mode = fields.Selection(string="MojEracun proxy mode", selection=[
        ('prod', 'Live'),
        ('test', 'Test server'),
        ('demo', 'Mocked demo'),
    ], default='test')

    # -------------------------------------------------------------------------
    # COMPUTE METHODS
    # -------------------------------------------------------------------------

    @api.depends("company_id.account_edi_proxy_client_ids")
    def _l10n_hr_compute_mojeracun_user(self):
        for config in self:
            config.l10n_hr_mojeracun_user = config.company_id.l10n_hr_mojeracun_user

    # -------------------------------------------------------------------------
    # BUSINESS ACTIONS
    # -------------------------------------------------------------------------

    # Requires a corresponding form to be created
    def action_l10n_hr_open_mojeracun_form(self):
        self.ensure_one()
        registration_wizard = self.env['mojeracun.registration.wizard'].create({'company_id': self.company_id.id})
        registration_action = registration_wizard._action_open_mojeracun_form(reopen=False)
        return registration_action

    # Handled externally for MER
    #@handle_demo
    """def button_l10n_hr_update_mer_user_data(self):
        self.ensure_one()

        if not self.eracun_contact_email:
            raise ValidationError(_("Contact email is required"))

        self.eracun_edi_user._call_eracun_proxy(
            endpoint='/api/eracun/1/update_user',
            params={
                'update_data': {
                    'eracun_contact_email': self.eracun_contact_email,
                },
            },
        )
        return True"""

    #@handle_demo
    def button_l10n_hr_deregister_mer_participant(self):
        """
        Deregister the edi user from eRacun network
        """
        self.ensure_one()

        if self.eracun_edi_user:
            self.eracun_edi_user.button_deregister_mojeracun_participant()
        return True
