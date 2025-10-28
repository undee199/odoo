import { Plugin } from "@html_editor/plugin";
import { registry } from "@web/core/registry";
import { BLOCKQUOTE_PARENT_HANDLERS } from "@website/builder/plugins/options/utils";
import { BlockquoteOption } from "@website/builder/plugins/options/blockquote_option";

class BlockquoteOptionPlugin extends Plugin {
    static id = "blockquoteOption";
    blockquoteSelector = ".s_blockquote";
    blockquoteExclude = `div:is(${BLOCKQUOTE_PARENT_HANDLERS}) > .s_blockquote`;
    blockquoteDisableWidthApplyTo = ":scope > .s_blockquote";
    resources = {
        mark_color_level_selector_params: [
            { selector: this.blockquoteSelector, exclude: this.blockquoteExclude },
            { selector: BLOCKQUOTE_PARENT_HANDLERS, applyTo: this.blockquoteDisableWidthApplyTo },
        ],
        builder_options: [
            {
                OptionComponent: BlockquoteOption,
                selector: this.blockquoteSelector,
                exclude: this.blockquoteExclude,
            },
            {
                OptionComponent: BlockquoteOption,
                selector: BLOCKQUOTE_PARENT_HANDLERS,
                applyTo: this.blockquoteDisableWidthApplyTo,
                props: {
                    disableWidth: true,
                },
            },
        ],
    };
}
// TODO: as in master, the position of a background image does not work
// correctly.
registry.category("website-plugins").add(BlockquoteOptionPlugin.id, BlockquoteOptionPlugin);
