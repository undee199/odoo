import { register_payment_method } from "@point_of_sale/app/services/pos_store";
import { handleRPCError, offlineErrorHandler } from "@point_of_sale/app/utils/error_handlers";
import { PaymentInterface } from "@point_of_sale/app/utils/payment/payment_interface";
import { serializeDateTime } from "@web/core/l10n/dates";
import { _t } from "@web/core/l10n/translation";
import { ConnectionLostError, RPCError } from "@web/core/network/rpc";

const POLLING_REQUEST_MS = 5 * 1000; // 5 seconds
const CANCEL_REQUEST_TIME_LIMIT_MS = 120000; // 2 minutes
const WAIT_BEFORE_RESULT_FETCH = 3 * 1000; // 3 seconds
const { DateTime } = luxon;

const DPO_ACTIONS = {
    START: "start-transaction",
    CANCEL: "cancel-transaction",
    STATUS: "get-status",
    RESULT: "get-result",
};

export class PaymentDPO extends PaymentInterface {
    setup() {
        super.setup(...arguments);
        this.pollingTimeout = null;
        this.inactivityTimeout = null;
        this.paymentStopped = true;
    }

    sendPaymentRequest(cid) {
        super.sendPaymentRequest(cid);
        return this._processPaymentRequest();
    }

    sendPaymentCancel(order, cid) {
        super.sendPaymentCancel(order, cid);
        return this._cancelPaymentRequest({
            sourceId: order.getSelectedPaymentline().transaction_id,
        });
    }

    async _processPaymentRequest() {
        const order = this.pos.getOrder();
        const paymentLine = order.getSelectedPaymentline();
        if (paymentLine.amount <= 0) {
            this._handleError(undefined, _t("Transaction amount must be greater than zero."));
            return false;
        }

        const orderId = order?.pos_reference?.replace(" ", "").replaceAll("-", "").toUpperCase();
        const referencePrefix = this.pos.config.name.replace(/\s/g, "").slice(0, 4);
        paymentLine.update({
            transaction_id: referencePrefix + orderId + crypto.randomUUID().replaceAll("-", ""),
        });

        const currency = paymentLine.pos_order_id.currency;
        const data = {
            currency: currency.iso_numeric.toString(),
            amount: Math.round(
                paymentLine.amount * Math.pow(10, currency.decimal_places)
            ).toString(),
            sourceId: paymentLine.transaction_id,
        };

        return await this._makePaymentRequestHandler(
            await this._callDpoMakeRequest(data, DPO_ACTIONS.START)
        );
    }

    async _makePaymentRequestHandler(response) {
        const line = this._pendingDPOPaymentLine();
        if (!response || response?.errorMessage || !line) {
            this._handleError(response, _t("Unable to initiate DPO payment. Please try again."));
            return false;
        }
        this.paymentStopped = false;
        line.setPaymentStatus("waitingCard");
        return await this._waitForPaymentToConfirm();
    }

    async _waitForPaymentToConfirm() {
        const paymentLine = this.pos.getOrder().getSelectedPaymentline();
        if (!paymentLine || paymentLine.payment_status === "retry") {
            return false;
        }

        const data = { sourceId: paymentLine.transaction_id };
        this._stopPendingPayment().then(() => (this.paymentStopped = true));

        const dpoFetchPaymentStatus = async (resolve, reject) => {
            clearTimeout(this.pollingTimeout);

            if (this.pos.router.state.current !== "PaymentScreen") {
                this._removePaymentHandler();
                return;
            }

            if (this.paymentStopped) {
                await this._cancelPaymentRequest(data);
                paymentLine.setPaymentStatus("retry");
                return resolve(false);
            }

            if (paymentLine.payment_status === "retry") {
                return resolve(false);
            }

            return this._paymentStatusRequestHandler(
                await this._callDpoMakeRequest(data, DPO_ACTIONS.STATUS),
                dpoFetchPaymentStatus,
                resolve,
                reject
            );
        };

        return new Promise(dpoFetchPaymentStatus);
    }

    async _paymentStatusRequestHandler(response, callBack, resolve, reject) {
        const line = this.pos.getOrder().getSelectedPaymentline();

        if (!response || response?.errorMessage) {
            this._handleError(
                response,
                _t("Failed to retrieve payment status from DPO."),
                response ? "retry" : "force_done"
            );
            return response ? resolve(false) : undefined;
        }

        if (response.offline) {
            this._handleError(response, _t("DPO terminal is currently offline."));
            return resolve(false);
        }

        if (response.declined) {
            this._handleError(response, _t("Payment was declined by DPO."));
            return resolve(false);
        }

        if (response.complete && !response.success) {
            this._handleError(response, _t("Payment was not successful."));
            return resolve(false);
        }

        if (response.complete) {
            line.setPaymentStatus("waitingResult");

            // Wait 3 seconds for DPO to finalize the payment result.
            await new Promise((resolve) => setTimeout(resolve, WAIT_BEFORE_RESULT_FETCH));

            const resp = await this._callDpoMakeRequest(
                { sourceId: response.sourceid },
                DPO_ACTIONS.RESULT
            );

            if (!resp?.success) {
                this._handleError(
                    resp,
                    _t("Failed to retrieve transaction result from DPO."),
                    resp ? "retry" : "force_done"
                );
                return resp ? resolve(false) : undefined;
            }

            const paymentMode = resp.dataMap?.MNO;
            const updatedData = {
                payment_method_issuer_bank: resp["Acquirer Name"],
                payment_method_authcode: resp["authCode"],
                cardholder_name: resp["CardHolderName"],
                card_no: resp["panMasked"]?.slice(-4),
                dpo_receipt_number: resp["ReceiptNo"],
                card_brand: resp["cardType"],
                payment_method_payment_mode: paymentMode ? `${paymentMode} Mobile Money` : "CARD",
                dpo_rrn: resp["rrn"],
                payment_date: this._getPaymentDate(
                    resp["TransactionDate"],
                    resp["TransactionTime"]
                ),
            };

            if (resp.dataMap) {
                updatedData.dpo_transaction_ref = resp.dataMap["Transaction Ref"];
                updatedData.dpo_mobile_money_phone = resp.dataMap["Phone Number"]?.slice(-4);
            }

            line.update(updatedData);
            this._removePaymentHandler();
            return resolve(response);
        }

        this.pollingTimeout = setTimeout(callBack, POLLING_REQUEST_MS, resolve, reject);
    }

    async _cancelPaymentRequest(data) {
        return await this._paymentCancelRequestHandler(
            await this._callDpoMakeRequest(data, DPO_ACTIONS.CANCEL)
        );
    }

    async _paymentCancelRequestHandler(response) {
        if (response?.responseCode) {
            this._showNotification(
                response.responseMessage || _t("Transaction cancelled successfully.")
            );
            return true;
        }

        this._handleError(
            response,
            _t("Failed to cancel the payment on DPO terminal."),
            this.paymentStopped ? "retry" : "waitingCard",
            this.paymentStopped
        );
        return this.paymentStopped;
    }

    async _callDpoMakeRequest(data, action) {
        try {
            return await this.pos.data.call("pos.payment.method", "send_dpo_request", [
                [this.payment_method_id.id],
                data,
                action,
            ]);
        } catch (error) {
            const line = this._pendingDPOPaymentLine();
            this.pos.paymentTerminalInProgress = false;
            if (line) {
                line.setPaymentStatus("force_done");
            }

            if (error instanceof ConnectionLostError) {
                offlineErrorHandler(this.env, error, error);
            } else if (error instanceof RPCError) {
                handleRPCError(error, this.env.services.dialog);
            } else {
                throw error;
            }
        }
    }

    _pendingDPOPaymentLine() {
        return this.pos.getPendingPaymentLine("dpo");
    }

    _getPaymentDate(dateString, timeString) {
        return serializeDateTime(
            DateTime.fromFormat(`${dateString} ${timeString}`, "dd/MM/yyyy HH:mm")
        );
    }

    _handleError(response, fallbackMessage, status = "retry", removeHandler = true) {
        const line = this._pendingDPOPaymentLine();
        if (line) {
            line.setPaymentStatus(status);
        }

        const message =
            response && typeof response.errorMessage === "string" && response.errorMessage.trim()
                ? response.errorMessage
                : fallbackMessage;

        if (removeHandler) {
            this._removePaymentHandler();
        }

        this._showNotification(message, "danger");
    }

    _showNotification(message, type = "success") {
        this.pos.notification.add(message, { type, sticky: false });
    }

    _stopPendingPayment() {
        return new Promise(
            (resolve) =>
                (this.inactivityTimeout = setTimeout(resolve, CANCEL_REQUEST_TIME_LIMIT_MS))
        );
    }

    _removePaymentHandler() {
        clearTimeout(this.pollingTimeout);
        clearTimeout(this.inactivityTimeout);
        this.paymentStopped = true;
    }
}

register_payment_method("dpo", PaymentDPO);
