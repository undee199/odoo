import { Plugin } from "@html_editor/plugin";
import { ToggleThanksMessageAction } from "./mailing_list_subscribe_option_plugin";
import { xml } from "@odoo/owl";
import { _t } from "@web/core/l10n/translation";
import { registry } from "@web/core/registry";

const selector = ".s_newsletter_list";
const exclude = [
    ".s_newsletter_block .s_newsletter_list",
    ".o_newsletter_popup .s_newsletter_list",
    ".s_newsletter_box .s_newsletter_list",
    ".s_newsletter_centered .s_newsletter_list",
    ".s_newsletter_grid .s_newsletter_list",
].join(", ");

export class MailingListSubscribeTranslationOptionPlugin extends Plugin {
    static id = "newsletterSubscribeCommonOptionTranslation";
    resources = {
        translate_options: [
            this.getTranslationOptionBlock("toggleThanksMessage", {
                template: xml`
                    <BuilderRow label.translate="Display Thanks Message">
                        <BuilderCheckbox action="'toggleThanksMessage'"/>
                    </BuilderRow>
                    `,
                title: _t("Newsletter Block"),
                selector,
                exclude,
                applyTo: `${selector}:not(${exclude})`,
            }),
            this.getTranslationOptionBlock("togglePopupThanksMessage", {
                template: xml`
                    <BuilderRow label.translate="Display Thanks Message">
                        <BuilderCheckbox action="'toggleThanksMessage'"/>
                    </BuilderRow>
                    `,
                title: _t("Newsletter Popup"),
                selector: ".o_newsletter_popup",
                applyTo: ".o_newsletter_popup .s_newsletter_list",
            }),
        ],
        builder_actions: {
            ToggleThanksMessageAction,
        },
    };

    getTranslationOptionBlock(id, options) {
        return {
            id,
            snippetModel: {},
            element: this.document.documentElement,
            options: [options],
            isRemovable: false,
            isClonable: false,
            containerTopButtons: [],
        };
    }
}

registry
    .category("translation-plugins")
    .add(
        MailingListSubscribeTranslationOptionPlugin.id,
        MailingListSubscribeTranslationOptionPlugin
    );
