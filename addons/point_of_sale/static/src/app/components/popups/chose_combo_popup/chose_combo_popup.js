import { Dialog } from "@web/core/dialog/dialog";
import { Component } from "@odoo/owl";
import { usePos } from "@point_of_sale/app/hooks/pos_hook";

export class ChoseComboPopup extends Component {
    static template = "point_of_sale.ChoseComboPopup";
    static components = { Dialog };
    static props = {
        potentialCombos: Object,
        close: Function,
        getPayload: Function,
    };

    setup() {
        super.setup();
        this.pos = usePos();
    }

    getLines(combo) {
        const comboItems = {};
        for (let [comboId, comboChoice] of Object.entries(combo)) {
            for (const line of Object.values(comboChoice)) {
                if (line === true) {
                    // Upsell option
                    comboId = parseInt(comboId);
                    const comboProduct = this.pos.models["product.combo"].get(comboId);
                    comboItems[comboProduct.name] = {
                        quantity: comboProduct.qty_free,
                        upsell: true,
                    };
                    continue;
                }
                if (!comboItems[line.combo_item.product_id.display_name]) {
                    comboItems[line.combo_item.product_id.display_name] = {
                        quantity: 0,
                        upsell: false,
                    };
                }
                comboItems[line.combo_item.product_id.display_name].quantity += line.qty;
            }
        }
        return Object.entries(comboItems).map(([name, { quantity, upsell }]) => ({
            name,
            quantity,
            upsell,
        }));
    }

    confirm(combo) {
        this.props.getPayload(combo);
        this.props.close();
    }
}
