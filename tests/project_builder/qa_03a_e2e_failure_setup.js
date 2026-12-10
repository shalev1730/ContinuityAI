/* QA (isolated, not deployed) — end-to-end failure / retry / preservation with a REAL unreachable endpoint.
 * Fixture: alias "Continuity PB – QA unreachable endpoint" + HTTP connection https://pb-qa-unreachable.invalid/v1 (no credential).
 * Both engines are pointed at it temporarily; qa_03c restores the original alias names / model IDs and deactivates the connection. */
function setProp(n, v) { var g = new GlideRecord('sys_properties'); if (g.get('name', n)) { g.setValue('value', v); g.update(); } }
function req(id, data) { return { pathParams: { id: id }, body: { data: data } }; }
var NAME = 'Continuity PB – QA unreachable endpoint';
var a = new GlideRecord('sys_alias');
if (!a.get('name', NAME)) {
    a.initialize(); a.setValue('name', NAME); a.setValue('id', 'x_2326042_contin.pb_qa_unreachable'); a.setValue('type', 'connection'); a.setValue('connection_type', 'http_connection');
    a.setValue('description', 'QA FIXTURE ONLY (AI Project Builder transport-failure test). Connection is deactivated after the test. Not used by the product.');
    a.insert();
}
var c = new GlideRecord('http_connection');
c.addQuery('connection_alias', a.getUniqueValue()); c.query();
if (!c.next()) { c.initialize(); c.setValue('name', 'PB QA unreachable'); c.setValue('connection_alias', a.getUniqueValue()); c.setValue('connection_url', 'https://pb-qa-unreachable.invalid/v1'); }
c.setValue('active', true); c.update() || c.insert();
gs.info('FIXTURE alias=' + a.getUniqueValue() + ' connection=' + c.getUniqueValue() + ' active=' + c.getValue('active'));
['analyzer', 'generator'].forEach(function (e) {
    gs.info('ORIG ' + e + ' alias=' + gs.getProperty('x_2326042_contin.pb.' + e + '.alias') + ' model=' + gs.getProperty('x_2326042_contin.pb.' + e + '.model'));
    setProp('x_2326042_contin.pb.' + e + '.alias', NAME);
    setProp('x_2326042_contin.pb.' + e + '.model', 'qa-unreachable-model');
});
var L = new ContinuityLLM();
gs.info('READINESS analyzer=[' + L.readiness('analyzer') + '] generator=[' + L.readiness('generator') + '] host=' + L.connectionStatus('generator').host);
var PB = new ContinuityProjectBuilder();
var id = PB.upload(req('', { file_name: 'QA_E2E_unreachable.md', size: 60, data_base64: 'IyBTcGVjCi0g15TXntei16jXm9eqINeq15DXpNep16gg15HXk9eZ16fXlA==' })).body.sys_id;
PB.saveExtraction(req(id, { extraction: { blocks: [{ id: 'b0', type: 'heading', level: 1, ref: 'sec1', text: 'QA E2E' }, { id: 'b1', type: 'list_item', ref: 'sec1', text: 'המערכת תאפשר יצירת בקשה.' }], visuals: [{ id: 'v1', ref: 'sec1', label: 'תרשים', kind: 'diagram', after_block: 1 }], refs: { sec1: 'סעיף: QA' }, router: [], stats: {}, warnings: [] } }));
PB.uploadVisual(req(id, { visual_id: 'v1', content_type: 'image/png', data_base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' }));
var s = PB.start(req(id, {}));
gs.info('START status=' + s.status + ' state=' + (s.body.state || JSON.stringify(s.body)) + ' IMPORT=' + id);
