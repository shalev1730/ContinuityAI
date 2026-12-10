/* Phase 13 §3 — server support for the absence Flow. The Flow orchestrates; these methods validate and write.
 * freeze / absence Time Cards are written ONLY here. Every step is replay-safe (find-or-update). */
var ContinuityFlowSupport = Class.create();
ContinuityFlowSupport.prototype = {
    P: 'x_2326042_contin_',

    initialize: function () {
        this.CV = new ContinuityCoverage();
        this.S = this.CV.S;
        this.C = this.CV.C;
        this.D = this.CV.D;
        this.ST = this.CV.ST;
    },

    _info: function (ritmId) {
        var r = this.S.ritmRecord(ritmId);
        return r ? { record: r, info: this.S.ritmInfo(r) } : null;
    },

    /* Server validation of the catalog form (Phase 04 client scripts are UX only) */
    validateRequest: function (ritmId) {
        var x = this._info(ritmId);
        if (!x) return { ok: false, message: 'הבקשה לא נמצאה' };
        var i = x.info;
        if (!i.absent_user || !i.start || !i.end || !i.reason.value) return { ok: false, message: 'חסרים פרטים בטופס הבקשה' };
        if (!this.D.isDate(i.start) || !this.D.isDate(i.end)) return { ok: false, message: 'תאריכים לא תקינים' };
        if (i.end < i.start) return { ok: false, message: 'תאריך הסיום אינו יכול להיות לפני תאריך ההתחלה' };
        var p = this.C.profile(i.absent_user);
        if (!p) return { ok: false, message: 'לעובד הנעדר אין פרופיל עובד' };
        if (!this.S.deptHeadOf(i.absent_user)) return { ok: false, message: 'למחלקת העובד לא מוגדר מנהל מחלקה' };
        return { ok: true, message: '' };
    },

    resolveApprover: function (ritmId) {
        var x = this._info(ritmId);
        return { approver_sys_id: x ? this.S.deptHeadOf(x.info.absent_user) : '' };
    },

    /* One freeze card per week; hours = max_daily_hours on the absent user's workdays in the period */
    createFreezeCards: function (ritmId) {
        return new ContinuityWorkGuard().engine(function () { return this._createFreezeCards(ritmId); }, this);
    },

    _createFreezeCards: function (ritmId) {
        var x = this._info(ritmId);
        if (!x) return { ok: false, cards: 0, days: 0 };
        var i = x.info, p = this.C.profile(i.absent_user), weeks = {}, days = 0;
        var range = this.D.range(i.start, i.end);
        for (var k = 0; k < range.length; k++) {
            if (!p.work[this.D.dayField(range[k])]) continue;
            var ws = this.D.weekStart(range[k]);
            (weeks[ws] = weeks[ws] || {})[this.D.dayField(range[k])] = p.max;
            days++;
        }
        var cards = 0;
        for (var w in weeks) {
            var g = new GlideRecord(this.P + 'time_card');
            g.addQuery('user', i.absent_user);
            g.addQuery('task', ritmId);
            g.addQuery('week_start', w);
            g.addQuery('report_type', 'IN', 'freeze,absence');
            g.setLimit(1);
            g.query();
            if (!g.next()) {
                g.initialize();
                g.setValue('user', i.absent_user);
                g.setValue('task', ritmId);
                g.setValue('week_start', w);
                g.setValue('report_type', 'freeze');
            }
            for (var d = 0; d < 7; d++) g.setValue(this.D.DAYS[d], weeks[w][this.D.DAYS[d]] || 0);
            if (g.isNewRecord()) g.insert(); else g.update();
            cards++;
        }
        return { ok: true, cards: cards, days: days };
    },

    /* FL-1 / FL-2 loop status */
    runStatus: function (ritmId) {
        var ctx = this.CV.ritmContext(ritmId), out = { items: 0, decided_pending: [], executed: [], undecided: [], all_executed: false, period_over: false, ritm_active: false, stop: true };
        if (!ctx) return out;
        out.items = ctx.items.length;
        out.ritm_active = ctx.info.active;
        out.period_over = this.D.today() > ctx.info.end;
        for (var i = 0; i < ctx.items.length; i++) {
            var id = ctx.items[i].item_id;
            if (this.CV.isExecuted(id)) { out.executed.push(id); continue; }
            var dec = this.ST.decision(id);
            if (!dec) { out.undecided.push(id); continue; }
            // a blocked / failed attempt on this decision waits for a NEW decision (Phase 11 §4.4)
            var tried = this.ST.rows({ action_type: 'exec_item', source_sys_id: ctx.items[i].task_sys_id, run_id: 'ritm:' + ritmId });
            var attempted = false;
            for (var k = 0; k < tried.length; k++) if (tried[k].after && tried[k].after.item_id == id && tried[k].created >= dec.created) attempted = true;
            if (attempted) out.undecided.push(id); else out.decided_pending.push(id);
        }
        // R4-10: items are live (U-1) — when the remaining work was covered elsewhere (e.g. by a proactive replacement)
        // the list can drop to zero; nothing is left to cover, so the loop must stop instead of waiting for the period end.
        // The Flow's first check (items > 0) still sends a request that never had items straight to finalize.
        out.all_executed = out.executed.length == out.items;
        out.stop = out.all_executed || out.period_over || !out.ritm_active;
        return out;
    },

    /* FL-3: freeze -> absence; complete when every item was executed (or there were no items) */
    finalize: function (ritmId) {
        return new ContinuityWorkGuard().engine(function () { return this._finalize(ritmId); }, this);
    },

    _finalize: function (ritmId) {
        var ctx = this.CV.ritmContext(ritmId);
        if (!ctx) return { complete: false, uncovered: [], note: 'הבקשה לא נמצאה' };
        var g = new GlideRecord(this.P + 'time_card');
        g.addQuery('task', ritmId);
        g.addQuery('report_type', 'freeze');
        g.query();
        while (g.next()) { g.setValue('report_type', 'absence'); g.update(); }
        var uncovered = [];
        for (var i = 0; i < ctx.items.length; i++) if (!this.CV.isExecuted(ctx.items[i].item_id)) uncovered.push(ctx.items[i].task.number);
        var complete = uncovered.length === 0;
        return { complete: complete, uncovered: uncovered, note: complete ? 'כל המשימות הועברו למחליפים. ההיעדרות נרשמה.' : 'תקופת ההיעדרות הסתיימה ללא החלפה עבור: ' + uncovered.join(', ') };
    },

    /* Close the RITM; state values come from sys_choice */
    closeRitm: function (ritmId, complete, note) {
        var r = new GlideRecord('sc_req_item');
        if (!r.get(ritmId)) return { ok: false };
        // R4-10: replay-safe — a request already closed (e.g. finished right after the last decision) is not closed twice
        if (r.getValue('active') != '1') return { ok: true, state: r.getValue('state'), already: true };
        var st = this.S.states();
        var val = complete ? st['Closed Complete'] : st['Closed Incomplete'];
        if (note) r.work_notes = note;
        if (val) r.setValue('state', val);
        r.update();
        this._closeRequestIfDone(r, complete);
        return { ok: !!val, state: val };
    },

    /* F: "RITM נסגר ואחריו REQ בהתאם למצבו" — close the REQ once none of its RITMs is active.
     * request_state values are read from sys_choice; rejected approval → closed_rejected. */
    _closeRequestIfDone: function (ritm, complete) {
        var reqId = ritm.getValue('request');
        if (!reqId) return;
        var open = new GlideRecord('sc_req_item');
        open.addQuery('request', reqId);
        open.addQuery('active', true);
        open.setLimit(1);
        open.query();
        if (open.hasNext()) return;
        var rejected = false, ap = new GlideRecord('sysapproval_approver');
        ap.addQuery('sysapproval', ritm.getUniqueValue());
        ap.addQuery('state', 'rejected');
        ap.setLimit(1);
        ap.query();
        if (ap.hasNext()) rejected = true;
        var want = rejected ? 'closed_rejected' : complete ? 'closed_complete' : 'closed_incomplete';
        var ch = new GlideRecord('sys_choice');
        ch.addQuery('name', 'sc_request');
        ch.addQuery('element', 'request_state');
        ch.addQuery('value', want);
        ch.setLimit(1);
        ch.query();
        if (!ch.hasNext()) return;
        var req = new GlideRecord('sc_request');
        if (!req.get(reqId)) return;
        var st = this.S.states();
        req.setValue('request_state', want);
        var taskState = complete && !rejected ? st['Closed Complete'] : st['Closed Incomplete'];
        if (taskState) req.setValue('state', taskState);
        req.update();
    },

    workNote: function (ritmId, note) {
        var r = new GlideRecord('sc_req_item');
        if (!note || !r.get(ritmId)) return;
        r.work_notes = note;
        r.update();
    },

    /* Steps 5–6: Agent 1 (formal) + Agent 2, or degraded mode (§6) */
    analyze: function (ritmId) {
        var R = new ContinuityAgentRunner();
        var a1 = R.run('agent1', { mode: 'formal', ritm_sys_id: ritmId }, 120);
        if (!a1.ok) a1 = R.run('agent1', { mode: 'formal', ritm_sys_id: ritmId }, 120); // retry once
        if (!a1.ok || a1.degraded) { this.workNote(ritmId, 'הניתוח האוטומטי אינו זמין. המשימות זוהו לפי השעות המתוכננות.'); return { ok: true, degraded: true }; }
        var a2 = R.run('agent2', { ritm_sys_id: ritmId }, 120);
        if (!a2.ok) a2 = R.run('agent2', { ritm_sys_id: ritmId }, 120);
        if (!a2.ok || a2.degraded) { this.workNote(ritmId, 'ההמלצות אינן זמינות כרגע. המחליפים מוצגים לפי שעות פנויות.'); return { ok: true, degraded: true }; }
        return { ok: true, degraded: false };
    },

    /* Step 8: Agent 3 (execution + handover), or the deterministic engine in degraded mode */
    executeDecided: function (ritmId) {
        var R = new ContinuityAgentRunner();
        if (R.available()) {
            var a3 = R.run('agent3', { ritm_sys_id: ritmId }, 120);
            if (a3.ok && !a3.degraded) return { ok: true, degraded: false };
        }
        new ContinuityExecution().executeRun(ritmId);
        this.workNote(ritmId, 'ההחלפה בוצעה ללא סוכן AI');
        return { ok: true, degraded: true };
    },

    /* R4-10 — a RITM decision is executed right after it is approved (C-12), through the same path as step 8:
     * Agent 3 for the single item (execution + handover), or the engine alone in degraded mode.
     * The Flow loop stays as the fallback executor and the period-end closer; the engine's claim prevents a double run. */
    executeItemNow: function (itemId) {
        var R = new ContinuityAgentRunner();
        if (R.available()) {
            var a3 = R.run('agent3', { item_id: itemId }, 120);
            if (a3.ok && !a3.degraded) return { degraded: false };
        }
        new ContinuityExecution().executeItem(itemId);
        return { degraded: true };
    },

    /* R4-10 — when every item is executed, finish the request at once (FL-3 + close). Replay-safe: the Flow's own
     * finalize later finds the request closed and writes nothing. */
    finishIfDone: function (ritmId) {
        var s = this.runStatus(ritmId);
        if (!s.all_executed || !s.ritm_active) return { finished: false };
        var fin = this.finalize(ritmId);
        this.closeRitm(ritmId, fin.complete, fin.note);
        return { finished: true };
    },

    type: 'ContinuityFlowSupport'
};
