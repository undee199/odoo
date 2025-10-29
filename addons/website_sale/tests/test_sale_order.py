# Part of Odoo. See LICENSE file for full copyright and licensing details.

from odoo import Command
from odoo.tests import tagged

from odoo.addons.sale.tests.common import SaleCommon


@tagged('post_install', '-at_install')
class TestSaleOrder(SaleCommon):

    def test_delivery_methods_match_order_company(self):
        company_1 = self.env['res.company'].create({'name': 'Test Company 1'})
        company_2 = self.env['res.company'].create({'name': 'Test Company 2'})
        product_delivery_1 = self.env['product.product'].create(
            {
                'name': 'Delivery Product 1',
                'type': 'service',
                'company_id': company_1.id,
            }
        )
        product_delivery_2 = self.env['product.product'].create(
            {
                'name': 'Delivery Product 2',
                'type': 'service',
                'company_id': company_2.id,
            }
        )
        delivery_1 = self.env['delivery.carrier'].create(
            {
                'name': 'Delivery 1',
                'delivery_type': 'fixed',
                'product_id': product_delivery_1.id,
                'is_published': True,
            }
        )
        delivery_2 = self.env['delivery.carrier'].create(
            {
                'name': 'Delivery 2',
                'delivery_type': 'fixed',
                'product_id': product_delivery_2.id,
                'is_published': True,
            }
        )
        sale_order = self.env['sale.order'].create(
            {
                'partner_id': self.partner.id,
                'company_id': company_1.id,
                'order_line': [
                    Command.create(
                        {
                            'product_id': self.product.id,
                        }
                    )],
            }
        )
        available_dms = sale_order._get_delivery_methods()
        self.assertIn(delivery_1, available_dms)
        self.assertNotIn(delivery_2, available_dms)

    def test_sale_order_mail_links_to_correct_website(self):
        website2 = self.env['website'].create({
            'name': "Website 2",
            'domain': "http://website2.example.com",
        })
        self.sale_order.partner_id.website_id = website2
        email_ctx = self.sale_order.action_quotation_send().get('context', {})
        mail_template = self.env['mail.template'].browse(email_ctx.get('default_template_id'))
        mail_template.auto_delete = False
        message = self.sale_order.with_context(**email_ctx).message_post_with_source(
            mail_template,
            subtype_xmlid='mail.mt_comment',
        )
        self.assertRegex(
            message.mail_ids.body_html, fr'<link .*href="{website2.domain}[^"]*".*/>',
            "Mail should link to the website assigned to the partner.",
        )
