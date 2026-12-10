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
        var r = ritmByMarker('CAI-ATF-T22', true), v = call('c08', { sys_id: r }).body; check(v.uiPhase == 'replacement_review', 'uiPhase replacement_review (' + v.uiPhase + ')');
        var it = v.items[0], three = [{ user_sys_id: U.itzik, hours: 1 }, { user_sys_id: U.lior, hours: 1 }, { user_sys_id: U.or, hours: it.required_hours - 2 }];
        var res = call('c12', { item_id: it.item_id }, {}, { request_id: 'atf-t22-' + it.item_id, allocation: three });
        check(res.body.ok === false, 'C-12 with 3 replacements rejected: ' + (res.body.errors || []).join('; '));
        var ST = new x_2326042_contin.ContinuityStore(), rows = ST.rows({ run_id: 'ritm:' + r, action_type: 'allocation_approved' }), blocked = 0;
        for (var i = 0; i < rows.length; i++) if (rows[i].outcome == 'blocked' && rows[i].after && rows[i].after.item_id == it.item_id) blocked++;
        check(blocked >= 1, 'allocation_approved row with outcome=blocked logged');
        check(ST.rows({ run_id: 'ritm:' + r, action_type: 'transfer_hours' }).length === 0, 'no transfer_hours row');
        check(ST.rows({ run_id: 'ritm:' + r, action_type: 'exec_claim' }).length === 0, 'no exec_claim row (blocked before execution)');
﻿    } catch (e) { check(false, 'exception: ' + e); }
    stepResult.setOutputMessage(msgs.join('\n'));
    return ok;
})(outputs, steps, params, stepResult, assertEqual);

