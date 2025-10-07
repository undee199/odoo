import { CarouselMultiple } from "./carousel_multiple";
import { registry } from "@web/core/registry";

const CarouselMultipleEdit = (I) => class extends I {
    setup() {
        super.setup();
    }

    onResize() {
        super.onResize();
    }

    // Trouver un moyen de selectionner le carousel item clické
    onClick() {
        console.log(this.el.closest('.carousel-item'));
        // console.log(this.services["website_edit"].applyAction("builderOptions").setNextTarget(this.closest(".carousel-item.active")));
        // this.dependencies["builderOptions"].setNextTarget(this.closest(".carousel-item.active"));
    }
};

registry
    .category("public.interactions.edit")
    .add("website.carousel_multiple", {
        Interaction: CarouselMultiple,
        mixin: CarouselMultipleEdit,
    });
