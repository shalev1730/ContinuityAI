/* Continuity AI – TEST-HF10 (scoped, admin). TEST ONLY on the isolated HF-10 item B (shira · PRJTASK002051).
 * C-12 executes a decision immediately, so the window "approved, execution not run yet" cannot be held open through
 * the UI. STEP 'decide' writes ONE allocation_approved success row exactly as C-12 does (same signature / snapshot),
 * approved_by = the admin running this test, WITHOUT executing. STEP 'block' then changes the absent employee's hours
 * on the task (the manager edited the plan after the approval) and runs the real engine for the item → blocked. */
var STEP = 'block';
var SHIRA = '3ae0965593815b10be68f925b503d6a1', OR = '76e0965593815b10be68f925b503d689';
var TASK = 'b38a6f2993c51f10be68f925b503d606', CARD = 'c49a6f2993c51f10be68f925b503d60f';
var ITEM = 'manual:' + SHIRA + ':' + TASK;
(function () {
  if (gs.getCurrentScopeName() != 'x_2326042_contin') { gs.error('HF10 ABORT scope'); return; }
  var CV = new ContinuityCoverage(), ST = CV.ST, out = {};
  var item = CV.getItem(ITEM);
  if (!item) { gs.info('HF10 ' + STEP + ' item not listed'); return; }
  if (STEP == 'decide') {
    var alloc = CV.normalize([{ user_sys_id: OR, hours: item.required_hours }]);
    var v = CV.validate(item, alloc, 'e6e0965593815b10be68f925b503d680'); // validated for the department head (maya), as C-12 does for her
    var row = ST.append({ run_id: ST.manualRunId(SHIRA), absence_ritm: '', source_table: 'x_2326042_contin_project_task', source_sys_id: TASK,
      action_type: 'allocation_approved', target_user: SHIRA, approved_by: gs.getUserID(), approved_at: new GlideDateTime().getValue(),
      approved_selection_signature: CV.signature(ITEM, alloc), outcome: v.valid ? 'success' : 'blocked', error: v.valid ? '' : v.errors.join('; '),
      idempotency_key: 'alloc:' + ITEM + ':hf10-test-decided2', before_snapshot: {}, after_snapshot: { item_id: ITEM, required_hours: item.required_hours, allocation: alloc, days: v.days } });
    out = { valid: v.valid, row: row && row.sys_id, state: CV.execState(ITEM) };
  } else {
    var c = new GlideRecord('x_2326042_contin_time_card'); c.get(CARD);
    var before = c.getValue('tuesday'); c.setValue('tuesday', parseFloat(before) + 1); c.update();
    var r = new ContinuityExecution().executeItem(ITEM);
    out = { card_tuesday: before + '->' + c.getValue('tuesday'), exec: r, state: CV.execState(ITEM) };
  }
  gs.info('HF10 ' + STEP + ' ' + JSON.stringify(out));
})();
