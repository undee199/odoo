import { AvatarCardPopover } from "@mail/discuss/web/avatar_card/avatar_card_popover";

export class AvatarCardResourcePopover extends AvatarCardPopover {
    static template = "resource_mail.AvatarCardResourcePopover";

    static props = {
        ...AvatarCardPopover.props,
        model: { type: String, optional: true },
    };

    static defaultProps = {
        ...AvatarCardPopover.defaultProps,
        model: "resource.resource",
    };

    get openChatModel() {
        if (this.props.model === "resource.resource") {
            return "res.users";
        }
        return super.openChatModel;
    }

    get resource() {
        if (this.props.model === "resource.resource") {
            return this.store["resource.resource"].get(this.props.id);
        }
        return undefined;
    }

    get user() {
        if (this.props.model === "resource.resource") {
            return this.resource?.user_id;
        }
        return undefined;
    }

    get name() {
        return this.resource?.name;
    }

    // get showViewProfileBtn() {
    //     return false;
    // }

    onSendClick() {
        this.openChat(this.resource.user_id.id);
        this.props.close();
    }
}
