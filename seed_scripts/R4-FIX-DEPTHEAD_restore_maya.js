/* Continuity AI – R4-FIX-DEPTHEAD (GLOBAL, APPROVED by the user 2026-12-09). The SOW department head was found changed to
 * 'admin' (2026-12-09 09:14:15 UTC, by admin, not by a Round-4 script). Restores cmn_department SOW.dept_head = cai.maya
 * (the seed value). One field of one record; prints before / after. */
(function () {
  var DEPT = 'eae0965593815b10be68f925b503d632', MAYA = 'e6e0965593815b10be68f925b503d680';
  var d = new GlideRecord('cmn_department');
  if (!d.get(DEPT)) { gs.error('DEPTHEAD ABORT: department not found'); return; }
  var before = d.dept_head.user_name + '';
  if (d.getValue('dept_head') != MAYA) { d.setValue('dept_head', MAYA); d.update(); }
  d.get(DEPT);
  gs.info('DEPTHEAD ' + d.getValue('name') + ' before=' + before + ' after=' + d.dept_head.user_name + ' updated=' + d.getValue('sys_updated_on'));
})();
