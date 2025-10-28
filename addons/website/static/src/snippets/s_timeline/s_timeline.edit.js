import { Interaction } from "@web/public/interaction";
import { registry } from "@web/core/registry";

export class Timeline extends Interaction {
    static selector = ".s_timeline, .s_timeline_images";

    start() {
        this.observeMutations();
    }

    removeEmptyRows() {
        // Remove empty timeline rows if inside .s_timeline
        const timeline = this.el.closest(".s_timeline");
        if (timeline) {
            timeline.querySelectorAll(
                ".s_timeline_row:not(:has(.s_timeline_content .s_timeline_card))"
            ).forEach(row => row.remove());
        }

        // Remove empty timeline image rows if inside .s_timeline_images
        const timelineImages = this.el.closest(".s_timeline_images");
        if (timelineImages && this.el.matches(".s_timeline_images")) {
            timelineImages.querySelectorAll(
                ".s_timeline_images_row:not(:has(.s_timeline_images_content))"
            ).forEach(row => row.remove());
        }
    }

    observeMutations() {
        this._observer = new MutationObserver(() => this.removeEmptyRows());
        this._observer.observe(this.el, {
            childList: true,
            subtree: true,
        });
    }

    destroy() {
        this._observer?.disconnect();
    }
}

registry.category("public.interactions.edit").add("website.timeline", {
    Interaction: Timeline,
});
