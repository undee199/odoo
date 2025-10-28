import { AvatarCardResourcePopover } from "@resource_mail/components/avatar_card_resource/avatar_card_resource_popover";

export class AvatarCardEmployeePopover extends AvatarCardResourcePopover {
    static defaultProps = {
        ...AvatarCardResourcePopover.defaultProps,
        model: "hr.employee",
    };

    get employeeId() {
        if (this.props.model === "hr.employee") {
            return this.store["hr.employee"].get(this.props.id);
        }
        return undefined;
    }

    get user() {
        return this.employeeId?.user_id;
    }

    get partner() {
        return this.employeeId?.user_id?.partner_id;
    }

    get name() {
        return this.employeeId?.name;
    }
}
