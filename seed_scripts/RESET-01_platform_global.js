/* seed_scripts/RESET-01_platform_global.js
 * Continuity AI – RESET-01 Platform Test-Data Reset (GLOBAL background script)
 * Run: System Definition > Scripts - Background, scope = global.
 * Removes ONLY test-generated records of the Catalog Item named 'בקשת היעדרות' (Phase 04):
 *   1 sys_flow_context (running, source = those RITMs): cancel via sn_fd.FlowAPI.cancel (no delete)
 *   2 sysapproval_approver (sysapproval = those RITMs)
 *   3 sc_item_option_mtom + sc_item_option (variable answers of those RITMs)
 *   4 sc_req_item (cat_item = the item)
 *   5 sc_request that no longer have any RITM
 * Does NOT touch users, groups, department, memberships, role grants or the Catalog Item.
 * No embedded CSV data (0 rows).
 */
var ITEM_NAME = 'בקשת היעדרות';
var CANCEL_REASON = 'Continuity AI RESET-01: test data reset';
var RUNNING = 'WAITING,IN_PROGRESS,QUEUED,CONTINUE_SYNC,PAUSED,PAUSED_IN_DEBUG';

function info(s) { gs.info('RESET-01 ' + s); }
function ids(table, field, op, value) {
  var a = [], gr = new GlideRecord(table);
  gr.addQuery(field, op, value);
  gr.query();
  while (gr.next()) a.push(gr.getUniqueValue());
  return a;
}
function del(table, sysIds) {
  if (!sysIds.length) return 0;
  var gr = new GlideRecord(table);
  gr.addQuery('sys_id', 'IN', sysIds.join(','));
  gr.deleteMultiple();
  return sysIds.length;
}

(function main() {
  var items = ids('sc_cat_item', 'name', '=', ITEM_NAME);
  if (!items.length) { info('nothing to reset (Catalog Item "' + ITEM_NAME + '" not found)'); return; }
  // POC isolation guard: act only on the single Global item bound to the Continuity flow
  if (items.length != 1) { gs.error('RESET-01 ABORT: ' + items.length + ' catalog items named "' + ITEM_NAME + '" — refusing to guess'); return; }
  var ci = new GlideRecord('sc_cat_item'); ci.get(items[0]);
  if (ci.getValue('sys_scope') != 'global' || String(ci.flow_designer_flow.getDisplayValue()) != 'Continuity – Absence Request') { gs.error('RESET-01 ABORT: item is not the Global item bound to "Continuity – Absence Request"'); return; }

  var ritms = [], reqs = {};
  var ri = new GlideRecord('sc_req_item');
  ri.addQuery('cat_item', 'IN', items.join(','));
  ri.query();
  while (ri.next()) { ritms.push(ri.getUniqueValue()); if (ri.getValue('request')) reqs[ri.getValue('request')] = true; }
  if (!ritms.length) { info('nothing to reset (no RITMs for Catalog Item "' + ITEM_NAME + '")'); return; }
  var R = ritms.join(',');

  // 1 cancel running flow contexts
  var cancelled = 0, failed = 0;
  var fc = new GlideRecord('sys_flow_context');
  fc.addQuery('source_record', 'IN', R);
  fc.addQuery('state', 'IN', RUNNING);
  fc.query();
  while (fc.next()) {
    try { sn_fd.FlowAPI.cancel(fc.getUniqueValue(), CANCEL_REASON); cancelled++; }
    catch (e) { failed++; info('cancel failed for flow context ' + fc.getUniqueValue() + ': ' + e); }
  }

  // 2 approvals
  var appr = del('sysapproval_approver', ids('sysapproval_approver', 'sysapproval', 'IN', R));

  // 3 variable answers
  var mtomIds = [], optIds = [];
  var mt = new GlideRecord('sc_item_option_mtom');
  mt.addQuery('request_item', 'IN', R);
  mt.query();
  while (mt.next()) { mtomIds.push(mt.getUniqueValue()); if (mt.getValue('sc_item_option')) optIds.push(mt.getValue('sc_item_option')); }
  var mtom = del('sc_item_option_mtom', mtomIds);
  var opts = del('sc_item_option', optIds);

  // 4 RITMs
  var ritmCount = del('sc_req_item', ritms);

  // 5 requests without any RITM
  var emptyReqs = [];
  for (var q in reqs) {
    var chk = new GlideRecord('sc_req_item');
    chk.addQuery('request', q);
    chk.setLimit(1);
    chk.query();
    if (!chk.hasNext()) emptyReqs.push(q);
  }
  var reqCount = del('sc_request', emptyReqs);

  info('sys_flow_context cancelled: ' + cancelled + (failed ? ' (failed: ' + failed + ')' : ''));
  info('sysapproval_approver deleted: ' + appr);
  info('sc_item_option_mtom deleted: ' + mtom + ' | sc_item_option deleted: ' + opts);
  info('sc_req_item deleted: ' + ritmCount);
  info('sc_request deleted: ' + reqCount);
  info('done. Next step: run RESET-02 (Fix Script, scope Continuity AI).');
})();
/* END RESET-01 */