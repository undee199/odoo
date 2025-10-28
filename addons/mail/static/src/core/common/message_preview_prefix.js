import { Component } from "@odoo/owl";

/**
 * @typedef {Object} Props
 * @property {import("models").Message} message
 * @property {import("models").ResPartner|import("models").MailGuest} [persona]
 * @extends {Component<Props, Env>}
 */
export class MessagePreviewPrefix extends Component {
    static props = ["message", "persona?"];
    static template = "mail.message_preview_prefix";
}
