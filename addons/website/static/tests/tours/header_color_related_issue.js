import {
    changeColor,
    clickOnSave,
    clickOnSnippet,
    registerWebsitePreviewTour,
} from "@website/js/tours/tour_utils";

const PAGE_NAME = "abcdefghijklmnopqrstuvwxyz1234567890abcdefghijklmnopqrstuvwxyz1234567890";

registerWebsitePreviewTour(
    "header_color_related_issue",
    {
        url: "/",
    },
    () => [
        {
            content: "Open new page menu",
            trigger: ".o_menu_systray .o_new_content_container button",
            run: "click",
        },
        {
            content: "Click on new page",
            trigger: "button.o_new_content_element",
            run: "click",
        },
        {
            content: "Click on Use this template",
            trigger: ".o_page_template .o_button_area:not(:visible)",
            run: "click",
        },
        {
            content: "Insert page name",
            trigger: '.modal .modal-dialog .modal-body input[type="text"]',
            run: `edit ${PAGE_NAME}`,
        },
        {
            content: "Check that the page name is entered",
            trigger: `input[type="text"]:value(${PAGE_NAME})`,
        },
        {
            content: "Create page",
            trigger: ".modal button.btn-primary:contains(create)",
            run: "click",
        },
        {
            content: "Wait for the modal to disappear",
            trigger: "body:not(:has(.modal))",
        },
        ...clickOnSnippet({ id: "o_header_standard", name: "Header" }),
        ...changeColor("Header", "Background", "data-color='600'", ".custom-tab"),
        ...changeColor("Header", "Format", "data-color='900'", ".custom-tab"),
        ...clickOnSave(),
        {
            content: "Click on the + menu in header",
            trigger: ":iframe #wrapwrap header .navbar .o_extra_menu_items a",
            run: "click",
        },
        {
            content: "Check that both background and text colors match",
            trigger: ":iframe #wrapwrap header .navbar",
            run() {
                const navbarEl = this.anchor;
                const navbarBg = getComputedStyle(navbarEl).backgroundColor;
                const menuBg = getComputedStyle(
                    navbarEl.querySelector(".o_extra_menu_items .dropdown-menu")
                ).backgroundColor;

                const navbarTextColor = getComputedStyle(
                    navbarEl.querySelector(".top_menu li:first-child a span")
                ).color;
                const menuTextColor = getComputedStyle(
                    navbarEl.querySelector(".o_extra_menu_items .dropdown-menu li a")
                ).color;

                if (navbarBg !== menuBg) {
                    throw new Error(`Background mismatch: navbar=${navbarBg}, menu=${menuBg}`);
                }
                if (navbarTextColor !== menuTextColor) {
                    throw new Error(
                        `Text mismatch: navbar=${navbarTextColor}, menu=${menuTextColor}`
                    );
                }
            },
        },
    ]
);
