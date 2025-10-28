import { Record } from "@mail/core/common/record";

export class HrEmployeeSkill extends Record {
    static _name = "hr.employee.skill";
    static id = "id";

    /** @type {number} */
    id;
    /** @type {string} */
    display_name;
    /** @type {string} */
    color;
}

HrEmployeeSkill.register();
