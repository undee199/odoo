/** @odoo-module */

import { PosOrder } from "@point_of_sale/app/models/pos_order";
import { patch } from "@web/core/utils/patch";

patch(PosOrder.prototype, {
    setup(_defaultObj, options) {
        super.setup(...arguments);
        if (this.isInvoiceMandatoryForSA) {
            this.to_invoice = true;
        }
    },
    is_to_invoice() {
        if (this.isInvoiceMandatoryForSA) {
            return true;
        }
        return super.is_to_invoice(...arguments);
    },
    set_to_invoice(to_invoice) {
        if (this.isInvoiceMandatoryForSA) {
            this.assert_editable();
            this.to_invoice = true;
        } else {
            super.set_to_invoice(...arguments);
        }
    },

    get isInvoiceMandatoryForSA() {
        // Zatca enforces invoice, but for settlement due, invoices are restricted
        return this.isSACompany && !this?.is_settling_account;
    },

    get isSACompany() {
        return this.company.country_id?.code == "SA";
    },
});
