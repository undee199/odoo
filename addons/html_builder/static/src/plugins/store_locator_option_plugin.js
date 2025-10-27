import { BuilderAction } from "@html_builder/core/builder_action";
import { Plugin } from "@html_editor/plugin";
import { memoize } from "@web/core/utils/functions";
import { registry } from "@web/core/registry";
import { storeLocatorOption } from "@html_builder/plugins/store_locator_option";

const NOMINATIM_SEARCH_URL = "https://nominatim.openstreetmap.org/search";

class StoreLocatorOptionPlugin extends Plugin {
    static id = "storeLocatorOption";
    resources = {
        builder_options: [
            {
                OptionComponent: storeLocatorOption,
                selector: "section.s_store_locator[data-snippet='s_store_locator']",
                editableOnly: false,
            },
        ],
        builder_actions: {
            storeLocatorDataAttributeTogglerAction,
            storeLocatorMapUpdateOpeningHoursAction,
            storeLocatorMapUpdateGeoLocAction,
        },
    };
}

export class storeLocatorDataAttributeTogglerAction extends BuilderAction {
    static id = "storeLocatorDataAttributeToggler";
    isApplied({ editingElement, params: { mainParam } }) {
        return editingElement.hasAttribute(mainParam)
            ? editingElement.attributes[mainParam].nodeValue === "true"
            : editingElement.setAttribute(mainParam, "false");
    }
    apply({ editingElement, params: { mainParam } }) {
        editingElement.attributes[mainParam].nodeValue = "true";
    }
    clean({ editingElement, params: { mainParam } }) {
        editingElement.attributes[mainParam].nodeValue = "false";
    }
}

export class storeLocatorMapUpdateOpeningHoursAction extends BuilderAction {
    static id = "storeLocatorMapUpdateOpeningHours";

    setup() {
        super.setup();
        this.isWebsiteSaleCollectInstalled = memoize(this.isWebsiteSaleCollectInstalled.bind(this));
    }

    async isWebsiteSaleCollectInstalled() {
        return (
            (
                await this.services.orm.search("ir.module.module", [
                    ["name", "=", "website_sale_collect"],
                    ["state", "=", "installed"],
                ])
            ).length > 0
        );
    }

    async apply({ editingElement, params: { mainParam } }) {
        const selectedLocations = JSON.parse(
            editingElement.attributes["data-render-list-items"].nodeValue
        );
        if (selectedLocations) {
            editingElement.setAttribute(
                "data-render-list-items",
                JSON.stringify(await this.fetchOpeningTimes(selectedLocations))
            );
        }
    }

    async fetchOpeningTimes(locations) {
        const locationsWithOpeningTimes = [...locations];
        if (await this.isWebsiteSaleCollectInstalled()) {
            const opening_hours_formats = [];
            const weekArrayStructure = {
                0: [],
                1: [],
                2: [],
                3: [],
                4: [],
                5: [],
                6: [],
            };
            await this.services.orm
                .searchRead(
                    "resource.calendar.attendance",
                    [["day_period", "!=", "lunch"]],
                    ["calendar_id", "dayofweek", "day_period", "hour_from", "hour_to"]
                )
                .then(function (values) {
                    for (
                        let i = 0;
                        i <=
                        values
                            .map(({ calendar_id }) => calendar_id[0])
                            .reduce((max, curr) => (curr > max ? curr : max), 0);
                        i++
                    ) {
                        opening_hours_formats.push({ ...weekArrayStructure });
                    }
                    for (const value of values) {
                        const hoursFromConverter = new Date(0);
                        const hoursToConverter = new Date(0);
                        hoursFromConverter.setSeconds(value.hour_from * 3600);
                        hoursToConverter.setSeconds(value.hour_to * 3600);
                        opening_hours_formats[value.calendar_id[0]][value.dayofweek][
                            value.day_period == "morning" ? 0 : 1
                        ] =
                            hoursFromConverter.toISOString().substring(11, 16) +
                            " - " +
                            hoursToConverter.toISOString().substring(11, 16);
                    }
                });
            await this.services.orm
                .searchRead("stock.warehouse", [], ["partner_id", "opening_hours"])
                .then(function (values) {
                    for (const value of values) {
                        for (const location of locationsWithOpeningTimes) {
                            if (
                                location.id === value.partner_id[0] &&
                                value.opening_hours?.length
                            ) {
                                location.openingHours =
                                    opening_hours_formats[value.opening_hours[0]];
                            }
                        }
                    }
                });
        }
        return locationsWithOpeningTimes;
    }
}

export class storeLocatorMapUpdateGeoLocAction extends BuilderAction {
    static id = "storeLocatorMapUpdateGeoLoc";

    async apply({ editingElement, params: { mainParam } }) {
        const selectedLocations = JSON.parse(
            editingElement.attributes["data-render-list-items"].nodeValue
        );
        if (selectedLocations) {
            editingElement.setAttribute(
                "data-render-list-items",
                JSON.stringify(await this.fetchGeoLoc(selectedLocations, mainParam === "force"))
            );
        }
    }

    async fetchGeoLoc(locations, forceNew = false) {
        const geolocalizedLocations = [...locations];
        for (const location of geolocalizedLocations) {
            if (forceNew || (!location["partner_latitude"] && !location["partner_longitude"])) {
                const addr = encodeURIComponent(
                    location["contact_address_complete"]
                        ? location["contact_address_complete"].replace(/[/,]/g, " ")
                        : [location["street"], location["city"], location["zip"]]
                              .join(" ")
                              .replace(/[/,]/g, " ")
                );
                const response = await this.services.http.get(
                    `${NOMINATIM_SEARCH_URL}?q=${addr}&format=jsonv2`
                );
                if (response[0]) {
                    location["partner_latitude"] = parseFloat(response[0]["lat"]);
                    location["partner_longitude"] = parseFloat(response[0]["lon"]);
                    this.services.orm.write("res.partner", [location.id], {
                        partner_latitude: location["partner_latitude"],
                        partner_longitude: location["partner_longitude"],
                    });
                }
                // Throttle to respect Nominatim usage policy (max 1 request per second)
                setTimeout(1000);
            }
        }
        return geolocalizedLocations;
    }
}

registry.category("website-plugins").add(StoreLocatorOptionPlugin.id, StoreLocatorOptionPlugin);
