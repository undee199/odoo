import { BuilderAction } from "@html_builder/core/builder_action";
import { Plugin } from "@html_editor/plugin";
import { registry } from "@web/core/registry";

class MediaSizeOptionPlugin extends Plugin {
    static id = "MediaSizeOptionPlugin";
    resources = {
        builder_actions: {
            MediaSizeSliderAction,
            MediaSizeTextAction,
            SetMediaSizeAutoAction,
        },
    };
}

export class MediaSizeSliderAction extends BuilderAction {
    static id = "mediaSizeSlider";
    getValue({ editingElement }) {
        // If width is not set or set to "auto", we arbitrarily set the slider
        // to 99%. 99% seems preferable to 100% because it allows the user to
        // set 100% by acting on the slider. If "auto" correspondend to 100%,
        // if the user dragged the slider towards the right, the preview
        // mechanism would prevent 100% from being set, and the setting would
        // stay at "auto".
        return parseInt(editingElement.style.width) || 99;
    }
    apply({ editingElement, value }) {
        editingElement.style.width = value + "%";
    }
}

export class MediaSizeTextAction extends BuilderAction {
    static id = "mediaSizeText";
    getValue({ editingElement }) {
        return editingElement.style.width || "auto";
    }
    apply({ editingElement, value }) {
        if (value === "auto") {
            editingElement.style.width = "auto";
            return;
        }
        if (value.endsWith("%")) {
            value = value.slice(0, -1);
        }
        if (isNaN(value) || value == 0) {
            editingElement.style.width = "auto";
            return;
        }
        value = Math.min(Math.max(value, 10), 100);
        editingElement.style.width = value + "%";
    }
}

export class SetMediaSizeAutoAction extends BuilderAction {
    static id = "setMediaSizeAuto";
    isApplied({ editingElement }) {
        // The "Auto" button is active when width is auto or not set
        return editingElement.style.width === "auto" || editingElement.style.width === "";
    }
    apply({ editingElement }) {
        editingElement.style.width = "auto";
    }
}

registry.category("builder-plugins").add(MediaSizeOptionPlugin.id, MediaSizeOptionPlugin);
