/* Continuity AI – R4-TEST-01b (READ-ONLY, scoped). Pre-freeze R4-01 check of C-10 with the REAL stored Agent 2 row of an
 * isolated item: (1) item as is → the stored explanation is used (its inputs are unchanged); (2) the same item with its
 * required hours reduced in memory (what U-1 gives after a partial failure / another transfer) → the stored text must be
 * rebuilt and the stored options (written for the old total) must be replaced by current options, not disappear.
 * Writes nothing. Caller = maya, access checks opened in-script (authorization is covered by R4-11). */
var ITEM = 'fa7f8be593c11f10be68f925b503d602:e97f4be593c11f10be68f925b503d66b', NEW_REQUIRED = 8;
(function () {
  var out = {}, ST = new ContinuityStore(), saved = ST.candidates(ITEM);
  out.stored = saved ? { candidates: (saved.candidates || []).map(function (c) { return c.user_sys_id.substring(0, 6) + ' req=' + c.required_hours + ' free=' + c.available_hours + ' :: ' + c.explanation; }), options: (saved.options || []).map(function (o) { return JSON.stringify(o.rows) + ' ' + o.explanation; }) } : null;
  var run = function (override) {
    var K = new ContinuityContract(); K.me = 'e6e0965593815b10be68f925b503d680';
    K.A.canManageUser = function () { return true; };
    var real = K.CV.getItem(ITEM);
    if (override) real.required_hours = override;
    K._itemFor = function () { return { item: real }; };
    var b = K.c10({ pathParams: { item_id: ITEM }, queryParams: {}, body: { data: {} } }).body;
    return { required: real.required_hours, candidates: b.candidates.map(function (c) { return c.user.name.trim() + ' ' + c.available_hours + 'h :: ' + c.explanation; }), options: b.options.map(function (o) { return JSON.stringify(o.rows) + ' ' + o.explanation; }) };
  };
  out.as_is = run(null);
  out.required_changed = run(NEW_REQUIRED);
  gs.info('R4T01B ' + JSON.stringify(out));
})();
