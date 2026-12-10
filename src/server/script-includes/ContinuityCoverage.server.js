/* Phase 10 §4.5 + Decision Update U-1 (overrides D-3 / D-4):
 * D-3' item  = EWT of the absent employee whose Resource Plan window overlaps the absence period AND planned_hours > 0.
 *       required hours = that EWT's planned_hours.
 * D-4' item days = absent employee's workdays inside (absence period ∩ plan window).
 *       placement: each replacement row fills the item days from the EARLIEST day, up to its free hours that day.
 *       valid = 1–2 rows, each hours > 0, Σ = required, every row fully placeable (error names replacement + first day). */
var ContinuityCoverage = Class.create();
ContinuityCoverage.prototype = {
    P: 'x_2326042_contin_',
    EPS: 0.001,

    initialize: function () {
        this.D = new ContinuityDates();
        this.C = new ContinuityCapacity();
        this.S = new ContinuityStatus(this.C);
        this.ST = new ContinuityStore();
        this._skillNames = null;
    },

    /* ---------- items ---------- */

    _task: function (taskId) {
        var t = new GlideRecord(this.P + 'project_task');
        if (!t.get(taskId)) return null;
        return { sys_id: taskId, number: t.getValue('number'), short_description: t.getValue('short_description') || '', group: t.getValue('assignment_group') || '', state_label: t.state.getDisplayValue(), planned_start: t.getValue('planned_start') || '', planned_end: t.getValue('planned_end') || '' };
    },

    /* EWTs of a user with planned_hours > 0, with plan window */
    _ewts: function (userId) {
        var a = [], g = new GlideRecord(this.P + 'employee_work_time');
        g.addQuery('employee', userId);
        g.addQuery('planned_hours', '>', 0);
        g.query();
        while (g.next()) {
            a.push({ ewt: g.getUniqueValue(), task: g.resource_plan.project_task + '', start: g.resource_plan.start_date + '', end: g.resource_plan.end_date + '', planned: parseFloat(g.getValue('planned_hours') || '0') });
        }
        return a;
    },

    /* D-4' item days for a period [from,to] */
    itemDays: function (absentUserId, ewtCtx, from, to) {
        var a = from > ewtCtx.start ? from : ewtCtx.start;
        var b = to < ewtCtx.end ? to : ewtCtx.end;
        var r = [], days = this.D.range(a, b);
        for (var i = 0; i < days.length; i++) if (this.C.isWorkday(absentUserId, days[i])) r.push(days[i]);
        return r;
    },

    _mk: function (itemId, mode, ritm, absent, e, days, task) {
        return {
            item_id: itemId, mode: mode, ritm: ritm, absent_user: absent, task_sys_id: e.task, ewt: e.ewt,
            task: { sys_id: task.sys_id, number: task.number, short_description: task.short_description },
            group: task.group, required_hours: e.planned, days: days,
            llm_summary: '', required_skills: [], done: [], todo: []
        };
    },

    _enrich: function (item, scanItem) {
        if (!scanItem) return item;
        item.llm_summary = scanItem.llm_summary || '';
        item.required_skills = scanItem.required_skills || [];
        item.done = scanItem.done || [];
        item.todo = scanItem.todo || [];
        if (scanItem.required_hours !== undefined) item.required_hours = parseFloat(scanItem.required_hours);
        if (scanItem.days && scanItem.days.length) item.days = scanItem.days;
        return item;
    },

    /* Derived RITM items (D-3' / D-4') — used when no scan_items row exists */
    derivedRitmItems: function (info) {
        var out = [];
        if (!info.absent_user || !info.start || !info.end) return out;
        var ew = this._ewts(info.absent_user);
        for (var i = 0; i < ew.length; i++) {
            var e = ew[i];
            if (!(e.start <= info.end && e.end >= info.start)) continue;
            var days = this.itemDays(info.absent_user, e, info.start, info.end);
            if (!days.length) continue;
            var task = this._task(e.task);
            if (!task) continue;
            out.push(this._mk(info.sys_id + ':' + e.task, 'ritm', info.sys_id, info.absent_user, e, days, task));
        }
        return out;
    },

    /* Items of a RITM: the latest scan_items snapshot wins (stable after execution); else derived */
    ritmItems: function (ritmId, info) {
        var scan = this.ST.items(ritmId);
        if (scan && scan.length) {
            var out = [];
            for (var i = 0; i < scan.length; i++) {
                var s = scan[i], task = this._task(s.task_sys_id);
                if (!task) continue;
                var e = { task: s.task_sys_id, ewt: s.ewt || '', planned: parseFloat(s.required_hours || '0') }, live = null;
                /* U-1 D-3' is live: an item exists only while the absent employee's EWT on the task has planned_hours > 0,
                 * and its required hours = that EWT's current planned_hours. The Agent 1 snapshot is not re-trusted after the
                 * data changed (e.g. the same task was covered by Manual Continuty or another decision). Items already
                 * executed by THIS request keep their snapshot values (their absent hours were moved by this request). */
                if (!this.isExecuted(s.item_id)) {
                    live = this._absentPlanned(e.ewt, info ? info.absent_user : (s.absent_user || ''), s.task_sys_id);
                    if (live !== null) {
                        if (live <= 0) continue;
                        e.planned = live;
                    }
                }
                var it = this._enrich(this._mk(s.item_id, 'ritm', ritmId, info ? info.absent_user : (s.absent_user || ''), e, s.days || [], task), s);
                // R4-13: _enrich copies the snapshot's required_hours; for a live item the CURRENT planned hours win (U-1),
                // e.g. after a partial failure the remaining hours — not the original total — need a new decision.
                if (live !== null) it.required_hours = live;
                out.push(it);
            }
            return out;
        }
        return info ? this.derivedRitmItems(info) : [];
    },

    /* current planned_hours of the absent employee's EWT on a task (null = EWT not found) */
    _absentPlanned: function (ewtId, userId, taskId) {
        var g = new GlideRecord(this.P + 'employee_work_time');
        if (ewtId && g.get(ewtId)) return parseFloat(g.getValue('planned_hours') || '0');
        g = new GlideRecord(this.P + 'employee_work_time');
        g.addQuery('employee', userId);
        g.addQuery('resource_plan.project_task', taskId);
        g.setLimit(1);
        g.query();
        return g.next() ? parseFloat(g.getValue('planned_hours') || '0') : null;
    },

    /* Manual Continuty items (C-16): period = continuityAbsent days from today on (D-1) */
    manualItems: function (userId) {
        var out = [], absentDays = this.S.continuityDaysFrom(userId, this.D.today());
        if (!absentDays.length) return out;
        var set = {};
        for (var k = 0; k < absentDays.length; k++) set[absentDays[k]] = true;
        var scanRows = this.ST.rows({ run_prefix: 'manual:' + userId + ':', action_type: 'scan_items', outcome: 'success' });
        var ew = this._ewts(userId);
        for (var i = 0; i < ew.length; i++) {
            var e = ew[i], days = [];
            var span = this.D.range(e.start, e.end);
            for (var j = 0; j < span.length; j++) if (set[span[j]] && this.C.isWorkday(userId, span[j])) days.push(span[j]);
            if (!days.length) continue;
            var task = this._task(e.task);
            if (!task) continue;
            var itemId = 'manual:' + userId + ':' + e.task;
            var it = this._mk(itemId, 'manual', '', userId, e, days, task);
            for (var r = 0; r < scanRows.length; r++) {
                var items = scanRows[r].after && scanRows[r].after.items ? scanRows[r].after.items : [];
                var hit = null;
                for (var q = 0; q < items.length; q++) if (items[q].item_id == itemId) hit = items[q];
                if (hit) { it.llm_summary = hit.llm_summary || ''; it.required_skills = hit.required_skills || []; it.done = hit.done || []; it.todo = hit.todo || []; break; }
            }
            out.push(it);
        }
        return out;
    },

    /* RITM context: info, approvals, items, uiPhase */
    ritmContext: function (ritmId) {
        var r = this.S.ritmRecord(ritmId);
        if (!r) return null;
        var info = this.S.ritmInfo(r);
        var approvals = this.S.approvals(ritmId);
        var items = this.ritmItems(ritmId, info);
        return { record: r, info: info, approvals: approvals, items: items, phase: this.S.uiPhase(info, approvals, items.length) };
    },

    getItem: function (itemId) {
        var p = this.ST.parseItem(itemId);
        if (!p) return null;
        var list = p.mode == 'ritm' ? (this.ritmContext(p.ritm) || { items: [] }).items : this.manualItems(p.user);
        for (var i = 0; i < list.length; i++) if (list[i].item_id == itemId) return list[i];
        return null;
    },

    /* Executed = the item's latest decision finished: its exec_item success row (key item:<decision>) exists.
     * A decision that failed part-way (§4.4: earlier rows kept, failing row restored) is NOT executed — the remaining
     * planned hours stay an item (U-1, live) and need a new decision. */
    isExecuted: function (itemId) {
        var dec = this.ST.decision(itemId);
        if (!dec) return false;
        var row = this.ST.byKey('item:' + dec.sys_id);
        return !!row && row.outcome == 'success';
    },

    /* R4-10 — the REAL state of the item's latest decision, read from the Action Log:
     * pending (no decision) · decided (saved, not attempted yet) · executing (claimed, no result row yet)
     * · executed · failed / blocked (an exec_item row after the decision; reason = its error). */
    execState: function (itemId) {
        var dec = this.ST.decision(itemId);
        if (!dec) return { value: 'pending', reason: '' };
        if (this.isExecuted(itemId)) return { value: 'executed', reason: '' };
        var ex = this.ST._forItem(itemId, 'exec_item');
        for (var i = 0; i < ex.length; i++) {
            if (ex[i].created < dec.created || ex[i].outcome == 'success') continue;
            return { value: ex[i].outcome == 'blocked' ? 'blocked' : 'failed', reason: String(ex[i].error || '').split(' | ')[0] };
        }
        if (this.ST.byKey('claim:' + dec.sys_id)) return { value: 'executing', reason: '' };
        return { value: 'decided', reason: '' };
    },

    STATUS_LABEL: { pending: 'ממתין להחלטה', decided: 'ממתין לביצוע', executing: 'בביצוע', executed: 'בוצע', failed: 'הביצוע נכשל', blocked: 'הביצוע נחסם' },

    itemStatus: function (item) {
        var s = this.execState(item.item_id);
        // HF-10: a manual item is live — still listed after its latest decision was executed means hours were added since
        if (s.value == 'executed' && item.mode == 'manual') return { value: 'pending', label: this.STATUS_LABEL.pending, reason: 'נותרו שעות לאחר ההחלפה הקודמת' };
        return { value: s.value, label: this.STATUS_LABEL[s.value], reason: s.reason };
    },

    /* ---------- candidates ---------- */

    /* D-2: active members of the task's assignment group with an available profile, excluding the absent user */
    pool: function (item) {
        var m = this.C.members(item.group), r = [];
        for (var i = 0; i < m.length; i++) {
            var p = this.C.profile(m[i]);
            if (m[i] != item.absent_user && p && p.available) r.push(m[i]);
        }
        return r;
    },

    /* Active users with an available profile in the absent user's department, excluding the absent user and the pool */
    manualOptions: function (item, pool) {
        var ap = this.C.profile(item.absent_user), r = [];
        if (!ap || !ap.department) return r;
        var g = new GlideRecord(this.P + 'employee_profile');
        g.addQuery('department', ap.department);
        g.addQuery('available', true);
        g.addQuery('employee.active', true);
        g.query();
        while (g.next()) {
            var u = g.getValue('employee');
            if (u != item.absent_user && pool.indexOf(u) < 0 && r.indexOf(u) < 0) r.push(u);
        }
        return r;
    },

    skillNames: function (csv) {
        if (!this._skillNames) {
            this._skillNames = {};
            var s = new GlideRecord(this.P + 'skill');
            s.query();
            while (s.next()) this._skillNames[s.getUniqueValue()] = s.getValue('name');
        }
        var out = [], ids = String(csv || '').split(',');
        for (var i = 0; i < ids.length; i++) if (this._skillNames[ids[i]]) out.push(this._skillNames[ids[i]]);
        return out;
    },

    candidateView: function (userId, days, requiredSkills) {
        var p = this.C.profile(userId), have = p ? this.skillNames(p.skills) : [];
        var lower = {};
        for (var i = 0; i < have.length; i++) lower[have[i].toLowerCase()] = true;
        var matched = [], missing = [], byDay = [], total = 0;
        for (var j = 0; j < (requiredSkills || []).length; j++) {
            if (lower[String(requiredSkills[j]).toLowerCase()]) matched.push(requiredSkills[j]); else missing.push(requiredSkills[j]);
        }
        for (var k = 0; k < days.length; k++) {
            var f = this.C.free(userId, days[k]);
            byDay.push({ date: days[k], free: f });
            total += f;
        }
        return { user: { sys_id: userId, name: p ? p.name : '' }, team: p ? p.teamName : '', skills: have, available_hours: total, available_hours_by_day: byDay, matched_skills: matched, missing_skills: missing };
    },

    /* ---------- R4-03 recommendation rules (one implementation for Agent 2 and C-10) ----------
     * list rows need: available_hours, matched_skills, missing_skills.
     *  - no free hours in the item days            → not recommended
     *  - the task needs skills and none match       → not recommended
     *  - full skill match first, then who covers all hours, then fewer missing skills, then more free hours
     *  - partial skill matches are recommended only when full matches cannot cover the required hours (two at most)
     * Not recommended ≠ not allowed: they stay available for manual selection (server validation decides). */
    rankCandidates: function (list, requiredHours, requiredSkills) {
        var req = parseFloat(requiredHours) || 0, needSkills = (requiredSkills || []).length > 0, full = [], partial = [], rest = [], i;
        for (i = 0; i < list.length; i++) {
            var c = list[i];
            if (!(c.available_hours > this.EPS)) { c.not_recommended = 'no_capacity'; rest.push(c); continue; }
            if (needSkills && !c.matched_skills.length) { c.not_recommended = 'no_skills'; rest.push(c); continue; }
            (needSkills && c.missing_skills.length ? partial : full).push(c);
        }
        var byFit = function (a, b) {
            var fa = a.available_hours + 0.001 >= req ? 1 : 0, fb = b.available_hours + 0.001 >= req ? 1 : 0;
            if (fa != fb) return fb - fa;
            if (a.missing_skills.length != b.missing_skills.length) return a.missing_skills.length - b.missing_skills.length;
            return b.available_hours - a.available_hours;
        };
        full.sort(byFit);
        partial.sort(byFit);
        var fullCover = (full[0] ? Math.min(full[0].available_hours, req) : 0) + (full[1] ? full[1].available_hours : 0);
        var enoughFull = fullCover + this.EPS >= req;
        for (i = 0; enoughFull && i < partial.length; i++) { partial[i].not_recommended = 'full_match_available'; rest.push(partial[i]); }
        return { recommended: enoughFull ? full : full.concat(partial), others: rest };
    },

    _count: function (n) { return n == 1 ? 'כישור נדרש אחד' : n == 2 ? 'שני כישורים נדרשים' : n + ' כישורים נדרשים'; },
    _num: function (h) { return String(Math.round(parseFloat(h || 0) * 100) / 100); },

    /* R4-16 — short, natural explanation built only from the candidate's live data */
    explain: function (c, requiredHours, requiredSkills) {
        var req = parseFloat(requiredHours) || 0, needSkills = (requiredSkills || []).length > 0;
        var allHours = c.available_hours + this.EPS >= req, miss = (c.missing_skills || []).length, out = [];
        if (!(c.available_hours > this.EPS)) return 'אין שעות פנויות בתקופת ההחלפה.';
        if (needSkills && !(c.matched_skills || []).length) return 'אין לו אף אחד מהכישורים הנדרשים למשימה.';
        if (needSkills && !miss) out.push(allHours ? 'מתאים לכל דרישות המשימה וזמין לביצוע כל השעות הנדרשות.' : 'מתאים לכל דרישות המשימה.');
        else if (needSkills) out.push((allHours ? 'זמין לביצוע המשימה' : 'מתאים חלקית למשימה') + ', אך ' + (miss == 1 ? 'חסר לו ' : 'חסרים לו ') + this._count(miss) + '.');
        else if (allHours) out.push('זמין לביצוע כל השעות הנדרשות.');
        if (!allHours) out.push('זמין ל-' + this._num(c.available_hours) + ' מתוך ' + this._num(req) + ' השעות הנדרשות. ניתן לשלב מחליף נוסף.');
        return out.join(' ');
    },

    /* R4-01 — coverage options from the CURRENT recommendation (same shape and order as Agent 2's): up to 3 single-person
     * full covers; if none, up to 2 two-person splits. Every option passes validate() on the current data.
     * rec: [{ id, name, team, inTeam }] in recommendation order. */
    buildOptions: function (item, rec, head) {
        var req = parseFloat(item.required_hours) || 0, opts = [], i, j;
        for (i = 0; i < rec.length && opts.length < 3; i++) {
            var r1 = [{ user_sys_id: rec[i].id, hours: req }];
            if (this.validate(item, r1, head).valid) opts.push({ rows: r1, explanation: 'כיסוי מלא: ' + rec[i].name + (rec[i].inTeam ? '' : ' (צוות ' + (rec[i].team || 'אחר') + ')') + '.' });
        }
        if (opts.length) return opts;
        for (i = 0; i < rec.length && opts.length < 2; i++) {
            var h1 = Math.min(this._freeTotal(rec[i].id, item.days), req);
            if (h1 <= this.EPS) continue;
            for (j = 0; j < rec.length; j++) {
                var h2 = Math.round((req - h1) * 100) / 100;
                if (i == j || h2 <= this.EPS) continue;
                var r2 = [{ user_sys_id: rec[i].id, hours: h1 }, { user_sys_id: rec[j].id, hours: h2 }];
                if (this.validate(item, r2, head).valid) { opts.push({ rows: r2, explanation: 'חלוקה: ' + rec[i].name + ' ' + h1 + ' שעות ו' + rec[j].name + ' ' + h2 + ' שעות.' }); break; }
            }
        }
        return opts;
    },

    _freeTotal: function (userId, days) {
        var t = 0;
        for (var k = 0; k < days.length; k++) t += this.C.free(userId, days[k]);
        return Math.round(t * 100) / 100;
    },

    /* ---------- placement (D-4') ---------- */

    place: function (userId, hours, days) {
        var rem = hours, parts = [], failDay = null, p = this.C.profile(userId);
        for (var i = 0; i < days.length && rem > this.EPS; i++) {
            var f = this.C.free(userId, days[i]);
            var take = Math.min(rem, f);
            if (take > this.EPS) parts.push({ date: days[i], hours: Math.round(take * 100) / 100 });
            if (failDay === null && take < rem - this.EPS && (!p || f < p.max)) failDay = days[i];
            rem -= take;
        }
        var ok = rem <= this.EPS;
        if (ok) failDay = null; else if (failDay === null) failDay = days.length ? days[days.length - 1] : '';
        return { user_sys_id: userId, parts: parts, ok: ok, failDay: failDay };
    },

    split: function (allocation, days) {
        var map = {}, ok = true, failures = [];
        for (var i = 0; i < allocation.length; i++) {
            var pl = this.place(allocation[i].user_sys_id, allocation[i].hours, days);
            if (!pl.ok) { ok = false; failures.push({ user_sys_id: pl.user_sys_id, date: pl.failDay }); }
            for (var j = 0; j < pl.parts.length; j++) {
                var d = pl.parts[j].date;
                (map[d] = map[d] || []).push({ user_sys_id: pl.user_sys_id, hours: pl.parts[j].hours });
            }
        }
        var out = [];
        for (var k = 0; k < days.length; k++) if (map[days[k]]) out.push({ date: days[k], parts: map[days[k]] });
        return { days: out, ok: ok, failures: failures };
    },

    /* ---------- validation (Phase 10 §5) ---------- */

    normalize: function (allocation) {
        var out = [];
        for (var i = 0; i < (allocation || []).length; i++) {
            var a = allocation[i] || {};
            out.push({ user_sys_id: String(a.user_sys_id || ''), hours: parseFloat(a.hours) });
        }
        return out;
    },

    canDecide: function (item, callerId) {
        var head = this.S.deptHeadOf(item.absent_user);
        return !!head && head == callerId;
    },

    validate: function (item, allocation, callerId) {
        var rows = this.normalize(allocation), errors = [], i;
        var add = function (m) { if (errors.indexOf(m) < 0) errors.push(m); };
        var seen = {}, dup = false;
        for (i = 0; i < rows.length; i++) { if (seen[rows[i].user_sys_id]) dup = true; seen[rows[i].user_sys_id] = true; }
        if (rows.length < 1 || rows.length > 2 || dup) add('ניתן לבחור עד 2 מחליפים, ללא כפילויות');
        var covered = 0;
        for (i = 0; i < rows.length; i++) {
            if (!(rows[i].hours > 0) || isNaN(rows[i].hours)) add('יש להזין מספר שעות חיובי');
            else covered += rows[i].hours;
        }
        var pool = this.pool(item), opts = this.manualOptions(item, pool);
        for (i = 0; i < rows.length; i++) {
            if (rows[i].user_sys_id == item.absent_user) add('לא ניתן לבחור את העובד הנעדר');
            else if (pool.indexOf(rows[i].user_sys_id) < 0 && opts.indexOf(rows[i].user_sys_id) < 0) add('העובד אינו זמין לבחירה');
        }
        var required = item.required_hours;
        if (Math.abs(covered - required) > this.EPS) add('סך השעות חייב להיות שווה לדרישה');
        var sp = { days: [], ok: false, failures: [] };
        if (errors.length === 0 || (rows.length >= 1 && rows.length <= 2)) {
            var placeable = [];
            for (i = 0; i < rows.length; i++) if (rows[i].hours > 0 && rows[i].user_sys_id != item.absent_user) placeable.push(rows[i]);
            sp = this.split(placeable, item.days);
            for (i = 0; i < sp.failures.length; i++) {
                var p = this.C.profile(sp.failures[i].user_sys_id);
                add('אין מספיק שעות פנויות ב-' + this.D.dmy(sp.failures[i].date) + ' עבור ' + (p ? p.name : sp.failures[i].user_sys_id));
            }
        }
        if (!this.canDecide(item, callerId)) add('אין הרשאה לאשר הקצאה זו');
        if (item.mode == 'ritm') {
            var ctx = this.ritmContext(item.ritm);
            if (!ctx || ctx.phase != 'replacement_review' || this.isExecuted(item.item_id)) add('הפריט אינו פתוח להחלטה');
        }
        covered = Math.round(covered * 100) / 100;
        return { valid: errors.length === 0, covered: covered, required: required, remaining: Math.round((required - covered) * 100) / 100, errors: errors, days: sp.days };
    },

    signature: function (itemId, allocation) {
        var rows = this.normalize(allocation).slice(0);
        rows.sort(function (a, b) { return a.user_sys_id < b.user_sys_id ? -1 : a.user_sys_id > b.user_sys_id ? 1 : 0; });
        var parts = [itemId];
        for (var i = 0; i < rows.length; i++) parts.push(rows[i].user_sys_id + ':' + rows[i].hours);
        return parts.join('|');
    },

    type: 'ContinuityCoverage'
};
