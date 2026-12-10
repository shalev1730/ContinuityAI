/* Continuity AI – R4-DIAG-01 (READ-ONLY, GLOBAL). R4-10 diagnosis.
 * 1) every RITM of the absence item: state / active / flow context state
 * 2) full detail of NUM: flow contexts + errors + log, Action Log rows, runStatus, isExecuted per item. No writes. */
var NUM = 'RITM0010009';
(function () {
  var out = { at: new GlideDateTime().getValue(), ritms: [] };
  var all = new GlideRecord('sc_req_item'); all.addQuery('cat_item', '6632da1993815b10be68f925b503d633'); all.orderBy('number'); all.query();
  while (all.next()) {
    var fcs = [], fc = new GlideRecord('sys_flow_context'); fc.addQuery('source_record', all.getUniqueValue()); fc.query();
    while (fc.next()) fcs.push(fc.getValue('state') + (fc.getValue('error_message') ? ' ERR:' + fc.getValue('error_message').substring(0, 120) : ''));
    out.ritms.push([all.getValue('number'), all.getDisplayValue('state'), 'active=' + all.getValue('active'), all.getValue('sys_created_on'), all.getValue('sys_updated_on'), fcs.join(' ; ')].join(' | '));
  }
  var r = new GlideRecord('sc_req_item'); r.addQuery('number', NUM); r.query();
  if (!r.next()) { gs.info('DIAG ' + JSON.stringify(out)); return; }
  var id = r.getUniqueValue();
  out.ritm = { sys_id: id, state: r.getDisplayValue('state'), active: r.getValue('active'), start: r.variables.start_date + '', end: r.variables.end_date + '', absent: r.variables.absent_user.getDisplayValue() + '' };
  out.flow = [];
  var fc2 = new GlideRecord('sys_flow_context'); fc2.addQuery('source_record', id); fc2.query();
  while (fc2.next()) {
    var f = { sys_id: fc2.getUniqueValue(), state: fc2.getValue('state'), created: fc2.getValue('sys_created_on'), updated: fc2.getValue('sys_updated_on'), error: fc2.getValue('error_message') || '', log: [] };
    var lg = new GlideRecord('sys_flow_log'); lg.addQuery('context', fc2.getUniqueValue()); lg.orderByDesc('sys_created_on'); lg.setLimit(15); lg.query();
    while (lg.next()) f.log.push(lg.getValue('sys_created_on') + ' [' + lg.getValue('level') + '] ' + (lg.getValue('message') || '').substring(0, 200));
    out.flow.push(f);
  }
  out.log = [];
  var l = new GlideRecord('x_2326042_contin_action_log'); l.addQuery('absence_ritm', id); l.orderBy('sys_created_on'); l.query();
  while (l.next()) out.log.push([l.getValue('sys_created_on'), l.getValue('action_type'), l.getValue('outcome'), (l.getValue('error') || '').substring(0, 160), l.target_user.user_name + '', l.getValue('sys_created_by'), l.getValue('idempotency_key'), (l.getValue('after_snapshot') || '').substring(0, 220)].join(' | '));
  try {
    var FS = new x_2326042_contin.ContinuityFlowSupport();
    out.runStatus = FS.runStatus(id);
    var ctx = FS.CV.ritmContext(id), ex = new x_2326042_contin.ContinuityExecution();
    out.items = [];
    for (var i = 0; ctx && i < ctx.items.length; i++) {
      var it = ctx.items[i], dec = FS.ST.decision(it.item_id);
      out.items.push({ item: it.item_id, task: it.task.number, req: it.required_hours, executed: FS.CV.isExecuted(it.item_id), engineExecuted: ex.isExecuted(it.item_id), decision: dec ? { id: dec.sys_id, created: dec.created, alloc: dec.after && dec.after.allocation } : null });
    }
  } catch (e) { out.err = String(e); }
  gs.info('DIAG ' + JSON.stringify(out));
})();
