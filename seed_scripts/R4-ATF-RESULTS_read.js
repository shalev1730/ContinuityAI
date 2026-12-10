/* Continuity AI – R4-ATF-RESULTS (READ-ONLY, GLOBAL). Prints every test result + step output of one ATF suite result. */
var SUITE_RESULT = '918a26259349db10be68f925b503d691';
(function () {
  var out = [], sr = new GlideRecord('sys_atf_test_suite_result');
  if (SUITE_RESULT.indexOf('latest:') === 0) { // 'latest:<suite sys_id>' = newest result of that suite
    var l = new GlideRecord('sys_atf_test_suite_result'); l.addQuery('test_suite', SUITE_RESULT.substring(7)); l.orderByDesc('sys_created_on'); l.setLimit(1); l.query();
    if (l.next()) SUITE_RESULT = l.getUniqueValue();
  }
  if (sr.get(SUITE_RESULT)) out.push('SUITE ' + sr.test_suite.getDisplayValue() + ' status=' + sr.getValue('status') + ' success=' + sr.getValue('success_count') + ' failure=' + sr.getValue('failure_count') + ' skipped=' + sr.getValue('skip_count') + ' start=' + sr.getValue('start_time') + ' end=' + sr.getValue('end_time'));
  var tr = new GlideRecord('sys_atf_test_result'); tr.addQuery('parent', SUITE_RESULT); tr.orderBy('test.name'); tr.query();
  while (tr.next()) {
    out.push('TEST ' + tr.test.getDisplayValue() + ' ' + tr.getValue('status') + ' (' + tr.getUniqueValue() + ')');
    var st = new GlideRecord('sys_atf_test_result_step'); st.addQuery('test_result', tr.getUniqueValue()); st.orderBy('order'); st.query();
    while (st.next()) {
      var msg = String(st.getValue('output') || st.getValue('summary') || '').replace(/\s+/g, ' ');
      out.push('  step ' + st.getValue('order') + ' ' + st.getValue('status') + ' :: ' + msg.substring(0, 600));
    }
  }
  gs.info('ATFRES\n' + out.join('\n'));
})();
