import { Plugin } from "@html_editor/plugin";
import { baseContainerGlobalSelector } from "@html_editor/utils/base_container";
import { isEmptyBlock } from "@html_editor/utils/dom_info";
import { childNodes } from "@html_editor/utils/dom_traversal";
import { withSequence } from "@html_editor/utils/resource";
import { renderToElement } from "@web/core/utils/render";

export class MailComposerPlugin extends Plugin {
    static id = "mail.composer";
    static dependencies = ["clipboard", "hint", "history", "input", "mention", "selection"];
    resources = {
        before_paste_handlers: this.config.composerPluginDependencies.onBeforePaste.bind(this),
        bypass_paste_image_files: () => true,
        hints: [
            withSequence(1, {
                selector: `.odoo-editor-editable > ${baseContainerGlobalSelector}:only-child`,
                text: this.config.placeholder,
            }),
        ],
        hint_targets_providers: (selectionData, editable) => {
            const el = editable.firstChild;
            if (
                !selectionData.documentSelectionIsInEditable &&
                childNodes(editable).length === 1 &&
                isEmptyBlock(el) &&
                el.matches(baseContainerGlobalSelector)
            ) {
                return [el];
            } else {
                return [];
            }
        },
        input_handlers: this.config.composerPluginDependencies.onInput.bind(this),
        mention_selector_checker_handlers: [
            {
                selector: "a.o_channel_redirect",
                checker: (el) => this.store.isValidChannelMentionElement(el),
                validMentionsHandler: (elements) => this.handleValidChannelMention(elements),
            },
        ],
    };

    setup() {
        this.addDomListener(
            this.editable,
            "keydown",
            this.config.composerPluginDependencies.onKeydown
        );
        this.addDomListener(
            this.editable,
            "focusin",
            this.config.composerPluginDependencies.onFocusin
        );
        this.addDomListener(
            this.editable,
            "focusout",
            this.config.composerPluginDependencies.onFocusout
        );
        /** @type {import("models").Store} */
        this.store = this.config.composerPluginDependencies.store;
    }

    handleValidChannelMention(channelLinks) {
        for (const linkEl of channelLinks.filter(
            (el) => !el.querySelector(".fa-comments-o, .fa-hashtag")
        )) {
            const text = linkEl.textContent.substring(1); // remove '#' prefix
            const icon = linkEl.classList.contains("o_channel_redirect_asThread")
                ? "fa fa-comments-o"
                : "fa fa-hashtag";
            const iconEl = renderToElement("mail.Message.mentionedChannelIcon", { icon });
            linkEl.replaceChildren(iconEl);
            linkEl.insertAdjacentText("beforeend", ` ${text}`);
            this.dependencies.history.addStep();
        }
    }
}
