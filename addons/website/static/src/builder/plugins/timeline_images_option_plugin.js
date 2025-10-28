import { BEGIN, SNIPPET_SPECIFIC, SNIPPET_SPECIFIC_END } from "@html_builder/utils/option_sequence";
import { Plugin } from "@html_editor/plugin";
import { withSequence } from "@html_editor/utils/resource";
import { _t } from "@web/core/l10n/translation";
import { registry } from "@web/core/registry";

class TimelineImagesOptionPlugin extends Plugin {
    static id = "timelineImagesOption";
    static dependencies = ["history"];
    resources = {
        remove_disabled_reason_providers: ({ el, reasons }) => {
            if (this.isLastTimelineImageItem(el)) {
                reasons.push(_t("You cannot remove the last image item."));
            }
        },
        builder_options: [
            withSequence(BEGIN, {
                template: "website.TimelineImagesOption",
                selector: ".s_timeline_images",
            }),
            withSequence(SNIPPET_SPECIFIC_END, {
                template: "website.DotLinesColorOption",
                selector: ".s_timeline_images",
            }),
            withSequence(SNIPPET_SPECIFIC, {
                template: "website.DotColorOption",
                selector: ".s_timeline_images .s_timeline_images_row",
            }),
        ],
        dropzone_selector: {
            selector: ".s_timeline_images_row",
            dropNear: ".s_timeline_images_row",
        },
        is_movable_selector: { selector: ".s_timeline_images_row", direction: "vertical" },
    };

    isLastTimelineImageItem(el) {
        const timelineEl = el.closest(".s_timeline_images");
        if (!timelineEl) return false;

        const rowEls = timelineEl.querySelectorAll(".s_timeline_images_row");
        if (rowEls.length !== 1) return false;

        if (el.classList.contains("s_timeline_images_row")) return true;

        const contentEls = rowEls[0].querySelectorAll(".s_timeline_images_content");
        if (el.classList.contains("s_timeline_images_content")) return contentEls.length === 1;

        if (contentEls[0]?.contains(el) && (el.tagName === "DIV" || el.tagName === "ROW")) {
            const internalEl = contentEls[0]?.querySelectorAll(".row div") || [];
            return internalEl.length === 1;
        }
        return false;
    }
}

registry.category("website-plugins").add(TimelineImagesOptionPlugin.id, TimelineImagesOptionPlugin);
