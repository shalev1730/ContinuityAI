/* Continuity AI – R4-TEST-12b (scoped, isolated week 2027-03-28 only). Pre-freeze R4-12 check: TWO separate sessions
 * (two `now-sdk exec` processes) send C-12 for the SAME item with DIFFERENT request_ids at the same millisecond, through the
 * real ContinuityContract.c12 code (caller = maya; the item access check is opened in-script — authorization is R4-11).
 * ROLE 'A' / 'B' = the two decisions; ROLE 'check' = read-only result: decisions, executions, transfers, hours, capacity. */
var ROLE = 'check', START = 0;
var ITEM = 'fa7f8be593c11f10be68f925b503d602:e97f4be593c11f10be68f925b503d66b', TASK = 'e97f4be593c11f10be68f925b503d66b';
var ALLOC = { A: [{ user_sys_id: 'b2e0965593815b10be68f925b503d692', hours: 16 }], B: [{ user_sys_id: '36e0965593815b10be68f925b503d68c', hours: 16 }] };
var DAYS = ['2027-03-28', '2027-03-29', '2027-03-30', '2027-03-31', '2027-04-01'];
(function () {
  var out = { role: ROLE };
  if (ROLE == 'A' || ROLE == 'B') {
    var K = new ContinuityContract(); K.me = 'e6e0965593815b10be68f925b503d680';
    K.A.canManageUser = function () { return true; }; K.A.canSeeUser = function () { return true; };
    K.CV.canDecide = function () { return true; }; // department-head check (cmn_department is not readable from a scoped background script)
    while (new Date().getTime() < START) { /* align both sessions */ }
    out.t = new Date().getTime();
    var r = K.c12({ pathParams: { item_id: ITEM }, queryParams: {}, body: { data: { request_id: 'prefreeze-r4-12-' + ROLE, allocation: ALLOC[ROLE] } } });
    out.status = r.status; out.body = r.body; out.t_end = new Date().getTime();
  } else {
    var ST = new ContinuityStore(), CV = new ContinuityCoverage(), C = CV.C;
    out.rows = ST.rows({ run_id: 'ritm:fa7f8be593c11f10be68f925b503d602' }).filter(function (x) { return /allocation|exec_|transfer/.test(x.action_type); })
      .map(function (x) { return x.created + ' ' + x.action_type + ' ' + x.outcome + ' ' + (x.error || '').substring(0, 70) + ' key=' + (x.idempotency_key || '').replace(ITEM, 'ITEM').substring(0, 40); });
    var e = new GlideRecord('x_2326042_contin_employee_work_time'); e.addQuery('resource_plan.project_task', TASK); e.query(); out.ewt = [];
    while (e.next()) out.ewt.push(e.employee.user_name + ':' + e.getValue('planned_hours') + (e.getValue('is_replacement') == '1' ? 'R' : ''));
    var rp = new GlideRecord('x_2326042_contin_resource_plan'); rp.addQuery('project_task', TASK); rp.query(); rp.next(); out.rp_planned = rp.getValue('planned_hours');
    C.reset(); out.capacity = {};
    ['b2e0965593815b10be68f925b503d692', '36e0965593815b10be68f925b503d68c'].forEach(function (u) { out.capacity[C.profile(u).name] = DAYS.map(function (d) { return d.substring(5) + ':' + C.dayHours(u, d).work + '/' + C.capacity(u, d); }).join(' '); });
    var r2 = new GlideRecord('sc_req_item'); r2.get('fa7f8be593c11f10be68f925b503d602'); out.ritm = r2.state.getDisplayValue() + ' / ' + r2.request.request_state;
    out.state = CV.execState(ITEM);
  }
  gs.info('R4T12B ' + JSON.stringify(out));
})();
