import { fields, Record } from "@mail/core/common/record";

const NO_MEMBERS_DEFAULT_OPEN_LS = "mail.user_setting.no_members_default_open";
export const DISCUSS_SIDEBAR_COMPACT_LS = "mail.user_setting.discuss_sidebar_compact";
export const LAST_DISCUSS_ACTIVE_ID_LS = "mail.user_setting.discuss_last_active_id";

export class DiscussApp extends Record {
    INSPECTOR_WIDTH = 300;
    COMPACT_SIDEBAR_WIDTH = 60;
    /** @type {'notification'|'channel'|'chat'|'livechat'|'inbox'} */
    activeTab = "notification";
    searchTerm = "";
    isActive = false;
    isMemberPanelOpenByDefault = fields.Attr(true, {
        localStorageKey: NO_MEMBERS_DEFAULT_OPEN_LS,
        localStorageGet: (ls) => ls.get() !== "true",
        localStorageSet: (val, ls) => (val ? ls.remove() : ls.set("true")),
    });
    isSidebarCompact = fields.Attr(false, {
        localStorageKey: DISCUSS_SIDEBAR_COMPACT_LS,
        localStorageGet: (ls) => ls.get() === "true",
        localStorageSet: (val, ls) => (val ? ls.set(val.toString()) : ls.remove()),
    });
    lastActiveId = fields.Attr(undefined, {
        localStorageKey: LAST_DISCUSS_ACTIVE_ID_LS,
        localStorageGet: (ls) => ls.get() ?? undefined,
        localStorageSet: (val, ls) => (val ? ls.set(val) : ls.remove()),
    });
    thread = fields.One("mail.thread", {
        /** @this {import("models").DiscussApp} */
        onUpdate() {
            this.lastActiveId = this.store["mail.thread"].localIdToActiveId(this.thread?.localId);
        },
    });
    hasRestoredThread = false;
}

DiscussApp.register();
