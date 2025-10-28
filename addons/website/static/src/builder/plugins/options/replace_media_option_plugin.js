import { registry } from "@web/core/registry";
import { Plugin } from "@html_editor/plugin";
import { WebsiteReplaceMediaOption } from "./replace_media_option";

class WebsiteImageToolOptionPlugin extends Plugin {
    static id = "website.ImageToolOption";
    resources = {
        patch_builder_options: [
            {
                target_name: "replaceMediaOption",
                target_element: "OptionComponent",
                method: "replace",
                value: WebsiteReplaceMediaOption,
            },
        ],
    };
}

registry
    .category("website-plugins")
    .add(WebsiteImageToolOptionPlugin.id, WebsiteImageToolOptionPlugin);
