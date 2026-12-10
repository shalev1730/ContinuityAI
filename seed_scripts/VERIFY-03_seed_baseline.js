/* Continuity AI – VERIFY-03 (READ ONLY, global scope). Checks Phase 03 AC 1–14 and 18.
 * Prints one line per check: PASS / FAIL + values. Reusable after every reset. */
(function () {
    var P = 'x_2326042_contin_', out = [];
    function cnt(t, q) { var g = new GlideAggregate(t); if (q) g.addEncodedQuery(q); g.addAggregate('COUNT'); g.query(); return g.next() ? parseInt(g.getAggregate('COUNT'), 10) : 0; }
    function ok(id, cond, detail) { out.push((cond ? 'PASS ' : 'FAIL ') + id + ' ' + detail); }

    var users = cnt('sys_user', 'user_nameSTARTSWITHcai.^active=true');
    ok('AC1', users == 11, 'active cai.* users=' + users);
    var bad = 0, u = new GlideRecord('sys_user'); u.addQuery('user_name', 'STARTSWITH', 'cai.'); u.query();
    while (u.next()) if (u.getValue('last_name') || u.getValue('manager') || !u.getValue('first_name')) bad++;
    ok('AC2', bad == 0, 'users with last_name/manager set or no first_name=' + bad);
    var d = new GlideRecord('cmn_department'); d.get('name', 'SOW');
    ok('AC3', d.isValidRecord() && d.dept_head.user_name == 'cai.maya', 'SOW dept_head=' + (d.isValidRecord() ? d.dept_head.user_name : 'n/a'));
    var gm = [], gg = new GlideRecord('sys_user_group'); gg.addQuery('name', 'IN', 'DEV,QA,Integration'); gg.query();
    while (gg.next()) gm.push(gg.getValue('name') + '=' + (gg.manager.user_name || '-'));
    ok('AC4', gm.join(',').indexOf('DEV=cai.or') > -1 && gm.length == 3 && gm.join(',').split('=-').length == 3, 'groups ' + gm.join(','));
    // The PDI auto-adds every new user to the OOB group "Conditional Script Writer" and re-adds it after removal.
    // That is platform behavior, not seed data, so AC5 counts team-group memberships only and reports the rest.
    var mem = cnt('sys_user_grmember', 'user.user_nameSTARTSWITHcai.^group.nameINDEV,QA,Integration');
    var other = cnt('sys_user_grmember', 'user.user_nameSTARTSWITHcai.^group.nameNOT INDEV,QA,Integration');
    ok('AC5', mem == 11, 'team memberships=' + mem + ' (platform-added other memberships=' + other + ')');
    var roles = cnt('sys_user_has_role', 'role.name=x_2326042_contin.user^user.user_nameSTARTSWITHcai.');
    ok('AC6', roles == 11, 'role grants=' + roles);
    ok('AC7', cnt(P + 'skill') == 9 && cnt(P + 'skill', 'name=Security') == 1, 'skills=' + cnt(P + 'skill'));
    var prof = cnt(P + 'employee_profile'), noSkill = cnt(P + 'employee_profile', 'skillsISEMPTY');
    ok('AC8', prof == 11 && noSkill == 0, 'profiles=' + prof + ' without skills=' + noSkill);
    var pt = cnt(P + 'project_task'), badState = cnt(P + 'project_task', 'stateNOT IN1,2');
    ok('AC9', pt == 6 && badState == 0, 'project tasks=' + pt + ' state not 1/2=' + badState);
    var rp = cnt(P + 'resource_plan'), ewt49 = cnt(P + 'employee_work_time', 'resource_plan.project_task.number=PRJTASK001249');
    ok('AC10', rp == 6 && ewt49 == 0, 'resource plans=' + rp + ' EWT on 001249=' + ewt49);
    var ewt = cnt(P + 'employee_work_time'), itz = cnt(P + 'employee_work_time', 'employee.user_name=cai.itzik^resource_plan.project_task.number=PRJTASK001248^is_replacement=true');
    ok('AC11', ewt == 7 && itz == 1, 'EWT=' + ewt + ' itzik replacement on 001248=' + itz);
    var tc = cnt(P + 'time_card'), nonWork = cnt(P + 'time_card', 'report_type!=work');
    out.push('INFO AC12 time cards total=' + tc + ' non-work=' + nonWork + ' (seed baseline expects 8 work / 0 non-work; RITM scenarios add freeze/absence)');
    var exp = { PRJTASK001247: '24', PRJTASK001245: '6', PRJTASK001248: '4', PRJTASK001249: '', PRJTASK001250: '15', PRJTASK001251: '24' }, hrs = [], hok = true;
    var r = new GlideRecord(P + 'resource_plan'); r.query();
    while (r.next()) { var n = r.project_task.number + '', v = r.getValue('planned_hours'); v = v === null ? '' : String(parseFloat(v)); hrs.push(n + '=' + (v || 'empty')); if (exp[n] !== v) hok = false; }
    ok('AC13', hok, 'planned_hours ' + hrs.join(', '));
    var ritm = cnt('sc_req_item', 'cat_item.name=בקשת היעדרות'), al = cnt(P + 'action_log');
    out.push('INFO AC14 RITMs of the item=' + ritm + ' action log rows=' + al);
    var t = new GlideRecord(P + 'project_task'); t.get('number', 'PRJTASK001247');
    var ps = t.getValue('planned_start'), D = Math.round((new GlideDateTime(ps + ' 12:00:00').getNumericValue() - new GlideDateTime('2026-11-22 12:00:00').getNumericValue()) / 86400000);
    var notSun = 0, w = new GlideRecord(P + 'time_card'); w.query();
    while (w.next()) if (new GlideDateTime(w.getValue('week_start') + ' 12:00:00').getDayOfWeekUTC() != 7) notSun++;
    var hold = 0, h = new GlideRecord(P + 'time_card');
    h.addEncodedQuery('report_type=work^employee_work_time.resource_plan.project_task.numberINPRJTASK001245,PRJTASK001250'); h.query();
    while (h.next()) if (parseFloat(h.getValue('sunday')) == 0 && parseFloat(h.getValue('monday')) > 0) hold++;
    ok('AC18', D % 7 == 0 && notSun == 0 && hold == 3, 'D=' + D + ' PRJTASK001247.planned_start=' + ps + ' week_start not Sunday=' + notSun + ' HOLD cards with sunday=0=' + hold);
    out.push('SHIFT CHECK T=2026-12-16: D=' + (7 * Math.round(20 / 7)));
    gs.info('\nVERIFY-03\n' + out.join('\n'));
})();
/* END VERIFY-03 */
