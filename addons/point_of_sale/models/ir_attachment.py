# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import api, models


class IrAttachment(models.Model):
    _name = 'ir.attachment'
    _inherit = ['ir.attachment', 'pos.load.mixin']

    @api.model
    def _load_pos_data_domain(self, data, config):
        icon_ids = []
        for pm in data['pos.payment.method']:
            if pm['qr_code_method_icon_ids']:
                icon_ids += pm['qr_code_method_icon_ids']
        return [('id', 'in', icon_ids)]

    @api.model
    def _load_pos_data_fields(self, config):
        return ['datas']
