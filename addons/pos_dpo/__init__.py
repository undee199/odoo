# Part of Odoo. See LICENSE file for full copyright and licensing details.

from . import models


def _pos_dpo_post_init(env):
    if not env['ir.config_parameter'].sudo().get_param('pos_dpo.request_timeout'):
        env['ir.config_parameter'].sudo().set_param('pos_dpo.request_timeout', 35)
