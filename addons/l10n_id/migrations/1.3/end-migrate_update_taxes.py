# Part of Odoo. See LICENSE file for full copyright and licensing details.
from odoo import api, SUPERUSER_ID


def migrate(cr, version):
    env = api.Environment(cr, SUPERUSER_ID, {})

    ChartTemplate = env["account.chart.template"]
    companies = env["res.company"].search([("chart_template", "=", "id")], order="parent_path")

    new_tax_groups = ["l10n_id_tax_group_stlg"]
    new_taxes = [
        "tax_ST4", "tax_PT4",
        "tax_ST5", "tax_PT5",
        "tax_ST6", "tax_ST7",
        "tax_luxury_sales_pemungut_ppn",
        "tax_PT6", "tax_PT7"
        ]

    tax_group_data = {
        xmlid: data
        for xmlid, data in ChartTemplate._get_account_tax_group("id").items()
        if xmlid in new_tax_groups
    }
    tax_data = {
        xmlid: data
        for xmlid, data in ChartTemplate._get_account_tax("id").items()
        if xmlid in new_taxes
    }

    for company in companies:
        if tax_group_data:
            ChartTemplate.with_company(company)._load_data({
                "account.tax.group": tax_group_data,
            })

        if tax_data:
            ChartTemplate.with_company(company)._load_data({
                "account.tax": tax_data,
            })

        old_group = ChartTemplate.with_company(company).ref("l10n_id_tax_group_luxury_goods", raise_if_not_found=False)
        new_group = ChartTemplate.with_company(company).ref("l10n_id_tax_group_stlg", raise_if_not_found=False)
        tax_luxury_sales = ChartTemplate.with_company(company).ref("tax_luxury_sales", raise_if_not_found=False)

        if not (old_group and new_group and tax_luxury_sales):
            continue

        if tax_luxury_sales.tax_group_id == old_group:
            tax_luxury_sales.write({"tax_group_id": new_group.id})
