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
        check(cnt('sys_user_has_role', 'role.name=x_2326042_contin.user^user.user_nameSTARTSWITHcai.') == 11, '11 users with the role');
        check(cnt(P + 'employee_profile') == 11, '11 profiles');
        // R4-05: test / QA tasks are added on purpose (CAI-TEST / CAI-QA / CAI-ATF); the seed population is identified by number
        var SEED = ['PRJTASK001245', 'PRJTASK001247', 'PRJTASK001248', 'PRJTASK001249', 'PRJTASK001250', 'PRJTASK001251'];
        for (var s = 0; s < SEED.length; s++) {
            check(cnt(P + 'project_task', 'number=' + SEED[s]) == 1, 'seed task ' + SEED[s] + ' exists once');
            check(cnt(P + 'resource_plan', 'project_task.number=' + SEED[s]) == 1, 'seed task ' + SEED[s] + ' has exactly one resource plan');
        }
        check(cnt(P + 'project_task', 'numberIN' + SEED.join(',')) == 6, '6 seed tasks');
        check(cnt(P + 'resource_plan', 'project_task.numberIN' + SEED.join(',')) == 6, '6 seed resource plans');
        check(cnt(P + 'employee_work_time', 'resource_plan.project_task.numberIN' + SEED.join(',') + '^is_replacement=false^ORresource_plan.project_task.number=PRJTASK001248') >= 7, 'seed EWTs present (7 in CSV)');
        // U-1 moves planned hours between EWTs of the same plan; the plan total must stay 24
        var rp = new GlideRecord(P + 'resource_plan'); rp.addQuery('project_task.number', 'PRJTASK001247'); rp.query(); rp.next(); check(parseFloat(rp.getValue('planned_hours')) == 24, 'PRJTASK001247 planned 24');
        var t = new GlideRecord(P + 'project_task'); t.get('number', 'PRJTASK001247'); var D = new x_2326042_contin.ContinuityDates(); var d = D.diffDays('2026-11-22', t.getValue('planned_start')); check(d % 7 === 0, 'D=' + d + ' is a multiple of 7');
        var bad = 0, c = new GlideRecord(P + 'time_card'); c.query(); while (c.next()) if (!D.isSunday(c.getValue('week_start'))) bad++; check(bad === 0, 'every week_start is a Sunday');
﻿    } catch (e) { check(false, 'exception: ' + e); }
    stepResult.setOutputMessage(msgs.join('\n'));
    return ok;
})(outputs, steps, params, stepResult, assertEqual);

