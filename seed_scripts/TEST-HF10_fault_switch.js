/* Continuity AI – TEST-HF10 fault switch (scoped). TEST ONLY (Final Pre-Freeze HF-10: "use the existing Round 4 failure
 * mechanism; no permanent setting change"). Arms the existing rollback fault for ONE transfer row of the isolated HF-10
 * item (shira · PRJTASK002050). MODE 'off' clears it — always run 'off' right after the test. */
var MODE = 'off';
var ROW_USER = 'f2e0965593815b10be68f925b503d68f'; // replacement row that must fail (lior = f2e0…68f, daniel = 36e0…68c)
var ITEM = 'manual:3ae0965593815b10be68f925b503d6a1:638a63e193c51f10be68f925b503d679';
(function () {
  var p = new GlideRecord('sys_properties'); p.addQuery('name', 'x_2326042_contin.test.fail_transfer'); p.query();
  if (!p.next()) { gs.error('FAULT property missing'); return; }
  var before = p.getValue('value') || '';
  p.setValue('value', MODE == 'on' ? ITEM + '#' + ROW_USER : '');
  p.update();
  gs.info('FAULT ' + MODE + ' before="' + before + '" after="' + gs.getProperty('x_2326042_contin.test.fail_transfer', '') + '"');
})();
