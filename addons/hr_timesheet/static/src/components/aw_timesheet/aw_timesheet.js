/** @odoo-module **/

import { Component, onWillStart, useState } from "@odoo/owl";
import { registry } from "@web/core/registry";
import { useService } from "@web/core/utils/hooks";
import { _t } from "@web/core/l10n/translation";
import { serializeDateTime, formatDateTime } from "@web/core/l10n/dates";


export class ActivityWatchTimesheet extends Component {
    setup() {
        this.orm = useService("orm");
        this.notification = useService("notification");
        this.state = useState({
            loading: true,
            grouped: {},
            selected: null,
        });

        onWillStart(async () => {
            await this.loadData();
            this.state.loading = false;
        });
    }

    async loadAwEvents(start, end) {
        // not for nesting, start => activitywatch/aw-server$ ./aw-server --cors-origins http://localhost:8069
        const baseUrl = "http://localhost:5600";
        try {
            // get all available buckets
            const buckets = await fetch(`${baseUrl}/api/0/buckets/`).then((response) => response.json());

            // we will focus on:
            // - vsCode watcher
            // - window watcher (browser + computer) giving the app and the tab title
            // - browser extension watcher (giving the url which is not returned by the previous watcher)
            const ids = Object.values(buckets)
                .filter(bucket => ["aw-watcher-vscode", "aw-watcher-window", "aw-client-web"].includes(bucket.client))
                .map(bucket => bucket.id);

            const requests = [];
            for (const id of ids) {
                requests.push(fetch(`${baseUrl}/api/0/buckets/${id}/events?start=${start}&end=${end}`));
            }

            const responses = await Promise.all(requests);
            const failed = [];
            const json = [];

            for (let index = 0 ; index < requests.length ; index++) {
                if (responses[index].ok) {
                    json.push(responses[index].json());
                } else {
                    failed.push(ids[index]);
                }
            }

            if (json.length === 0) {
                this.notification.add(_t("All watchers failed to return data, please try again or check they're running well on Activity watch via %(url)s", {
                    url: baseUrl,
                }), {
                    type: "danger",
                });
                return false;
            }

            if (failed.length > 0) {
                this.notification.add(_t("Some watchers failed to return data (%(watchers)s), please try again or check they're running well on Activity watch via %(url)s", {
                    watchers: failed.join(", "),
                    url: baseUrl,
                }), {
                    type: "warning",
                });
            }
            const events = await Promise.all(json);
            return events;
        } catch(errors) {
            errors.forEach((error) => console.error(error));
            this.notification.add(_t("Something went wrong getting data from Activity Watch, make sure to start the server with the right cors origins E.G ./aw-server --cors-origins http://localhost:8069"), { type: "danger" });
            return [];
        }
    }

    async loadData() {
        const end = new Date();
        let start = end;
        start.setHours(0, 0, 0, 0);

        const events = await this.loadAwEvents(start.toISOString(), end.toISOString());
        if (!events) {
            return;
        }

        // we get planning slot and calendar events from odoo
        // (intervals where the user should be doing a slot for a project or on a calendar event for a customer ..)
        // then we get watchers with priority:
        // 1- vsCodeWatcher (or any other IDE extension, VSCODE for the POC as an example)
        // both browser and vsCodeWatcher get the info of the vsCode => info duplicated, so i decided to get it from the ide watcher as
        // it's better (only returining active moment on vsCode, not only opeining it even if no using)
        // 2- browser watcher for some key events
        // 2- a- odoo project app (which project / task from url))
        // 2- b- google meet (as an example, more generic most used meet tools
        // 3- reading and composing emails
        // 4- chatting on discord
        // 5- other events like google slides, ..

        // algo:
        // we're assuming that events for each watcher can't overlap and sorted (i can't use vsCode 2 times at the same moment)
        // => all events coming from EACH Activity Watch are sorted and don't overlap
        // planning slot (can technically overlap, but it doesn't make sens to work on 2 slots at the same time for our base case, businees analyst / ps tech)
        // BUT we still keep the info and we can treat it later by merging ranges
        // calendar events ranges can't overlap (i can't be in 2 places at the same time)

        // this way, we can construct our ranges
        // 1- ranges = []
        // 2- fill ranges with first (in terme of priority) non empty range (planning or events probably)
        // 3- we're assuming that they're sorted non overlapping
        // --------  --------   ---------- ---------
        // 4- iterate ranges list one by one, and append the intersection with gaps from ranges

        // ranges                           =  gap before |-------| gap 1 |-----------| gap 2 |-------------| gap after
        // list                             =      -------------------   -------            --------------------------
        // intersection to append to ranges =      -------        ----   -                  ---              ---------

        // once the final ranges is ready
        // if the range contains project AND/OR task info, everything coming after belongs to that context

        const ranges = await this.orm.call("account.analytic.line", "get_events", [[]]);

        // now we start getting events from watchers with the right order and merge
        // to do tomorrow

    }

    classify(events) {
        const out = { vscode: [], gmail: [], odoo: [], discord: [] };
        for (const e of events) {
            const d = e.data;
            if (d.language && d.project) {
                out.vscode.push({
                    start: e.timestamp,
                    end: new Date(new Date(e.timestamp).getTime() + e.duration * 1000).toISOString(),
                    project_id: d.project,
                    task_id: false,
                });
            } else if (d.url?.includes("odoo.com/odoo/project")) {
                out.odoo.push({
                    start: e.timestamp,
                    end: new Date(new Date(e.timestamp).getTime() + e.duration * 1000).toISOString(),
                    project_id: this.extractProject(d.url),
                    task_id: this.extractTask(d.url),
                });
            } else if (d.url?.includes("mail.google.com")) {
                out.gmail.push({
                    start: e.timestamp,
                    end: new Date(new Date(e.timestamp).getTime() + e.duration * 1000).toISOString(),
                    project_id: "Email",
                    task_id: false,
                });
            } else if (d.app === "discord") {
                const partner = d.title?.split("-")[0]?.trim() || "Discord";
                out.discord.push({
                    start: e.timestamp,
                    end: new Date(new Date(e.timestamp).getTime() + e.duration * 1000).toISOString(),
                    project_id: "Chat",
                    task_id: partner,
                });
            }
        }
        return out;
    }

    extractProject(url) {
        return 4;
        //const match = url.match(/project\\/(\\d+)/);
        //return match ? parseInt(match[1]) : false;
    }

    extractTask(url) {
        return 4;
        //const match = url.match(/task_id\\/(\\d+)/);
        //return match ? parseInt(match[1]) : false;
    }

    merge(intervalsToInclude) {
        if (!intervalsToInclude || intervalsToInclude.length === 0)
            return;

        if (!ranges || ranges.length === 0) {
            ranges = intervalsToInclude;
            return;
        }

        const size = ranges.length;
        const gaps = [];

        if (intervalsToInclude[0].start < ranges[0].start) {
            gaps.push({ start: intervalsToInclude[0].start, end: ranges[0].start });
        }

        for (let i = 0; i < size - 1; i++) {
            if (ranges[i].stop < ranges[i + 1].start) {
                gaps.push({ start: ranges[i].stop, end: ranges[i + 1].start });
            }
        }

        if (intervalsToInclude[intervalsToInclude.length - 1].stop > ranges[ranges.length - 1].stop) {
            gaps.push({
                start: ranges[ranges.length - 1].stop,
                end: intervalsToInclude[intervalsToInclude.length - 1].stop
            });
        }

        let j = 0;
        const res = [...ranges];

        for (const gap of gaps) {
            // skip non-overlapping intervals
            while (j < intervalsToInclude.length && intervalsToInclude[j].stop <= gap.start) {
                j++;
            }

            if (j === intervalsToInclude.length)
                break;

            // no intersection
            if (intervalsToInclude[j].start >= gap.end)
                continue;

            res.push({
                start: Math.max(gap.start, intervalsToInclude[j].start),
                stop: Math.min(gap.end, intervalsToInclude[j].stop)
            });
        }

        ranges = res.sort((a, b) => a.start - b.start);
    }

    onTake(key) {
        const evs = this.state.grouped[key];
        const duration = evs.reduce((s, e) => s + (new Date(e.end) - new Date(e.start)), 0);
        this.state.selected = {
            key,
            project_id: evs[0].project_id,
            task_id: evs[0].task_id,
            hours: (duration / 3600000).toFixed(2),
        };
    }

    async createTimesheet(ev) {
        ev.preventDefault();
        const form = ev.target;
        const vals = {
            name: form.description.value,
            project_id: parseInt(form.project_id.value),
            task_id: parseInt(form.task_id.value) || false,
            unit_amount: parseFloat(form.unit_amount.value),
        };
        await this.orm.call("account.analytic.line", "create", [vals]);
        this.notification.add("Timesheet entry created!", { type: "success" });
        this.state.selected = null;
    }

    onDelete(key) {
        delete this.state.grouped[key];
    }
}

ActivityWatchTimesheet.template = "hr_timesheet.ActivityWatchTimesheet";

registry.category("actions").add("hr_timesheet_activitywatch_action", ActivityWatchTimesheet);
