/* HF-08 — server-side scope guard for direct work management by business users (forms, lists, Table API).
 * Called by the before Business Rule SEC-1 on Project Task, Resource Plan, Employee Work Time and Time Card.
 * ACLs decide whether a user may open / change a record (its STORED values); this guard checks the values being SAVED,
 * so a record cannot be created in, or re-assigned to / from, a group or employee outside the user's scope.
 * Not checked: admin (existing rights) and the Continuity engine (Phase 11 execution, Phase 13 freeze / absence cards),
 * which writes on behalf of the approving department head inside engine() below. */
var ContinuityWorkGuard = Class.create();
ContinuityWorkGuard.prototype = {
    P: 'x_2326042_contin_',
    KEY: 'x_2326042_contin.engine',

    initialize: function () {},

    /* Runs fn as the Continuity engine (nesting-safe: the previous marker is restored). The marker lives in the server
     * session only for the duration of the call; no client API can set it. */
    engine: function (fn, self) {
        var s = gs.getSession(), prev = String(s.getClientData(this.KEY) || '');
        s.putClientData(this.KEY, '1');
        try {
            return fn.call(self);
        } finally {
            s.putClientData(this.KEY, prev);
        }
    },

    _isEngine: function () {
        return String(gs.getSession().getClientData(this.KEY) || '') == '1';
    },

    _groupOfPlan: function (planId) {
        var g = new GlideRecord(this.P + 'resource_plan');
        return planId && g.get(planId) ? g.getValue('assignment_group') || '' : '';
    },

    _groupOfEwt: function (ewtId) {
        var g = new GlideRecord(this.P + 'employee_work_time');
        return ewtId && g.get(ewtId) ? this._groupOfPlan(g.getValue('resource_plan')) : '';
    },

    /* '' = allowed, otherwise the Hebrew error to show */
    check: function (table, current, previous) {
        if (gs.hasRole('admin') || this._isEngine()) return '';
        var A = new ContinuityAccess(), upd = current.operation() == 'update';
        var NO = 'אין הרשאה לבצע פעולה זו מחוץ לתחום האחריות שלך';
        var val = function (gr, f) { return gr ? gr.getValue(f) || '' : ''; };
        if (table == this.P + 'project_task') {
            if (!A.canManageGroup(val(current, 'assignment_group'))) return 'יש לבחור קבוצת ביצוע שבאחריותך';
            if (upd && previous && !A.canManageGroup(val(previous, 'assignment_group'))) return NO;
            return '';
        }
        if (table == this.P + 'resource_plan') {
            // VAL-5 (order 100) already copied the group from the task
            if (!A.canManageGroup(val(current, 'assignment_group'))) return 'יש לבחור משימה בקבוצה שבאחריותך';
            if (upd && previous && !A.canManageGroup(val(previous, 'assignment_group'))) return NO;
            return '';
        }
        if (table == this.P + 'employee_work_time') {
            // the replacement flag is set ONLY by the approved execution (Phase 11) — it bypasses VAL-6 and opens C-13
            var flag = String(current.getValue('is_replacement')) == '1' || String(current.getValue('is_replacement')) == 'true';
            if ((!upd && flag) || (upd && current.is_replacement.changes())) return 'סימון "מחליף" נקבע רק בתהליך ההחלפה המאושר';
            if (!A.canManageGroup(this._groupOfPlan(val(current, 'resource_plan')))) return 'יש לבחור תוכנית משאבים בקבוצה שבאחריותך';
            if (!A.canManageUser(val(current, 'employee'))) return 'ניתן להקצות רק עובדים שבאחריותך';
            if (upd && previous && (!A.canManageGroup(this._groupOfPlan(val(previous, 'resource_plan'))) || !A.canManageUser(val(previous, 'employee')))) return NO;
            return '';
        }
        if (table == this.P + 'time_card') {
            // freeze / absence cards are written only by the absence process (Phase 13)
            if (val(current, 'report_type') != 'work' || (upd && previous && val(previous, 'report_type') != 'work')) return 'ניתן לנהל כאן רק כרטיסי עבודה. אי-זמינות מנוהלת בתהליך בקשת ההיעדרות';
            if (!A.canManageUser(val(current, 'user')) || !A.canManageGroup(this._groupOfEwt(val(current, 'employee_work_time')))) return 'ניתן לדווח שעות רק להקצאות שבאחריותך';
            if (upd && previous && (!A.canManageUser(val(previous, 'user')) || !A.canManageGroup(this._groupOfEwt(val(previous, 'employee_work_time'))))) return NO;
            return '';
        }
        return '';
    },

    type: 'ContinuityWorkGuard'
};
