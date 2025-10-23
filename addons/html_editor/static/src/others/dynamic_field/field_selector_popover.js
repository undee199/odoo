import { Component, onWillStart, useState } from "@odoo/owl";
import { useService, useAutofocus } from "@web/core/utils/hooks";
import { useHotkey } from "@web/core/hotkeys/hotkey_hook";
import { ModelFieldSelector } from "@web/core/model_field_selector/model_field_selector";
import { user } from "@web/core/user";

export class FieldSelectorPopover extends Component {
    static template = "html_editor.FieldSelectorPopover";
    static components = { ModelFieldSelector };
    static props = {
        resModel: String,
        validate: Function,
        close: Function,
        path: { optional: true },
        label: { optional: true },
        disableLabel: { optional: true },
        followRelations: { optional: true },
        filter: { type: Function, optional: true },
    };
    static defaultProps = {
        path: false,
        label: false,
        followRelations: false,
        disableLabel: false,
    };

    setup() {
        useAutofocus();
        this.state = useState({
            path: this.props.path || "",
            label: this.props.label || "",
            modelName: this.props.resModel,
        });

        this.fieldService = useService("field");
        this.orm = useService("orm");
        useHotkey("Enter", () => this.validate(), { bypassEditableProtection: true });
        useHotkey("Escape", () => this.props.close(), { bypassEditableProtection: true });

        onWillStart(async () => {
            // const result = await this.orm.searchRead(
            //     "ir.model",
            //     [["model", "=", this.props.resModel]],
            //     ["display_name"],
            // );
            // if (result.length && result[0] && result[0].display_name) {
            //     this.state.modelName = result[0].display_name;
            // } else {
            // }

            this.state.modelName = this.props.resModel;

            // this.loadAllowedExpressions();
            if (this.state.path) {
                const fieldInfo = await this.getFieldDef(this.state.path);
                this.fieldType = fieldInfo.type;
                this.state.fieldName = fieldInfo.string;
            }
        });

        this.allowedQwebExpressions = [];
    }

    get resModel() {
        return this.props.resModel;
    }

    async getFieldDef(path) {
        return (await this.fieldService.loadFieldInfo(this.resModel, path)).fieldDef;
    }

    async loadAllowedExpressions() {
        const getAllowedQwebExpressions = this.env.services["allowed_qweb_expressions"];
        [this.isTemplateEditor, this.allowedQwebExpressions] = await Promise.all([
            user.hasGroup("mail.group_mail_template_editor"),
            getAllowedQwebExpressions(this.resModel),
        ]);
    }

    onLabelInput(ev) {
        this.state.label = ev.target.value;
    }

    setPath(path, { fieldDef }) {
        this.state.path = path;
        this.state.fieldName = fieldDef?.string;
        this.fieldType = fieldDef?.type;

        if (fieldDef?.string) {
            this.state.label = fieldDef?.string;
        }
    }

    filter(fieldDef, path) {
        if (this.props.filter) {
            return this.props.filter(fieldDef, path);
        }

        // const fullPath = `object${path ? `.${path}` : ""}.${fieldDef.name}`;
        // if (!this.isTemplateEditor && !this.allowedQwebExpressions.includes(fullPath)) {
        //     return false;
        // }
        // if (fieldDef.is_property && fieldDef.type === "separator") {
        //     return false;
        // }
        // return !["one2many", "boolean", "many2many"].includes(fieldDef.type) && fieldDef.searchable;
        return !["one2many", "boolean", "many2many"].includes(fieldDef.type);
    }

    async validate() {
        const fieldInfo = await this.getFieldDef(this.state.path);
        if (!fieldInfo) {
            return;
        }
        // const filename_exists = await this.getFieldDef(this.state.path + "_filename");
        // const isImage = fieldInfo.type == "binary" && !filename_exists;
        this.props.validate({
            path: this.state.path,
            label: this.state.label || "",
            fieldInfo,
            // isImage,
            relation: fieldInfo.relation,
            relationName: fieldInfo.string,
        });
        this.props.close();
    }
}
