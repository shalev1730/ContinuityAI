/* QA (isolated, not deployed): real transport failures through ContinuityLLM._post (the same code every engine call uses).
 * No engine configuration is read or changed and no credentials are used. Destinations:
 *   - a host that cannot resolve (RFC 6761 .invalid)            → network error
 *   - this instance's Table API without authentication          → HTTP 401
 *   - this instance's login page (HTML, not an OpenAI answer)   → protocol error
 *   - a non-routable address with a 5 s timeout                 → timeout (or network, depending on the platform's socket error) */
var L = new ContinuityLLM(), out = [];
function rec(id, ok, detail) { out.push((ok ? 'PASS ' : 'FAIL ') + id + ' :: ' + detail); }
function call(url, timeout) {
    var res = { ok: false, text: '', finish: '', usage: null, status: 0, ms: 0, model: 'qa', error: null };
    return L._post(url, { url: url, key: '', header: '', prefix: '' }, { model: 'qa', messages: [{ role: 'user', content: 'ping' }], max_tokens: 5 }, timeout || 15000, res, new Date().getTime());
}
var inst = 'https://' + gs.getProperty('instance_name') + '.service-now.com';
var r1 = call('https://pb-qa-unreachable.invalid/v1/chat/completions');
rec('T1 unresolvable host → network error, no answer', !r1.ok && r1.error && (r1.error.kind == 'network' || r1.error.kind == 'timeout') && !r1.text, (r1.error ? r1.error.kind + ': ' + r1.error.message : 'no error') + ' · ' + r1.ms + ' ms');
var r2 = call(inst + '/api/now/table/sys_user?sysparm_limit=1');
rec('T2 HTTP 401 → http error with status', !r2.ok && r2.status == 401 && r2.error.kind == 'http' && !r2.text, 'status=' + r2.status + ' · ' + (r2.error ? r2.error.message.substring(0, 120) : ''));
var r3 = call(inst + '/login.do');
rec('T3 non-OpenAI (HTML) answer → protocol/http error, no answer', !r3.ok && r3.error && !r3.text, 'status=' + r3.status + ' · ' + (r3.error ? r3.error.kind + ': ' + r3.error.message.substring(0, 120) : ''));
var r4 = call('http://10.255.255.1/v1/chat/completions', 5000);
rec('T4 no response within the timeout → timeout/network error', !r4.ok && r4.error && (r4.error.kind == 'timeout' || r4.error.kind == 'network') && r4.ms < 60000, (r4.error ? r4.error.kind + ': ' + r4.error.message.substring(0, 140) : '') + ' · ' + r4.ms + ' ms');
for (var i = 0; i < out.length; i++) gs.info(out[i]);
