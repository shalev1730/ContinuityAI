/* QA positive control (global): temporarily make maya the owner of a QA import, read it as maya, restore. */
var QA = '603001ce93cd9f10be68f925b503d658', MAYA = 'e6e0965593815b10be68f925b503d680', ITZIK = 'b2e0965593815b10be68f925b503d692', admin = gs.getUserID();
var g = new GlideRecord('x_2326042_contin_pb_import'); g.get(QA); var orig = g.getValue('owner'); g.setValue('owner', MAYA); g.setWorkflow(false); g.update();
function seen(u) { gs.getSession().impersonate(u); try { var s = new GlideRecordSecure('x_2326042_contin_pb_import'); s.addQuery('sys_id', QA); s.query(); var r = s.next(); var a = new GlideRecordSecure('sys_attachment'); a.addQuery('table_sys_id', QA); a.query(); var n = 0; while (a.next()) n++; return { row: r, att: n }; } finally { gs.getSession().impersonate(admin); } }
var m = seen(MAYA), i = seen(ITZIK);
g.get(QA); g.setValue('owner', orig); g.setWorkflow(false); g.update();
g.get(QA);
gs.info((m.row && m.att > 0 ? 'PASS' : 'FAIL') + ' A6 owner (maya) reads her import and its source document :: row=' + m.row + ' attachments=' + m.att);
gs.info((!i.row && i.att === 0 ? 'PASS' : 'FAIL') + ' A7 another user (itzik) does not see it :: row=' + i.row + ' attachments=' + i.att);
gs.info('owner restored=' + (g.getValue('owner') == orig));