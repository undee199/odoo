import { _t } from "@web/core/l10n/translation";

import { isHtmlContentSupported } from "@html_editor/core/selection_plugin";
import { QWebPlugin } from "@html_editor/others/qweb_plugin";
import { Plugin } from "@html_editor/plugin";
import { closestElement } from "@html_editor/utils/dom_traversal";
import { nodeSize } from "@html_editor/utils/position";
import { withSequence } from "@html_editor/utils/resource";

import { FieldSelectorPopover } from "@html_editor/others/dynamic_field/field_selector_popover";
import { getQwebVariables } from "@html_editor/others/dynamic_field/utils";

export class DynamicTablePlugin extends Plugin {
    static id = "dynamicTable";
    static dependencies = ["selection", "history", "overlay", "dom", QWebPlugin.id];

    resources = {
        user_commands: [
            {
                id: "insertDynamicTable",
                title: _t("Dynamic Table"),
                description: _t("Insert related records as lines."),
                icon: "fa-database",
                run: this.insertTable.bind(this),
                isAvailable: (selection) => isHtmlContentSupported(selection),
            },
        ],
        powerbox_items: [
            withSequence(25, {
                categoryId: "dynamic_field_tools",
                commandId: "insertDynamicTable",
            }),
        ],
        after_insert_handlers: this.elementInsertedHandler.bind(this),
        dynamic_model_change_handlers: this.updateDynamicModel.bind(this),
    };

    setup() {
        this.fieldPopover = this.dependencies.overlay.createOverlay(FieldSelectorPopover, {
            hasAutofocus: true,
            editable: this.editable,
            className: "bg-light",
        });
        this.resModel = this.config.dynamicResModel;
    }

    updateDynamicModel(resModel) {
        this.resModel = resModel;
    }

    getPopoverAnchor() {
        const { anchorNode } = this.dependencies.selection.getEditableSelection();
        const popoverAnchor = anchorNode.nodeType === 1 ? anchorNode : anchorNode.parentElement;
        return popoverAnchor;
    }

    async insertTable() {
        const popoverAnchor = this.getPopoverAnchor();
        const { availableQwebVariables } = getQwebVariables(popoverAnchor);

        this.fieldPopover.open({
            target: this.getPopoverAnchor(),
            props: {
                close: () => this.fieldPopover.close(),
                resModel: this.resModel,
                followRelations: false,
                disableLabel: true,
                filter: (fieldDef) => ["one2many", "many2many"].includes(fieldDef.type),
                validate: ({ path, fieldInfo }) => {
                    const table = this.document.createElement("table");
                    table.classList.add("table", "table-sm");

                    const tBody = table.createTBody();
                    const topRow = tBody.insertRow();
                    topRow.classList.add(
                        "border-bottom",
                        "border-top-0",
                        "border-start-0",
                        "border-end-0",
                        "border-2",
                        "border-dark",
                        "fw-bold"
                    );
                    const topTd = this.document.createElement("td");
                    topTd.appendChild(
                        this.document.createTextNode(fieldInfo.string || "Column name")
                    );
                    topRow.appendChild(topTd);

                    const tr = this.document.createElement("tr");
                    tr.setAttribute("t-foreach", `object.${path}`);
                    tr.setAttribute("t-as", "x2many_record");
                    tr.setAttribute(
                        "oe-context",
                        JSON.stringify({
                            x2many_record: {
                                model: fieldInfo.relation,
                                in_foreach: true,
                                name: fieldInfo.relationName,
                            },
                            availableQwebVariables,
                        })
                    );
                    tBody.appendChild(tr);

                    const td = this.document.createElement("td");
                    td.textContent = _t("Insert a field...");
                    tr.appendChild(td);

                    this.dependencies.dom.insert(table);
                    this.editable.focus();
                    this.dependencies.selection.setSelection({
                        anchorNode: td,
                        focusOffset: nodeSize(td),
                    });
                    this.dependencies.history.addStep();
                },
            },
        });
    }

    /**
     * @param {HTMLElement[]} insertedNodes
     */
    elementInsertedHandler(insertedNodes) {
        for (const node of insertedNodes) {
            if (
                node.tagName === "TABLE" &&
                node.classList.contains("o_table") &&
                closestElement(node, "[t-call='web.external_layout']")
            ) {
                node.removeAttribute("class");
                node.classList.add("table", "o_table", "table-borderless");
            }
        }
    }
}
