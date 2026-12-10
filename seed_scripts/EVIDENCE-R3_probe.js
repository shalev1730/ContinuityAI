/* Continuity AI – EVIDENCE-R3 probe (READ-ONLY, GLOBAL). Prints the full state of one test RITM and its test task(s):
 * REQ / RITM / variables / approvals / Flow context + executed actions / Time Cards / Action Log / EWT / work cards / RP. */
var NUM = 'RITM0010011';
var TASKS = ['PRJTASK002003'];
(function () {
  var out = { at: new GlideDateTime().getValue() };
  var r = new GlideRecord('sc_req_item'); r.addQuery('number', NUM); r.query();
  if (r.next()) {
    var req = r.request.getRefRecord(), id = r.getUniqueValue();
    out.req = { number: req.getValue('number'), sys_id: req.getUniqueValue(), request_state: req.getValue('request_state'), active: req.getValue('active') };
    out.ritm = { number: NUM, sys_id: id, state: r.getDisplayValue('state'), active: r.getValue('active'), stage: r.getValue('stage'),
      vars: { absent_user: r.variables.absent_user.getDisplayValue() + '', dept_head: r.variables.dept_head.getDisplayValue() + '', start: r.variables.start_date + '', end: r.variables.end_date + '', reason: r.variables.absence_reason + '', description: r.variables.absence_description + '' } };
    var ap = new GlideRecord('sysapproval_approver'); ap.addQuery('sysapproval', id); ap.query(); out.approvals = [];
    while (ap.next()) out.approvals.push({ sys_id: ap.getUniqueValue(), approver: ap.approver.user_name + '', state: ap.getValue('state'), updated_by: ap.getValue('sys_updated_by'), updated: ap.getValue('sys_updated_on') });
    var fc = new GlideRecord('sys_flow_context'); fc.addQuery('source_record', id); fc.query(); out.flow = [];
    while (fc.next()) {
      var f = { sys_id: fc.getUniqueValue(), name: fc.getValue('name'), state: fc.getValue('state'), actions: [] };
      var a = new GlideRecord('sys_hub_action_status_metadata');
      var ar = new GlideRecord('sys_flow_report_doc_chunk'); // not used; action names come from sys_flow_log below
      var lg = new GlideRecord('sys_flow_log'); lg.addQuery('context', fc.getUniqueValue()); lg.orderBy('sys_created_on'); lg.setLimit(40); lg.query();
      while (lg.next()) f.actions.push(lg.getValue('sys_created_on') + ' ' + (lg.getValue('message') || '').substring(0, 90));
      out.flow.push(f);
    }
    var tc = new GlideRecord('x_2326042_contin_time_card'); tc.addQuery('task', id); tc.query(); out.cards = [];
    while (tc.next()) out.cards.push({ sys_id: tc.getUniqueValue(), user: tc.user.user_name + '', type: tc.getValue('report_type'), week: tc.getValue('week_start'), sun: tc.getValue('sunday'), mon: tc.getValue('monday'), tue: tc.getValue('tuesday'), updated: tc.getValue('sys_updated_on') });
    var l = new GlideRecord('x_2326042_contin_action_log'); var q = l.addQuery('run_id', 'CONTAINS', id); q.addOrCondition('idempotency_key', 'CONTAINS', id); l.orderBy('sys_created_on'); l.query(); out.log = [];
    while (l.next()) out.log.push([l.getValue('sys_created_on'), l.getValue('action_type'), l.getValue('outcome'), l.getValue('error') || '', l.target_user.user_name + '', l.getValue('sys_created_by'), l.getUniqueValue(), (l.getValue('approved_selection_signature') || '').substring(0, 16)].join(' | '));
    var j = new GlideRecord('sys_journal_field'); j.addQuery('element_id', id); j.orderBy('sys_created_on'); j.query(); out.notes = [];
    while (j.next()) out.notes.push(j.getValue('sys_created_on') + ' ' + j.getValue('value'));
  } else out.ritm = 'not found';
  out.tasks = [];
  for (var i = 0; i < TASKS.length; i++) {
    var t = new GlideRecord('x_2326042_contin_project_task'); t.addQuery('number', TASKS[i]); t.query(); if (!t.next()) continue;
    var rp = new GlideRecord('x_2326042_contin_resource_plan'); rp.addQuery('project_task', t.getUniqueValue()); rp.query(); rp.next();
    var tk = { number: TASKS[i], sys_id: t.getUniqueValue(), rp: rp.getUniqueValue(), rp_planned: rp.getValue('planned_hours'), ewt: [], work: [] };
    var e = new GlideRecord('x_2326042_contin_employee_work_time'); e.addQuery('resource_plan', rp.getUniqueValue()); e.query();
    while (e.next()) tk.ewt.push({ sys_id: e.getUniqueValue(), user: e.employee.user_name + '', planned: e.getValue('planned_hours'), replacement: e.getValue('is_replacement'), updated: e.getValue('sys_updated_on') });
    var w = new GlideRecord('x_2326042_contin_time_card'); w.addQuery('task', t.getUniqueValue()); w.addQuery('report_type', 'work'); w.orderBy('user'); w.query();
    while (w.next()) tk.work.push({ sys_id: w.getUniqueValue(), user: w.user.user_name + '', week: w.getValue('week_start'), days: [w.getValue('sunday'), w.getValue('monday'), w.getValue('tuesday'), w.getValue('wednesday'), w.getValue('thursday')].join('/') });
    out.tasks.push(tk);
  }
  gs.info('PROBE ' + JSON.stringify(out));
})();
