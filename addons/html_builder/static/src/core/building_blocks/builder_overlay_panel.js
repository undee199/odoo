import { Component, useState, onMounted, useRef, onWillUnmount } from "@odoo/owl";
import { BuilderComponent } from "./builder_component";
import { BuilderRow } from "./builder_row";

import { basicContainerBuilderComponentProps, useBuilderComponent } from "../utils";

export class BuilderOverlayPanel extends Component {
    static template = "html_builder.BuilderOverlayPanel";
    static components = { BuilderComponent, BuilderRow };
    static props = {
        ...basicContainerBuilderComponentProps,
        label: { type: String, optional: false },
        class: { type: String, optional: true },
        icon: { type: String, optional: true },
        slots: { type: Object, optional: true },
        fullHeight: { type: Boolean, optional: true },
        darkVersion: { type: Boolean, optional: true },
        openByDefault: { type: Boolean, optional: true },
        textContent: { type: String, optional: true },
    };
    static defaultProps = {
        class: "btn-secondary",
        icon: "fa-paint-brush",
        fullHeight: false,
        darkVersion: false,
        openByDefault: false,
        textContent: "",
    };

    setup() {
        useBuilderComponent();
        this.overlayPanelRef = useRef("overlayPanel");
        const buttonRef = useRef("openButton");
        this.state = useState({
            block: "",
        });
        onMounted(() => {
            this.optionsContainerEls = document.querySelectorAll("div.options-container");

            const snippetsTabsEl = document.querySelector(".o-snippets-tabs");

            const overlayPanelEl = this.overlayPanelRef.el;
            overlayPanelEl.style.paddingBottom =
                snippetsTabsEl.getBoundingClientRect().bottom + "px";

            const optionsContainerEl = buttonRef.el.closest("div.options-container");
            this.state.block = optionsContainerEl.dataset.containerTitle;
            optionsContainerEl.parentElement.append(overlayPanelEl);

            if (this.props.openByDefault) {
                this.openOverlay();
            }
        });
        onWillUnmount(() => {
            this.overlayPanelRef.el.remove();
        });
    }

    updateDisplay(className) {
        const overlayPanelEl = this.overlayPanelRef.el;
        overlayPanelEl.classList.remove("d-none", "slideIn", "slideOut");
        overlayPanelEl.classList.add(className);
    }

    openOverlay() {
        this.updateDisplay("slideIn");
        setTimeout(() => this.overlayPanelRef.el.classList.toggle("opened", true), 200);
    }

    closeOverlay() {
        this.overlayPanelRef.el.classList.toggle("opened", false);
        this.updateDisplay("slideOut");
        // We set a timeout slightly smaller because otherwise some flicker
        // may happen.
        setTimeout(() => this.updateDisplay("d-none"), 180);
    }

    onKeyUp(ev) {
        if (ev.keyCode == 13) {
            this.closeOverlay();
        }
    }

    onBackdropClick(ev) {
        if (!this.props.fullHeight && ev.target === ev.currentTarget) {
            this.closeOverlay();
        }
    }
}
