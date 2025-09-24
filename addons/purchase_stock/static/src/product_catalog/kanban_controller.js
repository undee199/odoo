import { ProductCatalogKanbanController } from "@product/product_catalog/kanban_controller";
import { onWillStart, useState, useSubEnv } from "@odoo/owl";
import { useDebounced } from "@web/core/utils/timing";
import { getSuggestToggleState, editSuggestContext, toggleFilters } from "./utils";
import { useBus } from "@web/core/utils/hooks";

/* Controller reacts to most UI events on product catalog view (eg. next page, filters, suggestion changes),
 * pass suggestion inputs to backend through context, and reorders kanban records based on backend computations.
 * Eg. Toggle suggest OFF -> loose suggest ctx -> product.suggested_qty set to 0 -> re-render normal catalog
 * Context passed to product.product AND purchase.order (see ./kaban_model.js) because record card is based on
 * both product.product (eg. monthly demand, forecast) and purchase.order (card highlighted, Add button) */
export class PurchaseSuggestCatalogKanbanController extends ProductCatalogKanbanController {
    setup() {
        super.setup();
        this.state = useState({
            numberOfDays: this.props.context.vendor_suggest_days,
            basedOn: this.props.context.vendor_suggest_based_on,
            percentFactor: this.props.context.vendor_suggest_percent,
            totalEstimatedPrice: 0.0,
            currencyId: this.props.context.product_catalog_currency_id,
            digits: this.props.context.product_catalog_digits,
            poState: this.props.context.po_state,
            recomputeTotalPriceFlag: true,
            vendorName: this.props.context.vendor_name,
            warehouse_id: this.props.context.warehouse_id,
            suggestToggle: getSuggestToggleState(this.props.context.po_state),
        });

        onWillStart(async () => {
            this._baseContext = { ...this.model.config.context }; // For resetting when suggest is off
            this._kanbanReload(); // Double rpc on first visit to give context to search model
        });

        // Recompute Kanban on filter changes (incl. sidebar category filters)
        useBus(this.env.searchModel, "update", () => {
            if (this.state.suggestToggle.isOn && this.state.recomputeTotalPriceFlag) {
                this._computeTotalEstimatedPrice(); // To do only recompute if necessary
            }
            this.state.recomputeTotalPriceFlag = true;
        });

        // Recompute Kanban on filter changes (incl. sidebar category filters)
        useBus(this.env.searchModel, "update", () => {
            this.env.searchModel.globalContext = this._editSuggestContext(); // Check with slow internet before removing
            this._kanbanReload();
        });

        useSubEnv({
            suggest: this.state,
            addAllProducts: () => this.onAddAll(),
            toggleSuggest: () => this.toggleSuggest(),
            reloadKanban: () => this._kanbanReload(),
            debouncedReloadKanban: useDebounced(async () => {
                this._kanbanReload();
            }, 500), // Enough to type eg. 110 in percent input without rendering 3 times
        });
    }

    // Reloads catalog with suggestions
    async _kanbanReload() {
        if (this.state.suggestToggle.isOn) {
            await this._computeTotalEstimatedPrice();
            this.state.recomputeTotalPriceFlag = false;
        }
        this.env.searchModel.globalContext = this._editSuggestContext(this._baseContext);
        this.env.searchModel.searchPanelInfo.shouldReload = true; // Changing suggestion might change categories available
        await this.env.searchModel._notify(); // Reload through searchModel with ctx (without double reload)
        this.env.searchModel.searchPanelInfo.shouldReload = false;
    }

    /** Add all suggested products to purchase order */
    async onAddAll() {
        const { searchModel } = this.env;
        const { sectionId } = searchModel.selectedSection;
        const lineCountChange = await this.model.orm.call(
            "purchase.order",
            "action_purchase_order_suggest",
            [this._baseContext["product_catalog_order_id"]],
            { context: this._editSuggestContext() }
        );
        this._toggleSuggestFilters(true);
        this.env.searchModel.trigger("section-line-count-change", {
            sectionId: sectionId,
            lineCountChange: lineCountChange,
        });
    }

    toggleSuggest() {
        this.state.suggestToggle.isOn = !this.state.suggestToggle.isOn;
        localStorage.setItem(
            "purchase_stock.suggest_toggle_state",
            JSON.stringify({ isOn: this.state.suggestToggle.isOn })
        );
        this._kanbanReload();
    }

    /**
     * Removes inOrderFilter from domain key in passed context, preventing circular domain issues
     * (ie. AddAll impacts what goes in order but shouldn't be impacted by what is in order)
     * Improve: Assumes filters are always added as & in domains. (OR Domain.all would alter logic)
     * Simply removing inOrderFilter before "Add All" doesn't work due to SearchModel update trigger
     */
    _filter_add_all_ctx(ctx) {
        const domain_all = ["id", "!=", 0];
        ctx.domain = Array.from(ctx.domain, (el) =>
            el[0] === "is_in_purchase_order" && el[1] === "=" && el[2] === true ? domain_all : el
        );
        return ctx;
    }

    /** Calculate estimated price (might differ from actual PO price on purpose)
     *  if all suggestions where added to PO (ie. not only the ones displayed) */
    async _computeTotalEstimatedPrice() {
        const product_prices = await this.orm.searchRead(
            "product.product",
            this.env.searchModel.domain,
            ["suggest_estimated_price"],
            { context: this._editSuggestContext() }
        );
        this.state.totalEstimatedPrice = product_prices.reduce(
            (sum, p) => sum + Number(p.suggest_estimated_price || 0),
            0
        );
    }

    /**
     * Helper to toggle filters on Suggestion feature activation / deactivation
     * @param {boolean} toggleOn true to activate filters, false to deactivate
     * @return {none} Triggers a reload if filters didn't change
     */
    _toggleSuggestFilters(toggleOn) {
        const sm = this.env.searchModel;
        toggleFilters(sm, ["suggested", "products_in_purchase_order"], toggleOn);
        this._kanbanReload();
    }

    /**
     * Moves records with suggested_qty > 0 to the front, keeping original order.
     * Works with normal and group filters but not accross pagination (eg if 41st
     * record has suggested qty > 0 it won't show).
     * @returns {null} Forces a refresh (only if changed order) by not sorting in place.
     */
    async _reorderKanbanGrid() {
        const sortBySuggested = (list) => {
            const suggestProducts = list.filter((record) => record.data.suggested_qty > 0);
            const notSuggestedProducts = list.filter((record) => record.data.suggested_qty == 0);
            return [...suggestProducts, ...notSuggestedProducts];
        };

        const isGroupFilterOff = this.model.config.groupBy.length === 0;
        if (isGroupFilterOff) {
            this.model.root.records = sortBySuggested(this.model.root.records);
        } else {
            for (const group of this.model.root.groups || []) {
                group.list.records = sortBySuggested(group.list.records);
            }
        }
    }

    /** On pagination change (eg. left and right arrow) */
    async onUpdatedPager() {
        this._kanbanReload();
    }

    /** Add "In the Order" filter, returning products in PO, if it wasn't already there. */
    _filterInTheOrder() {
        const sm = this.env.searchModel;
        const inTheOrderFilter = Object.values(sm.searchItems).find(
            (searchItem) => searchItem.name === "products_in_purchase_order"
        );
        const isActive = sm.query.some((f) => f.searchItemId === inTheOrderFilter.id);
        sm.toggleSearchItem(inTheOrderFilter.id);
        if (isActive) {
            sm.toggleSearchItem(inTheOrderFilter.id); // Reapply with new updated values
        }
        this._kanbanReload();
    }

    /**
     * Adds the suggest parameters to context if suggest feature is activated
     * @returns {Object} base context if suggest is OFF or base + suggest context
     */
    _editSuggestContext() {
        const suggestCtx = {
            suggest_domain: this.env.searchModel.domain,
            suggest_based_on: this.state.basedOn,
            suggest_days: this.state.numberOfDays,
            suggest_percent: this.state.percentFactor,
            warehouse_id: this.state.warehouse_id,
            sectionId: this.env.searchModel.selectedSection.sectionId ?? false,
        };
        return editSuggestContext(this._baseContext, this.state.suggestToggle.isOn, suggestCtx);
    }

    // Following methods aren't used anymore, they will be removed in 19.1.
    /**
     * Packs the suggest parameters in a object to pass to backend
     * (product & purchase_order models). Returns base context if suggest is OFF.
     * @returns {Object} base context or base + suggest context
     */
    _getCatalogContext() {
        if (this.state.suggestToggle.isOn === false) {
            return this._baseContext; // removes suggest context
        }
        return {
            ...this._baseContext,
            domain: this.model.config.domain,
            warehouse_id: this.props.context.warehouse_id,
            suggest_based_on: this.state.basedOn,
            suggest_days: this.state.numberOfDays,
            suggest_percent: this.state.percentFactor,
        };
    }

    /** Loads last suggest toggle state from local storage (defaults to false) */
    _loadSuggestToggleState() {
        if (this.props.context.po_state !== "draft") {
            return { isOn: false };
        }
        const local_state = JSON.parse(localStorage.getItem("purchase_stock.suggest_toggle_state"));
        if (local_state?.isOn !== undefined) {
            return local_state;
        }
        return { isOn: false };
    }
}
