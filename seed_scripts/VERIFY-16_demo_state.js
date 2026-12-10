/* Continuity AI – VERIFY-16 Demo state (read-only, scope x_2326042_contin). Phase 16 §4 / AC 2–6, §6 live-demo readiness.
 * Reads only. Prints RITM states, uiPhase, flow contexts, agent rows, cards, and the cai.yair live-demo checks. */
(function () {
  var out = { ritms: [], yair: {} };
  var S = new ContinuityStatus(), FS = new ContinuityFlowSupport();
  var r = new GlideRecord('sc_req_item');
  r.addQuery('cat_item.name', 'בקשת היעדרות');
  r.orderBy('number');
  r.query();
  while (r.next()) {
    var id = r.getUniqueValue(), info = S.ritmInfo(r);
    var fc = new GlideAggregate('sys_flow_context'); fc.addQuery('source_record', id); fc.addAggregate('COUNT'); fc.query();
    var flows = fc.next() ? fc.getAggregate('COUNT') : 0;
    var types = {}, lg = new GlideRecord('x_2326042_contin_action_log');
    var q = lg.addQuery('run_id', 'CONTAINS', id); q.addOrCondition('idempotency_key', 'CONTAINS', id); lg.query();
    while (lg.next()) types[lg.getValue('action_type')] = (types[lg.getValue('action_type')] || 0) + 1;
    var cards = [], tc = new GlideRecord('x_2326042_contin_time_card'); tc.addQuery('task', id); tc.query();
    while (tc.next()) cards.push(tc.getValue('report_type') + '@' + tc.getValue('week_start'));
    var st = FS.runStatus(id);
    var req = r.request.getRefRecord();
    out.ritms.push({ number: r.getValue('number'), user: r.variables.absent_user.getDisplayValue ? String(r.variables.absent_user.getDisplayValue()) : '', start: info.start, end: info.end,
      state: r.getDisplayValue('state'), active: r.getValue('active'), req: req.getValue('number') + ':' + req.getValue('request_state'), flow_contexts: flows, log: types, cards: cards, items: st.items, undecided: st.undecided.length });
  }
  // §6 live-demo readiness: cai.yair 21–22/12/2026 (D=14 shift of the spec's 28–29/12 at D=21)
  var yair = new GlideRecord('sys_user'); yair.get('user_name', 'cai.yair');
  var sivan = new GlideRecord('sys_user'); sivan.get('user_name', 'cai.sivan');
  var CV = new ContinuityCoverage();
  var days = CV.D.range('2026-12-21', '2026-12-22');
  var w = [], g = new GlideRecord('x_2326042_contin_time_card');
  g.addQuery('user', yair.getUniqueValue()); g.addQuery('report_type', 'work'); g.addQuery('week_start', CV.D.weekStart('2026-12-21')); g.query();
  while (g.next()) w.push(g.task.number + ' mon=' + g.getValue('monday') + ' tue=' + g.getValue('tuesday'));
  out.yair.work_cards_week = w;
  var ewt = new GlideRecord('x_2326042_contin_employee_work_time'); ewt.addQuery('employee', yair.getUniqueValue()); ewt.addQuery('planned_hours', '>', 0); ewt.query();
  out.yair.ewt = []; while (ewt.next()) out.yair.ewt.push(ewt.resource_plan.project_task.number + ' ' + ewt.getValue('planned_hours') + ' (' + ewt.resource_plan.project_task.planned_start + '..' + ewt.resource_plan.project_task.planned_end + ')');
  out.yair.sivan_free = [];
  for (var i = 0; i < days.length; i++) out.yair.sivan_free.push(days[i] + ':' + (CV.C.free ? CV.C.free(sivan.getUniqueValue(), days[i]) : 'n/a'));
  var se = new GlideRecord('x_2326042_contin_employee_work_time'); se.addQuery('employee', sivan.getUniqueValue()); se.addQuery('resource_plan.project_task.number', 'PRJTASK001251'); se.query();
  out.yair.sivan_has_ewt_on_1251 = se.hasNext();
  out.yair.approver = S.deptHeadOf ? String(new GlideRecord('sys_user').get(S.deptHeadOf(yair.getUniqueValue())) ? 'ok' : '') : '';
  var ap = new GlideRecord('sys_user'); if (ap.get(S.deptHeadOf(yair.getUniqueValue()))) out.yair.approver = ap.getValue('user_name');
  gs.info(JSON.stringify(out));
})();
