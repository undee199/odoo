import { END } from "@html_builder/utils/option_sequence";
import { Plugin } from "@html_editor/plugin";
import { registry } from "@web/core/registry";
import { withSequence } from "@html_editor/utils/resource";
import { BaseOptionComponent } from "@html_builder/core/utils";

class VerticalJustifyOptionPlugin extends Plugin {
    static id = "verticalJustifyOption";
    resources = {
<<<<<<< e0114605b9540a72b6f6d0469956d5e3caf14bd3
        builder_options: [
            withSequence(END, {
                template: "html_builder.VerticalJustifyOption",
                selector: ".s_masonry_block .o_grid_item, .s_quadrant .o_grid_item, .s_banner_categories .o_grid_item",
                exclude: ".o_grid_item_image",
            }),
        ],
||||||| 041c70150ee50ef58c02dbcec157adb646cfcde5
        builder_options: [
            withSequence(END, {
                template: "html_builder.VerticalJustifyOption",
                selector:
                    ".s_masonry_block .o_grid_item, .s_quadrant .o_grid_item, .s_banner_categories .o_grid_item",
                exclude: ".o_grid_item_image",
            }),
        ],
=======
        builder_options: [withSequence(END, VerticalJustifyOption)],
>>>>>>> 895c44145a0e83b05c19be558d73652be7d1c5a9
    };
}

export class VerticalJustifyOption extends BaseOptionComponent {
    static template = "html_builder.VerticalJustifyOption";
    static selector =
        ".s_masonry_block .o_grid_item, .s_quadrant .o_grid_item, .s_banner_categories .o_grid_item";
    static exclude = ".o_grid_item_image";
}

registry
    .category("builder-plugins")
    .add(VerticalJustifyOptionPlugin.id, VerticalJustifyOptionPlugin);
