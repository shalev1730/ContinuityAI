/* Continuity AI – TEST-01 unique constraints (Phase 01 AC 7), scope x_2326042_contin.
 * Tries ONE duplicate insert per unique field, with an existing value, workflow off (only the DB constraint decides).
 * Expected: every insert is rejected (no sys_id). If a duplicate is accepted, the script removes exactly that test row
 * (created by this script a moment earlier) and reports FAIL — no pre-existing record is touched. */
(function () {
  var P = 'x_2326042_contin_', out = [];
  function tryDup(table, field, fill) {
    var src = new GlideRecord(P + table); src.addNotNullQuery(field); src.setLimit(1); src.query();
    if (!src.next()) { out.push(table + '.' + field + ': SKIP (no existing row)'); return; }
    var val = src.getValue(field);
    var before = new GlideAggregate(P + table); before.addQuery(field, val); before.addAggregate('COUNT'); before.query(); before.next();
    var n0 = parseInt(before.getAggregate('COUNT'), 10);
    var g = new GlideRecord(P + table); g.initialize(); g.setWorkflow(false);
    g.setValue(field, val); if (fill) fill(g, src);
    var id = g.insert();
    var after = new GlideAggregate(P + table); after.addQuery(field, val); after.addAggregate('COUNT'); after.query(); after.next();
    var n1 = parseInt(after.getAggregate('COUNT'), 10);
    if (id && n1 > n0) {
      var d = new GlideRecord(P + table); if (d.get(id)) { d.setWorkflow(false); d.deleteRecord(); }
      out.push(table + '.' + field + ': FAIL duplicate accepted (test row ' + id + ' removed)');
    } else out.push(table + '.' + field + ': PASS duplicate rejected (rows with value: ' + n0 + ' -> ' + n1 + ', insert returned ' + (id || 'null') + ')');
  }
  tryDup('skill', 'name');
  tryDup('employee_profile', 'employee', function (g, s) { g.setValue('team', s.getValue('team')); });
  tryDup('resource_plan', 'project_task');
  tryDup('action_log', 'idempotency_key', function (g, s) { g.setValue('action_type', s.getValue('action_type')); });
  for (var i = 0; i < out.length; i++) gs.info('TEST-01 ' + out[i]);
})();
