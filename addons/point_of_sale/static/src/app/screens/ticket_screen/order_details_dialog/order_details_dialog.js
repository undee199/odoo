import { _t } from "@web/core/l10n/translation";
import { Component } from "@odoo/owl";
import { Dialog } from "@web/core/dialog/dialog";

export class OrderDetailsDialog extends Component {
    static template = "point_of_sale.OrderDetailsDialog";
    static components = { Dialog };
    static props = {
        order: { type: Object },
        editPayment: { type: Function },
        close: { type: Function },
    };
    get title() {
        return _t("Order ") + this.props.order.tracking_number + _t(" Detail");
    }
}
