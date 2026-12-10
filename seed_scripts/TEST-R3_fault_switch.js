/* Continuity AI – TEST-R3 fault switch (scoped). TEST ONLY. MODE 'on' arms the rollback fault for exactly one transfer row of one
 * TEST item; MODE 'off' clears it. Always run 'off' after the test (also if the test failed). */
var MODE = 'on';
var VALUE = 'manual:f2e0965593815b10be68f925b503d68f:db7c0bd593c95b10be68f925b503d69d#e6e0965593815b10be68f925b503d680'; // item = lior / PRJTASK002005 (test task), row = cai.maya
(function () {
  var p = new GlideRecord('sys_properties'); p.addQuery('name', 'x_2326042_contin.test.fail_transfer'); p.query();
  if (!p.next()) { gs.error('FAULT property missing'); return; }
  if (MODE == 'on' && VALUE.indexOf('db7c0bd593c95b10be68f925b503d69d') < 0) { gs.error('FAULT refused: only the PRJTASK002005 test item may be armed'); return; }
  p.setValue('value', MODE == 'on' ? VALUE : '');
  p.update();
  gs.info('FAULT ' + MODE + ' -> value="' + gs.getProperty('x_2326042_contin.test.fail_transfer', '') + '"');
})();
