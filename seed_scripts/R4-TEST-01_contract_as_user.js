/* Continuity AI – R4-TEST-01 (READ-ONLY, scoped). Calls READ contracts (C-10 candidates, C-14 actions, C-16 manual items,
 * C-08 RITM view) through the real ContinuityContract code under an impersonated user, and prints the JSON.
 * Writes nothing (C-10 / C-14 / C-16 / C-08 are GET contracts). The session is returned to the original user at the end. */
var AS = 'e6e0965593815b10be68f925b503d680'; // cai.maya
var CALLS = [
  ['c14', { user_sys_id: 'f6e0965593815b10be68f925b503d6a4' }],          // noa profile actions
  ['c16', { user_sys_id: 'f6e0965593815b10be68f925b503d6a4' }],          // noa manual items
  ['c08', { sys_id: '2c9c6a5993855b10be68f925b503d651' }],               // RITM0010009
  ['c10', { item_id: '2c9c6a5993855b10be68f925b503d651:a41ca61993855b10be68f925b503d6ec' }] // RITM0010009 item
];
var MANUAL_C10_FOR = 'f6e0965593815b10be68f925b503d6a4'; // also C-10 for every manual item of this user
/* NOTE: scoped scripts cannot impersonate, so this LOGIC test sets the contract's caller to AS and opens its access checks
 * (canManageUser / canSeeUser / _headsDeptOf) inside this script only. It verifies the CONTENT (ranking, capacity,
 * explanations). Authorization is tested separately through real REST calls as each user (R4-11). */
(function () {
  var orig = gs.getUserID(), out = { as: AS, results: [], mode: 'logic-only (access checks opened in-script)' };
  try {
    var K = new ContinuityContract();
    K.me = AS;
    K.A.canManageUser = function () { return true; };
    K.A.canSeeUser = function () { return true; };
    K._headsDeptOf = function () { return true; };
    var call = function (id, path) { var r = K[id]({ pathParams: path, queryParams: {}, body: { data: {} } }); return { call: id, path: path, status: r.status, body: r.body }; };
    for (var i = 0; i < CALLS.length; i++) out.results.push(call(CALLS[i][0], CALLS[i][1]));
    if (MANUAL_C10_FOR) {
      var items = new ContinuityCoverage().manualItems(MANUAL_C10_FOR);
      for (var k = 0; k < items.length; k++) out.results.push(call('c10', { item_id: items[k].item_id }));
    }
  } catch (e) { out.error = String(e); }
  out.back_to = gs.getUserName();
  gs.info('R4TEST01 ' + JSON.stringify(out));
})();
