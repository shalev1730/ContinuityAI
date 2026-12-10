/* Phase 10 §7 — Data Contract C-01 … C-16 (REST layer). Every resource applies visibility through
 * ContinuityAccess and never trusts IDs or roles sent by the client. Errors: 403 / 404 / 409 / 422 with { error: { message } }.
 * Phase 11 wires manual execution into C-12; Phase 12/14 add agent-simulation content. */
var ContinuityContract = Class.create();
ContinuityContract.prototype = {
    P: 'x_2326042_contin_',
    ROLE: 'x_2326042_contin.user',

    initialize: function () {
        this.me = gs.getUserID();
        this.A = new ContinuityAccess();
        this.CV = new ContinuityCoverage();
        this.D = this.CV.D;
        this.C = this.CV.C;
        this.S = this.CV.S;
        this.ST = this.CV.ST;
    },

    /* ---------- dispatcher ---------- */
    run: function (id, request, response) {
        var res;
        try {
            if (!gs.hasRole(this.ROLE)) res = this._err(403, 'אין הרשאה לצפות בנתונים אלה');
            else res = this[id](request);
        } catch (e) {
            gs.error('Continuity Contract ' + id + ' failed: ' + e + (e && e.stack ? '\n' + e.stack : ''));
            res = this._err(500, 'שגיאת שרת');
        }
        // Phase 05 §5 / Phase 10 §7: the body is exactly { "result": … } or { "error": { "message" } }.
        // setBody() would wrap it in a second "result", so the JSON is written directly.
        response.setStatus(res.status || 200);
        response.setContentType('application/json');
        response.getStreamWriter().writeString(JSON.stringify(res.status && res.status >= 400 ? res.body : { result: res.body }));
    },

    _ok: function (body) { return { status: 200, body: body }; },
    _err: function (status, message) { return { status: status, body: { error: { message: message } } }; },
    _body: function (request) {
        try { var d = request.body ? request.body.data : null; return d || {}; } catch (e) { return {}; }
    },
    _q: function (request, name) {
        var v = request.queryParams ? request.queryParams[name] : null;
        if (v && v.length !== undefined && typeof v != 'string') v = v[0];
        return v ? String(v) : '';
    },
    _path: function (request, name) { return request.pathParams ? decodeURIComponent(String(request.pathParams[name] || '')) : ''; },
    _user: function (id) {
        if (!id) return { sys_id: '', name: '' };
        var u = new GlideRecord('sys_user');
        return u.get(id) ? { sys_id: id, name: u.getDisplayValue() } : { sys_id: id, name: '' };
    },
    _validId: function (s) { return /^[0-9a-f]{32}$/.test(String(s)); },

    _visibleUsers: function () {
        var out = [], g = new GlideRecord(this.P + 'employee_profile');
        g.query();
        while (g.next()) { var u = g.getValue('employee'); if (this.A.canSeeUser(u)) out.push(u); }
        return out;
    },

    _ritms: function () {
        var out = [], g = new GlideRecord('sc_req_item');
        g.addQuery('cat_item', this.S.itemId());
        g.orderByDesc('number');
        g.query();
        while (g.next()) out.push(g.getUniqueValue());
        return out;
    },

    _ritmItemView: function (item) {
        var dec = this.ST.decision(item.item_id), alloc = [];
        if (dec && dec.after && dec.after.allocation) {
            for (var i = 0; i < dec.after.allocation.length; i++) alloc.push({ user: this._user(dec.after.allocation[i].user_sys_id), hours: dec.after.allocation[i].hours });
        }
        return {
            item_id: item.item_id, task: item.task, required_hours: item.required_hours,
            llm_summary: item.llm_summary || '', required_skills: item.required_skills || [],
            status: this.CV.itemStatus(item), allocation: alloc
        };
    },

    /* ---------- C-01 GET /context ---------- */
    c01: function () {
        return this._ok({
            user: { sys_id: this.me, name: String(gs.getUserDisplayName() || '').trim() },
            isDeptHead: this.A.headedDepartments().length > 0,
            isTeamLead: this.A.managedGroups().length > 0,
            managedGroupIds: this.A.managedGroups(),
            myTeamId: this.A.myTeam() || '',
            today: this.D.today()
        });
    },

    _managesSomeone: function () { return this.A.headedDepartments().length > 0 || this.A.managedGroups().length > 0; },

    /* ---------- C-02 GET /home/cards ---------- */
    c02: function () {
        var manages = this._managesSomeone(), pa = null, pr = null;
        if (manages) {
            var ritms = this._ritms();
            pa = 0;
            if (ritms.length) {
                var a = new GlideAggregate('sysapproval_approver');
                a.addQuery('approver', this.me);
                a.addQuery('state', 'requested');
                a.addQuery('sysapproval', 'IN', ritms.join(','));
                a.addAggregate('COUNT');
                a.query();
                pa = a.next() ? parseInt(a.getAggregate('COUNT'), 10) : 0;
            }
            pr = 0;
            for (var i = 0; i < ritms.length; i++) {
                var ctx = this.CV.ritmContext(ritms[i]);
                if (ctx && ctx.phase == 'replacement_review' && this.A.canManageUser(ctx.info.absent_user)) pr++;
            }
        }
        return this._ok({ pendingApproval: pa, pendingReplacements: pr, absentEmployees: this.c04().body.length });
    },

    /* ---------- C-03 GET /absences ---------- */
    c03: function (request) {
        var filter = this._q(request, 'filter') || 'all', out = [], ritms = this._ritms();
        for (var i = 0; i < ritms.length; i++) {
            var ctx = this.CV.ritmContext(ritms[i]);
            if (!ctx || !this.A.canSeeUser(ctx.info.absent_user)) continue;
            if (filter == 'pending_replacements' && ctx.phase != 'replacement_review') continue;
            out.push({
                sys_id: ctx.info.sys_id, number: ctx.info.number,
                employee: { sys_id: ctx.info.absent_user, name: ctx.info.absent_name },
                start_date: ctx.info.start, end_date: ctx.info.end, reason: ctx.info.reason,
                status: this.S.phaseStatus(ctx.phase)
            });
        }
        return this._ok(out);
    },

    /* ---------- C-04 GET /absent-employees ---------- */
    c04: function () {
        var out = [], users = this._visibleUsers();
        for (var i = 0; i < users.length; i++) {
            var st = this.S.listStatus(users[i]);
            if (st.status == 'available') continue;
            var p = this.C.profile(users[i]);
            out.push({ employee: { sys_id: users[i], name: p.name }, team: { sys_id: p.team, name: p.teamName }, from: st.from, to: st.to, when: st.status == 'absent_now' ? 'now' : 'future' });
        }
        return this._ok(out);
    },

    /* ---------- C-05 GET /capacity ---------- */
    _teamsInScope: function () {
        var set = {}, i, mg = this.A.managedGroups();
        for (i = 0; i < mg.length; i++) set[mg[i]] = true;
        var depts = this.A.headedDepartments();
        if (depts.length) {
            var g = new GlideRecord(this.P + 'employee_profile');
            g.addQuery('department', 'IN', depts.join(','));
            g.addNotNullQuery('team');
            g.query();
            while (g.next()) set[g.getValue('team')] = true;
        }
        if (this.A.myTeam()) set[this.A.myTeam()] = true;
        var out = [];
        for (var k in set) out.push(k);
        return out;
    },

    c05: function (request) {
        var month = this._q(request, 'month');
        if (!/^\d{4}-\d{2}$/.test(month)) month = this.D.today().substring(0, 7);
        var teams = this._teamsInScope(), out = [];
        for (var i = 0; i < teams.length; i++) {
            var gr = new GlideRecord('sys_user_group');
            if (!gr.get(teams[i])) continue;
            var m = this.C.teamMonth(teams[i], month), x = this._monthExtras(teams[i], month);
            out.push({ group: { sys_id: teams[i], name: gr.getValue('name') }, totals: m.totals, days: m.days, tasks: x.tasks, marks: x.marks });
        }
        out.sort(function (a, b) { return a.group.name < b.group.name ? -1 : 1; });
        return this._ok({ month: month, teams: out });
    },

    /* C-05 additive fields for the board timeline (same D-7 team scope):
     * tasks = Resource Plans of the team whose window overlaps the month; marks = members' freeze / absence periods in the month */
    _monthExtras: function (groupId, month) {
        var p = month.split('-'), first = month + '-01', last = this.D._iso(Date.UTC(+p[0], +p[1], 0));
        var tasks = [], rp = new GlideRecord(this.P + 'resource_plan');
        rp.addQuery('assignment_group', groupId);
        rp.addQuery('start_date', '<=', last);
        rp.addQuery('end_date', '>=', first);
        rp.orderBy('start_date');
        rp.query();
        while (rp.next()) {
            tasks.push({ sys_id: rp.getValue('project_task'), number: rp.project_task.number + '', short_description: rp.project_task.short_description + '',
                state_label: rp.project_task.state.getDisplayValue(), start: rp.getValue('start_date'), end: rp.getValue('end_date'), planned_hours: parseFloat(rp.getValue('planned_hours') || '0') });
        }
        var marks = [], mem = this.C.members(groupId);
        for (var i = 0; i < mem.length; i++) {
            var u = mem[i], days = { absence: {}, freeze: {} };
            var tc = new GlideRecord(this.P + 'time_card');
            tc.addQuery('user', u);
            tc.addQuery('report_type', 'IN', 'freeze,absence');
            tc.addQuery('week_start', '>=', this.D.addDays(first, -6));
            tc.addQuery('week_start', '<=', last);
            tc.query();
            while (tc.next()) {
                for (var k = 0; k < 7; k++) {
                    var d = this.D.addDays(tc.getValue('week_start'), k);
                    if (d >= first && d <= last && parseFloat(tc.getValue(this.D.DAYS[k]) || '0') > 0) days[tc.getValue('report_type')][d] = true;
                }
            }
            var prof = this.C.profile(u);
            for (var type in days) {
                var list = Object.keys(days[type]).sort(), run = null;
                for (var j = 0; j < list.length; j++) {
                    if (run && this._onlyOffDaysBetween(u, run.to, list[j])) { run.to = list[j]; continue; }
                    if (run) marks.push(run);
                    run = { user: { sys_id: u, name: prof ? prof.name : '' }, type: type, from: list[j], to: list[j] };
                }
                if (run) marks.push(run);
            }
        }
        return { tasks: tasks, marks: marks };
    },

    _onlyOffDaysBetween: function (u, a, b) {
        for (var d = this.D.addDays(a, 1); d < b; d = this.D.addDays(d, 1)) if (this.C.isWorkday(u, d)) return false;
        return true;
    },

    /* ---------- C-06 GET /employee-status ---------- */
    c06: function () {
        var out = [], users = this._visibleUsers();
        for (var i = 0; i < users.length; i++) {
            var st = this.S.listStatus(users[i]), row = { user_sys_id: users[i], status: st.status };
            if (st.from) { row.from = st.from; row.to = st.to; }
            out.push(row);
        }
        return this._ok(out);
    },

    /* ---------- C-07 GET /alerts (derived at read time, §7.1) ---------- */
    c07: function () {
        var out = [], seen = {}, today = this.D.today(), i, j;
        var users = this._visibleUsers();
        for (i = 0; i < users.length; i++) {
            var u = users[i];
            if (u == this.me || !this.A.canManageUser(u)) continue;
            var p = this.C.profile(u);
            // new_task_absent
            var items = this.CV.manualItems(u);
            for (j = 0; j < items.length; j++) {
                /* HF-10: items are live (U-1) — an item is listed only while the absent employee still holds planned hours on
                 * the task. So the alert is removed only when the work was actually covered (full execution moves all the
                 * hours), never merely because a decision was approved. The state of the latest approved decision for this
                 * task (RITM or manual) only labels the alert: in progress / failed / blocked / new hours after an execution. */
                var k1 = 'new:' + u + ':' + items[j].task_sys_id;
                if (seen[k1]) continue;
                seen[k1] = true;
                var last = this.ST.rows({ action_type: 'allocation_approved', outcome: 'success', source_sys_id: items[j].task_sys_id, target_user: u, limit: 1 });
                var st = last.length && last[0].after && last[0].after.item_id ? this.CV.execState(last[0].after.item_id) : { value: 'pending', reason: '' };
                var note = st.value == 'decided' || st.value == 'executing' ? 'ההחלפה אושרה והביצוע בתהליך'
                    : st.value == 'failed' || st.value == 'blocked' ? 'ביצוע ההחלפה ' + (st.value == 'blocked' ? 'נחסם' : 'נכשל') + (st.reason ? ': ' + st.reason : '') + ' — נדרשת החלטה חדשה'
                    : st.value == 'executed' ? 'נותרו לעובד שעות במשימה לאחר ההחלפה הקודמת — נדרשת החלטה חדשה' : '';
                out.push({ id: k1, type: 'new_task_absent', title: 'משימה פעילה לעובד נעדר', date: items[j].days[0], task: items[j].task, employee: { sys_id: u, name: p.name }, action: 'open_profile', status: st.value == 'executed' ? 'pending' : st.value, note: note });
            }
            // future_involvement
            var future = this.S.continuityDaysFrom(u, this.D.addDays(today, 1));
            if (future.length) {
                var ew = new GlideRecord(this.P + 'employee_work_time');
                ew.addQuery('employee', u);
                ew.addQuery('planned_hours', '>', 0); // U-1: work that was already moved away is no longer the absent employee's
                ew.addQuery('resource_plan.start_date', '>', today);
                ew.query();
                while (ew.next()) {
                    var s = ew.resource_plan.start_date + '', e = ew.resource_plan.end_date + '', hit = '';
                    for (var f = 0; f < future.length; f++) if (future[f] >= s && future[f] <= e) { hit = future[f]; break; }
                    if (!hit) continue;
                    var tId = ew.resource_plan.project_task + '', k2 = 'future:' + u + ':' + tId;
                    if (seen[k2] || seen['new:' + u + ':' + tId]) continue;
                    seen[k2] = true;
                    var t = this.CV._task(tId);
                    out.push({ id: k2, type: 'future_involvement', title: 'מעורבות עתידית בתקופת היעדרות', date: hit, task: { sys_id: tId, number: t.number, short_description: t.short_description }, employee: { sys_id: u, name: p.name }, action: 'open_profile' });
                }
            }
        }
        // assigned_replacement (from Phase 11 transfer_hours rows)
        var xs = this.ST.rows({ action_type: 'transfer_hours', outcome: 'success', target_user: this.me });
        for (i = 0; i < xs.length; i++) {
            var a = xs[i].after || {}, tk = a.task_sys_id, k3 = 'xfer:' + tk;
            if (!tk || seen[k3]) continue;
            seen[k3] = true;
            var tt = this.CV._task(tk);
            if (!tt) continue;
            out.push({ id: k3, type: 'assigned_replacement', title: 'שובצת כמחליף למשימה חדשה', date: String(xs[i].executed_at || '').substring(0, 10), task: { sys_id: tk, number: tt.number, short_description: tt.short_description }, employee: this._user(a.absent ? a.absent.user : ''), action: 'open_handover' });
        }
        out.sort(function (x, y) { return x.date < y.date ? 1 : -1; });
        return this._ok(out);
    },

    /* ---------- C-08 GET /ritm/{sys_id} ---------- */
    _activity: function (ctx) {
        var acts = [], i;
        var j = new GlideRecord('sys_journal_field');
        j.addQuery('element_id', ctx.info.sys_id);
        j.addQuery('element', 'IN', 'comments,work_notes');
        j.query();
        while (j.next()) acts.push({ at: j.getValue('sys_created_on'), actor: j.getValue('sys_created_by'), text: j.getValue('value') });
        acts.push({ at: ctx.info.opened_at, actor: ctx.info.absent_name, text: 'הבקשה נפתחה בפורטל' });
        var lbl = { requested: 'נשלחה לאישור מנהל המחלקה', approved: 'הבקשה אושרה', rejected: 'הבקשה נדחתה' };
        for (i = 0; i < ctx.approvals.length; i++) {
            var ap = ctx.approvals[i];
            acts.push({ at: ap.created, actor: ap.approver_name, text: lbl.requested });
            if (ap.state == 'approved' || ap.state == 'rejected') acts.push({ at: ap.updated, actor: ap.approver_name, text: lbl[ap.state] });
        }
        var rows = this.ST.rows({ run_id: 'ritm:' + ctx.info.sys_id });
        for (i = 0; i < rows.length; i++) {
            var r = rows[i], a = r.after || {}, t = '';
            if (r.action_type == 'scan_items') t = (!a.items || !a.items.length ? 'לא נמצאו משימות הדורשות החלפה' : a.items.length == 1 ? 'נמצאה משימה אחת הדורשת החלפה' : 'נמצאו ' + a.items.length + ' משימות הדורשות החלפה');
            else if (r.action_type == 'match_candidates') t = 'הוכנו המלצות למחליפים';
            else if (r.action_type == 'allocation_approved') t = r.outcome == 'success' ? 'ההחלפה אושרה' : 'ההחלפה לא אושרה: ' + (r.error || '');
            else if (r.action_type == 'transfer_hours') t = r.outcome == 'success' ? 'שעות הועברו ל' + this._user(r.target_user).name + (a.hours ? ' (' + a.hours + ' שעות)' : '') : 'העברת שעות נכשלה: ' + (r.error || '');
            else if (r.action_type == 'exec_item') t = r.outcome == 'success' ? 'ההחלפה בוצעה' : 'ביצוע ההחלפה ' + (r.outcome == 'blocked' ? 'נחסם' : 'נכשל') + ': ' + String(r.error || '').split(' | ')[0];
            else if (r.action_type == 'handover_summary') t = 'נוצר סיכום העברת אחריות למחליף';
            else if (r.action_type == 'approval_decision') continue;
            else continue;
            acts.push({ at: r.executed_at || r.created, actor: this._user(r.executed_by).name, text: t });
        }
        acts.sort(function (x, y) { return x.at < y.at ? 1 : x.at > y.at ? -1 : 0; });
        return acts;
    },

    c08: function (request) {
        var id = this._path(request, 'sys_id');
        if (!this._validId(id)) return this._err(404, 'הבקשה לא נמצאה');
        var ctx = this.CV.ritmContext(id);
        if (!ctx) return this._err(404, 'הבקשה לא נמצאה');
        if (!this.A.canSeeUser(ctx.info.absent_user)) return this._err(403, 'אין הרשאה לצפות בנתונים אלה');
        var head = this.S.deptHeadOf(ctx.info.absent_user);
        var out = {
            details: {
                number: ctx.info.number, employee: { sys_id: ctx.info.absent_user, name: ctx.info.absent_name },
                dept_head: this._user(head), reason: ctx.info.reason, description: ctx.info.description, start_date: ctx.info.start, end_date: ctx.info.end,
                status: this.S.phaseStatus(ctx.phase), source_label: 'פורטל השירות'
            },
            uiPhase: ctx.phase,
            activity: this._activity(ctx)
        };
        if (ctx.phase == 'pending_approval') {
            var req = null;
            for (var i = 0; i < ctx.approvals.length; i++) if (ctx.approvals[i].state == 'requested') { req = ctx.approvals[i]; break; }
            if (req) out.approval = { approver: { sys_id: req.approver, name: req.approver_name }, approver_role_label: 'מנהל/ת מחלקה', canDecide: req.approver == this.me };
        }
        if (ctx.phase == 'replacement_review') {
            out.items = [];
            for (var k = 0; k < ctx.items.length; k++) out.items.push(this._ritmItemView(ctx.items[k]));
        }
        if (ctx.phase == 'completed') {
            out.summary = [];
            var xs = this.ST.rows({ run_id: 'ritm:' + id, action_type: 'transfer_hours', outcome: 'success' });
            for (var x = xs.length - 1; x >= 0; x--) {
                var a = xs[x].after || {};
                var t = this.CV._task(a.task_sys_id);
                out.summary.push({ task: t ? { sys_id: t.sys_id, number: t.number, short_description: t.short_description } : { sys_id: a.task_sys_id, number: '', short_description: '' }, replacement: this._user(xs[x].target_user), hours: a.hours || 0 });
            }
        }
        return this._ok(out);
    },

    /* ---------- C-09 POST /ritm/{sys_id}/approval ---------- */
    c09: function (request) {
        var id = this._path(request, 'sys_id'), b = this._body(request);
        var decision = String(b.decision || ''), rid = String(b.request_id || '');
        if (!this._validId(id)) return this._err(404, 'הבקשה לא נמצאה');
        if (!rid || (decision != 'approve' && decision != 'reject')) return this._err(422, 'בקשה לא תקינה');
        var ctx = this.CV.ritmContext(id);
        if (!ctx) return this._err(404, 'הבקשה לא נמצאה');
        var req = null;
        for (var i = 0; i < ctx.approvals.length; i++) if (ctx.approvals[i].state == 'requested') { req = ctx.approvals[i]; break; }
        var key = 'appr:' + (req ? req.sys_id : id) + ':' + rid;
        var prev = this.ST.byKey(key);
        if (prev) return prev.outcome == 'success' ? this._ok({ ok: true, message: 'ההחלטה נשמרה' }) : this._err(prev.error == 'not_approver' ? 403 : 409, 'הפעולה נחסמה');
        var row = {
            run_id: 'ritm:' + id, absence_ritm: id, source_table: 'sysapproval_approver', source_sys_id: req ? req.sys_id : '',
            action_type: 'approval_decision', target_user: ctx.info.absent_user, approved_by: this.me,
            approved_at: new GlideDateTime().getValue(), idempotency_key: key,
            before_snapshot: { state: req ? req.state : '' }, after_snapshot: { decision: decision }
        };
        if (!req) { row.outcome = 'blocked'; row.error = 'no_requested_approval'; this.ST.append(row); return this._err(409, 'אין אישור ממתין לבקשה זו'); }
        if (req.approver != this.me) { row.outcome = 'blocked'; row.error = 'not_approver'; this.ST.append(row); return this._err(403, 'רק מנהל/ת המחלקה רשאי/ת להחליט'); }
        var ap = new GlideRecord('sysapproval_approver');
        ap.get(req.sys_id);
        ap.setValue('state', decision == 'approve' ? 'approved' : 'rejected');
        ap.update();
        row.outcome = 'success';
        row.after_snapshot = { decision: decision, state: ap.getValue('state') };
        this.ST.append(row);
        return this._ok({ ok: true, message: decision == 'approve' ? 'הבקשה אושרה' : 'הבקשה נדחתה' });
    },

    /* ---------- item access ---------- */
    _itemFor: function (request) {
        var itemId = this._path(request, 'item_id');
        var it = this.CV.getItem(itemId);
        if (!it) return { err: this._err(404, 'הפריט לא נמצא') };
        if (!this.A.canManageUser(it.absent_user)) return { err: this._err(403, 'אין הרשאה לצפות בנתונים אלה') };
        return { item: it };
    },

    /* ---------- C-10 GET /items/{item_id}/candidates ---------- */
    c10: function (request) {
        var r = this._itemFor(request);
        if (r.err) return r.err;
        /* R4-01 / R4-03: ranking, capacity, skills and explanations all come from the CURRENT data through the shared rules
         * (CV.rankCandidates). The last Agent 2 text is used only while the data it was written from is unchanged; otherwise
         * a current explanation is built. The Agent 2 row itself stays untouched in the Action Log (history). */
        var it = r.item, pool = this.CV.pool(it), match = this.ST.candidates(it.item_id), i, views = [];
        for (i = 0; i < pool.length; i++) views.push(this.CV.candidateView(pool[i], it.days, it.required_skills));
        var ranked = this.CV.rankCandidates(views, it.required_hours, it.required_skills), saved = {};
        if (match && match.candidates) for (i = 0; i < match.candidates.length; i++) saved[match.candidates[i].user_sys_id] = match.candidates[i];
        var same = function (a, b) { return JSON.stringify((a || []).slice(0).sort()) == JSON.stringify((b || []).slice(0).sort()); };
        var out = [];
        for (i = 0; i < ranked.recommended.length; i++) {
            var v = ranked.recommended[i], s = saved[v.user.sys_id];
            // the saved text is current only if EVERY input it was written from is unchanged: free hours, skills AND the
            // item's required hours (they change after a partial failure / another transfer — U-1 live items)
            var current = s && s.explanation && s.available_hours !== undefined && s.required_hours !== undefined &&
                Math.abs(s.available_hours - v.available_hours) < 0.001 && Math.abs(parseFloat(s.required_hours) - parseFloat(it.required_hours)) < 0.001 &&
                same(s.matched_skills, v.matched_skills) && same(s.missing_skills, v.missing_skills);
            out.push({ user: v.user, available_hours: v.available_hours, matched_skills: v.matched_skills, missing_skills: v.missing_skills, explanation: current ? s.explanation : this.CV.explain(v, it.required_hours, it.required_skills), team: v.team, available_hours_by_day: v.available_hours_by_day });
        }
        // manual selection: team members that are not recommended, then the rest of the department (unchanged pool rules)
        var mo = [], push = function (self, v, inTeam) {
            mo.push({ sys_id: v.user.sys_id, name: v.user.name, team: v.team, in_team: inTeam, available_hours: v.available_hours, matched_skills: v.matched_skills, missing_skills: v.missing_skills, selectable: v.available_hours > 0.001 });
        };
        for (i = 0; i < ranked.others.length; i++) push(this, ranked.others[i], true);
        var opts = this.CV.manualOptions(it, pool);
        for (i = 0; i < opts.length; i++) push(this, this.CV.candidateView(opts[i], it.days, it.required_skills), false);
        // stored options are returned only while every person in them is still recommended by the rules on the current data
        // (team + department ranked together) and the option still passes the per-day validation
        var everyone = [];
        for (i = 0; i < views.length; i++) everyone.push(views[i]);
        for (i = 0; i < opts.length; i++) everyone.push(this.CV.candidateView(opts[i], it.days, it.required_skills));
        var recAll = {}, ra = this.CV.rankCandidates(everyone, it.required_hours, it.required_skills).recommended;
        for (i = 0; i < ra.length; i++) recAll[ra[i].user.sys_id] = true;
        var head = this.S.deptHeadOf(it.absent_user), liveOptions = [];
        var stored = match && match.options ? match.options : [];
        for (i = 0; i < stored.length; i++) {
            var allRec = true;
            for (var k = 0; k < stored[i].rows.length; k++) if (!recAll[stored[i].rows[k].user_sys_id]) allRec = false;
            if (allRec && this.CV.validate(it, stored[i].rows, head).valid) liveOptions.push(stored[i]);
        }
        // when no saved option is still valid, current options are built from the current recommendation (same rules)
        if (!liveOptions.length) {
            var recIds = [];
            for (i = 0; i < ra.length; i++) recIds.push({ id: ra[i].user.sys_id, name: ra[i].user.name, team: ra[i].team, inTeam: pool.indexOf(ra[i].user.sys_id) > -1 });
            recIds.sort(function (a, b) { return (b.inTeam ? 1 : 0) - (a.inTeam ? 1 : 0); });
            liveOptions = this.CV.buildOptions(it, recIds, head);
        }
        var itemView = this._ritmItemView(it);
        itemView.days = it.days;
        return this._ok({ item: itemView, candidates: out, manualOptions: mo, options: liveOptions });
    },

    /* ---------- C-11 POST /items/{item_id}/allocation/validate ---------- */
    c11: function (request) {
        var r = this._itemFor(request);
        if (r.err) return r.err;
        var v = this.CV.validate(r.item, this._body(request).allocation, this.me);
        return this._ok({ valid: v.valid, covered: v.covered, required: v.required, remaining: v.remaining, errors: v.errors });
    },

    /* ---------- C-12 POST /items/{item_id}/allocation ---------- */
    c12: function (request) {
        var itemId = this._path(request, 'item_id'), b = this._body(request), rid = String(b.request_id || '');
        if (!rid) return this._err(422, 'בקשה לא תקינה');
        var key = 'alloc:' + itemId + ':' + rid, prev = this.ST.byKey(key);
        if (prev) {
            // R4-11: a replay returns the stored result only to the department head of the absent employee (D-6). The check
            // uses the stored row's employee, not the live item, so the result stays available after the request closed.
            if (!prev.target_user || !this._headsDeptOf(prev.target_user)) return this._err(403, 'אין הרשאה לצפות בנתונים אלה');
            prev.existing = true;
            return this._ok(this._allocResult(prev, itemId));
        }
        var r = this._itemFor(request);
        if (r.err) return r.err;
        // HF-05: a proactive (manual) decision is re-checked at decision time, not only when the window was opened
        if (r.item.mode == 'manual' && !this._mayManual(r.item.absent_user)) return this._err(403, 'אין הרשאה לבצע פעולה זו');
        // HF-10: no second decision while the previous one is being executed (claimed, no result yet). A claim older than
        // 10 minutes without a result is a broken run (e.g. a timed-out transaction) and must not lock the item forever.
        if (this.CV.execState(r.item.item_id).value == 'executing') {
            var pd = this.ST.decision(r.item.item_id), cl = pd ? this.ST.byKey('claim:' + pd.sys_id) : null;
            if (cl && new GlideDateTime(cl.created).getNumericValue() > new GlideDateTime().getNumericValue() - 600000) return this._err(409, 'ההחלפה הקודמת עדיין בביצוע. יש לרענן ולנסות שוב');
        }
        var it = r.item, v = this.CV.validate(it, b.allocation, this.me);
        var alloc = this.CV.normalize(b.allocation), last = this.ST.decision(it.item_id);
        var row = this.ST.append({
            run_id: it.mode == 'ritm' ? 'ritm:' + it.ritm : this.ST.manualRunId(it.absent_user),
            absence_ritm: it.mode == 'ritm' ? it.ritm : '', source_table: this.P + 'project_task', source_sys_id: it.task_sys_id,
            action_type: 'allocation_approved', target_user: it.absent_user, approved_by: this.me,
            approved_at: new GlideDateTime().getValue(), approved_selection_signature: this.CV.signature(it.item_id, alloc),
            outcome: v.valid ? 'success' : 'blocked', error: v.valid ? '' : v.errors.join('; '), idempotency_key: key,
            before_snapshot: last && last.after ? last.after : {},
            after_snapshot: { item_id: it.item_id, required_hours: it.required_hours, allocation: alloc, days: v.days }
        });
        var res = this._allocResult(row, itemId);
        if (v.valid && row && !row.existing && it.mode == 'manual') res = this._afterManualDecision(it, row, res);
        if (v.valid && row && !row.existing && it.mode == 'ritm') res = this._afterRitmDecision(it);
        return this._ok(res);
    },

    /* R4-10 — a RITM decision executes at once (it no longer waits for the Flow's polling loop, whose lifetime the
     * platform caps). The answer reports the real result of THIS decision; the request is finished when all items are done. */
    _afterRitmDecision: function (item) {
        var FS = new ContinuityFlowSupport();
        FS.executeItemNow(item.item_id);
        FS.finishIfDone(item.ritm);
        return this._ritmResult(item.item_id);
    },

    _ritmResult: function (itemId) {
        var s = this.CV.execState(itemId);
        if (s.value == 'executed') return { ok: true, message: 'ההחלפה אושרה ובוצעה', errors: [] };
        if (s.value == 'failed' || s.value == 'blocked') return { ok: false, message: s.value == 'blocked' ? 'ההחלפה נשמרה אך הביצוע נחסם' : 'ההחלפה נשמרה אך הביצוע נכשל', errors: s.reason ? [s.reason] : [] };
        if (s.value == 'executing') return { ok: true, message: 'ההחלפה אושרה ונמצאת בביצוע', errors: [] };
        return { ok: true, message: 'ההחלפה נשמרה וממתינה לביצוע', errors: [] };
    },

    _allocResult: function (row, itemId) {
        if (!row) return { ok: false, message: 'שמירת ההחלטה נכשלה', errors: ['שמירת ההחלטה נכשלה'] };
        if (row.outcome != 'success') return { ok: false, message: 'ההחלפה לא אושרה', errors: row.error ? String(row.error).split('; ') : [] };
        var res = { ok: true, message: 'ההחלפה אושרה', errors: [] };
        var p = this.ST.parseItem(itemId);
        if (p && p.mode == 'ritm' && row.existing) return this._ritmResult(itemId);
        if (p && p.mode == 'manual' && row.existing) {
            var ex = this.ST.rows({ action_type: 'exec_item', source_sys_id: p.task, run_prefix: p.runPrefix, limit: 5 });
            for (var i = 0; i < ex.length; i++) if (ex[i].idempotency_key == 'item:' + row.sys_id) return { ok: true, message: 'הביצוע כבר הושלם', errors: [] };
        }
        return res;
    },

    /* Phase 11 §6 — manual items execute immediately after a success decision.
     * ok = true only for success / already_done. Phase 14 adds the handover summary. */
    _afterManualDecision: function (item, decisionRow, res) {
        var ex = new ContinuityExecution().executeItem(item.item_id);
        if (ex.status == 'success' || ex.status == 'already_done') {
            res = { ok: true, message: ex.status == 'success' ? 'ההחלפה אושרה ובוצעה' : 'ההחלפה כבר בוצעה', errors: [] };
            res = this._afterManualExecution(item, decisionRow, res);
            this._finishCoveredRequests(item.absent_user);
            return res;
        }
        return { ok: false, message: ex.status == 'blocked' ? 'ההחלפה נשמרה אך הביצוע נחסם' : 'ההחלפה נשמרה אך הביצוע נכשל', errors: ex.messages };
    },

    /* R4-10 — a proactive replacement may cover the last open work of an approved absence request of the same employee
     * (items are live, U-1). Such a request has nothing left to cover and is finished at once (FL-3 + close), instead of
     * showing "in progress" until its period ends. Only requests with ZERO remaining or only executed items are touched. */
    _finishCoveredRequests: function (absentUser) {
        var FS = new ContinuityFlowSupport(), ritms = this._ritms();
        for (var i = 0; i < ritms.length; i++) {
            var r = this.S.ritmRecord(ritms[i]);
            if (!r || r.getValue('active') != '1') continue;
            var info = this.S.ritmInfo(r);
            if (info.absent_user != absentUser) continue;
            var ctx = this.CV.ritmContext(ritms[i]);
            if (!ctx || ctx.phase == 'pending_approval' || ctx.phase == 'rejected') continue;
            if (!this.ST.items(ritms[i])) continue; // analysis not done yet — the Flow handles it
            FS.finishIfDone(ritms[i]);
        }
    },

    /* Phase 14 §4.3 — Agent 3 handover after manual execution. A handover failure never changes ok. */
    _afterManualExecution: function (item, decisionRow, res) {
        var h = new ContinuityAgentRunner().run('agent3', { item_id: item.item_id, handover_only: true }, 45);
        if (!h.ok || h.degraded) res.message = res.message + ' · סיכום העברת האחריות לא נוצר';
        return res;
    },

    /* ---------- C-13 GET /handover/{task_sys_id} ---------- */
    c13: function (request) {
        var tId = this._path(request, 'task_sys_id');
        var t = this._validId(tId) ? this.CV._task(tId) : null;
        if (!t) return this._err(404, 'המשימה לא נמצאה');
        var isRep = false, ewt = null, i;
        var xs = this.ST.rows({ action_type: 'transfer_hours', outcome: 'success', target_user: this.me }), myX = [];
        for (i = 0; i < xs.length; i++) if (xs[i].after && xs[i].after.task_sys_id == tId) { isRep = true; myX.push(xs[i]); }
        var e = new GlideRecord(this.P + 'employee_work_time');
        e.addQuery('resource_plan.project_task', tId);
        e.addQuery('employee', this.me);
        e.setLimit(1);
        e.query();
        if (e.next()) {
            ewt = { sys_id: e.getUniqueValue(), hours: parseFloat(e.getValue('planned_hours') || '0'), is_replacement: e.getValue('is_replacement') == '1' };
            if (ewt.is_replacement) isRep = true;
        }
        // HF-09: the handover is personal — only the replacement it was written for may open it (not other team members,
        // not other replacements' details). Managers keep the request / profile views.
        if (!isRep) return this._err(403, 'אין לך סיכום העברת אחריות במשימה זו');
        var summary = '', done = [], todo = [];
        // Phase 12 §7: latest handover_summary for this task where the caller is one of the replacements
        var hs = this.ST.rows({ action_type: 'handover_summary', outcome: 'success', source_sys_id: tId }), hit = null;
        for (i = 0; i < hs.length && !hit; i++) if (hs[i].after && (hs[i].after.replacements || []).indexOf(this.me) > -1) hit = hs[i];
        if (hit) {
            summary = hit.after.purpose || ''; done = hit.after.done || []; todo = hit.after.todo || [];
        } else {
            var sc = this.ST.rows({ action_type: 'scan_items', outcome: 'success' });
            for (i = 0; i < sc.length && !summary; i++) {
                var its = sc[i].after && sc[i].after.items ? sc[i].after.items : [];
                for (var k = 0; k < its.length; k++) if (its[k].task_sys_id == tId) { summary = its[k].llm_summary || ''; done = its[k].done || []; todo = its[k].todo || []; break; }
            }
        }
        // additive: the task's required skills from the handover row or the latest Agent 1 analysis (the replacement may not read the Action Log)
        var skills = hit && hit.after.required_skills ? hit.after.required_skills : [];
        if (!skills.length) {
            var sc2 = this.ST.rows({ action_type: 'scan_items', outcome: 'success' });
            for (i = 0; i < sc2.length && !skills.length; i++) {
                var its2 = sc2[i].after && sc2[i].after.items ? sc2[i].after.items : [];
                for (var k2 = 0; k2 < its2.length; k2++) if (its2[k2].task_sys_id == tId && (its2[k2].required_skills || []).length) { skills = its2[k2].required_skills; break; }
            }
        }
        return this._ok({ isReplacement: isRep, llm_summary: summary, done: done, todo: todo, required_skills: skills, ewt: ewt || { hours: 0, is_replacement: false }, v2: this._handoverV2(tId, hit, myX, ewt) });
    },

    /* HF-09 — structured handover for the CALLER: the Handover agent's saved analysis (or the same analysis computed now for
     * older handovers), the transfers to the caller only (one block per decision), hours before / moved / now, the caller's
     * work cards with the moved hours marked, and the documentation timeline. */
    _handoverV2: function (tId, hit, myX, ewt) {
        var i, k, T = new ContinuityAgentTools(), byDec = {}, decs = [], movedByDay = {}, moved = 0, before = null, absent = '';
        myX.sort(function (a, b) { return a.created < b.created ? -1 : 1; });
        for (i = 0; i < myX.length; i++) {
            var a = myX[i].after || {}, dId = a.decision_id || myX[i].sys_id;
            if (before === null && myX[i].before && myX[i].before.replacement) {
                before = 0;
                var bc = myX[i].before.replacement.cards || [];
                for (k = 0; k < bc.length; k++) for (var d in bc[k].h) before += parseFloat(bc[k].h[d] || 0);
            }
            if (!byDec[dId]) {
                var dec = new GlideRecord(this.P + 'action_log'), appr = '', at = '';
                if (dec.get(dId)) { appr = dec.approved_by.getDisplayValue() || ''; at = dec.getValue('approved_at') || dec.getValue('sys_created_on'); }
                var ab = this._user(a.absent ? a.absent.user : ''); ab.name = String(ab.name || '').trim();
                byDec[dId] = { decision_id: dId, approved_by: String(appr).trim(), approved_at: at, absent: ab, hours: 0, days: [], co_replacements: [], via: myX[i].absence_ritm ? 'request' : 'manual' };
                decs.push(byDec[dId]);
                // the other replacement(s) of the SAME decision — names only, never their hours (no mixing)
                var others = this.ST.rows({ action_type: 'transfer_hours', outcome: 'success', run_id: myX[i].run_id }), seenCo = {};
                for (k = 0; k < others.length; k++) {
                    var o = others[k];
                    if (o.after && o.after.decision_id == dId && o.target_user != this.me && !seenCo[o.target_user]) { seenCo[o.target_user] = true; byDec[dId].co_replacements.push(String(this._user(o.target_user).name || '').trim()); }
                }
            }
            var h = parseFloat(a.hours || 0);
            byDec[dId].hours += h;
            moved += h;
            for (k = 0; k < (a.days || []).length; k++) {
                byDec[dId].days.push({ date: a.days[k].date, hours: a.days[k].hours });
                movedByDay[a.days[k].date] = (movedByDay[a.days[k].date] || 0) + parseFloat(a.days[k].hours || 0);
            }
            if (!absent && a.absent) absent = a.absent.user;
        }
        var ho = hit && hit.after && hit.after.handover && hit.after.handover.v == T.HO_VERSION ? hit.after.handover : null, live = false;
        if (!ho) { ho = T.analyzeHandover(tId, absent); live = true; }
        // my work cards on the task, with the moved hours of each day marked
        var cards = [], g = new GlideRecord(this.P + 'time_card');
        g.addQuery('task', tId);
        g.addQuery('user', this.me);
        g.addQuery('report_type', 'work');
        g.orderBy('week_start');
        g.query();
        while (g.next()) {
            var ws = g.getValue('week_start'), days = [];
            for (k = 0; k < 7; k++) {
                var hv = parseFloat(g.getValue(this.D.DAYS[k]) || '0');
                if (hv <= 0) continue;
                var dt = this.D.addDays(ws, k);
                days.push({ date: dt, hours: hv, moved: Math.min(hv, movedByDay[dt] || 0) });
            }
            cards.push({ week_start: ws, days: days });
        }
        var timeline = [], notes = T._notesOf(tId);
        for (i = notes.length - 1; i >= 0; i--) timeline.push(notes[i]);
        return {
            generated_at: hit ? hit.created : '', generated_live: live, handover: ho,
            mine: { transfers: decs, moved_total: moved, before_hours: before === null ? null : before, current_hours: ewt ? ewt.hours : 0, is_replacement_flag: ewt ? ewt.is_replacement : false, cards: cards },
            timeline: timeline
        };
    },

    /* ---------- C-14 GET /profile/{user_sys_id}/actions ---------- */
    _headsDeptOf: function (userId) {
        var p = this.C.profile(userId);
        return !!p && !!p.department && this.A.headedDepartments().indexOf(p.department) > -1;
    },

    /* HF-05 — proactive replacement eligibility, enforced by C-14 (button), C-16 (open), C-17 (analyze) and C-12 (decide) */
    _hasContinuityPeriod: function (userId) { return this.S.continuityDaysFrom(userId, this.D.today()).length > 0; },
    _mayManual: function (userId) { return this._headsDeptOf(userId) && this._hasContinuityPeriod(userId); },

    c14: function (request) {
        var u = this._path(request, 'user_sys_id');
        if (!this._validId(u)) return this._err(404, 'העובד לא נמצא');
        if (!this.A.canSeeUser(u)) return this._err(403, 'אין הרשאה לצפות בנתונים אלה');
        var canScan = u == this.me || this.A.canManageUser(u);
        // HF-05 (supersedes R4-17): department head of the employee AND the employee has a relevant freeze / absence
        // period; NOT dependent on the number of tasks (no tasks → the window opens with "אין משימות הדורשות החלפה.").
        var canManual = this._mayManual(u);
        return this._ok({ canScan: canScan, canManualContinuty: canManual });
    },

    /* ---------- C-15 GET /scan/{user_sys_id} (read only, Phase 10 data-only result) ---------- */
    scanData: function (u) {
        var today = this.D.today(), cur = [], fut = [];
        var e = new GlideRecord(this.P + 'employee_work_time');
        e.addQuery('employee', u);
        e.query();
        var seen = {};
        while (e.next()) {
            var tId = e.resource_plan.project_task + '';
            // HF-04: an EWT whose hours were all moved to a replacement is no longer the employee's work (U-1)
            if (!(parseFloat(e.getValue('planned_hours') || '0') > 0)) continue;
            if (seen[tId]) continue;
            seen[tId] = true;
            var s = e.resource_plan.start_date + '', en = e.resource_plan.end_date + '', t = this.CV._task(tId);
            if (!t) continue;
            var row = { task: { sys_id: tId, number: t.number, short_description: t.short_description, state_label: t.state_label, start: s }, explanation: '', required_skills: [] };
            if (s <= today && en >= today) cur.push(row);
            else if (s > today) fut.push(row);
        }
        return { current: cur, future: fut, dependencies: { note: '', rows: [] } };
    },

    /* Phase 14 §3 — Scan through Agent 1 scan_only (writes nothing); degraded -> data-only result */
    c15: function (request) {
        var u = this._path(request, 'user_sys_id');
        if (!this._validId(u)) return this._err(404, 'העובד לא נמצא');
        if (!(u == this.me || this.A.canManageUser(u))) return this._err(403, 'אין הרשאה לצפות בנתונים אלה');
        var base = this.scanData(u);
        var r = new ContinuityAgentRunner().run('agent1', { mode: 'scan_only', user_sys_id: u }, 45);
        if (!r.ok || r.degraded || !r.output) { base.dependencies.note = 'הניתוח אינו זמין כרגע.'; return this._ok(base); }
        var byTask = {}, i, lists = [r.output.current || [], r.output.future || []];
        for (var l = 0; l < lists.length; l++) for (i = 0; i < lists[l].length; i++) byTask[lists[l][i].task_sys_id] = lists[l][i];
        var merge = function (rows) {
            for (var k = 0; k < rows.length; k++) {
                var a = byTask[rows[k].task.sys_id];
                if (a) { rows[k].explanation = a.llm_summary || ''; rows[k].required_skills = a.required_skills || []; }
            }
        };
        merge(base.current);
        merge(base.future);
        var deps = r.output.dependencies || [], drows = [];
        for (i = 0; i < deps.length; i++) drows.push({ text: deps[i].text + (deps[i].confirmed ? '' : ' (לא אומת)'), related: deps[i].related || undefined });
        base.dependencies = {
            note: drows.length ? 'התלויות זוהו מתוך תיאורי המשימות והערות העבודה. מומלץ לאמת אותן מול בעלי המשימות.' : 'לא נמצאו תלויות מתועדות.',
            rows: drows
        };
        return this._ok(base);
    },

    /* ---------- C-17 POST /manual/{user_sys_id}/items/{item_id}/analyze (Phase 14 §4.1) ---------- */
    c17: function (request) {
        var u = this._path(request, 'user_sys_id'), itemId = this._path(request, 'item_id'), rid = String(this._body(request).request_id || '');
        if (!this._validId(u)) return this._err(404, 'העובד לא נמצא');
        if (!this._mayManual(u)) return this._err(403, 'אין הרשאה לבצע פעולה זו');
        if (!rid) return this._err(422, 'בקשה לא תקינה');
        var items = this.CV.manualItems(u), item = null;
        for (var i = 0; i < items.length; i++) if (items[i].item_id == itemId) item = items[i];
        if (!item) return this._err(404, 'הפריט לא נמצא');
        var runId = this.ST.manualRunId(u), key = 'req-' + rid;
        if (this.ST.byKey('scan:' + runId + ':' + key)) return this._ok({ ok: true, degraded: false, message: 'הבדיקה כבר בוצעה' });
        var R = new ContinuityAgentRunner();
        var a1 = R.run('agent1', { mode: 'manual', user_sys_id: u, task_sys_id: item.task_sys_id, key: key }, 60);
        if (!a1.ok || a1.degraded) return this._ok({ ok: true, degraded: true, message: 'ההמלצות אינן זמינות כרגע. המחליפים מוצגים לפי שעות פנויות.' });
        var a2 = R.run('agent2', { item_id: itemId }, 60);
        return this._ok({ ok: true, degraded: !a2.ok || a2.degraded, message: a2.ok ? 'הבדיקה הושלמה' : 'ההמלצות אינן זמינות כרגע. המחליפים מוצגים לפי שעות פנויות.' });
    },

    /* ---------- C-16 GET /manual/{user_sys_id}/items ---------- */
    c16: function (request) {
        var u = this._path(request, 'user_sys_id');
        if (!this._validId(u)) return this._err(404, 'העובד לא נמצא');
        if (!this._mayManual(u)) return this._err(403, 'אין הרשאה לבצע פעולה זו');
        var items = this.CV.manualItems(u), out = [];
        for (var i = 0; i < items.length; i++) out.push(this._ritmItemView(items[i]));
        return this._ok({ items: out });
    },

    type: 'ContinuityContract'
};
