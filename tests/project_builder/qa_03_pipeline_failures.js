/* QA ONLY (isolated, not deployed): pipeline failure / retry / preservation.
 * The LLM client is replaced IN THIS SCRIPT'S RUNTIME ONLY by stubs that return the same failure results ContinuityLLM produces
 * for real transport errors (see qa_02). Nothing in the deployed system changes. The pipeline steps run synchronously
 * (processStep) and the follow-up events go to an unhandled QA event name, so no background worker races the test.
 * Only failure answers are simulated — the test never produces a usable draft. */
var out = [];
function rec(id, ok, detail) { out.push((ok ? 'PASS ' : 'FAIL ') + id + ' :: ' + detail); }
function req(id, data) { return { pathParams: { id: id }, body: { data: data } }; }
function load(id) { var g = new GlideRecord('x_2326042_contin_pb_import'); g.get(id); return g; }
var realChat = ContinuityLLM.prototype.chat, realReady = ContinuityLLM.prototype.readiness, calls = { analyzer: 0, generator: 0 };
var STUB = {
    network: function (engine) { calls[engine]++; return { ok: false, status: 0, ms: 12, model: 'qa', error: { kind: 'network', message: 'שגיאת תקשורת למנוע (QA: java.net.UnknownHostException)' } }; },
    invalid: function (engine) { calls[engine]++; return { ok: true, status: 200, ms: 12, model: 'qa', text: '{"project_name": "חלקי", ' }; },
    timeout: function (engine) { calls[engine]++; return { ok: false, status: 0, ms: 5000, model: 'qa', error: { kind: 'timeout', message: 'פג הזמן לתשובת המודל (QA)' } }; }
};
function stub(kind) { ContinuityLLM.prototype.readiness = function () { return ''; }; ContinuityLLM.prototype.chat = function (engine) { return STUB[kind](engine); }; }
function unstub() { ContinuityLLM.prototype.chat = realChat; ContinuityLLM.prototype.readiness = realReady; }
function drain(PB, id) { for (var n = 0; n < 12; n++) { var g = load(id); if (['queued', 'analyzing', 'generating'].indexOf(g.getValue('state')) < 0) return g; PB.processStep(id, g.getValue('run_token')); } return load(id); }

var PB = new ContinuityProjectBuilder();
PB.EVENT = 'x_2326042_contin.pb.qa_noop'; // no Script Action listens to this name
var id = PB.upload(req('', { file_name: 'QA_pipeline_failures.md', size: 60, data_base64: 'IyBTcGVjCi0g15TXntei16jXm9eqINeq15DXpNep16gg15HXk9eZ16fXlA==' })).body.sys_id;
PB.saveExtraction(req(id, { extraction: { blocks: [{ id: 'b0', type: 'heading', level: 1, ref: 'sec1', text: 'QA pipeline' }, { id: 'b1', type: 'list_item', ref: 'sec1', text: 'המערכת תאפשר יצירת בקשה.' }], visuals: [{ id: 'v1', ref: 'sec1', label: 'תרשים', kind: 'diagram', after_block: 1 }, { id: 'v2', ref: 'sec1', label: 'טבלה', kind: 'table', after_block: 1 }], refs: { sec1: 'סעיף: QA' }, router: [], stats: {}, warnings: [] } }));
var PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
PB.uploadVisual(req(id, { visual_id: 'v1', content_type: 'image/png', data_base64: PNG }));
PB.uploadVisual(req(id, { visual_id: 'v2', content_type: 'image/png', data_base64: PNG }));
try {
    // P1: analyzer unreachable → failed at analyze, engine named, retries = retry_limit+1, nothing invented
    stub('network');
    var s = PB.start(req(id, {}));
    var g = drain(PB, id), an = JSON.parse(g.getValue('analyzer_output'));
    rec('P1 analyzer communication failure → failed (stage analyze), engine named', s.status == 200 && g.getValue('state') == 'failed' && g.getValue('stage') == 'analyze' && /Document Analyzer/.test(g.getValue('error')), 'state=' + g.getValue('state') + ' · ' + g.getValue('error'));
    rec('P1 retried retry_limit+1 times, no result invented', an.items[0].status == 'failed' && an.items[0].attempts == 3 && an.items[0].result === null && calls.generator === 0 && !g.getValue('draft'), 'v1 attempts=' + an.items[0].attempts + ' result=' + an.items[0].result + ' generator calls=' + calls.generator + ' v2=' + an.items[1].status);
    // P2: retry while the engine is still broken → fails again, extraction + images kept
    PB.retry(req(id, {}));
    g = drain(PB, id);
    var ext = JSON.parse(g.getValue('extraction')), att = new GlideRecord('sys_attachment'); att.addQuery('table_sys_id', id); att.query();
    rec('P2 retry re-runs the failed stage; document, extraction and images kept', g.getValue('state') == 'failed' && ext.blocks.length == 2 && att.getRowCount() == 3 && Number(g.getValue('attempts')) == 2, 'attempts=' + g.getValue('attempts') + ' blocks=' + ext.blocks.length + ' attachments=' + att.getRowCount());
    // P3: continue without the failed visuals; generator returns invalid JSON every time → failed at generate, no draft
    stub('invalid');
    PB.retry(req(id, { skip_failed: true }));
    g = drain(PB, id);
    var meta = JSON.parse(g.getValue('engine_meta') || '{}');
    rec('P3 invalid JSON from Project Generator → repair retries → failed, no draft', g.getValue('state') == 'failed' && g.getValue('stage') == 'generate' && /Project Generator/.test(g.getValue('error')) && meta.attempts.length == 3 && !g.getValue('draft'), 'attempts=' + meta.attempts.length + ' · ' + g.getValue('error'));
    // P4: generator timeout on every attempt → failed with the timeout reason
    stub('timeout');
    PB.retry(req(id, {}));
    g = drain(PB, id);
    meta = JSON.parse(g.getValue('engine_meta') || '{}');
    rec('P4 timeout → failed with reason, warning about skipped visuals kept', g.getValue('state') == 'failed' && /פג הזמן/.test(g.getValue('error')) && /דולגו/.test(g.getValue('warnings') || ''), g.getValue('error') + ' · warnings=' + g.getValue('warnings'));
} finally { unstub(); }
// P5: real code again (no stubs): engines not configured → retry refused with the engine named; state and data unchanged
var r = PB.retry(req(id, {}));
var g5 = load(id);
rec('P5 real retry while engine not configured → 422, nothing lost', r.status == 422 && /Project Generator/.test(r.body.error.message) && g5.getValue('state') == 'failed' && JSON.parse(g5.getValue('extraction')).blocks.length == 2, r.status + ' · ' + (r.body.error ? r.body.error.message : ''));
rec('P6 never reported success', !g5.getValue('draft') && !g5.getValue('generator_output') && g5.getValue('state') != 'ready', 'draft=' + (g5.getValue('draft') ? 'yes' : 'no') + ' state=' + g5.getValue('state'));
var al = new GlideRecord('sys_alias'); al.addQuery('name', 'Continuity PB – QA unreachable endpoint'); al.query();
gs.info('QA_IMPORT=' + id + ' · QA alias rows (fixture attempt) = ' + al.getRowCount());
for (var i = 0; i < out.length; i++) gs.info(out[i]);
