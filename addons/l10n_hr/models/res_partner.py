from odoo import _, models, fields


class ResPartner(models.Model):
    _inherit = 'res.partner'

    l10n_hr_personal_oib = fields.Char(string="Personal OIB")
