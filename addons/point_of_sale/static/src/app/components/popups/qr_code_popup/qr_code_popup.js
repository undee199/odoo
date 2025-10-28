import { Dialog } from "@web/core/dialog/dialog";
import { Component } from "@odoo/owl";

export class QRCodePopup extends Component {
    static template = "point_of_sale.QRCodePopup";
    static components = { Dialog };
    static props = {
        amount: { type: String },
        close: { type: Function },
        getPayload: { type: Function, optional: true, default: false },
        isCustomerDisplay: { type: Boolean, optional: true, default: false },
        line: { type: Object, optional: true, default: {} },
        paymentMethod: { type: Object, optional: true, default: {} },
        qrCode: { type: String },
    };

    getDataURI(data) {
        return `data:image/png;base64,${data}`;
    }

    confirm(ev) {
        this.props.getPayload(ev);
        this.props.close();
    }

    setButtonsDisabled(disabled) {
        for (const button of [...document.querySelectorAll(".modal-content button")]) {
            button.disabled = disabled;
        }
    }
}
