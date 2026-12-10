(function (outputs, steps, params, stepResult, assertEqual) {
    var P = 'x_2326042_contin_', ok = true, msgs = [];
    var U = { maya: 'e6e0965593815b10be68f925b503d680', or: '76e0965593815b10be68f925b503d689', itzik: 'b2e0965593815b10be68f925b503d692', lior: 'f2e0965593815b10be68f925b503d68f', daniel: '36e0965593815b10be68f925b503d68c' };
    function check(cond, m) { msgs.push((cond ? 'OK   ' : 'FAIL ') + m); if (!cond) ok = false; }
    function cnt(t, q) { var g = new GlideAggregate(t); if (q) g.addEncodedQuery(q); g.addAggregate('COUNT'); g.query(); return g.next() ? parseInt(g.getAggregate('COUNT'), 10) : 0; }
    function call(id, path, q, body) { return new x_2326042_contin.ContinuityContract()[id]({ pathParams: path || {}, queryParams: q || {}, body: { data: body || {} } }); }
    function uid(alias) { var u = new GlideRecord('sys_user'); u.get('user_name', 'cai.' + alias); return u.getUniqueValue(); }
    /* R4-04: catalog variables are not queryable as 'variables.<name>' on sc_req_item — look them up through
     * sc_item_option_mtom (variable name + value), then order the RITMs by creation, newest first. */
    function ritmsBy(varName, value, onlyActive) { var ids = [], m = new GlideRecord('sc_item_option_mtom'); m.addQuery('sc_item_option.item_option_new.name', varName); m.addQuery('sc_item_option.value', value); m.addQuery('request_item.cat_item.name', 'בקשת היעדרות'); m.query(); while (m.next()) if (ids.indexOf(m.getValue('request_item')) < 0) ids.push(m.getValue('request_item')); if (!ids.length) return []; var out = [], r = new GlideRecord('sc_req_item'); r.addQuery('sys_id', 'IN', ids.join(',')); if (onlyActive) r.addQuery('active', true); r.orderByDesc('sys_created_on'); r.query(); while (r.next()) out.push(r.getUniqueValue()); return out; }
    function ritmOf(alias, onlyActive) { return ritmsBy('absent_user', uid(alias), onlyActive)[0] || ''; }
    function ritmByMarker(marker, onlyActive) { return ritmsBy('absence_description', marker, onlyActive)[0] || ''; }
    function ritmByNumber(num) { var r = new GlideRecord('sc_req_item'); return r.get('number', num) ? r.getUniqueValue() : ''; }
    try {
        var CV = new x_2326042_contin.ContinuityCoverage(), K = new x_2326042_contin.ContinuityContract();
        // HF-05 (supersedes R4-17): the action is available only to the department head AND only while the employee has a
        // relevant freeze / absence period (ContinuityStatus.continuityDaysFrom today) — independent of the number of tasks.
        var S = CV.S, today = CV.D.today(), hasPeriod = function (u) { return S.continuityDaysFrom(u, today).length > 0; };
        var a = call('c14', { user_sys_id: U.daniel }).body; check(a.canScan === true, 'maya on daniel canScan');
        check(a.canManualContinuty === hasPeriod(U.daniel), 'maya on daniel canManualContinuty = has a relevant period (' + hasPeriod(U.daniel) + ')');
        var none = '', some = '', idle = '', p = new GlideRecord(P + 'employee_profile'); p.query();
        while (p.next()) {
            var u = p.getValue('employee'); if (u == U.maya || !K._headsDeptOf(u)) continue;
            if (!hasPeriod(u)) { if (!idle) idle = u; continue; }
            var n = CV.manualItems(u).length; if (!none && n === 0) none = u; if (!some && n > 0) some = u;
        }
        if (idle) {
            var c = call('c14', { user_sys_id: idle }).body; check(c.canManualContinuty === false, 'employee WITHOUT a freeze / absence period: canManualContinuty false');
            check(call('c16', { user_sys_id: idle }).status == 403, 'employee without a period: C-16 = 403 (server-side)');
            check(call('c17', { user_sys_id: idle, item_id: 'x' }, {}, { request_id: 'atf-t10' }).status == 403, 'employee without a period: C-17 = 403 (server-side)');
        } else msgs.push('INFO every department employee has a period right now — the negative case is not exercised');
        if (none) {
            var b = call('c14', { user_sys_id: none }).body; check(b.canManualContinuty === true, 'employee in a period with no work: canManualContinuty true');
            var e = call('c16', { user_sys_id: none }); check(e.status == 200 && e.body.items && e.body.items.length === 0, 'C-16 empty state: 200, items [] (' + e.status + ')');
        } else msgs.push('INFO no employee in a period without work right now — the empty state is not exercised');
        if (some) {
            var f = call('c16', { user_sys_id: some }), items = CV.manualItems(some); check(f.status == 200 && f.body.items.length == items.length && items.length > 0, 'C-16 lists the relevant work (' + items.length + ')');
            var okItems = true; for (var i = 0; i < items.length; i++) if (!(items[i].required_hours > 0) || !items[i].days.length) okItems = false;
            check(okItems, 'every manual item has planned hours > 0 and at least one absence / freeze workday (business eligibility unchanged)');
        } else msgs.push('INFO no employee with relevant manual work right now — eligibility check covered by the empty state only');
﻿    } catch (e) { check(false, 'exception: ' + e); }
    stepResult.setOutputMessage(msgs.join('\n'));
    return ok;
})(outputs, steps, params, stepResult, assertEqual);

