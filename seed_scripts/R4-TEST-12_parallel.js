/* Continuity AI – R4-TEST-12 (scoped, isolated March-2027 test data only). TRUE multi-session concurrency test of the
 * execution engine (R4-12): two `now-sdk exec` processes (= two separate sessions) run this script at the same time,
 * each with a different ROLE. Both wait until START (epoch ms) and then call ContinuityExecution.executeItem.
 *   ROLE 'prep'  : writes the two competing decisions (as C-12 would: allocation_approved, approved_by maya, valid
 *                  signature) — run ONCE before the race. Prints START to use.
 *   ROLE 'A' / 'B': execute item A / item B at START.
 *   ROLE 'check' : prints the replacement's day totals vs. capacity and the Action Log rows of both items.
 * Engine-level by design: authorization is not part of this test (covered by R4-11). Decisions come from maya. */
var ROLE = 'prep', START = 0;
var MAYA = 'e6e0965593815b10be68f925b503d680', ITZIK = 'b2e0965593815b10be68f925b503d692', SHIRA = '3ae0965593815b10be68f925b503d6a1';
var ITEM_A = '434ea2619389db10be68f925b503d6df:08ecea6d9349db10be68f925b503d69f'; // daniel · PRJTASK002010 · 32 h
var ITEM_B = '434ea2619389db10be68f925b503d6df:c1f9bc29930d9b10be68f925b503d6f1'; // daniel · PRJTASK002008 · 8 h
var ALLOC = { A: [{ user_sys_id: ITZIK, hours: 26 }, { user_sys_id: SHIRA, hours: 6 }], B: [{ user_sys_id: ITZIK, hours: 8 }] };
var DAYS = ['2027-03-07', '2027-03-08', '2027-03-09', '2027-03-10', '2027-03-11'];
(function () {
  var CV = new ContinuityCoverage(), ST = CV.ST, out = { role: ROLE };
  if (ROLE == 'prep') {
    [['A', ITEM_A], ['B', ITEM_B]].forEach(function (x) {
      var it = CV.getItem(x[1]), alloc = CV.normalize(ALLOC[x[0]]);
      var v = CV.validate(it, alloc, MAYA);
      var row = ST.append({ run_id: 'ritm:' + it.ritm, absence_ritm: it.ritm, source_table: 'x_2326042_contin_project_task', source_sys_id: it.task_sys_id,
        action_type: 'allocation_approved', target_user: it.absent_user, approved_by: MAYA, approved_at: new GlideDateTime().getValue(),
        approved_selection_signature: CV.signature(it.item_id, alloc), outcome: v.valid ? 'success' : 'blocked', error: v.errors.join('; '),
        idempotency_key: 'alloc:' + it.item_id + ':r4-12-parallel-' + x[0], before_snapshot: {}, after_snapshot: { item_id: it.item_id, required_hours: it.required_hours, allocation: alloc, days: v.days } });
      out[x[0]] = { valid: v.valid, errors: v.errors, decision: row && row.sys_id };
    });
    out.start = new Date().getTime() + 45000;
  } else if (ROLE == 'A' || ROLE == 'B') {
    while (new Date().getTime() < START) { /* align both sessions */ }
    out.t = new Date().getTime();
    out.result = new ContinuityExecution().executeItem(ROLE == 'A' ? ITEM_A : ITEM_B);
    out.t_end = new Date().getTime();
  } else {
    var C = CV.C; C.reset(); out.days = {};
    [ITZIK, SHIRA].forEach(function (u) { out.days[C.profile(u).name] = DAYS.map(function (d) { return d.substring(8) + ':' + C.dayHours(u, d).work + '/' + C.capacity(u, d); }).join(' '); });
    out.rows = ST.rows({ run_id: 'ritm:434ea2619389db10be68f925b503d6df' }).filter(function (r) { return /exec_|transfer|allocation/.test(r.action_type); })
      .map(function (r) { return r.created + ' ' + r.action_type + ' ' + r.outcome + ' ' + (r.error || '').substring(0, 80) + ' ' + (r.after && r.after.item_id ? r.after.item_id.substring(33, 41) : ''); });
    out.statusA = CV.execState(ITEM_A); out.statusB = CV.execState(ITEM_B);
  }
  gs.info('R4T12 ' + JSON.stringify(out));
})();
