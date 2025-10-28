import { BEGIN, SNIPPET_SPECIFIC_END } from "@html_builder/utils/option_sequence";
import { Plugin } from "@html_editor/plugin";
import { withSequence } from "@html_editor/utils/resource";
import { _t } from "@web/core/l10n/translation";
import { registry } from "@web/core/registry";

class TimelineListOptionPlugin extends Plugin {
    static id = "timelineListOption";
    resources = {
        remove_disabled_reason_providers: ({ el, reasons }) => {
            if (this.isLastTimelineListItem(el)) {
                reasons.push(_t("You cannot remove the last list item."));
            }
        },
        builder_options: [
            // TODO AGAU: alignment option sequence doesn't match master, must split template
            withSequence(BEGIN, {
                template: "website.TimelineListOption",
                selector: ".s_timeline_list",
            }),
            withSequence(SNIPPET_SPECIFIC_END, {
                template: "website.DotLinesColorOption",
                selector: ".s_timeline_list",
            }),
            withSequence(BEGIN, {
                template: "website.DotColorOption",
                selector: ".s_timeline_list .s_timeline_list_row",
            }),
        ],
        dropzone_selector: {
            selector: ".s_timeline_list_row",
            dropNear: ".s_timeline_list_row",
        },
        is_movable_selector: { selector: ".s_timeline_list_row", direction: "vertical" },
    };

    isLastTimelineListItem(el) {
        const timelineEl = el.closest(".s_timeline_list_wrapper");
        if (!timelineEl) return false;
        return timelineEl.querySelectorAll(".s_timeline_list_row").length === 1;
    }
}

registry.category("website-plugins").add(TimelineListOptionPlugin.id, TimelineListOptionPlugin);
