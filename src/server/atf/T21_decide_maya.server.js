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
        var r = ritmByMarker('CAI-ATF-T21', true), v = call('c08', { sys_id: r }).body; check(v.uiPhase == 'replacement_review', 'uiPhase replacement_review (' + v.uiPhase + ')');
        var ST = new x_2326042_contin.ContinuityStore(), CV = new x_2326042_contin.ContinuityCoverage();
        for (var i = 0; i < (v.items || []).length; i++) {
            var item = CV.getItem(v.items[i].item_id), m = ST.candidates(v.items[i].item_id);
            check(!!(m && m.options && m.options.length), 'recommended option exists for ' + v.items[i].task.number);
            if (!(m && m.options && m.options.length)) continue;
            var rows = m.options[0].rows, pre = {}, k;
            // R4-07 pre-state: does each replacement already have an EWT on this plan, and with which is_replacement?
            var ab = new GlideRecord(P + 'employee_work_time'); ab.get(item.ewt); var plan = ab.getValue('resource_plan');
            for (k = 0; k < rows.length; k++) { var pe = new GlideRecord(P + 'employee_work_time'); pe.addQuery('resource_plan', plan); pe.addQuery('employee', rows[k].user_sys_id); pe.query(); pre[rows[k].user_sys_id] = pe.next() ? { ewt: pe.getUniqueValue(), is_replacement: pe.getValue('is_replacement') } : null; }
            var res = call('c12', { item_id: v.items[i].item_id }, {}, { request_id: 'atf-t21-' + v.items[i].item_id, allocation: rows });
            check(res.body.ok === true, 'C-12 accepted and executed at once (R4-10): ' + JSON.stringify(res.body));
            check(CV.execState(v.items[i].item_id).value == 'executed', 'item state right after C-12 = executed (no Flow wait)');
            for (k = 0; k < rows.length; k++) {
                var now = new GlideRecord(P + 'employee_work_time'); now.addQuery('resource_plan', plan); now.addQuery('employee', rows[k].user_sys_id); now.query(); now.next();
                var was = pre[rows[k].user_sys_id];
                if (!was) check(now.getValue('is_replacement') == '1', 'new replacement EWT is_replacement=true (' + rows[k].user_sys_id + ')');
                else check(now.getUniqueValue() == was.ewt && now.getValue('is_replacement') == was.is_replacement, 'existing EWT kept its is_replacement=' + was.is_replacement + ' (U-1 / D-5)');
            }
        }
        var after = call('c08', { sys_id: r }).body; check(after.uiPhase == 'completed', 'request finished right after the last decision (' + after.uiPhase + ')');
﻿    } catch (e) { check(false, 'exception: ' + e); }
    stepResult.setOutputMessage(msgs.join('\n'));
    return ok;
})(outputs, steps, params, stepResult, assertEqual);

