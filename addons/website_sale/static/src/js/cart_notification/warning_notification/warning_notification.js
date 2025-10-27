import { Component } from '@odoo/owl';

/**
 * @typedef {Object} WarningNotificationType
 * @property {String} warning_message
 */
export class WarningNotification extends Component {
    static template = 'website_sale.WarningNotification';
    /** @type { WarningNotificationType } */
    static props = {
        warning_message: String,
    }
}
