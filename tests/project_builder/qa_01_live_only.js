/* QA (isolated, not deployed): AI Project Builder Live-only regression — run with
 *   now-sdk exec -a ContinuityAI --scope x_2326042_contin -f tests/project_builder/qa_01_live_only.js
 * Changes nothing permanent: engine properties touched by R3 are restored; imports created are owned by the runner (admin). */
var out = [];
function rec(id, ok, detail) { out.push((ok ? 'PASS ' : 'FAIL ') + id + ' :: ' + detail); }
function req(id, data) { return { pathParams: { id: id }, body: { data: data } }; }
function prop(n) { var g = new GlideRecord('sys_properties'); return g.get('name', n) ? String(g.getValue('value')) : null; }
var PB = new ContinuityProjectBuilder(), L = new ContinuityLLM();

// R1 — Mock cannot be enabled: no Mock engine, no mode / fault properties, no mode in the API
var si = new GlideRecord('sys_script_include'); si.addQuery('name', 'ContinuityPBMock'); si.query();
rec('R1.1 Mock script include removed', !si.hasNext(), 'ContinuityPBMock rows=' + si.getRowCount());
rec('R1.2 mode / fault properties removed', prop('x_2326042_contin.pb.mode') === null && prop('x_2326042_contin.pb.test.fault') === null, 'pb.mode=' + prop('x_2326042_contin.pb.mode') + ' pb.test.fault=' + prop('x_2326042_contin.pb.test.fault'));
rec('R1.3 LLM client has no mode / fault switch', typeof L.mode == 'undefined' && typeof L._fault == 'undefined', 'mode=' + typeof L.mode + ' _fault=' + typeof L._fault);
var ctx = PB.context().body;
rec('R1.4 context exposes no mode', !('mode' in ctx) && ctx.engines.analyzer.name == 'Document Analyzer' && ctx.engines.generator.name == 'Project Generator', 'keys=' + Object.keys(ctx).join(','));
var st = PB.saveSettings(req('', { mode: 'mock' }));
rec('R1.5 saveSettings ignores a mode value', st.status == 200 && !('mode' in st.body) && prop('x_2326042_contin.pb.mode') === null, 'status=' + st.status + ' keys=' + Object.keys(st.body).join(','));
var scripts = ['ContinuityProjectBuilder', 'ContinuityLLM', 'ContinuityPBSchema', 'ContinuityPBPrompts'], hits = [];
for (var i = 0; i < scripts.length; i++) { var s = new GlideRecord('sys_script_include'); if (s.get('name', scripts[i])) { var code = String(s.getValue('script')); if (/ContinuityPBMock|_mockChat|test\.fault|\.mode\(\)/.test(code)) hits.push(scripts[i]); } }
rec('R2 no simulated-answer path in the deployed scripts', hits.length === 0, 'hits=' + hits.join(','));

// R3 — settings screen data + independent engine configuration
var s0 = PB.settings().body;
rec('R3.1 settings: both engines with config/connection/readiness', !!(s0.engines.analyzer.config && s0.engines.generator.connection && 'readiness' in s0.engines.analyzer), 'analyzer.alias=' + s0.engines.analyzer.config.alias + ' generator.alias=' + s0.engines.generator.config.alias);
var keep = { a: s0.engines.analyzer.config, g: s0.engines.generator.config };
PB.saveSettings(req('', { engines: { analyzer: { model: 'qa-vision-model', timeout_ms: 90000, temperature: 0.05 } } }));
var s1 = PB.settings().body;
rec('R3.2 analyzer saved independently', s1.engines.analyzer.config.model == 'qa-vision-model' && s1.engines.analyzer.config.timeout_ms == 90000 && s1.engines.generator.config.model == keep.g.model && s1.engines.generator.config.timeout_ms == keep.g.timeout_ms, 'analyzer=' + s1.engines.analyzer.config.model + '/' + s1.engines.analyzer.config.timeout_ms + ' generator=' + (s1.engines.generator.config.model || "''") + '/' + s1.engines.generator.config.timeout_ms);
var bad = PB.saveSettings(req('', { engines: { generator: { endpoint: 'https://evil.example/x' } } }));
rec('R3.3 absolute endpoint rejected (URL only via alias)', bad.status == 422, 'status=' + bad.status);
PB.saveSettings(req('', { engines: { analyzer: { model: keep.a.model, timeout_ms: keep.a.timeout_ms, temperature: keep.a.temperature } } }));
var s2 = PB.settings().body;
rec('R3.4 analyzer settings restored', s2.engines.analyzer.config.model == keep.a.model && s2.engines.analyzer.config.timeout_ms == keep.a.timeout_ms, 'model=' + (s2.engines.analyzer.config.model || "''"));
var t1 = PB.testEngine({ pathParams: { engine: 'generator' } }).body;
rec('R3.5 connection test of an unconfigured engine names the problem', t1.ok === false && /Project Generator/.test(t1.message), t1.message);

// R4/R5 — unconfigured engine blocks start; text documents do not need the vision engine; work is kept
var TXT = 'IyBTcGVjCi0g15TXntei16jXm9eqINeq15DXpNep16gg15HXk9eZ16fXlA==';
var PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
function mk(name, vis) {
    var id = PB.upload(req('', { file_name: name, size: 60, data_base64: TXT })).body.sys_id;
    PB.saveExtraction(req(id, { extraction: { blocks: [{ id: 'b0', type: 'heading', level: 1, ref: 'sec1', text: 'QA ' + name }, { id: 'b1', type: 'list_item', ref: 'sec1', text: 'המערכת תאפשר יצירת בקשה.' }], visuals: vis ? [{ id: 'v1', ref: 'sec1', label: 'תרשים', kind: 'diagram', after_block: 1 }] : [], refs: { sec1: 'סעיף: QA' }, router: [], stats: {}, warnings: [] } }));
    if (vis) PB.uploadVisual(req(id, { visual_id: 'v1', content_type: 'image/png', data_base64: PNG }));
    return id;
}
var idT = mk('QA_R4_text_only.md', false), rT = PB.start(req(idT, {}));
rec('R4 text-only document: only Project Generator is required', rT.status == 422 && /Project Generator/.test(rT.body.error.message) && !/Document Analyzer/.test(rT.body.error.message), rT.status + ' ' + rT.body.error.message);
var idV = mk('QA_R5_with_visual.md', true), rV = PB.start(req(idV, {}));
rec('R5.1 document with visuals: both engines named', rV.status == 422 && /Document Analyzer/.test(rV.body.error.message) && /Project Generator/.test(rV.body.error.message), rV.status + ' ' + rV.body.error.message);
var g = new GlideRecord('x_2326042_contin_pb_import'); g.get(idV);
var ex = JSON.parse(g.getValue('extraction') || 'null'), att = new GlideRecord('sys_attachment'); att.addQuery('table_sys_id', idV); att.query();
rec('R5.2 nothing started, document + extraction + image kept', g.getValue('state') == 'extracted' && ex && ex.blocks.length == 2 && ex.visuals[0].attachment && att.getRowCount() == 2 && !g.getValue('generator_output'), 'state=' + g.getValue('state') + ' blocks=' + (ex ? ex.blocks.length : 0) + ' attachments=' + att.getRowCount());
rec('R5.3 no answer was produced', !g.getValue('draft') && !g.getValue('analyzer_output'), 'draft=' + (g.getValue('draft') ? 'yes' : 'no'));
var tl = JSON.parse(g.getValue('timeline') || '[]');
rec('R5.4 refusal recorded in the import timeline', tl.length && tl[tl.length - 1].kind == 'error', tl.length ? tl[tl.length - 1].msg : '');

// R6 — legacy imports from the removed test engine cannot continue
var lg = new GlideRecord('x_2326042_contin_pb_import'); lg.addQuery('mode', 'mock'); lg.addQuery('state', 'ready'); lg.setLimit(1); lg.query();
if (lg.next()) {
    var pv = PB.preview(req(lg.getUniqueValue())), cr = PB.create(req(lg.getUniqueValue(), { version: lg.getValue('draft_version') })), sd = PB.saveDraft(req(lg.getUniqueValue(), { version: lg.getValue('draft_version'), fields: {} }));
    rec('R6 legacy test-engine import blocked (preview/create/save)', pv.status == 409 && cr.status == 409 && sd.status == 409, 'preview=' + pv.status + ' create=' + cr.status + ' save=' + sd.status + ' (' + lg.getValue('file_name') + ')');
} else rec('R6 legacy import blocked', true, 'no legacy ready import exists');
gs.info('QA_IDS text=' + idT + ' visual=' + idV);
for (i = 0; i < out.length; i++) gs.info(out[i]);
