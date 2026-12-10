/* Continuity AI – ATF-R4 runner switch (GLOBAL). User-approved TEMPORARY change of the single global property
 * sn_atf.runner.enabled for the round-4 ATF run. MODE 'on' records the original value in this output and sets true;
 * MODE 'restore' writes back ORIGINAL. No other property is touched. */
var MODE = 'on';
var ORIGINAL = 'false';
(function () {
  var p = new GlideRecord('sys_properties'); p.addQuery('name', 'sn_atf.runner.enabled'); p.query();
  if (!p.next()) { gs.error('ATF-R4 property sn_atf.runner.enabled not found'); return; }
  gs.info('ATF-R4 before: sn_atf.runner.enabled=' + p.getValue('value') + ' scope=' + p.getValue('sys_scope'));
  p.setValue('value', MODE == 'on' ? 'true' : ORIGINAL);
  p.update();
  gs.info('ATF-R4 after: sn_atf.runner.enabled=' + gs.getProperty('sn_atf.runner.enabled'));
})();

