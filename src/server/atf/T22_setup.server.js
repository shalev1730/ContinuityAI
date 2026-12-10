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
        // idempotent ATF fixture (same shape as seed_scripts/TESTDATA-R4_fixture.js), week of 2027-04-04
        var FX = { sd: "CAI-ATF · שירות נתונים (daniel)", desc: "משימת ATF מבודדת: עדכון שירות נתונים ב-JavaScript ו-CSS.", group: '26e0965593815b10be68f925b503d634', pm: U.or, who: U.daniel, start: '2027-04-04', end: '2027-04-08', week: '2027-04-04', days: { sunday: 4, monday: 4, tuesday: 4, wednesday: 4 } };
        var t = new GlideRecord(P + 'project_task'); t.addQuery('short_description', FX.sd); t.query();
        if (!t.next()) { t.initialize(); t.setValue('short_description', FX.sd); t.setValue('description', FX.desc); t.setValue('assignment_group', FX.group); t.setValue('project_manager', FX.pm); t.setValue('planned_start', FX.start); t.setValue('planned_end', FX.end); t.setValue('state', 2); t.insert(); }
        var rp = new GlideRecord(P + 'resource_plan'); rp.addQuery('project_task', t.getUniqueValue()); rp.query();
        if (!rp.next()) { rp.initialize(); rp.setValue('project_task', t.getUniqueValue()); rp.setValue('assignment_group', FX.group); rp.setValue('start_date', FX.start); rp.setValue('end_date', FX.end); rp.insert(); }
        var e = new GlideRecord(P + 'employee_work_time'); e.addQuery('resource_plan', rp.getUniqueValue()); e.addQuery('employee', FX.who); e.query();
        if (!e.next()) { e.initialize(); e.setValue('resource_plan', rp.getUniqueValue()); e.setValue('employee', FX.who); e.setValue('is_replacement', false); e.insert(); }
        var c = new GlideRecord(P + 'time_card'); c.addQuery('employee_work_time', e.getUniqueValue()); c.addQuery('week_start', FX.week); c.addQuery('report_type', 'work'); c.query();
        if (!c.next()) { c.initialize(); c.setValue('user', FX.who); c.setValue('task', t.getUniqueValue()); c.setValue('employee_work_time', e.getUniqueValue()); c.setValue('week_start', FX.week); c.setValue('report_type', 'work'); var DD = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']; for (var i = 0; i < 7; i++) c.setValue(DD[i], FX.days[DD[i]] || 0); c.insert(); }
        e.get(e.getUniqueValue());
        check(parseFloat(e.getValue('planned_hours') || '0') == 16, "daniel" + ' has 16 planned hours on ' + t.getValue('number') + ' (ATF week 2027-04-04)');﻿    } catch (e) { check(false, 'exception: ' + e); }
    stepResult.setOutputMessage(msgs.join('\n'));
    return ok;
})(outputs, steps, params, stepResult, assertEqual);

