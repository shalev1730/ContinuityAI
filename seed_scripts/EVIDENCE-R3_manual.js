/* Continuity AI – EVIDENCE-R3 manual probe (READ-ONLY, scoped). Manual Continuty result for one test task:
 * Action Log rows of the manual run, EWTs / work cards / RP of the task, newest REQ/RITM, transfer snapshots. */
var TASK = 'PRJTASK002004';
var ABSENT = 'f2e0965593815b10be68f925b503d68f';
(function () {
  var out = { at: new GlideDateTime().getValue() };
  var t = new GlideRecord('x_2326042_contin_project_task'); t.addQuery('number', TASK); t.query(); t.next();
  var tid = t.getUniqueValue();
  var l = new GlideRecord('x_2326042_contin_action_log'); l.addQuery('run_id', 'STARTSWITH', 'manual:' + ABSENT); l.addQuery('source_sys_id', tid); l.orderBy('sys_created_on'); l.query(); out.log = [];
  while (l.next()) {
    var a = {}; try { a = JSON.parse(l.getValue('after_snapshot') || '{}'); } catch (e) {}
    var b = {}; try { b = JSON.parse(l.getValue('before_snapshot') || '{}'); } catch (e) {}
    out.log.push({ at: l.getValue('sys_created_on'), type: l.getValue('action_type'), outcome: l.getValue('outcome'), error: l.getValue('error') || '', target: l.target_user.user_name + '', by: l.getValue('sys_created_by'), absence_ritm: l.getValue('absence_ritm') || '(empty)', key: l.getValue('idempotency_key'), sys_id: l.getUniqueValue(),
      before_absent_cards: b.absent ? JSON.stringify(b.absent.cards) : '', after_absent_cards: a.absent ? JSON.stringify(a.absent.cards) : '', after_rep_cards: a.replacement ? JSON.stringify(a.replacement.cards) : '' });
  }
  var rp = new GlideRecord('x_2326042_contin_resource_plan'); rp.addQuery('project_task', tid); rp.query(); rp.next();
  out.rp_planned = rp.getValue('planned_hours');
  var e = new GlideRecord('x_2326042_contin_employee_work_time'); e.addQuery('resource_plan', rp.getUniqueValue()); e.query(); out.ewt = [];
  while (e.next()) out.ewt.push(e.employee.user_name + ' planned=' + e.getValue('planned_hours') + ' replacement=' + e.getValue('is_replacement') + ' ' + e.getUniqueValue());
  var w = new GlideRecord('x_2326042_contin_time_card'); w.addQuery('task', tid); w.addQuery('report_type', 'work'); w.query(); out.work = [];
  while (w.next()) out.work.push(w.user.user_name + ' week ' + w.getValue('week_start') + ' ' + [w.getValue('sunday'), w.getValue('monday'), w.getValue('tuesday'), w.getValue('wednesday'), w.getValue('thursday')].join('/') + ' ' + w.getUniqueValue());
  var r = new GlideRecord('sc_req_item'); r.orderByDesc('number'); r.setLimit(1); r.query(); r.next(); out.newest_ritm = r.getValue('number');
  gs.info('MANUAL ' + JSON.stringify(out));
})();
