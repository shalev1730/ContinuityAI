/* AI Project Builder — LLM engines (spec §14). Two independent engines: 'analyzer' (Document Analyzer, vision) and
 * 'generator' (Project Generator). Each has its own Connection & Credential alias (URL + API key live in the platform
 * credential store, never in code / properties / logs), endpoint path, model ID, timeout, max tokens, temperature, retries.
 * Protocol: OpenAI-compatible POST <connection_url><endpoint> {model, messages, temperature, max_tokens}.
 * Live only: there is no simulated engine and no fallback. An engine that is not configured or not reachable returns an error
 * result ({ ok:false, error:{kind,message} }) that names the engine; the caller fails the step clearly and keeps all completed work. */
var ContinuityLLM = Class.create();
ContinuityLLM.prototype = {
    PFX: 'x_2326042_contin.pb.',
    ENGINES: ['analyzer', 'generator'],
    // 1x1 PNG used by the vision connection test (no document content is sent by a connection test)
    PNG_DOT: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC',

    initialize: function () {},

    NAMES: { analyzer: 'Document Analyzer', generator: 'Project Generator' },

    config: function (engine) {
        var p = this.PFX + engine + '.';
        var num = function (name, def, min, max) { var n = parseFloat(gs.getProperty(p + name, String(def))); if (isNaN(n)) n = def; return Math.max(min, Math.min(max, n)); };
        return {
            engine: engine,
            alias: String(gs.getProperty(p + 'alias', '') || ''),
            endpoint: String(gs.getProperty(p + 'endpoint', '/chat/completions') || '/chat/completions'),
            model: String(gs.getProperty(p + 'model', '') || ''),
            timeout_ms: Math.round(num('timeout_ms', engine == 'analyzer' ? 120000 : 240000, 5000, 600000)),
            max_tokens: Math.round(num('max_tokens', engine == 'analyzer' ? 3000 : 16000, 64, 128000)),
            temperature: num('temperature', engine == 'analyzer' ? 0.1 : 0.2, 0, 2),
            retry_limit: Math.round(num('retry_limit', 2, 0, 5))
        };
    },

    /* alias by sys_id, id or name (in this scope first) */
    _alias: function (ref) {
        if (!ref) return null;
        var a = new GlideRecord('sys_alias');
        if (/^[0-9a-f]{32}$/.test(ref) && a.get(ref)) return a;
        a = new GlideRecord('sys_alias');
        a.addQuery('id', ref).addOrCondition('name', ref);
        a.setLimit(1);
        a.query();
        return a.next() ? a : null;
    },

    /* connection info WITHOUT secrets: { alias_found, alias_name, has_connection, host, has_credential } */
    connectionStatus: function (engine) {
        var c = this.config(engine), a = this._alias(c.alias), out = { alias: c.alias, alias_found: !!a, alias_name: a ? a.getValue('name') : '', alias_sys_id: a ? a.getUniqueValue() : '', has_connection: false, host: '', has_credential: false };
        if (!a) return out;
        var conn = this._conn(a.getUniqueValue());
        if (conn.url) { out.has_connection = true; out.host = this._host(conn.url); }
        out.has_credential = !!conn.key;
        return out;
    },

    _host: function (url) { var m = String(url || '').match(/^https?:\/\/([^\/?#]+)/i); return m ? m[1] : ''; },

    _conn: function (aliasSysId) {
        var out = { url: '', key: '', header: '', prefix: '' };
        try {
            var info = new sn_cc.ConnectionInfoProvider().getConnectionInfo(aliasSysId);
            if (!info) return out;
            out.url = String(info.getAttribute('connection_url') || '');
            var bp = String(info.getAttribute('base_path') || '');
            if (bp && out.url.indexOf(bp) < 0) out.url = out.url.replace(/\/+$/, '') + '/' + bp.replace(/^\/+/, '');
            out.key = String(info.getCredentialAttribute('api_key') || '');
            out.header = String(info.getCredentialAttribute('api_key_header_name') || '');
            out.prefix = String(info.getCredentialAttribute('api_key_prefix') || '');
        } catch (e) {
            gs.warn('Continuity PB: connection lookup failed for alias ' + aliasSysId + ': ' + String(e).substring(0, 200));
        }
        return out;
    },

    /* '' when the engine can run Live, otherwise the Hebrew reason */
    readiness: function (engine) {
        var c = this.config(engine), st = this.connectionStatus(engine), name = engine == 'analyzer' ? 'Document Analyzer' : 'Project Generator';
        if (!c.model) return 'לא הוגדר Model ID למנוע ' + name;
        if (!st.alias_found) return 'לא נמצא Connection & Credential Alias למנוע ' + name;
        if (!st.has_connection) return 'לא הוגדר חיבור HTTP (כתובת) ל-Alias של ' + name;
        return '';
    },

    /* One chat call. messages: OpenAI format. Returns { ok, text, finish, usage, status, ms, error: { kind, message } } —
     * kinds: config | timeout | http | network | empty | truncated. Never logs the key or the document content. */
    chat: function (engine, messages, opts) {
        opts = opts || {};
        var c = this.config(engine), t0 = new Date().getTime(), res = { ok: false, text: '', finish: '', usage: null, status: 0, ms: 0, model: c.model, error: null };
        var why = this.readiness(engine);
        if (why) { res.error = { kind: 'config', message: why }; return res; }
        var a = this._alias(c.alias), conn = this._conn(a.getUniqueValue());
        var url = conn.url.replace(/\/+$/, '') + (c.endpoint.charAt(0) == '/' ? c.endpoint : '/' + c.endpoint);
        var body = { model: c.model, messages: messages, temperature: c.temperature, max_tokens: opts.max_tokens || c.max_tokens };
        if (opts.json) body.response_format = { type: 'json_object' };
        return this._post(url, conn, body, c.timeout_ms, res, t0);
    },

    /* the HTTP exchange and the interpretation of the answer (separated so the error handling can be QA-tested in isolation) */
    _post: function (url, conn, body, timeoutMs, res, t0) {
        try {
            var r = new sn_ws.RESTMessageV2();
            r.setEndpoint(url);
            r.setHttpMethod('post');
            r.setHttpTimeout(timeoutMs);
            r.setRequestHeader('Content-Type', 'application/json');
            r.setRequestHeader('Accept', 'application/json');
            if (conn.key) r.setRequestHeader(conn.header || 'Authorization', (conn.header ? conn.prefix : (conn.prefix || 'Bearer ')) + conn.key);
            r.setRequestBody(JSON.stringify(body));
            var resp = r.execute();
            res.status = resp.getStatusCode();
            res.ms = new Date().getTime() - t0;
            var raw = String(resp.getBody() || '');
            if (resp.haveError && resp.haveError() && !res.status) {
                var em = String(resp.getErrorMessage() || '');
                res.error = { kind: /time.?out|timed out/i.test(em) ? 'timeout' : 'network', message: (/time.?out|timed out/i.test(em) ? 'פג הזמן לתשובת המודל' : 'שגיאת תקשורת למנוע') + ' (' + em.substring(0, 160) + ')' };
                return res;
            }
            if (res.status < 200 || res.status >= 300) {
                var msg = '';
                try { var ej = JSON.parse(raw); msg = (ej.error && (ej.error.message || ej.error)) || ej.message || ''; } catch (x) { msg = raw.substring(0, 200); }
                res.error = { kind: res.status == 408 || res.status == 504 ? 'timeout' : 'http', message: 'המנוע החזיר HTTP ' + res.status + (msg ? ': ' + String(msg).substring(0, 240) : '') };
                return res;
            }
            var j; try { j = JSON.parse(raw); } catch (pe) { res.error = { kind: 'protocol', message: 'תשובת השרת אינה בפורמט OpenAI-compatible (לא JSON)' }; return res; }
            var ch = j.choices && j.choices[0] ? j.choices[0] : null, content = ch && ch.message ? ch.message.content : '';
            if (content && typeof content == 'object' && content.length !== undefined) {
                var parts = [];
                for (var i = 0; i < content.length; i++) parts.push(content[i] && content[i].text ? content[i].text : '');
                content = parts.join('');
            }
            res.text = String(content || '');
            res.finish = ch ? String(ch.finish_reason || '') : '';
            res.usage = j.usage ? { prompt: j.usage.prompt_tokens, completion: j.usage.completion_tokens, total: j.usage.total_tokens } : null;
            res.model = String(j.model || body.model);
            if (!res.text) { res.error = { kind: 'empty', message: 'המודל החזיר תשובה ריקה' + (res.finish ? ' (finish_reason=' + res.finish + ')' : '') }; return res; }
            if (res.finish == 'length') res.truncated = true;
            res.ok = true;
            return res;
        } catch (e) {
            res.ms = new Date().getTime() - t0;
            var s = String(e && e.message ? e.message : e);
            res.error = { kind: /time.?out|timed out/i.test(s) ? 'timeout' : 'network', message: (/time.?out|timed out/i.test(s) ? 'פג הזמן לתשובת המודל' : 'שגיאה בקריאה למנוע') + ' (' + s.substring(0, 160) + ')' };
            return res;
        }
    },

    /* Separate connection test per engine (admin). The analyzer test sends a 1x1 image to prove the model accepts images. */
    test: function (engine) {
        var why = this.readiness(engine);
        if (why) return { ok: false, engine: engine, message: why, status: this.connectionStatus(engine) };
        var msgs = engine == 'analyzer'
            ? [{ role: 'user', content: [{ type: 'text', text: 'Connection test. Reply with the single word OK.' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,' + this.PNG_DOT } }] }]
            : [{ role: 'user', content: 'Connection test. Reply with the single word OK.' }];
        var r = this.chat(engine, msgs, { max_tokens: 400 });
        return { ok: !!r.ok, engine: engine, http_status: r.status, ms: r.ms, model: r.model, reply: r.ok ? r.text.substring(0, 80) : '', message: r.ok ? 'החיבור תקין' : (r.error ? r.error.message : 'נכשל'), status: this.connectionStatus(engine) };
    },

    type: 'ContinuityLLM'
};
