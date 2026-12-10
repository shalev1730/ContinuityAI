/* Phase 10 §4.3 — absence status (D-1) + RITM reading helpers (variables, approvals, uiPhase §7.2).
 * D-1: lists/badges/cards use 'absence' cards only; alerts and Manual Continuty use 'absence' OR 'freeze'. */
var ContinuityStatus = Class.create();
ContinuityStatus.prototype = {
    P: 'x_2326042_contin_',
    ITEM_NAME: 'בקשת היעדרות',
    PHASE_LABEL: {
        pending_approval: 'ממתין לאישור',
        replacement_review: 'החלפות לבדיקה',
        completed: 'הושלם',
        rejected: 'נדחה',
        other: 'בעיבוד'
    },

    initialize: function (capacity) {
        this.D = new ContinuityDates();
        this.C = capacity || new ContinuityCapacity();
        this._state = null;
        this._item = undefined;
    },

    /* ---------- absence periods ---------- */

    /* Days (sorted) with hours > 0 on cards of the given report types */
    _days: function (userId, types) {
        var set = {}, g = new GlideRecord(this.P + 'time_card');
        g.addQuery('user', userId);
        g.addQuery('report_type', 'IN', types.join(','));
        g.query();
        while (g.next()) {
            var ws = g.getValue('week_start');
            for (var i = 0; i < 7; i++) if (parseFloat(g.getValue(this.D.DAYS[i]) || '0') > 0) set[this.D.addDays(ws, i)] = true;
        }
        var a = [];
        for (var k in set) a.push(k);
        a.sort();
        return a;
    },

    /* Merged consecutive-workday periods [{from,to}] */
    periods: function (userId, types) {
        var days = this._days(userId, types), out = [], cur = null;
        for (var i = 0; i < days.length; i++) {
            var d = days[i];
            if (cur) {
                var gapOnlyNonWork = true;
                for (var x = this.D.addDays(cur.to, 1); x < d; x = this.D.addDays(x, 1)) if (this.C.isWorkday(userId, x)) { gapOnlyNonWork = false; break; }
                if (gapOnlyNonWork) { cur.to = d; continue; }
                out.push(cur);
            }
            cur = { from: d, to: d };
        }
        if (cur) out.push(cur);
        return out;
    },

    /* D-1 list meaning */
    listStatus: function (userId) {
        var t = this.D.today(), ps = this.periods(userId, ['absence']), next = null;
        for (var i = 0; i < ps.length; i++) {
            if (ps[i].from <= t && t <= ps[i].to) return { status: 'absent_now', from: ps[i].from, to: ps[i].to };
            if (ps[i].from > t && (!next || ps[i].from < next.from)) next = ps[i];
        }
        if (next) return { status: 'absent_future', from: next.from, to: next.to };
        return { status: 'available' };
    },

    /* D-1 continuity meaning */
    continuityAbsent: function (userId, d) {
        var h = this.C.dayHours(userId, d);
        return h.freeze + h.absence > 0;
    },

    /* freeze/absence days from a date on (sorted) */
    continuityDaysFrom: function (userId, from) {
        var all = this._days(userId, ['freeze', 'absence']), r = [];
        for (var i = 0; i < all.length; i++) if (all[i] >= from) r.push(all[i]);
        return r;
    },

    /* ---------- RITM helpers ---------- */

    itemId: function () {
        if (this._item !== undefined) return this._item;
        var c = new GlideRecord('sc_cat_item');
        c.addQuery('name', this.ITEM_NAME);
        c.setLimit(1);
        c.query();
        this._item = c.next() ? c.getUniqueValue() : '';
        return this._item;
    },

    /* RITM state values, read from sys_choice (never assumed) */
    states: function () {
        if (this._state) return this._state;
        var s = {}, ch = new GlideRecord('sys_choice');
        ch.addQuery('name', 'IN', 'sc_req_item,task');
        ch.addQuery('element', 'state');
        ch.addQuery('language', 'en');
        ch.addQuery('label', 'IN', 'Closed Complete,Closed Incomplete,Closed Skipped,Work in Progress,Open,Pending');
        ch.orderBy('name'); // sc_req_item rows override task rows
        ch.query();
        while (ch.next()) s[ch.getValue('label')] = ch.getValue('value');
        this._state = s;
        return s;
    },

    ritmRecord: function (ritmId) {
        var r = new GlideRecord('sc_req_item');
        return r.get(ritmId) && r.getValue('cat_item') == this.itemId() ? r : null;
    },

    ritmInfo: function (r) {
        var v = r.variables;
        var reasonVal = v.absence_reason ? String(v.absence_reason) : '';
        var reasonLbl = v.absence_reason ? String(v.absence_reason.getDisplayValue()) : '';
        return {
            sys_id: r.getUniqueValue(),
            number: r.getValue('number'),
            absent_user: v.absent_user ? String(v.absent_user) : '',
            absent_name: v.absent_user ? String(v.absent_user.getDisplayValue()) : '',
            start: v.start_date ? String(v.start_date) : '',
            end: v.end_date ? String(v.end_date) : '',
            reason: { value: reasonVal, label: reasonLbl },
            // HF-01: the employee's free-text description from the existing catalog variable (empty when not entered)
            description: v.absence_description ? String(v.absence_description) : '',
            state: r.getValue('state'),
            stateLabel: r.state.getDisplayValue(),
            active: r.getValue('active') == '1',
            request: r.getValue('request'),
            opened_at: r.getValue('opened_at') || r.getValue('sys_created_on')
        };
    },

    approvals: function (ritmId) {
        var a = [], g = new GlideRecord('sysapproval_approver');
        g.addQuery('sysapproval', ritmId);
        g.orderBy('sys_created_on');
        g.query();
        while (g.next()) a.push({ sys_id: g.getUniqueValue(), state: g.getValue('state'), approver: g.getValue('approver'), approver_name: g.approver.getDisplayValue(), updated: g.getValue('sys_updated_on'), created: g.getValue('sys_created_on') });
        return a;
    },

    /* §7.2 — first match wins. itemCount: number of items of the RITM (Phase 10 §6.3) */
    uiPhase: function (info, approvals, itemCount) {
        var st = this.states();
        if (info.state == st['Closed Complete']) return 'completed';
        var rejected = false, requested = false, approved = false;
        for (var i = 0; i < approvals.length; i++) {
            if (approvals[i].state == 'rejected') rejected = true;
            if (approvals[i].state == 'requested') requested = true;
            if (approvals[i].state == 'approved') approved = true;
        }
        if (rejected || info.state == st['Closed Incomplete'] || info.state == st['Closed Skipped']) return 'rejected';
        if (requested) return 'pending_approval';
        if (approved && info.active && itemCount > 0) return 'replacement_review';
        return 'other';
    },

    phaseStatus: function (phase) {
        return { value: phase, label: this.PHASE_LABEL[phase] || this.PHASE_LABEL.other };
    },

    /* Department head of a user's profile department (sys_id) */
    deptHeadOf: function (userId) {
        var p = this.C.profile(userId);
        if (!p || !p.department) return '';
        var d = new GlideRecord('cmn_department');
        return d.get(p.department) ? (d.getValue('dept_head') || '') : '';
    },

    type: 'ContinuityStatus'
};
