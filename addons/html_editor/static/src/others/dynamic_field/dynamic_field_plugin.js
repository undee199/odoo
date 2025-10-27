import { _t } from "@web/core/l10n/translation";

import { isHtmlContentSupported } from "@html_editor/core/selection_plugin";
import { QWebPlugin } from "@html_editor/others/qweb_plugin";
import { Plugin } from "@html_editor/plugin";
import { isContentEditable } from "@html_editor/utils/dom_info";
import { closestElement } from "@html_editor/utils/dom_traversal";
import { leftPos, rightPos } from "@html_editor/utils/position";
import { withSequence } from "@html_editor/utils/resource";

import { FieldSelectorPopover } from "@html_editor/others/dynamic_field/field_selector_popover";
import { getQwebVariables, visitNode } from "@html_editor/others/dynamic_field/utils";

import { QWebTablePlugin } from "@html_editor/others/dynamic_table/qweb_table_plugin";
import { DynamicTablePlugin } from "@html_editor/others/dynamic_table/dynamic_table_plugin";

const FIELD_TAG_NAME = "SPAN";
const QWEB_T_OUT = ["t-field", "t-out", "t-esc"];
const QWEB_STYLING = ["class", "style"].map((attr) => [`t-att-${attr}`, `t-attf-${attr}`]).flat();
const DUMMY_CONTENT_ATTRS = ["data-oe-demo", "data-oe-expression-readable"];

const BUTTON_IDS = [
    "forecolor",
    "backcolor",
    "bold",
    "italic",
    "underline",
    "strikethrough",
    "remove_format",
    "font",
    "font-size",
    "font-family",
    "link",
];

export class DynamicFieldPlugin extends Plugin {
    static id = "dynamicField";
    static dependencies = ["selection", "history", "overlay", "dom", "toolbar", QWebPlugin.id];

    resources = {
        unsplittable_node_predicates: (node) =>
            node.nodeType === Node.ELEMENT_NODE && node.matches(".page, .header, .footer"),
        toolbar_groups: withSequence(9, { id: "dynamic_field" }),
        toolbar_items: [
            {
                id: "editDynamicField",
                groupId: "dynamic_field",
                namespaces: ["compact", "expanded"],
                commandId: "editDynamicField",
            },
        ],
        user_commands: [
            {
                id: "insertField",
                title: _t("Field"),
                description: _t("Insert a field"),
                icon: "fa-database",
                run: this.insertField.bind(this),
                isAvailable: (selection) => isHtmlContentSupported(selection),
            },
            {
                id: "editDynamicField",
                title: _t("Edit field"),
                description: _t("Change the placeholder or the expression for an existing field"),
                icon: "fa-pencil",
                run: this.editField.bind(this),
                isAvailable: () => !!this.getTargetedTField(),
            },
        ],
        powerbox_categories: withSequence(1, {
            id: "dynamic_field_tools",
            name: _t("Data"),
        }),
        powerbox_items: [
            withSequence(20, {
                categoryId: "dynamic_field_tools",
                commandId: "insertField",
            }),
        ],
        selectionchange_handlers: withSequence(9, this.onSelectionChanged.bind(this)),
        normalize_handlers: withSequence(11, this.normalize.bind(this)),
        clipboard_content_processors: withSequence(11, this.cleanExpressionsForCopy.bind(this)),
        clean_for_save_handlers: withSequence(11, this.cleanExpressionsForSave.bind(this)),
        dynamic_model_change_handlers: this.updateDynamicModel.bind(this),
        handleNewRecords: this.handleMutations.bind(this),
        toolbar_buttons_disabled_predicates: this.isButtonDisabled.bind(this),
    };

    setup() {
        this.fieldPopover = this.dependencies.overlay.createOverlay(FieldSelectorPopover, {
            hasAutofocus: true,
            editable: this.editable,
            className: "bg-light",
        });

        this.addDomListener(this.editable, "click", this.onClick, true);
        this.resModel = this.config.dynamicResModel;
    }

    isValidTargetForDomListener(ev) {
        return (
            (ev.type === "click" && ev.target && closestElement(ev.target, "[t-field]")) ||
            super.isValidTargetForDomListener(ev)
        );
    }

    onClick(ev) {
        if (ev.detail === 1) {
            this.setFullSelection(ev.srcElement);
        }
    }

    updateDynamicModel(resModel) {
        this.resModel = resModel;
    }

    getTargetedTField() {
        const elements = this.dependencies.selection
            .getTargetedNodes()
            .filter((n) => n.nodeType === Node.ELEMENT_NODE);

        if (elements.length === 1 && elements[0].hasAttribute("t-field")) {
            // For now, ban expressions that contain a parenthesis
            // That would be a function call (usually sudo)
            // but we are *really* not sure about this.
            if (elements[0].getAttribute("t-field").includes("(")) {
                return;
            }
            return elements[0];
        }
    }

    getPopoverAnchor() {
        const { anchorNode } = this.dependencies.selection.getEditableSelection();
        const popoverAnchor = anchorNode.nodeType === 1 ? anchorNode : anchorNode.parentElement;
        return popoverAnchor;
    }

    async editField() {
        const tfield = this.getTargetedTField();
        if (!tfield) {
            return;
        }
        const { availableQwebVariables, initialQwebVar: defaultQwebVar } = getQwebVariables(tfield);

        let initialPath = tfield.getAttribute("t-field").split(".");
        let initialQwebVar = initialPath[0];
        initialPath = initialPath.slice(1).join(".");

        let resModel = availableQwebVariables[initialQwebVar]?.model;
        if (!resModel) {
            resModel = this.resModel;
            initialQwebVar = defaultQwebVar;
            initialPath = false;
        }

        const initialLabel =
            tfield.innerText ||
            tfield.getAttribute("data-oe-demo") ||
            tfield.getAttribute("data-oe-expression-readable");

        this.fieldPopover.open({
            target: tfield,
            props: {
                resModel,
                path: initialPath,
                label: initialLabel,
                close: () => this.fieldPopover.close(),
                validate: ({ path, label, fieldInfo }) => {
                    const fullPath = `${this.getFieldPathBase(tfield)}.${path}`;
                    let isDirty = false;
                    if (path !== initialPath) {
                        isDirty = true;
                        this.setFieldAttributes(tfield, fullPath, label, fieldInfo);
                    }

                    if (label !== initialLabel) {
                        isDirty = true;
                        tfield.setAttribute("data-oe-demo", label);
                        const prevText = tfield.textContent;
                        this.dependencies.history.applyCustomMutation({
                            apply: () => {
                                tfield.textContent = "";
                                this.normalize(tfield);
                                const parentView = tfield.closest("[ws-view-id]");
                                parentView.classList.add("o_dirty");
                            },
                            revert: () => {
                                tfield.textContent = prevText;
                            },
                        });
                    }

                    if (isDirty) {
                        this.dependencies.history.addStep();
                    }
                },
            },
        });
    }

    async insertField() {
        const target = this.getPopoverAnchor();
        this.fieldPopover.open({
            target,
            props: {
                close: () => this.fieldPopover.close(),
                resModel: this.resModel,
                validate: ({ path, label, fieldInfo }) => {
                    const el = this.document.createElement(FIELD_TAG_NAME);
                    this.setFieldAttributes(
                        el,
                        `${this.getFieldPathBase(target)}.${path}`,
                        label,
                        fieldInfo
                    );
                    el.setAttribute("data-oe-demo", label);
                    el.innerText = label;
                    this.dependencies.dom.insert(el);
                    this.dependencies.history.addStep();
                },
            },
        });
    }

    getFieldPathBase(element) {
        if (this.config.dynamicFieldPathBase) {
            return this.config.dynamicFieldPathBase(element, this.resModel);
        } else {
            return "object";
        }
    }

    setFieldAttributes(tfield, fieldPath, label, fieldInfo) {
        const previous = {
            path: tfield.getAttribute("t-field"),
            label: tfield.innerText,
        };

        if (odoo.debug) {
            tfield.setAttribute("title", `${fieldPath}`);
        }

        tfield.setAttribute(
            "data-oe-expression-readable",
            fieldInfo.string || `field: "${fieldPath}"`
        );
        tfield.setAttribute("t-field", fieldPath);

        return previous;
    }

    onSelectionChanged(selectionData) {
        const selection = selectionData.documentSelection;
        if (!selection) {
            return;
        }
        const node = selection.anchorNode;
        const parent = closestElement(node, "[data-oe-expression-readable]");
        if (parent && parent !== node) {
            this.setFullSelection(parent);
        }
    }

    setFullSelection(element) {
        if (
            element.getAttribute("data-oe-expression-readable") &&
            !isContentEditable(element) &&
            this.editable.contains(element)
        ) {
            const [anchorNode, anchorOffset] = leftPos(element);
            const [focusNode, focusOffset] = rightPos(element);
            this.dependencies.selection.setSelection({
                anchorNode,
                anchorOffset,
                focusNode,
                focusOffset,
            });
        }
    }

    normalize(node) {
        const doc = this.document;
        visitNode(node, (el) => {
            if (!QWEB_T_OUT.some((att) => el.hasAttribute(att))) {
                return true;
            }

            for (const dummyAttr of DUMMY_CONTENT_ATTRS) {
                // if (el.hasAttribute(dummyAttr)) {
                //     debugger
                //     console.log(el.tagName, dummyAttr);
                //     console.log(el.textContent.trim(), !el.textContent.trim());
                // }

                if (!el.textContent.trim() && el.hasAttribute(dummyAttr)) {
                    el.appendChild(doc.createTextNode(el.getAttribute(dummyAttr)));
                }
            }
            return false;
        });
    }

    cleanExpressionsForCopy(node) {
        Array.from(node.querySelectorAll("[data-oe-expression-readable],[data-oe-demo]")).forEach(
            (el) => {
                if (QWEB_T_OUT.some((attr) => el.hasAttribute(attr))) {
                    el.replaceChildren();
                }
            }
        );
    }

    cleanExpressionsForSave({ root }) {
        visitNode(root, (el) => {
            let doChildren = true;
            for (const dummyAttr of DUMMY_CONTENT_ATTRS) {
                if (el.hasAttribute(dummyAttr)) {
                    if (el.textContent.trim() === el.getAttribute(dummyAttr)) {
                        el.replaceChildren();
                    }
                    doChildren = false;
                }
            }
            return doChildren;
        });
    }

    /**
     * @param {import("@html_editor/core/history_plugin").HistoryMutationRecord[]} records
     */
    handleMutations(records) {
        const CUSTOM_BRANDING_ATTR = [
            "ws-view-id",
            "ws-call-key",
            "ws-call-group-key",
            "ws-real-children",
            "o-diff-key",
        ];

        for (const record of records) {
            if (record.type === "attributes") {
                if (record.attributeName === "contenteditable") {
                    continue;
                }
                if (record.attributeName.startsWith("data-oe-t")) {
                    continue;
                }
            }
            if (record.type === "childList") {
                record.addedTrees
                    .map((tree) => tree.node)
                    .forEach((el) => {
                        if (el.nodeType !== 1) {
                            return;
                        }
                        visitNode(el, (node) => {
                            CUSTOM_BRANDING_ATTR.forEach((attr) => {
                                node.removeAttribute(attr);
                            });
                            node.classList.remove("o_dirty");
                        });
                    });
                const realRemoved = record.removedTrees
                    .map((tree) => tree.node)
                    .filter((n) => n.nodeType !== Node.COMMENT_NODE);
                if (!realRemoved.length && !record.addedTrees.length) {
                    continue;
                }
            }

            let target = record.target;
            if (!target.isConnected) {
                continue;
            }
            if (target.nodeType !== Node.ELEMENT_NODE) {
                target = target.parentElement;
            }
            if (!target) {
                continue;
            }

            target = target.closest(`[ws-view-id]`);
            if (!target) {
                continue;
            }
            target.classList.add("o_dirty");
        }
    }

    isButtonDisabled(button, selection, targetedNodes) {
        return (
            BUTTON_IDS.includes(button.id) &&
            targetedNodes.some(
                (el) =>
                    el.nodeType === Node.ELEMENT_NODE &&
                    QWEB_STYLING.some((att) => el.hasAttribute(att))
            )
        );
    }
}

export const DYNAMIC_FIELD_PLUGINS = [
    QWebPlugin,
    QWebTablePlugin,
    DynamicFieldPlugin,
    DynamicTablePlugin,
];
