/* Phase 11 — the ONLY component that writes transfers (EWT + work Time Cards).
 * D-9' (U-1): Transfer = move of the planned share.
 *   (a) add the placed hours to the replacement's work cards on the item days (create EWT / cards if missing;
 *       an existing EWT keeps its is_replacement, D-5)
 *   (b) reduce the absent employee's work cards on the same task by the same total, from the LATEST day backward,
 *       never below 0; if the absent employee has fewer hours than transferred -> blocked.
 * freeze / absence cards are never touched. No setWorkflow(false): VAL-1/2/6 and ROL-1/2 must run.
 * Every attempt is logged (exec_claim, transfer_hours, exec_item). */
var ContinuityExecution = Class.create();
ContinuityExecution.prototype = {
    P: 'x_2326042_contin_',
    EPS: 0.001,

    initialize: function () {
        this.CV = new ContinuityCoverage();
        this.ST = this.CV.ST;
        this.D = this.CV.D;
        /* TEST-ONLY fault injection (POC, not part of the hackathon build): property x_2326042_contin.test.fail_transfer
         * = "<item_id>#<replacement user sys_id>" makes ONLY that replacement row of that item throw after its first writes,
         * to prove the §4.4 per-row restore. Empty (default) = no effect. Admin-only (sys_properties); no UI / REST sets it. */
        this._fault = String(gs.getProperty('x_2326042_contin.test.fail_transfer', '') || '');
    },

    /* true if a transfer_hours success row exists for the item's latest success decision */
    isExecuted: function (itemId) {
        var dec = this.ST.decision(itemId);
        if (!dec) return false;
        var xs = this.ST.transfers(itemId);
        for (var i = 0; i < xs.length; i++) if (xs[i].after && xs[i].after.decision_id == dec.sys_id) return true;
        return false;
    },

    executeRun: function (ritmId) {
        var res = { executed: [], already_done: [], blocked: [], failed: [], undecided: [] };
        var ctx = this.CV.ritmContext(ritmId);
        if (!ctx) return res;
        for (var i = 0; i < ctx.items.length; i++) {
            var id = ctx.items[i].item_id;
            if (!this.ST.decision(id)) { res.undecided.push(id); continue; }
            var r = this.executeItem(id);
            if (r.status == 'success') res.executed.push(id);
            else if (r.status == 'already_done') res.already_done.push(id);
            else if (r.status == 'blocked') res.blocked.push({ item_id: id, messages: r.messages });
            else res.failed.push({ item_id: id, messages: r.messages });
        }
        return res;
    },

    _log: function (base, extra) {
        var row = {};
        for (var k in base) row[k] = base[k];
        for (var j in extra) row[j] = extra[j];
        return this.ST.append(row);
    },

    /* HF-08: the engine writes on behalf of the approving department head; the work-management scope guard (SEC-1)
     * applies to direct edits by business users, not to this approved, validated execution. */
    executeItem: function (itemId) {
        return new ContinuityWorkGuard().engine(function () { return this._executeItem(itemId); }, this);
    },

    _executeItem: function (itemId) {
        var p = this.ST.parseItem(itemId);
        if (!p) return { status: 'blocked', messages: ['מזהה פריט לא תקין'] };
        var dec = this.ST.decision(itemId);
        var base = {
            run_id: dec ? dec.run_id : (p.mode == 'ritm' ? 'ritm:' + p.ritm : this.ST.manualRunId(p.user)),
            absence_ritm: p.mode == 'ritm' ? p.ritm : '', source_table: this.P + 'project_task', source_sys_id: p.task,
            target_user: dec ? dec.target_user : p.user
        };
        var blocked = function (self, msg) {
            self._log(base, { action_type: 'exec_item', outcome: 'blocked', error: msg, idempotency_key: 'item-x:' + gs.generateGUID(), after_snapshot: { item_id: itemId } });
            return { status: 'blocked', messages: [msg] };
        };
        // 1 decision
        if (!dec || !dec.after || !dec.after.allocation) return blocked(this, 'אין החלטה מאושרת');
        base.approved_by = dec.approved_by; base.approved_at = dec.approved_at; base.approved_selection_signature = dec.signature;
        var alloc = dec.after.allocation;
        // 2 signature
        if (this.CV.signature(itemId, alloc) != dec.signature) return blocked(this, 'חתימת הבחירה אינה תואמת');
        // 3 already executed
        if (this.isExecuted(itemId)) return { status: 'already_done', messages: [] };
        // 4 source must be a Project Task (Open Decision #8)
        var task = new GlideRecord(this.P + 'project_task');
        if (!task.get(p.task)) return blocked(this, 'מקור שאינו משימת פרויקט אינו נתמך לביצוע');
        // 5 re-validate with current data
        var item = this.CV.getItem(itemId);
        if (!item) return blocked(this, 'הפריט אינו קיים עוד בנתונים הנוכחיים');
        var absentEwt = this._absentEwt(item);
        var required = parseFloat(dec.after.required_hours !== undefined ? dec.after.required_hours : item.required_hours);
        if (!absentEwt || Math.abs(parseFloat(absentEwt.getValue('planned_hours') || '0') - required) > this.EPS) return blocked(this, 'השעות המתוכננות של העובד הנעדר השתנו מאז ההחלטה');
        var total = 0, k;
        for (k = 0; k < alloc.length; k++) total += parseFloat(alloc[k].hours);
        if (Math.abs(total - required) > this.EPS) return blocked(this, 'סך השעות חייב להיות שווה לדרישה');
        this.CV.C.reset();
        var sp = this.CV.split(alloc, item.days);
        if (!sp.ok) {
            var f = sp.failures[0], pr = this.CV.C.profile(f.user_sys_id);
            return blocked(this, 'אין מספיק שעות פנויות ב-' + this.D.dmy(f.date) + ' עבור ' + (pr ? pr.name : f.user_sys_id));
        }
        // 6 claim
        var claim = this._log(base, { action_type: 'exec_claim', outcome: 'success', idempotency_key: 'claim:' + dec.sys_id, after_snapshot: { item_id: itemId, decision_id: dec.sys_id } });
        if (!claim || claim.existing) return { status: 'already_done', messages: [] };
        // 7 writes per replacement row
        var done = [];
        for (k = 0; k < alloc.length; k++) {
            var row = alloc[k], res;
            try {
                res = this._transferRow(item, task, absentEwt, row, dec);
            } catch (e) {
                res = { ok: false, error: String(e && e.message ? e.message : e), before: this._lastBefore || {}, after: this._lastAfter || {} };
            }
            if (!res.ok) {
                this._log(base, { action_type: 'transfer_hours', outcome: 'failed', target_user: row.user_sys_id, source_table: this.P + 'employee_work_time', source_sys_id: res.ewt || '', error: res.error, idempotency_key: 'xfer-fail:' + gs.generateGUID(), before_snapshot: res.before, after_snapshot: res.after });
                var msg = res.error + (done.length ? ' | הושלמו קודם: ' + done.join(', ') : '');
                this._log(base, { action_type: 'exec_item', outcome: 'failed', error: msg, idempotency_key: 'item-x:' + gs.generateGUID(), after_snapshot: { item_id: itemId, completed: done } });
                return { status: 'failed', messages: [msg] };
            }
            this._log(base, { action_type: 'transfer_hours', outcome: 'success', target_user: row.user_sys_id, source_table: this.P + 'employee_work_time', source_sys_id: res.ewt, idempotency_key: 'xfer:' + dec.sys_id + ':' + row.user_sys_id, before_snapshot: res.before, after_snapshot: res.after });
            done.push(this.CV.C.profile(row.user_sys_id) ? this.CV.C.profile(row.user_sys_id).name : row.user_sys_id);
        }
        // 8 summary
        var rows = [];
        for (k = 0; k < alloc.length; k++) rows.push({ user: alloc[k].user_sys_id, hours: alloc[k].hours });
        this._log(base, { action_type: 'exec_item', outcome: 'success', idempotency_key: 'item:' + dec.sys_id, after_snapshot: { item_id: itemId, decision_id: dec.sys_id, rows: rows } });
        return { status: 'success', messages: [] };
    },

    _absentEwt: function (item) {
        var e = new GlideRecord(this.P + 'employee_work_time');
        if (item.ewt && e.get(item.ewt)) return e;
        e = new GlideRecord(this.P + 'employee_work_time');
        e.addQuery('employee', item.absent_user);
        e.addQuery('resource_plan.project_task', item.task_sys_id);
        e.setLimit(1);
        e.query();
        return e.next() ? e : null;
    },

    _cardsOf: function (ewtId) {
        var a = [], g = new GlideRecord(this.P + 'time_card');
        g.addQuery('employee_work_time', ewtId);
        g.addQuery('report_type', 'work');
        g.orderByDesc('week_start');
        g.query();
        while (g.next()) {
            var c = { sys_id: g.getUniqueValue(), week_start: g.getValue('week_start'), h: {} };
            for (var i = 0; i < 7; i++) c.h[this.D.DAYS[i]] = parseFloat(g.getValue(this.D.DAYS[i]) || '0');
            a.push(c);
        }
        return a;
    },

    _setDay: function (cardId, field, value) {
        var g = new GlideRecord(this.P + 'time_card');
        if (!g.get(cardId)) throw new Error('כרטיס שעות לא נמצא');
        g.setValue(field, value);
        if (!g.update()) throw new Error('עדכון כרטיס השעות נכשל');
    },

    _transferRow: function (item, task, absentEwt, row, dec) {
        var hours = parseFloat(row.hours), changes = [], created = [], i, j;
        this.CV.C.reset();
        var place = this.CV.place(row.user_sys_id, hours, item.days);
        if (!place.ok) return { ok: false, error: 'אין מספיק שעות פנויות עבור המחליף', before: {}, after: {} };
        // absent hours available on the task (D-9' b)
        var absentCards = this._cardsOf(absentEwt.getUniqueValue()), absentTotal = 0;
        for (i = 0; i < absentCards.length; i++) for (j = 0; j < 7; j++) absentTotal += absentCards[i].h[this.D.DAYS[j]];
        if (absentTotal + this.EPS < hours) return { ok: false, error: 'לעובד הנעדר אין מספיק שעות מתוכננות במשימה', before: {}, after: {} };
        // a — before snapshot
        var repEwt = new GlideRecord(this.P + 'employee_work_time');
        repEwt.addQuery('resource_plan', absentEwt.getValue('resource_plan'));
        repEwt.addQuery('employee', row.user_sys_id);
        repEwt.setLimit(1);
        repEwt.query();
        var hadEwt = repEwt.next();
        // deep copy: absentCards is mutated by the reduction below, the before snapshot must keep the pre-transfer values
        var before = JSON.parse(JSON.stringify({ item_id: item.item_id, task_sys_id: item.task_sys_id, absent: { user: item.absent_user, ewt: absentEwt.getUniqueValue(), cards: absentCards }, replacement: { user: row.user_sys_id, ewt: hadEwt ? repEwt.getUniqueValue() : '', cards: hadEwt ? this._cardsOf(repEwt.getUniqueValue()) : [] } }));
        this._lastBefore = before;
        try {
            // b — replacement EWT
            var repId;
            if (hadEwt) repId = repEwt.getUniqueValue();
            else {
                var ne = new GlideRecord(this.P + 'employee_work_time');
                ne.initialize();
                ne.setValue('resource_plan', absentEwt.getValue('resource_plan'));
                ne.setValue('employee', row.user_sys_id);
                ne.setValue('is_replacement', true);
                repId = ne.insert();
                if (!repId) throw new Error('יצירת זמן עבודה למחליף נכשלה');
                created.push({ table: 'employee_work_time', id: repId });
            }
            // d — add placed hours to the replacement's work cards (item days, earliest first)
            for (i = 0; i < place.parts.length; i++) {
                var d = place.parts[i].date, ws = this.D.weekStart(d), fld = this.D.dayField(d);
                var rc = new GlideRecord(this.P + 'time_card');
                rc.addQuery('employee_work_time', repId);
                rc.addQuery('week_start', ws);
                rc.addQuery('report_type', 'work');
                rc.setLimit(1);
                rc.query();
                if (rc.next()) {
                    var old = parseFloat(rc.getValue(fld) || '0');
                    changes.push({ id: rc.getUniqueValue(), field: fld, old: old });
                    this._setDay(rc.getUniqueValue(), fld, old + place.parts[i].hours);
                } else {
                    var nc = new GlideRecord(this.P + 'time_card');
                    nc.initialize();
                    nc.setValue('user', row.user_sys_id);
                    nc.setValue('task', item.task_sys_id);
                    nc.setValue('employee_work_time', repId);
                    nc.setValue('week_start', ws);
                    nc.setValue('report_type', 'work');
                    for (j = 0; j < 7; j++) nc.setValue(this.D.DAYS[j], 0);
                    nc.setValue(fld, place.parts[i].hours);
                    var ncId = nc.insert();
                    if (!ncId) throw new Error('יצירת כרטיס שעות למחליף נכשלה');
                    created.push({ table: 'time_card', id: ncId });
                }
            }
            // R4-12 — capacity guard against concurrent executions in other sessions: the placement above was checked BEFORE
            // writing; re-read the replacement's day totals AFTER the write (other sessions' writes are committed by now).
            // If any placed day is over the person's daily maximum, this row is restored (§4.4) and reported as failed.
            // Two racing executions can therefore never both keep an over-capacity day.
            this.CV.C.reset();
            for (i = 0; i < place.parts.length; i++) {
                var dd = place.parts[i].date;
                if (this.CV.C.capacity(row.user_sys_id, dd) - this.CV.C.dayHours(row.user_sys_id, dd).work < -this.EPS) {
                    var pf = this.CV.C.profile(row.user_sys_id);
                    throw new Error('השעות הפנויות של ' + (pf ? pf.name : row.user_sys_id) + ' ב-' + this.D.dmy(dd) + ' כבר נוצלו בהחלפה אחרת');
                }
            }
            if (this._fault && this._fault == item.item_id + '#' + row.user_sys_id) throw new Error('הזרקת כשל לבדיקה (x_2326042_contin.test.fail_transfer)');
            // c — reduce the absent employee's work cards from the LATEST day backward
            var rem = hours;
            for (i = 0; i < absentCards.length && rem > this.EPS; i++) {
                for (j = 6; j >= 0 && rem > this.EPS; j--) {
                    var f2 = this.D.DAYS[j], have = absentCards[i].h[f2];
                    if (have <= 0) continue;
                    var take = Math.min(have, rem);
                    changes.push({ id: absentCards[i].sys_id, field: f2, old: have });
                    this._setDay(absentCards[i].sys_id, f2, Math.round((have - take) * 100) / 100);
                    absentCards[i].h[f2] = have - take;
                    rem -= take;
                }
            }
            if (rem > this.EPS) throw new Error('לעובד הנעדר אין מספיק שעות מתוכננות במשימה');
            // f — after snapshot
            var after = { item_id: item.item_id, task_sys_id: item.task_sys_id, decision_id: dec.sys_id, hours: hours, days: place.parts, absent: { user: item.absent_user, ewt: absentEwt.getUniqueValue(), cards: this._cardsOf(absentEwt.getUniqueValue()) }, replacement: { user: row.user_sys_id, ewt: repId, created: !hadEwt, cards: this._cardsOf(repId) } };
            this._lastAfter = after;
            return { ok: true, ewt: repId, before: before, after: after };
        } catch (e) {
            // §4.4 restore everything changed in this row
            for (i = changes.length - 1; i >= 0; i--) { try { this._setDay(changes[i].id, changes[i].field, changes[i].old); } catch (x) {} }
            for (i = created.length - 1; i >= 0; i--) {
                var del = new GlideRecord(this.P + created[i].table);
                if (del.get(created[i].id)) del.deleteRecord();
            }
            return { ok: false, error: String(e && e.message ? e.message : e), ewt: '', before: before, after: { restored: true } };
        }
    },

    type: 'ContinuityExecution'
};
