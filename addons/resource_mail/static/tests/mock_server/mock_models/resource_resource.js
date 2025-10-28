import { resourceModels } from "@resource/../tests/resource_test_helpers";
import { makeKwArgs } from "@web/../tests/web_test_helpers";
import { mailDataHelpers } from "@mail/../tests/mock_server/mail_mock_server";

export class ResourceResource extends resourceModels.ResourceResource {
    _get_store_avatar_card_fields() {
        return [
            "name",
            "resource_type",
            mailDataHelpers.Store.one(
                "user_id",
                this.env["res.users"]._get_store_avatar_card_fields()
            ),
        ];
    }
}
