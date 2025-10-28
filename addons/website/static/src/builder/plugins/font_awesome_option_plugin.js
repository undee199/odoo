import { Plugin } from "@html_editor/plugin";
import { registry } from "@web/core/registry";
import { ClassAction } from "@html_builder/core/core_builder_action_plugin";
import { withSequence } from "@html_editor/utils/resource";
import { FONT_AWESOME } from "@html_builder/utils/option_sequence";
<<<<<<< e0114605b9540a72b6f6d0469956d5e3caf14bd3
import { BaseOptionComponent, useDomState } from "@html_builder/core/utils";
import { BorderConfigurator } from "@html_builder/plugins/border_configurator_option";
||||||| 041c70150ee50ef58c02dbcec157adb646cfcde5
=======
import { BaseOptionComponent } from "@html_builder/core/utils";
import { BorderConfigurator } from "@html_builder/plugins/border_configurator_option";

export class FontAwesomeOption extends BaseOptionComponent {
    static template = "website.FontAwesomeOption";
    static selector = "span.fa, i.fa";
    static exclude = "[data-oe-xpath]";
    static components = { BorderConfigurator };
}
>>>>>>> 895c44145a0e83b05c19be558d73652be7d1c5a9

class FontAwesomeOptionPlugin extends Plugin {
    static id = "fontAwesomeOptionPlugin";
    resources = {
<<<<<<< e0114605b9540a72b6f6d0469956d5e3caf14bd3
        builder_options: [
            withSequence(FONT_AWESOME, {
                // converted to option component to handle rendering of
                // options based on the context(social media and share icons).
                OptionComponent: FontAwesomeOptionComponent,
                selector: "span.fa, i.fa",
                exclude: "[data-oe-xpath]",
            }),
        ],
||||||| 041c70150ee50ef58c02dbcec157adb646cfcde5
        builder_options: [
            withSequence(FONT_AWESOME, {
                template: "website.FontAwesomeOption",
                selector: "span.fa, i.fa",
                exclude: "[data-oe-xpath]",
            }),
        ],
=======
        builder_options: [withSequence(FONT_AWESOME, FontAwesomeOption)],
>>>>>>> 895c44145a0e83b05c19be558d73652be7d1c5a9
        builder_actions: {
            FaResizeAction,
        },
    };
}

export class FaResizeAction extends ClassAction {
    static id = "faResize";
    apply(context) {
        const { editingElement } = context;
        editingElement.classList.remove("fa-1x", "fa-lg");
        super.apply(context);
    }
}
export class FontAwesomeOptionComponent extends BaseOptionComponent {
    static template = "website.FontAwesomeOption";
    static components = { BorderConfigurator };
    setup() {
        super.setup();
        this.state = useDomState((editingElement) => {
            const hasRestrictedClass =
                editingElement.closest(".s_social_media") || editingElement.closest(".s_share");
            return {
                showBackground: !hasRestrictedClass,
                showBorder: !hasRestrictedClass,
                showSize: !hasRestrictedClass,
            };
        });
    }
}

registry.category("website-plugins").add(FontAwesomeOptionPlugin.id, FontAwesomeOptionPlugin);
