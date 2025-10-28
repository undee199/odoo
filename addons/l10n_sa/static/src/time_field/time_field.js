/** @odoo-module **/

import { registry } from "@web/core/registry";
import { useInputField } from "@web/views/fields/input_field_hook";
import { standardFieldProps } from "@web/views/fields/standard_field_props";
import { Component } from "@odoo/owl";

const { DateTime } = luxon;


function formatTime(value, options = {}) {
    if (!value) return "";

    return value.toFormat(options.format || "HH:mm:ss");
}


function parseTime(timeValue, options = {}) {
    const format = options.format || "HH:mm:ss";
    const parseOptions = {
        setZone: true,
        zone: "default",
    };

    let result = DateTime.fromFormat(timeValue, format, parseOptions);

    if (!result.isValid) {
        const commonFormats = ["HH:mm:ss", "HH:mm", "H:mm:ss", "H:mm"];
        for (const format of commonFormats) {
            result = DateTime.fromFormat(timeValue, format, parseOptions);
            if (result.isValid) {
                break;
            }
        }
    }

    if (!result.isValid) {
        throw new Error(`"${timeValue}" is not a valid time`);
    }

    return result;
}


function parseDateTime(dateValue, timeValue, options = {}) {
    if (!timeValue) return false;

    const parsedTime = parseTime(timeValue)

    if (!dateValue || !dateValue.isValid) {
        throw new Error("Referenced 'date_field' has no valid date");
    }

    const result = dateValue.set({
        hour: parsedTime.hour,
        minute: parsedTime.minute,
        second: parsedTime.second,
        millisecond: parsedTime.millisecond,
    });

    return result;
}

export class TimeField extends Component {
    static template = "l10n_sa.TimeField";
    static props = {
        ...standardFieldProps,
        dateField: { type: String }
    };

    setup() {
        useInputField({
            getValue: () => this.formattedValue,
            refName: "timeInput",
            parse: (value) => {
                const dateField = this.props.dateField;
                if (!dateField) {
                    throw new Error("'date_field' must be specified");
                }

                return parseDateTime(this.props.record.data[dateField], value);
            },
        });
    }

    get formattedValue() {
        return formatTime(this.props.record.data[this.props.name]);
    }
}

export const timeField = {
    component: TimeField,
    supportedTypes: ["datetime"],
    supportedOptions: [
        {
            label: "Date component of the datetime field",
            name: "date_field",
            type: "string",
            help: "Name of the date field on the same model"
        }
    ],
    extractProps: ({ attrs, options }, dynamicInfo) => ({
        dateField: options.date_field,
    }),
};

registry.category("fields").add("time_field", timeField);
