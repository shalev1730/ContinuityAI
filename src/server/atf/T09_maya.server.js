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
        var a = ritmByNumber('RITM0010011'), v = call('c08', { sys_id: a });
        check(!!a && v.status == 200 && v.body.uiPhase == 'completed', 'RITM0010011 -> completed (' + (v.body.uiPhase || v.status) + ')');
        check(!!(v.body.summary && v.body.summary.length), 'RITM0010011 summary has rows (' + (v.body.summary ? v.body.summary.length : 0) + ')');
        var b = ritmByNumber('RITM0010014'), vb = call('c08', { sys_id: b }); check(!!b && vb.body.uiPhase == 'rejected', 'RITM0010014 -> rejected (' + vb.body.uiPhase + ')');
        var c = ritmByNumber('RITM0010013'), vc = call('c08', { sys_id: c }); check(!!c && vc.body.uiPhase == 'rejected', 'RITM0010013 -> rejected (' + vc.body.uiPhase + ')');
        check(!v.body.items && !vb.body.items, 'no replacement decisions on closed requests (Phase 06 §3.2)');
﻿    } catch (e) { check(false, 'exception: ' + e); }
    stepResult.setOutputMessage(msgs.join('\n'));
    return ok;
})(outputs, steps, params, stepResult, assertEqual);

