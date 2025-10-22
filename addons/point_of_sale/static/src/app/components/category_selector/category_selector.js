import { Component } from "@odoo/owl";
import { usePos } from "@point_of_sale/app/hooks/pos_hook";
import { useService } from "@web/core/utils/hooks";
import { getCategoriesAndSub } from "./utils";

export class CategorySelector extends Component {
    static template = "point_of_sale.CategorySelector";
    static props = {};

    setup() {
        this.ui = useService("ui");
        this.pos = usePos();
    }

    getCategoriesList(list, allParents, depth) {
        // This method is kept for backward compatibility
        return [];
    }

    getCategoriesAndSub() {
<<<<<<< aac96d2eab894fcfa9dc72a8d827754eb54b04da
        const rootCategories = this.pos.models["pos.category"]
            .filter((category) => !category.parent_id)
            .sort((a, b) => a.sequence - b.sequence);
        const selected = this.pos.selectedCategory ? [this.pos.selectedCategory] : [];
        const allParents = selected.concat(this.pos.selectedCategory?.allParents || []).reverse();
        return this.getCategoriesList(rootCategories, allParents, 0)
            .flat(Infinity)
            .filter((c) => c.hasProductsToShow)
            .map(this.getChildCategoriesInfo, this);
||||||| fe2d129a82496f48f1080e69a7c4b248045a994a
        const { limit_categories, iface_available_categ_ids } = this.pos.config;
        let rootCategories = this.pos.models["pos.category"].getAll();
        if (limit_categories && iface_available_categ_ids.length > 0) {
            rootCategories = iface_available_categ_ids;
        }
        rootCategories = rootCategories
            .filter((category) => !category.parent_id)
            .sort((a, b) => a.sequence - b.sequence);
        const selected = this.pos.selectedCategory ? [this.pos.selectedCategory] : [];
        const allParents = selected.concat(this.pos.selectedCategory?.allParents || []).reverse();
        return this.getCategoriesList(rootCategories, allParents, 0)
            .flat(Infinity)
            .map(this.getChildCategoriesInfo, this);
=======
        return getCategoriesAndSub(this.pos);
>>>>>>> 47911fd03d3e896098856f3fdd05b2bf9f2656ff
    }

    getAncestorsAndCurrent() {
        // This method is kept for backward compatibility
        return [];
    }

    getChildCategoriesInfo(category) {
        // This method is kept for backward compatibility
        return {};
    }
    getChildCategories(selectedCategory) {
        // This method is kept for backward compatibility
        return [];
    }
}
