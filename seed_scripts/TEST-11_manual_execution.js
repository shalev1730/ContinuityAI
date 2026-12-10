/* Continuity AI – TEST-11 (scoped background script, x_2326042_contin). Phase 11 H-1…H-3 + Phase 12 sim, server side.
 * Creates a freeze fixture for cai.daniel on 2 future workdays inside PRJTASK001247's window, runs Agent 1 (manual),
 * Agent 2, a manager decision (as the department head, same rows C-12 writes), execution, handover, and a repeat.
 * Restore afterwards with RESET-02 -> SEED-02. */
(function () {
    var P = 'x_2326042_contin_', out = [], D = new ContinuityDates();
    function uid(n) { var u = new GlideRecord('sys_user'); u.get('user_name', 'cai.' + n); return u.getUniqueValue(); }
    function hrs(user, taskNum) {
        var s = 0, g = new GlideRecord(P + 'time_card'); g.addQuery('user', user); g.addQuery('report_type', 'work'); g.addQuery('task.number', taskNum); g.query();
        while (g.next()) for (var i = 0; i < 7; i++) s += parseFloat(g.getValue(D.DAYS[i]) || '0');
        return s;
    }
    var daniel = uid('daniel'), itzik = uid('itzik'), maya = uid('maya');
    var t = new GlideRecord(P + 'project_task'); t.get('number', 'PRJTASK001247');
    var today = D.today(), days = [];
    for (var d = D.addDays(today, 1); d <= t.getValue('planned_end') && days.length < 2; d = D.addDays(d, 1)) if (new ContinuityCapacity().isWorkday(daniel, d)) days.push(d);
    // H-1 fixture: freeze cards, task empty, WITHOUT setWorkflow(false)
    var byWeek = {};
    for (var i = 0; i < days.length; i++) (byWeek[D.weekStart(days[i])] = byWeek[D.weekStart(days[i])] || []).push(days[i]);
    for (var ws in byWeek) {
        var c = new GlideRecord(P + 'time_card'); c.initialize(); c.setValue('user', daniel); c.setValue('week_start', ws); c.setValue('report_type', 'freeze');
        for (var k = 0; k < 7; k++) c.setValue(D.DAYS[k], 0);
        for (k = 0; k < byWeek[ws].length; k++) c.setValue(D.dayField(byWeek[ws][k]), 8);
        c.insert();
    }
    out.push('fixture freeze days=' + days.join(','));
    var before = { daniel: hrs(daniel, 'PRJTASK001247'), itzik: hrs(itzik, 'PRJTASK001247') };
    var CV = new ContinuityCoverage(), items = CV.manualItems(daniel), item = null;
    for (i = 0; i < items.length; i++) { out.push('manual item ' + items[i].task.number + ' required=' + items[i].required_hours + ' days=' + items[i].days.join(',')); if (items[i].task.number == 'PRJTASK001247') item = items[i]; }
    var T = new ContinuityAgentTools();
    var a1 = T.agent1('manual', '', daniel, item.task_sys_id);
    out.push('agent1 manual ok=' + a1.ok + ' ' + JSON.stringify(a1.data) + ' ' + a1.errors.join(';'));
    item = new ContinuityCoverage().getItem(item.item_id);
    out.push('item summary="' + item.llm_summary.substring(0, 90) + '" skills=' + item.required_skills.join(','));
    var a2 = T.agent2Item(item);
    out.push('agent2 ok=' + a2.ok + ' status=' + a2.data.status);
    var m = new ContinuityStore().candidates(item.item_id);
    out.push('options=' + JSON.stringify(m.options));
    // decision as the department head (what C-12 writes)
    var alloc = [{ user_sys_id: itzik, hours: item.required_hours }];
    var v = CV.validate(item, alloc, maya);
    out.push('validate as maya valid=' + v.valid + ' errors=' + v.errors.join(';'));
    var vOr = CV.validate(item, alloc, uid('or'));
    out.push('validate as or (team lead) valid=' + vOr.valid + ' errors=' + vOr.errors.join(';'));
    var v3 = CV.validate(item, [{ user_sys_id: itzik, hours: 1 }, { user_sys_id: uid('lior'), hours: 1 }, { user_sys_id: uid('shira'), hours: 2 }], maya);
    out.push('3 rows errors=' + v3.errors.join(';'));
    var v4 = CV.validate(item, [{ user_sys_id: itzik, hours: item.required_hours + 1 }], maya);
    out.push('sum too high errors=' + v4.errors.join(';'));
    var ST = new ContinuityStore();
    var row = ST.append({ run_id: ST.manualRunId(daniel), source_table: P + 'project_task', source_sys_id: item.task_sys_id, action_type: 'allocation_approved', target_user: daniel, approved_by: maya, approved_at: new GlideDateTime().getValue(), approved_selection_signature: CV.signature(item.item_id, alloc), outcome: 'success', idempotency_key: 'alloc:' + item.item_id + ':test-11', after_snapshot: { item_id: item.item_id, required_hours: item.required_hours, allocation: CV.normalize(alloc), days: v.days } });
    var ex = new ContinuityExecution().executeItem(item.item_id);
    out.push('execute status=' + ex.status + ' ' + ex.messages.join(';'));
    var h = T.handover(item.item_id);
    out.push('handover ok=' + h.ok);
    var after = { daniel: hrs(daniel, 'PRJTASK001247'), itzik: hrs(itzik, 'PRJTASK001247') };
    out.push('hours on 001247 daniel ' + before.daniel + '->' + after.daniel + ' | itzik ' + before.itzik + '->' + after.itzik);
    var rp = new GlideRecord(P + 'resource_plan'); rp.get('project_task', t.getUniqueValue());
    out.push('RP planned_hours=' + rp.getValue('planned_hours'));
    var ie = new GlideRecord(P + 'employee_work_time'); ie.addQuery('employee', itzik); ie.addQuery('resource_plan', rp.getUniqueValue()); ie.query(); ie.next();
    out.push('itzik EWT is_replacement=' + ie.getValue('is_replacement') + ' planned=' + ie.getValue('planned_hours'));
    var fz = new GlideAggregate(P + 'time_card'); fz.addQuery('user', daniel); fz.addQuery('report_type', 'freeze'); fz.addAggregate('COUNT'); fz.query(); fz.next();
    out.push('freeze cards untouched=' + fz.getAggregate('COUNT'));
    var ex2 = new ContinuityExecution().executeItem(item.item_id);
    out.push('repeat execute status=' + ex2.status);
    var al = new GlideRecord(P + 'action_log'); al.addQuery('run_id', 'STARTSWITH', 'manual:' + daniel); al.orderBy('sys_created_on'); al.query();
    while (al.next()) out.push('  log ' + al.getValue('action_type') + ' ' + al.getValue('outcome') + ' target=' + al.target_user.user_name + ' ritm=' + (al.getValue('absence_ritm') || 'empty'));
    gs.info('\nTEST-11\n' + out.join('\n'));
})();
/* END TEST-11 */
