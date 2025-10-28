from odoo import fields, models


class ResCompany(models.Model):
    _inherit = "res.company"

    l10n_fr_pdp_enabled = fields.Boolean(
        string="Enable PDP E-reporting",
        help="Activate Flux 10 e-reporting generation for this company.",
    )
    l10n_fr_pdp_max_moves = fields.Integer(
        string="PDP Flow Batch Size",
        default=200,
        help="Maximum number of invoices grouped in a single PDP reporting flow.",
    )
