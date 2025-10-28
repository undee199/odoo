import { patch } from "@web/core/utils/patch";
import { AvatarCardResourcePopover } from "@resource_mail/components/avatar_card_resource/avatar_card_resource_popover";

export const patchAvatarCardResourcePopover = {
    get hasFooter() {
        return this.employeeId?.employee_skill_ids?.length > 0 || super.hasFooter;
    },
    get skillTags() {
        return this.employeeId.employee_skill_ids.map(({ id, display_name, color }) => ({
            id,
            text: display_name,
            colorIndex: color,
        }));
    },
};

export const unpatchAvatarCardResourcePopover = patch(
    AvatarCardResourcePopover.prototype,
    patchAvatarCardResourcePopover
);
