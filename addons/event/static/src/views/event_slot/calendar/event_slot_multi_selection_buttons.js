import { MultiSelectionButtons } from "@web/views/view_components/multi_selection_buttons";
import { useEffect } from "@odoo/owl";

export class EventSlotCalendarMultiSelectionButtons extends MultiSelectionButtons {
    /**
     * @override
     * Hide the multi create hint when the multi create buttons are visible.
     * Hint always hidden on small screen sizes.
     */
    setup() {
        super.setup();
        useEffect(
            () => {
                const multiCreateHint = document.querySelector('.o_event_slot_multi_create_hint');
                if (!this.env.isSmall && multiCreateHint) {
                    if (this.props.reactive.visible) {
                        multiCreateHint.classList.add("d-none");
                    } else {
                        multiCreateHint.classList.remove("d-none");
                    }
                }
            },
            () => [this.props.reactive.visible]
        );
    }
};
