from odoo.tests import tagged
from odoo.addons.l10n_jo_edi.tests.jo_edi_common import JoEdiCommon
from odoo.addons.point_of_sale.tests.test_frontend import TestPointOfSaleHttpCommon


@tagged('post_install_l10n', 'post_install', '-at_install')
class JoEdiPosCommon(JoEdiCommon, TestPointOfSaleHttpCommon):
    def _l10n_jo_create_order(self, order_vals):
        self.main_pos_config.with_user(self.pos_user).open_ui()
        order_vals.update({
            'company_id': self.company.id,
            'session_id': self.main_pos_config.current_session_id.id,
            'partner_id': self.partner_jo.id,
            'date_order': order_vals.get('date_order', '2019-01-01'),
        })
        order = self.env['pos.order'].create(order_vals)
        return order
