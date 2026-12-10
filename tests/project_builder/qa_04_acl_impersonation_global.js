var U = { maya: 'e6e0965593815b10be68f925b503d680', or: '76e0965593815b10be68f925b503d689', itzik: 'b2e0965593815b10be68f925b503d692' };
var admin = gs.getUserID(), out = [];
function rec(id, ok, d) { out.push((ok ? 'PASS ' : 'FAIL ') + id + ' :: ' + d); }
// an import owned by admin (QA), for the foreign-row checks
var g0 = new GlideRecord('x_2326042_contin_pb_import'); g0.addQuery('owner', admin); g0.orderByDesc('sys_created_on'); g0.setLimit(1); g0.query(); g0.next();
var foreign = g0.getUniqueValue();
function as(u, fn) { gs.getSession().impersonate(U[u]); try { return fn(); } finally { gs.getSession().impersonate(admin); } }
var who = as('or', function () { return gs.getUserName(); });
rec('A0 impersonation available in this context', who == 'cai.or', 'user=' + who);
['maya', 'or', 'itzik'].forEach(function (u) {
  var r = as(u, function () {
    var g = new GlideRecordSecure('x_2326042_contin_pb_import'); g.addQuery('sys_id', foreign); g.query(); var row = g.next();
    var all = new GlideRecordSecure('x_2326042_contin_pb_import'); all.query(); var n = 0, others = 0; while (all.next()) { n++; if (all.getValue('owner') != gs.getUserID()) others++; }
    var a = new GlideRecordSecure('sys_attachment'); a.addQuery('table_name', 'x_2326042_contin_pb_import'); a.addQuery('table_sys_id', foreign); a.query(); var att = 0; while (a.next()) att++;
    var c = new GlideRecordSecure('x_2326042_contin_pb_import'); var canCreate = c.canCreate();
    var w = new GlideRecordSecure('x_2326042_contin_pb_import'); w.get(foreign); var canWrite = w.isValidRecord() && w.canWrite();
    var own = new GlideRecord('x_2326042_contin_pb_import'); own.addQuery('owner', gs.getUserID()); own.query(); var ownN = own.getRowCount(); var sec = new GlideRecordSecure('x_2326042_contin_pb_import'); sec.addQuery('owner', gs.getUserID()); sec.query(); var ownSeen = 0; while (sec.next()) ownSeen++;
    return { ownN: ownN, ownSeen: ownSeen, row: row, n: n, others: others, att: att, canCreate: canCreate, canWrite: canWrite };
  });
  rec('A1 ' + u + ': foreign import row not readable', !r.row && r.others === 0, 'visible=' + r.row + ' rows=' + r.n + ' foreign_rows=' + r.others);
  rec('A2 ' + u + ': foreign import attachments (source document, images) not readable', !r.att, 'visible_rows=' + r.att);
  rec('A1b ' + u + ': own imports readable (positive control)', r.ownSeen === r.ownN, 'own=' + r.ownN + ' seen=' + r.ownSeen);
  rec('A3 ' + u + ': cannot write a foreign import', !r.canWrite, 'canWrite=' + r.canWrite);
  rec('A4 ' + u + ': table create ACL = work manager only', r.canCreate === (u != 'itzik'), 'canCreate=' + r.canCreate);
});
var del = as('maya', function () { var g = new GlideRecordSecure('x_2326042_contin_pb_import'); g.addQuery('owner', U.maya); g.setLimit(1); g.query(); return g.next() ? g.canDelete() : 'no own row'; });
rec('A5 owner cannot delete an import (delete ACL false)', del === false || del == 'no own row', 'canDelete=' + del);
gs.info('foreign import=' + foreign);
for (var i = 0; i < out.length; i++) gs.info(out[i]);