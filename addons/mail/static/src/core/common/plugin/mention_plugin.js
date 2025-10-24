import { Plugin } from "@html_editor/plugin";

export class MentionPlugin extends Plugin {
    static id = "mention";
    static dependencies = ["selection"];
    resources = {
        selectionchange_handlers: this.detectMentions.bind(this),
    };

    async detectMentions(ev) {
        const mentionSelectorCheckerHandlers = this.getResource(
            "mention_selector_checker_handlers"
        );
        for (const { selector, checker, validMentionsHandler } of mentionSelectorCheckerHandlers) {
            const mentionLinks = Array.from(this.editable.querySelectorAll(selector)) || [];
            const validMentionLinks = (
                await Promise.all(
                    mentionLinks.map(async (el) => ({
                        el,
                        isValid: await checker(el),
                    }))
                )
            )
                .filter(({ isValid }) => isValid)
                .map(({ el }) => el);
            validMentionsHandler?.(validMentionLinks);
        }
    }
}
