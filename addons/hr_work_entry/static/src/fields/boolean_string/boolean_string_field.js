import { Component } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { _t } from "@web/core/l10n/translation";
import { standardFieldProps } from "@web/views/fields/standard_field_props";

export class BooleanStringField extends Component {
    static template = "web.BooleanStringField";
    static props = {
        ...standardFieldProps,
        trueString: { type: String, optional: true },
        falseString: { type: String, optional: true },
    };
    static defaultProps = {
        trueString: "True",
        falseString: "False",
    };
}

export const booleanStringField = {
    component: BooleanStringField,
    displayName: _t("Boolean String"),
    supportedOptions: [
        {
            label: _t("True String"),
            name: "trueString",
            type: "string",
        },
        {
            label: _t("False String"),
            name: "falseString",
            type: "string",
        },
    ],
    supportedTypes: ["boolean"],
    extractProps: ({ options }) => ({
        trueString: options.true_string,
        falseString: options.false_string,
    }),
};

registry.category("fields").add("boolean_string", booleanStringField);
