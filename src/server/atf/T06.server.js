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
        var it = new GlideRecord('sc_cat_item'); it.addQuery('name', 'בקשת היעדרות'); it.query(); check(it.getRowCount() == 1, 'one item'); it.next();
        check(it.getValue('sys_scope') == 'global', 'item in Global'); check(!!it.getValue('flow_designer_flow'), 'flow_designer_flow bound');
        check(cnt('item_option_new', 'cat_item=' + it.getUniqueValue() + '^mandatory=true^nameINabsent_user,start_date,end_date,absence_reason') == 4, '4 mandatory variables');
        // Phase 04 (updated): exactly 6 variables, dept_head read-only, 4 catalog client scripts
        check(cnt('item_option_new', 'cat_item=' + it.getUniqueValue()) == 6, 'exactly 6 variables');
        check(cnt('item_option_new', 'cat_item=' + it.getUniqueValue() + '^name=dept_head^read_only=true') == 1, 'dept_head is read only');
        check(cnt('catalog_script_client', 'cat_item=' + it.getUniqueValue() + '^ui_type=10') == 4, '4 catalog client scripts, UI Type All');
        var v = new GlideRecord('item_option_new'); v.addQuery('cat_item', it.getUniqueValue()); v.addQuery('name', 'absence_reason'); v.query(); v.next();
        check(cnt('question_choice', 'question=' + v.getUniqueValue() + '^valueINvacation,sick_leave,reserve_duty,personal_leave,training,other') == 6 && cnt('question_choice', 'question=' + v.getUniqueValue()) == 6, 'exactly the 6 reasons');
    } catch (e) { check(false, 'exception: ' + e); }
    stepResult.setOutputMessage(msgs.join('\n'));
    return ok;
})(outputs, steps, params, stepResult, assertEqual);

