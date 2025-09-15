import { Plugin } from '@html_editor/plugin';
import { withSequence } from '@html_editor/utils/resource';
import { BuilderAction } from '@html_builder/core/builder_action';
import { registry } from '@web/core/registry';
import { DEVICE_VISIBILITY } from '@website/builder/option_sequence';
import {
    setDatasetIfUndefined
} from '@website/builder/plugins/options/dynamic_snippet_option_plugin';
import { DynamicSnippetCategoryOption } from './dynamic_snippet_category_options';

const TEMPLATE_OPTIONS = {
    'clickable': 'website_sale.dynamic_filter_template_product_public_category_clickable_items',
    'default': 'website_sale.dynamic_filter_template_product_public_category_default',
}

export class DynamicSnippetCategoryOptionPlugin extends Plugin {
    static id = 'dynamicSnippetCategoryOptionPlugin';
    static dependencies = ['dynamicSnippetOption'];
    selector = 'section.s_dynamic_snippet_category';
    modelNameFilter = 'product.public.category';
    resources = {
        builder_options: [
            withSequence(DEVICE_VISIBILITY, {
                OptionComponent: DynamicSnippetCategoryOption,
                props: {
                    modelNameFilter: this.modelNameFilter,
                },
                selector: this.selector,
                groups: ['website.group_website_designer'],
            }),
        ],
        builder_actions: { ToggleClickableAction, SetCategoryGridColumnAction, SetCategoryGridGap, SetCategoryGridRoundness },
        on_snippet_dropped_handlers: this.onSnippetDropped.bind(this),
    };

    async onSnippetDropped({ snippetEl }) {
        if (snippetEl.matches(this.selector)) {
            for (const [optionName, value] of [
                ['showParent', true],
                ['size', 'medium'],
                ['alignment', 'center'],
            ]) {
                setDatasetIfUndefined(snippetEl, optionName, value);
            }
            for (const [optionName, value] of [
                ['columns', 4],
                ['rounded', 2],
                ['gap', 2],
            ]) {
                setDatasetIfUndefined(snippetEl.querySelector('.dynamic_snippet_template'), optionName, value);
            }
            await this.dependencies.dynamicSnippetOption.setOptionsDefaultValues(
                snippetEl,
                this.modelNameFilter,
                [],
            );
        }
    }
}

export class ToggleClickableAction extends BuilderAction {
    static id = 'toggleClickable';
    apply({ editingElement }) {
        editingElement.dataset.templateKey =  TEMPLATE_OPTIONS['clickable'];
    }
    clean({ editingElement }){
        editingElement.dataset.templateKey =  TEMPLATE_OPTIONS['default'];
    }
}

export class SetCategoryGridColumnAction extends BuilderAction {
    static id = 'setCategoryGridColumns';
    getValue({ editingElement }) {
        return editingElement.querySelector('.dynamic_snippet_template').dataset.columns;
    }
    apply({ editingElement, value }) {
        editingElement.querySelector('.dynamic_snippet_template').dataset.columns = value;
        editingElement.querySelector('.o_category_container').style.setProperty('--DynamicCategory-columns', value);
    }
}

export class SetCategoryGridGap extends BuilderAction {
    static id = 'setCategoryGridGap';
    getValue({ editingElement }) {
        return editingElement.querySelector('.dynamic_snippet_template').dataset.gap;
    }
    apply({ editingElement, value }) {
        editingElement.querySelector('.dynamic_snippet_template').dataset.gap = value;
        let grid = editingElement.querySelector('.o_category_container');
        grid.classList.forEach(cls => {
            if (/^gap-\d+$/.test(cls)) {
                grid.classList.remove(cls);
            }
        });
        grid.classList.add(`gap-${value}`);
    }
}

export class SetCategoryGridRoundness extends BuilderAction {
    static id = 'setCategoryGridRoundness';
    getValue({ editingElement }) {
        return editingElement.querySelector('.dynamic_snippet_template').dataset.rounded;
    }
    apply({ editingElement, value }) {
        editingElement.querySelector('.dynamic_snippet_template').dataset.rounded = value;
        let grid = editingElement.querySelector('.o_category_container');
        grid.classList.forEach(cls => {
            if (/^rounded-\d+$/.test(cls)) {
                grid.classList.remove(cls);
            }
        });
        grid.classList.add(`rounded-${value}`);

    }
}

registry.category('website-plugins').add(
    DynamicSnippetCategoryOptionPlugin.id, DynamicSnippetCategoryOptionPlugin,
);
