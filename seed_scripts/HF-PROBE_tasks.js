/* Continuity AI – HF-PROBE (READ-ONLY, scoped). Before/After evidence for hotfix tests: for each task number — Resource Plan
 * planned hours, every EWT (employee, planned, is_replacement), every work Time Card (week, Sun..Sat) and the Action Log
 * rows that touch the task (newest first). Writes nothing. */
var TASKS = ['PRJTASK002034'], LABEL = 'probe';
(function () {
  var P = 'x_2326042_contin_', out = { label: LABEL, at: new GlideDateTime().getValue(), tasks: [] };
  TASKS.forEach(function (num) {
    var t = new GlideRecord(P + 'project_task'); if (!t.get('number', num)) return;
    var rp = new GlideRecord(P + 'resource_plan'); rp.addQuery('project_task', t.getUniqueValue()); rp.query(); rp.next();
    var x = { task: num, rp_planned: rp.getValue('planned_hours'), ewt: [], cards: [], log: [] };
    var e = new GlideRecord(P + 'employee_work_time'); e.addQuery('resource_plan', rp.getUniqueValue()); e.orderBy('employee.user_name'); e.query();
    while (e.next()) x.ewt.push(e.employee.user_name + ' planned=' + e.getValue('planned_hours') + ' is_replacement=' + e.getValue('is_replacement') + ' (' + e.getUniqueValue().substring(0, 8) + ')');
    var c = new GlideRecord(P + 'time_card'); c.addQuery('task', t.getUniqueValue()); c.orderBy('user'); c.query();
    while (c.next()) x.cards.push(c.user.user_name + ' ' + c.getValue('report_type') + ' week=' + c.getValue('week_start') + ' S-S=' + ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].map(function (d) { return parseFloat(c.getValue(d) || 0); }).join('/') + ' ewt=' + (c.getValue('employee_work_time') || '').substring(0, 8));
    var l = new GlideRecord(P + 'action_log'); l.addQuery('source_sys_id', t.getUniqueValue()); l.orderByDesc('sys_created_on'); l.setLimit(12); l.query();
    while (l.next()) x.log.push(l.getValue('sys_created_on') + ' ' + l.getValue('action_type') + ' ' + l.getValue('outcome') + ' ' + (l.getValue('error') || '').substring(0, 60) + ' by=' + l.getValue('sys_created_by') + ' target=' + l.target_user.user_name);
    out.tasks.push(x);
  });
  gs.info('HFPROBE ' + JSON.stringify(out));
})();
