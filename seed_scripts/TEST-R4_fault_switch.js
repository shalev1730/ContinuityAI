/* Continuity AI – TEST-R4 fault switch (scoped). TEST ONLY, APPROVED by the user for R4-13 (2026-12-09).
 * MODE 'on' arms the rollback fault for exactly ONE transfer row of the isolated R4-13 item (RITM0010020 / PRJTASK002012,
 * row = cai.tamar); MODE 'off' clears it. Always run 'off' after the test (also if the test failed). */
var MODE = 'on';
var VALUE = 'e09f26a59389db10be68f925b503d685:838f26659389db10be68f925b503d6c2#76e0965593815b10be68f925b503d6aa';
(function () {
  var p = new GlideRecord('sys_properties'); p.addQuery('name', 'x_2326042_contin.test.fail_transfer'); p.query();
  if (!p.next()) { gs.error('FAULT property missing'); return; }
  if (MODE == 'on' && VALUE.indexOf('838f26659389db10be68f925b503d6c2') < 0) { gs.error('FAULT refused: only the PRJTASK002012 test item may be armed'); return; }
  var before = p.getValue('value') || '';
  p.setValue('value', MODE == 'on' ? VALUE : '');
  p.update();
  gs.info('FAULT ' + MODE + ' before="' + before + '" after="' + gs.getProperty('x_2326042_contin.test.fail_transfer', '') + '"');
})();
