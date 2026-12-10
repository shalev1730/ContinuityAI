/* Continuity AI – R4-RECOVER-01 (scoped, APPROVED by the user 2026-12-09). RITM0010009 recovery after the R4-10 root cause:
 * its Flow died at the loop limit and the user's proactive replacement already moved noa's work (0 live items).
 * Preconditions (abort if any fails): RITM active · approved · 0 live items · no exec_claim / transfer_hours / exec_item rows.
 * Action: the app's own FL-3 + close (ContinuityFlowSupport.finishIfDone) — freeze → absence for this RITM, RITM + REQ closed.
 * Prints before / after. Nothing else is written. */
var NUM = 'RITM0010009';
(function () {
  if (gs.getCurrentScopeName() != 'x_2326042_contin') { gs.error('R4-RECOVER-01 ABORT: scope'); return; }
  var r = new GlideRecord('sc_req_item'); if (!r.get('number', NUM)) { gs.error('R4-RECOVER-01 ABORT: not found'); return; }
  var id = r.getUniqueValue(), FS = new ContinuityFlowSupport(), ST = FS.ST, out = { ritm: NUM };
  var snap = function () {
    var g = new GlideRecord('sc_req_item'); g.get(id); var q = g.request.getRefRecord();
    var c = { freeze: 0, absence: 0 }, tc = new GlideRecord('x_2326042_contin_time_card'); tc.addQuery('task', id); tc.query();
    while (tc.next()) c[tc.getValue('report_type')] = (c[tc.getValue('report_type')] || 0) + 1;
    return { state: g.state.getDisplayValue(), active: g.getValue('active'), req: q.getValue('number') + ' ' + q.getValue('request_state'), cards: c };
  };
  out.before = snap();
  var ctx = FS.CV.ritmContext(id), rs = FS.runStatus(id);
  var execRows = ST.rows({ run_id: 'ritm:' + id, action_type: 'exec_claim' }).length + ST.rows({ run_id: 'ritm:' + id, action_type: 'transfer_hours' }).length + ST.rows({ run_id: 'ritm:' + id, action_type: 'exec_item' }).length;
  var approved = false; for (var i = 0; i < ctx.approvals.length; i++) if (ctx.approvals[i].state == 'approved') approved = true;
  out.pre = { active: ctx.info.active, approved: approved, live_items: ctx.items.length, exec_rows: execRows, runStatus: rs };
  if (!ctx.info.active || !approved || ctx.items.length !== 0 || execRows !== 0) { out.result = 'ABORT: preconditions not met'; gs.info('R4RECOVER ' + JSON.stringify(out)); return; }
  out.finish = FS.finishIfDone(id);
  out.after = snap();
  gs.info('R4RECOVER ' + JSON.stringify(out));
})();
