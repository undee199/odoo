import { registry } from "@web/core/registry";
import { Interaction } from "@web/public/interaction";

export class CarouselMultiple extends Interaction {
    static selector = ".s_carousel_multiple";

    dynamicContent = {
        _window: { "t-on-resize": this.debounced(this.onResize, 100) },
        _root: { "t-on-click": this.onClick },
    };

    setup() {
        this.displayedSlidesCount = Number(getComputedStyle(this.el).getPropertyValue("--o-carousel-multiple-items"));
        this.carousel = window.Carousel.getOrCreateInstance(this.el, { _interval: 0 });
        const slidesElts = this.el.querySelectorAll(".carousel-item").length;
        const carouselInnerEl = this.el.querySelector(".carousel-inner");

        this.el.addEventListener("slid.bs.carousel", event => {
            const displayedSlides = Number(getComputedStyle(this.el).getPropertyValue("--o-carousel-multiple-items"));
            if (event.to >= slidesElts - displayedSlides + 1) {
                this.carousel.to(0);
            }
            if (event.to === slidesElts - 1 && event.direction === "right") {
                this.carousel.to(slidesElts - displayedSlides);
            }
            carouselInnerEl.style.transform = "translateX(calc(((100% - (var(--o-carousel-multiple-items-gap) * (var(--o-carousel-multiple-items) - 1))) / var(--o-carousel-multiple-items) + var(--o-carousel-multiple-items-gap)) * "+ event.to +" * -1)";
        });
    }

    /**
     * Handles window resize events.
     */
    onResize() {
        console.log(this.env.isSmall)
        const currentDisplaySlides = Number(getComputedStyle(this.el).getPropertyValue("--o-carousel-multiple-items"));
        const carouselInnerEl = this.el.querySelector('.carousel-inner');

        if(this.env.isSmall) {
            carouselInnerEl.removeAttribute('style');
        } else if (currentDisplaySlides !== this.displayedSlidesCount) {
            // Reset the slider when the number of displayed slides changes.
            this.carousel.to(0);
            // TODO: Use updateCarouselIndicators() from carousel_option_plugin.js
            const indicatorEls = this.el.querySelectorAll(".carousel-indicators > *");
            indicatorEls.forEach((indicatorEl, i) => {
                indicatorEl.classList.toggle("active", i === 0);
                indicatorEl.removeAttribute("aria-current");
                if (i === 0) {
                    indicatorEl.setAttribute("aria-current", "true");
                }
            });
        }
        this.displayedSlidesCount = currentDisplaySlides;
    }

    onClick() {}
}

registry
    .category("public.interactions")
    .add("website.carousel_multiple", CarouselMultiple);

// registry
//     .category("public.interactions.edit")
//     .add("website.carousel_multiple", {
//         Interaction: CarouselMultiple,
//     });
