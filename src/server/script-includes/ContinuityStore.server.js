/* Phase 10 §4.4 — Action Log persistence (D-8). Append-only: insert, never update or delete.
 * item_id: '<ritm_sys_id>:<task_sys_id>' (RITM) or 'manual:<user_sys_id>:<task_sys_id>' (manual).
 * run_id : 'ritm:<ritm_sys_id>' or 'manual:<user_sys_id>:<YYYYMMDD>'. */
var ContinuityStore = Class.create();
ContinuityStore.prototype = {
    T: 'x_2326042_contin_action_log',
    TASK: 'x_2326042_contin_project_task',

    initialize: function () {},

    parseItem: function (itemId) {
        var p = String(itemId || '').split(':');
        if (p.length == 3 && p[0] == 'manual') return { mode: 'manual', user: p[1], task: p[2], ritm: '', runPrefix: 'manual:' + p[1] + ':' };
        if (p.length == 2 && /^[0-9a-f]{32}$/.test(p[0]) && /^[0-9a-f]{32}$/.test(p[1])) return { mode: 'ritm', ritm: p[0], task: p[1], user: '', runPrefix: 'ritm:' + p[0] };
        return null;
    },

    manualRunId: function (userId) {
        return 'manual:' + userId + ':' + new ContinuityDates().today().replace(/-/g, '');
    },

    _json: function (v) {
        if (v === undefined || v === null) return '';
        return typeof v == 'string' ? v : JSON.stringify(v);
    },

    _row: function (g) {
        var parse = function (s) { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };
        return {
            sys_id: g.getUniqueValue(), run_id: g.getValue('run_id'), action_type: g.getValue('action_type'),
            outcome: g.getValue('outcome'), source_table: g.getValue('source_table'), source_sys_id: g.getValue('source_sys_id'),
            target_user: g.getValue('target_user'), approved_by: g.getValue('approved_by'), approved_at: g.getValue('approved_at'),
            signature: g.getValue('approved_selection_signature'), executed_by: g.getValue('executed_by'),
            executed_at: g.getValue('executed_at'), created: g.getValue('sys_created_on'), error: g.getValue('error'),
            idempotency_key: g.getValue('idempotency_key'), absence_ritm: g.getValue('absence_ritm'),
            before: parse(g.getValue('before_snapshot')), after: parse(g.getValue('after_snapshot'))
        };
    },

    byKey: function (key) {
        if (!key) return null;
        var g = new GlideRecord(this.T);
        g.addQuery('idempotency_key', key);
        g.setLimit(1);
        g.query();
        return g.next() ? this._row(g) : null;
    },

    /* Inserts one row; if the idempotency_key exists, returns the existing row instead */
    append: function (row) {
        var ex = this.byKey(row.idempotency_key);
        if (ex) { ex.existing = true; return ex; }
        var g = new GlideRecord(this.T);
        g.initialize();
        var f = ['run_id', 'absence_ritm', 'source_table', 'source_sys_id', 'action_type', 'target_user', 'approved_by',
            'approved_at', 'approved_selection_signature', 'executed_by', 'outcome', 'error', 'idempotency_key'];
        for (var i = 0; i < f.length; i++) if (row[f[i]] !== undefined && row[f[i]] !== null) g.setValue(f[i], row[f[i]]);
        g.setValue('executed_by', row.executed_by || gs.getUserID());
        g.setValue('executed_at', row.executed_at || new GlideDateTime().getValue());
        g.setValue('before_snapshot', this._json(row.before_snapshot));
        g.setValue('after_snapshot', this._json(row.after_snapshot));
        var id = g.insert();
        if (!id) {
            var again = this.byKey(row.idempotency_key); // lost a race on the unique key
            if (again) { again.existing = true; return again; }
            return null;
        }
        var r = new GlideRecord(this.T);
        r.get(id);
        var out = this._row(r);
        out.existing = false;
        return out;
    },

    /* Rows (newest first) */
    rows: function (q) {
        var a = [], g = new GlideRecord(this.T);
        if (q.run_id) g.addQuery('run_id', q.run_id);
        if (q.run_prefix) g.addQuery('run_id', 'STARTSWITH', q.run_prefix);
        if (q.action_type) g.addQuery('action_type', q.action_type);
        if (q.action_prefix) g.addQuery('action_type', 'STARTSWITH', q.action_prefix);
        if (q.outcome) g.addQuery('outcome', q.outcome);
        if (q.source_sys_id) g.addQuery('source_sys_id', q.source_sys_id);
        if (q.target_user) g.addQuery('target_user', q.target_user);
        if (q.absence_ritm) g.addQuery('absence_ritm', q.absence_ritm);
        g.orderByDesc('sys_created_on');
        g.orderByDesc('executed_at');
        if (q.limit) g.setLimit(q.limit);
        g.query();
        while (g.next()) a.push(this._row(g));
        return a;
    },

    latest: function (runId, actionType, taskId) {
        var r = this.rows({ run_id: runId, action_type: actionType, source_sys_id: taskId || undefined, outcome: 'success', limit: 1 });
        return r.length ? r[0] : null;
    },

    /* Items of the latest scan_items row of run ritm:<ritmId> */
    items: function (ritmId) {
        var r = this.latest('ritm:' + ritmId, 'scan_items');
        return r && r.after && r.after.items ? r.after.items : null;
    },

    scanRow: function (runId) {
        return this.latest(runId, 'scan_items');
    },

    _forItem: function (itemId, actionType, outcome) {
        var it = this.parseItem(itemId);
        if (!it) return [];
        var q = { action_type: actionType, source_sys_id: it.task, outcome: outcome };
        if (it.mode == 'ritm') q.run_id = it.runPrefix; else q.run_prefix = it.runPrefix;
        var rows = this.rows(q), out = [];
        for (var i = 0; i < rows.length; i++) if (rows[i].after && rows[i].after.item_id == itemId) out.push(rows[i]);
        return out;
    },

    candidates: function (itemId) {
        var r = this._forItem(itemId, 'match_candidates', 'success');
        return r.length ? r[0].after : null;
    },

    /* Latest allocation_approved success row (or null) */
    decision: function (itemId) {
        var r = this._forItem(itemId, 'allocation_approved', 'success');
        return r.length ? r[0] : null;
    },

    /* transfer_hours success rows of an item (any decision) */
    transfers: function (itemId) {
        var it = this.parseItem(itemId);
        if (!it) return [];
        var q = { action_type: 'transfer_hours', outcome: 'success' };
        if (it.mode == 'ritm') q.run_id = it.runPrefix; else q.run_prefix = it.runPrefix;
        var rows = this.rows(q), out = [];
        for (var i = 0; i < rows.length; i++) if (rows[i].after && rows[i].after.item_id == itemId) out.push(rows[i]);
        return out;
    },

    type: 'ContinuityStore'
};
