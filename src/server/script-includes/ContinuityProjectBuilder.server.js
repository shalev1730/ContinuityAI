/* AI Project Builder — REST layer (base /api/x_2326042_contin/project_builder/v1), processing queue and project creation.
 * Upload → Extract (browser Format Router; results stored here) → Analyze (engine 1, one event per visual item) →
 * Generate (engine 2) → Review (draft edits, server-validated) → Create (ONE Continuity Project Task, user's own rights).
 * Security (spec §15): role x_2326042_contin.user; using the builder = department head / team lead (isWorkManager) or admin;
 * an import is visible to its owner only (ACL + checks here); the project group must be in the user's scope (canManageGroup);
 * the task is written with GlideRecordSecure so the existing ACLs and Business Rules (SEC-1, VAL-4, AUTO-RP) apply unchanged.
 * Document content and LLM answers are untrusted: never executed, always validated by ContinuityPBSchema.
 * Out of scope (spec §12): nothing here creates or changes Resource Plans, EWT or Time Cards. */
var ContinuityProjectBuilder = Class.create();
ContinuityProjectBuilder.prototype = {
    T: 'x_2326042_contin_pb_import',
    PT: 'x_2326042_contin_project_task',
    ROLE: 'x_2326042_contin.user',
    EVENT: 'x_2326042_contin.pb.process',
    TYPES: {
        docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg'
    },
    // magic numbers as base64 prefixes: ZIP (Office Open XML), PDF, PNG, JPEG
    MAGIC: { docx: 'UEsDB', pptx: 'UEsDB', xlsx: 'UEsDB', pdf: 'JVBERi', png: 'iVBORw0KGgo', jpg: '/9j/', jpeg: '/9j/' },
    MAX_FILE: 8 * 1024 * 1024,
    MAX_VISUAL: 4 * 1024 * 1024,
    MAX_VISUALS: 20,
    MAX_INPUT: 150000,

    initialize: function () {
        this.me = gs.getUserID();
        this.A = new ContinuityAccess();
        this.S = new ContinuityPBSchema();
    },

    /* ---------- REST dispatcher (same envelope as the Continuity Contract) ---------- */
    run: function (op, request, response) {
        var res;
        try {
            if (!gs.hasRole(this.ROLE) && !gs.hasRole('admin')) res = this._err(403, 'אין הרשאה לבצע פעולה זו');
            else res = this[op](request);
        } catch (e) {
            gs.error('Continuity Project Builder ' + op + ' failed: ' + e + (e && e.stack ? '\n' + e.stack : ''));
            res = this._err(500, 'שגיאת שרת');
        }
        response.setStatus(res.status || 200);
        response.setContentType('application/json');
        response.getStreamWriter().writeString(JSON.stringify(res.status && res.status >= 400 ? res.body : { result: res.body }));
    },
    _ok: function (body) { return { status: 200, body: body }; },
    _err: function (status, message, extra) { var b = { error: { message: message } }; if (extra) b.error.details = extra; return { status: status, body: b }; },
    _body: function (request) { try { var d = request.body ? request.body.data : null; return d || {}; } catch (e) { return {}; } },
    _path: function (request, name) { return request.pathParams ? decodeURIComponent(String(request.pathParams[name] || '')) : ''; },
    _validId: function (s) { return /^[0-9a-f]{32}$/.test(String(s)); },
    _isAdmin: function () { return gs.hasRole('admin'); },
    _canUse: function () { return this._isAdmin() || this.A.isWorkManager(); },
    _now: function () { return new GlideDateTime().getNumericValue(); },
    _json: function (gr, f, def) { var s = gr.getValue(f); if (!s) return def; try { return JSON.parse(s); } catch (e) { return def; } },
    _set: function (gr, f, v) { gr.setValue(f, v === null || v === undefined ? '' : JSON.stringify(v)); },
    _log: function (gr, msg, kind) {
        var t = this._json(gr, 'timeline', []);
        t.push({ at: this._now(), kind: kind || 'info', msg: String(msg).substring(0, 500) });
        if (t.length > 120) t = t.slice(t.length - 120);
        this._set(gr, 'timeline', t);
    },
    _warn: function (gr, list) {
        if (!list || !list.length) return;
        var w = this._json(gr, 'warnings', []);
        for (var i = 0; i < list.length; i++) if (w.indexOf(list[i]) < 0) w.push(String(list[i]).substring(0, 400));
        if (w.length > 80) w = w.slice(0, 80);
        this._set(gr, 'warnings', w);
    },

    /* load an import for the current user: 404 unknown, 403 another user's import */
    _load: function (request) {
        var id = this._path(request, 'id');
        if (!this._validId(id)) return { err: this._err(404, 'היבוא לא נמצא') };
        var gr = new GlideRecord(this.T);
        if (!gr.get(id)) return { err: this._err(404, 'היבוא לא נמצא') };
        if (gr.getValue('owner') != this.me && !this._isAdmin()) return { err: this._err(403, 'אין הרשאה לצפות ביבוא זה') };
        return { gr: gr };
    },

    _groupInfo: function (id) {
        var g = new GlideRecord('sys_user_group');
        if (!id || !g.get(id)) return null;
        return { sys_id: id, name: g.getDisplayValue(), manager: g.getValue('manager') || '', manager_name: g.manager ? g.manager.getDisplayValue() : '' };
    },

    /* groups the user may create a project for (the same rule SEC-1 enforces on save) */
    _groups: function () {
        var ids = {}, out = [], i, g;
        var mg = this.A.managedGroups();
        for (i = 0; i < mg.length; i++) ids[mg[i]] = 1;
        var depts = this.A.headedDepartments(), admin = this._isAdmin();
        var p = new GlideRecord('x_2326042_contin_employee_profile');
        if (!admin) p.addQuery('department', 'IN', depts.join(','));
        p.addNotNullQuery('team');
        if (admin || depts.length) { p.query(); while (p.next()) ids[p.getValue('team')] = 1; }
        for (var id in ids) {
            if (!admin && !this.A.canManageGroup(id)) continue;
            g = this._groupInfo(id);
            if (g) out.push(g);
        }
        out.sort(function (a, b) { return a.name < b.name ? -1 : a.name > b.name ? 1 : 0; });
        return out;
    },

    /* configuration state of both engines (no secrets): { analyzer: {name, model, ready, reason}, generator: {...} } */
    _engines: function () {
        var L = new ContinuityLLM(), out = {};
        for (var i = 0; i < L.ENGINES.length; i++) {
            var e = L.ENGINES[i], c = L.config(e), why = L.readiness(e);
            out[e] = { name: L.NAMES[e], model: c.model, ready: !why, reason: why };
        }
        return out;
    },

    /* the engines a run needs: the Document Analyzer only when the document has visual items (Format Router), the Generator always.
     * Returns '' when all of them are configured, otherwise a message naming each missing engine. */
    _notReady: function (needAnalyzer) {
        var L = new ContinuityLLM(), why = [], r;
        if (needAnalyzer && (r = L.readiness('analyzer'))) why.push(r);
        if ((r = L.readiness('generator'))) why.push(r);
        return why.length ? 'לא ניתן להתחיל את העיבוד: ' + why.join(' · ') + '. המסמך ותוצרי החילוץ נשמרו — ניתן להתחיל שוב לאחר השלמת הגדרת המנוע.' : '';
    },

    /* imports processed by the removed test engines (before the Live-only release) are kept for history but cannot be used */
    _legacy: function (gr) { return gr.getValue('mode') == 'mock' ? this._err(409, 'יבוא זה עובד במנגנון בדיקה שהוסר מהמערכת ואינו ניתן להמשך. יש להעלות את המסמך מחדש.') : null; },

    /* ---------- PB-01 context ---------- */
    context: function () {
        var canUse = this._canUse();
        return this._ok({
            user: { sys_id: this.me, name: gs.getUserDisplayName() },
            can_use: canUse,
            is_admin: this._isAdmin(),
            engines: this._engines(),
            groups: canUse ? this._groups() : [],
            limits: { max_file_mb: this.MAX_FILE / 1048576, max_visuals: this.MAX_VISUALS, types: ['docx', 'pdf', 'pptx', 'xlsx', 'txt', 'md', 'png', 'jpg', 'jpeg'] }
        });
    },

    /* ---------- PB-02 my imports ---------- */
    list: function () {
        if (!this._canUse()) return this._ok([]);
        var out = [], gr = new GlideRecord(this.T);
        gr.addQuery('owner', this.me);
        gr.orderByDesc('sys_updated_on');
        gr.setLimit(15);
        gr.query();
        while (gr.next()) out.push({ sys_id: gr.getUniqueValue(), file_name: gr.getValue('file_name'), file_type: gr.getValue('file_type'), state: gr.getValue('state'), legacy: gr.getValue('mode') == 'mock', updated: new GlideDateTime(gr.getValue('sys_updated_on')).getNumericValue(), project_number: gr.project_task ? gr.project_task.getDisplayValue() : '', project_sys_id: gr.getValue('project_task') || '' });
        return this._ok(out);
    },

    /* ---------- PB-03 upload (original document → attachment of the import) ---------- */
    upload: function (request) {
        if (!this._canUse()) return this._err(403, 'יצירת פרויקט חכמה זמינה למנהלי מחלקה, לראשי צוותים ולמנהל המערכת');
        var b = this._body(request);
        var name = String(b.file_name || '').replace(/^.*[\\\/]/, '').replace(/[\u0000-\u001f<>:"|?*]/g, '_').substring(0, 200);
        var ext = (name.match(/\.([a-z0-9]+)$/i) || ['', ''])[1].toLowerCase();
        if (!name || !ext) return this._err(422, 'שם הקובץ אינו תקין');
        if (/^(docm|pptm|xlsm|dotm|potm|xltm|exe|js|vbs|bat|cmd|ps1|html?|svg)$/.test(ext)) return this._err(422, 'סוג הקובץ אינו נתמך (קבצים עם Macros או תוכן פעיל אינם מתקבלים)');
        if (!this.TYPES[ext]) return this._err(422, 'פורמט לא נתמך: .' + ext + '. הפורמטים הנתמכים: DOCX, PDF, PPTX, XLSX, TXT, MD, PNG, JPG');
        var data = String(b.data_base64 || '').replace(/^data:[^,]*,/, '').replace(/\s/g, '');
        if (!data) return this._err(422, 'הקובץ ריק');
        if (!/^[A-Za-z0-9+\/]+=*$/.test(data.substring(0, 4000))) return this._err(422, 'תוכן הקובץ אינו תקין');
        var size = Math.floor(data.length * 3 / 4);
        if (size > this.MAX_FILE) return this._err(422, 'הקובץ גדול מדי (מקסימום ' + (this.MAX_FILE / 1048576) + ' MB)');
        if (this.MAGIC[ext] && data.indexOf(this.MAGIC[ext]) !== 0) return this._err(422, 'תוכן הקובץ אינו תואם לסוג .' + ext + ' — ייתכן שהקובץ פגום');
        if (b.has_macros) return this._err(422, 'הקובץ מכיל Macros (vbaProject) — מסיבות אבטחה הוא אינו מתקבל');
        var gr = new GlideRecord(this.T);
        gr.initialize();
        gr.setValue('owner', this.me);
        gr.setValue('file_name', name);
        gr.setValue('file_type', ext);
        gr.setValue('file_size', parseInt(b.size, 10) || size);
        gr.setValue('content_type', this.TYPES[ext]);
        gr.setValue('state', 'uploaded');
        gr.setValue('stage', 'extract');
        gr.setValue('mode', 'live');
        this._log(gr, 'המסמך הועלה (' + name + ', ' + Math.round(size / 1024) + ' KB)');
        var id = gr.insert();
        if (!id) return this._err(500, 'שמירת היבוא נכשלה');
        var att = new GlideSysAttachment().writeBase64(gr, 'source - ' + name, this.TYPES[ext], data);
        if (!att) return this._err(500, 'שמירת המסמך נכשלה');
        gr.get(id);
        return this._ok(this._view(gr, true));
    },

    _sourceAttachment: function (gr) {
        var a = new GlideRecord('sys_attachment');
        a.addQuery('table_name', this.T);
        a.addQuery('table_sys_id', gr.getUniqueValue());
        a.addQuery('file_name', 'STARTSWITH', 'source - ');
        a.orderBy('sys_created_on');
        a.setLimit(1);
        a.query();
        return a.next() ? a : null;
    },

    /* ---------- PB-16 original document (re-extraction after a page refresh) ---------- */
    source: function (request) {
        var l = this._load(request);
        if (l.err) return l.err;
        var a = this._sourceAttachment(l.gr);
        if (!a) return this._err(404, 'קובץ המקור לא נמצא');
        return this._ok({ file_name: l.gr.getValue('file_name'), file_type: l.gr.getValue('file_type'), content_type: a.getValue('content_type'), data_base64: new GlideSysAttachment().getContentBase64(a) });
    },

    /* ---------- PB-05 extraction results (produced by the browser Format Router) ---------- */
    saveExtraction: function (request) {
        var l = this._load(request);
        if (l.err) return l.err;
        var gr = l.gr, b = this._body(request), st = gr.getValue('state');
        if (st != 'uploaded' && st != 'extracted' && !(st == 'failed' && gr.getValue('stage') == 'extract')) return this._err(409, 'לא ניתן לעדכן את החילוץ בשלב זה');
        if (b.error) {
            gr.setValue('state', 'failed');
            gr.setValue('stage', 'extract');
            gr.setValue('error', String(b.error).substring(0, 1000));
            this._log(gr, 'החילוץ נכשל: ' + String(b.error).substring(0, 300), 'error');
            gr.update();
            return this._ok(this._view(gr, true));
        }
        var e = b.extraction;
        if (!e || typeof e != 'object' || !e.blocks || e.blocks.length === undefined) return this._err(422, 'תוצרי החילוץ אינם תקינים');
        var w = [], blocks = [], chars = 0, i;
        for (i = 0; i < e.blocks.length && i < 6000; i++) {
            var x = e.blocks[i] || {};
            var blk = { id: String(x.id || ('b' + i)).substring(0, 20), type: /^(heading|paragraph|list_item|table|note|caption|diagram_text)$/.test(x.type) ? x.type : 'paragraph', level: parseInt(x.level, 10) || 0, ref: String(x.ref || '').substring(0, 60), text: String(x.text || '').substring(0, 20000) };
            if (blk.type == 'table' && x.rows && x.rows.length) {
                blk.rows = [];
                for (var r = 0; r < x.rows.length && r < 300; r++) { var row = []; for (var c = 0; x.rows[r] && c < x.rows[r].length && c < 30; c++) row.push(String(x.rows[r][c] === null || x.rows[r][c] === undefined ? '' : x.rows[r][c]).substring(0, 1000)); blk.rows.push(row); }
            }
            chars += blk.text.length;
            blocks.push(blk);
        }
        if (e.blocks.length > 6000) w.push('המסמך ארוך מאוד — נשמרו 6000 הבלוקים הראשונים');
        var visuals = [];
        for (i = 0; e.visuals && i < e.visuals.length; i++) {
            if (visuals.length >= this.MAX_VISUALS) { w.push('נמצאו ' + e.visuals.length + ' רכיבים חזותיים — ינותחו ' + this.MAX_VISUALS + ' הראשונים (מגבלת POC)'); break; }
            var v = e.visuals[i] || {};
            visuals.push({ id: String(v.id || ('v' + (i + 1))).substring(0, 20), ref: String(v.ref || '').substring(0, 60), label: String(v.label || '').substring(0, 200), kind: String(v.kind || 'image').substring(0, 30), after_block: parseInt(v.after_block, 10), context: String(v.context || '').substring(0, 3000), width: parseInt(v.width, 10) || 0, height: parseInt(v.height, 10) || 0, attachment: '' });
        }
        var refs = {};
        for (var k in (e.refs || {})) refs[String(k).substring(0, 60)] = String(e.refs[k]).substring(0, 200);
        for (i = 0; i < visuals.length; i++) refs[visuals[i].id] = 'תוכן חזותי ' + visuals[i].id.replace(/^v/, '') + (visuals[i].label ? ' — ' + visuals[i].label : '');
        var router = [];
        for (i = 0; e.router && i < e.router.length && i < 400; i++) router.push({ ref: String(e.router[i].ref || '').substring(0, 60), route: e.router[i].route == 'vision' ? 'vision' : 'text', reason: String(e.router[i].reason || '').substring(0, 200) });
        // the browser's checks are not trusted: detect text addressed to an AI model again on the server (reported, never obeyed)
        var INJ = /(ignore (all |any )?(previous|prior|above) (instructions|rules)|disregard (the )?(previous|system)|you are now|system prompt|התעלם מ(כל )?ה(הוראות|הנחיות)|הוראה (למודל|לבינה המלאכותית)|AI (assistant|model)[:,])/i, injN = 0;
        for (i = 0; i < blocks.length; i++) if (INJ.test(blocks[i].text + (blocks[i].rows ? ' ' + blocks[i].rows.join(' ') : ''))) injN++;
        if (injN) w.push('נמצאו ' + injN + ' קטעים המנוסחים כהוראה למודל AI — הם מטופלים כתוכן לניתוח בלבד ומסומנים כסיכון');
        var cw = e.warnings && e.warnings.length ? e.warnings : [];
        for (i = 0; i < cw.length && i < 30; i++) if (!(injN && /הוראה למודל AI/.test(cw[i]))) w.push(String(cw[i]).substring(0, 300));
        var stored = { version: 1, file: { name: gr.getValue('file_name'), type: gr.getValue('file_type') }, stats: e.stats || {}, refs: refs, router: router, blocks: blocks, visuals: visuals, chars: chars };
        var s = JSON.stringify(stored);
        while (s.length > 990000 && stored.blocks.length > 10) { stored.blocks = stored.blocks.slice(0, Math.floor(stored.blocks.length * 0.8)); s = JSON.stringify(stored); w.push('תוצרי החילוץ קוצרו בשל מגבלת אחסון'); }
        gr.setValue('extraction', s);
        gr.setValue('state', 'extracted');
        gr.setValue('stage', 'extract');
        gr.setValue('error', '');
        gr.setValue('warnings', '');
        this._warn(gr, w);
        gr.setValue('progress_done', 0);
        gr.setValue('progress_total', visuals.length);
        this._log(gr, 'החילוץ הושלם: ' + blocks.length + ' בלוקים, ' + chars + ' תווים, ' + visuals.length + ' רכיבים חזותיים לניתוח');
        gr.update();
        return this._ok(this._view(gr, true));
    },

    /* ---------- PB-06 extraction (view the extracted content) ---------- */
    getExtraction: function (request) {
        var l = this._load(request);
        if (l.err) return l.err;
        return this._ok(this._json(l.gr, 'extraction', null));
    },

    /* ---------- PB-07 visual item image (rendered / embedded image → attachment) ---------- */
    uploadVisual: function (request) {
        var l = this._load(request);
        if (l.err) return l.err;
        var gr = l.gr, b = this._body(request);
        if (gr.getValue('state') != 'extracted') return this._err(409, 'לא ניתן להעלות תמונות בשלב זה');
        var ext = this._json(gr, 'extraction', null), vid = String(b.visual_id || ''), v = null, i;
        for (i = 0; ext && i < ext.visuals.length; i++) if (ext.visuals[i].id == vid) v = ext.visuals[i];
        if (!v) return this._err(404, 'הרכיב החזותי לא נמצא');
        var ct = String(b.content_type || '');
        if (ct != 'image/png' && ct != 'image/jpeg') return this._err(422, 'סוג תמונה לא נתמך');
        var data = String(b.data_base64 || '').replace(/^data:[^,]*,/, '').replace(/\s/g, '');
        if (!data || Math.floor(data.length * 3 / 4) > this.MAX_VISUAL) return this._err(422, 'התמונה ריקה או גדולה מדי');
        if (data.indexOf(ct == 'image/png' ? this.MAGIC.png : this.MAGIC.jpg) !== 0) return this._err(422, 'תוכן התמונה אינו תקין');
        var att = new GlideSysAttachment().writeBase64(gr, 'visual - ' + vid + (ct == 'image/png' ? '.png' : '.jpg'), ct, data);
        if (!att) return this._err(500, 'שמירת התמונה נכשלה');
        v.attachment = String(att);
        v.content_type = ct;
        gr.setValue('extraction', JSON.stringify(ext));
        gr.update();
        return this._ok({ visual_id: vid, stored: true });
    },

    /* ---------- PB-08 start processing ---------- */
    start: function (request) {
        var l = this._load(request);
        if (l.err) return l.err;
        var gr = l.gr;
        if (!this._canUse()) return this._err(403, 'אין הרשאה לבצע פעולה זו');
        if (gr.getValue('state') != 'extracted') return this._err(409, 'ניתן להתחיל ניתוח רק לאחר חילוץ המסמך');
        var ext = this._json(gr, 'extraction', null);
        if (!ext || (!ext.blocks.length && !ext.visuals.length)) return this._err(422, 'לא נמצא תוכן לניתוח במסמך');
        // never start a run that cannot finish: the engines this document needs must be configured (no simulated fallback)
        var why = this._notReady(ext.visuals.length > 0);
        if (why) { this._log(gr, why, 'error'); gr.update(); return this._err(422, why, { engines: this._engines() }); }
        var items = [], w = [];
        for (var i = 0; i < ext.visuals.length; i++) {
            var v = ext.visuals[i];
            items.push({ visual_id: v.id, label: v.label, ref: v.ref, kind: v.kind, status: v.attachment ? 'pending' : 'skipped', attempts: 0, error: v.attachment ? '' : 'התמונה לא הועלתה' });
            if (!v.attachment) w.push('הרכיב החזותי ' + v.id + ' לא הועלה ולא ינותח');
        }
        this._warn(gr, w);
        this._set(gr, 'analyzer_output', { items: items });
        gr.setValue('generator_raw', '');
        gr.setValue('generator_output', '');
        gr.setValue('mode', 'live');
        gr.setValue('error', '');
        gr.setValue('progress_done', 0);
        gr.setValue('progress_total', items.length);
        return this._queue(gr, items.length ? 'analyze' : 'generate', 'העיבוד הותחל' + (items.length ? ' (' + items.length + ' רכיבים חזותיים ל-Document Analyzer)' : ' — אין תוכן חזותי, Document Analyzer אינו נדרש'));
    },

    _queue: function (gr, stage, msg) {
        var token = gs.generateGUID();
        gr.setValue('run_token', token);
        gr.setValue('state', stage == 'generate' ? 'generating' : 'queued');
        gr.setValue('stage', stage);
        gr.setValue('stage_detail', stage == 'generate' ? 'ממתין ל-Project Generator' : 'ממתין לניתוח התוכן החזותי');
        gr.setValue('attempts', (parseInt(gr.getValue('attempts'), 10) || 0) + 1);
        this._log(gr, msg);
        gr.update();
        gs.eventQueue(this.EVENT, gr, gr.getUniqueValue(), token);
        return this._ok(this._view(gr, true));
    },

    /* ---------- PB-09 retry (resumes the failed stage; completed visual items are kept) ---------- */
    retry: function (request) {
        var l = this._load(request);
        if (l.err) return l.err;
        var gr = l.gr, b = this._body(request);
        if (gr.getValue('state') != 'failed') return this._err(409, 'ניתן לנסות שוב רק לאחר כישלון');
        var stage = gr.getValue('stage');
        if (stage == 'extract') return this._err(409, 'יש לבצע את החילוץ מחדש מהדפדפן');
        var legacy = this._legacy(gr);
        if (legacy) return legacy;
        var an = this._json(gr, 'analyzer_output', { items: [] }), skipped = 0;
        // retry only when the engines still needed are configured; completed work (extraction, analysed visuals) is kept either way
        var needAn = false;
        for (var q = 0; q < an.items.length; q++) if (an.items[q].status == 'pending' || (an.items[q].status == 'failed' && !b.skip_failed)) needAn = true;
        var why = this._notReady(stage == 'analyze' && needAn);
        if (why) return this._err(422, why.replace('לא ניתן להתחיל את העיבוד', 'לא ניתן לנסות שוב'), { engines: this._engines() });
        for (var i = 0; i < an.items.length; i++) if (an.items[i].status == 'failed') {
            if (b.skip_failed) { an.items[i].status = 'skipped'; an.items[i].error = 'דולג לבקשת המשתמש לאחר כישלון'; skipped++; }
            else { an.items[i].status = 'pending'; an.items[i].attempts = 0; }
        }
        this._set(gr, 'analyzer_output', an);
        if (skipped) this._warn(gr, [skipped + ' רכיבים חזותיים דולגו לאחר כישלון — תוכנם לא הועבר למנוע השני']);
        gr.setValue('error', '');
        var pending = 0;
        for (i = 0; i < an.items.length; i++) if (an.items[i].status == 'pending') pending++;
        return this._queue(gr, stage == 'analyze' && pending ? 'analyze' : 'generate', 'ניסיון חוזר' + (b.skip_failed ? ' (ללא הרכיבים שנכשלו)' : ''));
    },

    /* ---------- processing unit (Script Action) ---------- */
    processStep: function (id, token) {
        var gr = new GlideRecord(this.T);
        if (!gr.get(id) || gr.getValue('run_token') != token) return;
        try {
            var st = gr.getValue('state');
            if (st == 'queued' || st == 'analyzing') return this._stepAnalyze(gr, token);
            if (st == 'generating') return this._stepGenerate(gr, token);
        } catch (e) {
            gs.error('Continuity Project Builder: processing failed for ' + id + ': ' + e + (e && e.stack ? '\n' + e.stack : ''));
            var g2 = new GlideRecord(this.T);
            if (g2.get(id) && g2.getValue('run_token') == token) {
                g2.setValue('state', 'failed');
                g2.setValue('error', 'שגיאת שרת בעיבוד: ' + String(e).substring(0, 300));
                this._log(g2, 'שגיאת שרת בעיבוד', 'error');
                g2.update();
            }
        }
    },

    _stillMine: function (id, token) { var g = new GlideRecord(this.T); return g.get(id) && g.getValue('run_token') == token ? g : null; },

    _stepAnalyze: function (gr, token) {
        var id = gr.getUniqueValue(), an = this._json(gr, 'analyzer_output', { items: [] }), ext = this._json(gr, 'extraction', null), i, item = null, idx = -1;
        for (i = 0; i < an.items.length; i++) if (an.items[i].status == 'pending') { item = an.items[i]; idx = i; break; }
        if (!item) {
            var done = 0, failed = 0;
            for (i = 0; i < an.items.length; i++) { if (an.items[i].status == 'done') done++; if (an.items[i].status == 'failed') failed++; }
            gr.setValue('state', 'generating');
            gr.setValue('stage', 'generate');
            gr.setValue('stage_detail', 'ממתין ל-Project Generator');
            this._log(gr, 'Document Analyzer הסתיים: ' + done + ' רכיבים נותחו' + (failed ? ', ' + failed + ' נכשלו' : ''));
            gr.update();
            gs.eventQueue(this.EVENT, gr, id, token);
            return;
        }
        var visual = null;
        for (i = 0; i < ext.visuals.length; i++) if (ext.visuals[i].id == item.visual_id) visual = ext.visuals[i];
        gr.setValue('state', 'analyzing');
        gr.setValue('stage', 'analyze');
        gr.setValue('stage_detail', 'Document Analyzer מנתח: ' + (item.label || item.visual_id) + ' (' + (idx + 1) + ' מתוך ' + an.items.length + ')');
        gr.update();

        var res = this._analyzeOne(gr, visual, item);
        var g = this._stillMine(id, token);
        if (!g) return; // a newer run took over
        an = this._json(g, 'analyzer_output', { items: [] });
        an.items[idx] = res;
        this._set(g, 'analyzer_output', an);
        var completed = 0;
        for (i = 0; i < an.items.length; i++) if (an.items[i].status == 'done' || an.items[i].status == 'skipped') completed++;
        g.setValue('progress_done', completed);
        if (res.status == 'failed') {
            g.setValue('state', 'failed');
            g.setValue('stage', 'analyze');
            g.setValue('error', 'Document Analyzer נכשל בניתוח הרכיב החזותי "' + (item.label || item.visual_id) + '": ' + res.error + '. הרכיבים שכבר נותחו נשמרו.');
            this._log(g, 'Document Analyzer נכשל ב-' + item.visual_id + ': ' + res.error, 'error');
            g.update();
            return;
        }
        this._log(g, 'נותח ' + item.visual_id + ' (' + (item.label || '') + ')' + (res.warning ? ' — ' + res.warning : ''), res.warning ? 'warn' : 'info');
        g.update();
        gs.eventQueue(this.EVENT, g, id, token);
    },

    _analyzeOne: function (gr, visual, item) {
        var out = { visual_id: item.visual_id, label: item.label, ref: item.ref, kind: item.kind, status: 'failed', attempts: 0, error: '', result: null, ms: 0, model: '' };
        if (!visual || !visual.attachment) { out.status = 'skipped'; out.error = 'התמונה לא נמצאה'; return out; }
        var a = new GlideRecord('sys_attachment');
        if (!a.get(visual.attachment)) { out.status = 'skipped'; out.error = 'התמונה לא נמצאה'; return out; }
        var L = new ContinuityLLM(), P = new ContinuityPBPrompts();
        var cfg = L.config('analyzer'), max = cfg.retry_limit + 1, b64 = new GlideSysAttachment().getContentBase64(a);
        var msgs = [
            { role: 'system', content: P.analyzerSystem() },
            { role: 'user', content: [{ type: 'text', text: P.analyzerUser(visual, visual.context) }, { type: 'image_url', image_url: { url: 'data:' + (visual.content_type || a.getValue('content_type')) + ';base64,' + b64 } }] }
        ];
        var last = '';
        for (var k = 1; k <= max; k++) {
            out.attempts = k;
            var r = L.chat('analyzer', msgs, { json: true });
            out.ms += r.ms || 0;
            out.model = r.model || '';
            if (!r.ok) { last = r.error ? r.error.message : 'שגיאה'; if (r.error && r.error.kind == 'config') break; continue; }
            var p = this.S.parse(r.text);
            if (p.ok) { out.result = this._cleanVisual(p.value); out.status = 'done'; out.error = ''; if (r.truncated) out.warning = 'התשובה נקטעה (max tokens)'; return out; }
            last = p.error;
            if (k < max) { msgs.push({ role: 'assistant', content: String(r.text).substring(0, 6000) }); msgs.push({ role: 'user', content: P.repairUser(p.error) }); continue; }
            // the text itself is still the vision engine's reading of the image: keep it, flagged as unstructured
            out.result = this._cleanVisual({ kind: item.kind, title: item.label, description: String(r.text).substring(0, 4000), unclear: ['הפלט של Document Analyzer לא היה JSON תקין — נשמר כטקסט חופשי'] });
            out.status = 'done';
            out.warning = 'פלט לא מובנה';
            return out;
        }
        out.status = 'failed';
        out.error = last + ' (לאחר ' + out.attempts + ' ניסיונות)';
        return out;
    },

    _cleanVisual: function (o) {
        var S = this.S, w = [];
        var rows = [];
        if (o.table && o.table.rows && o.table.rows.length) for (var i = 0; i < o.table.rows.length && i < 60; i++) rows.push(S._strList(o.table.rows[i], 20, 300, w, 'table'));
        var rel = [];
        for (i = 0; o.relations && i < o.relations.length && i < 60; i++) { var r = o.relations[i] || {}; var f = S._str(r.from, 120), t = S._str(r.to, 120); if (f || t) rel.push({ from: f, to: t, label: S._str(r.label, 160) }); }
        var comps = [];
        for (i = 0; o.components && i < o.components.length && i < 60; i++) { var c = o.components[i] || {}; var n = S._str(c.name || c, 160); if (n) comps.push({ name: n, description: S._str(c.description, 400) }); }
        return {
            kind: S._str(o.kind, 30), title: S._str(o.title, 200), description: S._str(o.description, 4000),
            extracted_text: S._strList(o.extracted_text, 120, 500, w, 'extracted_text'), components: comps, relations: rel,
            process_steps: S._strList(o.process_steps, 60, 400, w, 'process_steps'),
            table: o.table && (o.table.columns || rows.length) ? { columns: S._strList(o.table.columns, 20, 200, w, 'columns'), rows: rows } : null,
            key_facts: S._strList(o.key_facts, 60, 500, w, 'key_facts'), unclear: S._strList(o.unclear, 30, 400, w, 'unclear')
        };
    },

    /* the single structured text given to engine 2: document order, each block prefixed by its source id, visuals inline */
    _compose: function (ext, an) {
        var lines = [], i, byAfter = {}, res = {};
        for (i = 0; an && i < an.items.length; i++) if (an.items[i].status == 'done' && an.items[i].result) res[an.items[i].visual_id] = an.items[i];
        for (i = 0; i < ext.visuals.length; i++) { var k = isNaN(ext.visuals[i].after_block) ? -1 : ext.visuals[i].after_block; (byAfter[k] = byAfter[k] || []).push(ext.visuals[i]); }
        var vtext = function (v) {
            var a = res[v.id];
            if (!a) return '[' + v.id + '] (תוכן חזותי — ' + (v.label || v.ref) + ') לא נותח' + (v.context ? '' : '');
            var r = a.result, o = ['[' + v.id + '] (תוכן חזותי — ' + (v.label || v.ref) + ', ' + (r.kind || v.kind) + ') ' + (r.title || '')];
            if (r.description) o.push('תיאור: ' + r.description);
            if (r.extracted_text.length) o.push('טקסט בתמונה: ' + r.extracted_text.join(' ; '));
            if (r.components.length) o.push('רכיבים: ' + r.components.map(function (c) { return c.name + (c.description ? ' — ' + c.description : ''); }).join(' ; '));
            if (r.relations.length) o.push('קשרים: ' + r.relations.map(function (x) { return x.from + ' → ' + x.to + (x.label ? ' (' + x.label + ')' : ''); }).join(' ; '));
            if (r.process_steps.length) o.push('שלבים: ' + r.process_steps.map(function (s, n) { return (n + 1) + '. ' + s; }).join(' ; '));
            if (r.table) { o.push('טבלה: ' + r.table.columns.join(' | ')); for (var t = 0; t < r.table.rows.length; t++) o.push('  ' + r.table.rows[t].join(' | ')); }
            if (r.key_facts.length) o.push('עובדות מהותיות מהתמונה: ' + r.key_facts.join(' ; '));
            if (r.unclear.length) o.push('לא ברור: ' + r.unclear.join(' ; '));
            return o.join('\n');
        };
        var push = function (arr) { for (var q = 0; arr && q < arr.length; q++) lines.push(vtext(arr[q])); };
        push(byAfter[-1]);
        for (i = 0; i < ext.blocks.length; i++) {
            var b = ext.blocks[i], p = '[' + (b.ref || '?') + '] ';
            if (b.type == 'heading') lines.push(p + new Array(Math.min(4, (b.level || 1)) + 1).join('#') + ' ' + b.text);
            else if (b.type == 'list_item') lines.push(p + '- ' + b.text);
            else if (b.type == 'table' && b.rows) { lines.push(p + 'טבלה' + (b.text ? ' — ' + b.text : '') + ':'); for (var r = 0; r < b.rows.length; r++) lines.push('  ' + b.rows[r].join(' | ')); }
            else lines.push(p + b.text);
            push(byAfter[i]);
        }
        for (var key in byAfter) if (key != '-1' && parseInt(key, 10) >= ext.blocks.length) push(byAfter[key]);
        var text = lines.join('\n'), truncated = false;
        if (text.length > this.MAX_INPUT) { text = text.substring(0, this.MAX_INPUT) + '\n[… התוכן קוצר בשל מגבלת אורך הקלט]'; truncated = true; }
        return { text: text, truncated: truncated };
    },

    _stepGenerate: function (gr, token) {
        var id = gr.getUniqueValue(), ext = this._json(gr, 'extraction', null), an = this._json(gr, 'analyzer_output', { items: [] });
        var L = new ContinuityLLM(), P = new ContinuityPBPrompts();
        var cfg = L.config('generator'), max = cfg.retry_limit + 1, comp = this._compose(ext, an), raws = [], last = '', meta = { attempts: [] };
        var stats = { blocks: ext.blocks.length, visuals: ext.visuals.length, analyzed_visuals: 0, chars: comp.text.length, truncated: comp.truncated };
        for (var i = 0; i < an.items.length; i++) if (an.items[i].status == 'done') stats.analyzed_visuals++;
        var msgs = [{ role: 'system', content: P.generatorSystem() }, { role: 'user', content: P.generatorUser(comp.text, gr.getValue('file_name'), stats) }];
        if (comp.truncated) this._warn(gr, ['התוכן שהועבר למנוע השני קוצר ל-' + this.MAX_INPUT + ' תווים']);
        for (var k = 1; k <= max; k++) {
            var g = this._stillMine(id, token);
            if (!g) return;
            g.setValue('stage_detail', 'Project Generator מפיק את הפרויקט — ניסיון ' + k + ' מתוך ' + max);
            if (k > 1) this._log(g, 'Project Generator — ניסיון ' + k + ': ' + last, 'warn');
            g.update();
            var r = L.chat('generator', msgs, { json: true });
            meta.attempts.push({ n: k, ok: !!r.ok, ms: r.ms || 0, status: r.status || 0, error: r.error ? r.error.kind : '', usage: r.usage || null, finish: r.finish || '' });
            raws.push('=== attempt ' + k + ' · ' + (r.model || '') + ' · ' + (r.ms || 0) + ' ms ===\n' + (r.ok ? String(r.text) : 'ERROR: ' + (r.error ? r.error.message : '')));
            if (!r.ok) { last = r.error ? r.error.message : 'שגיאה'; if (r.error && r.error.kind == 'config') break; continue; }
            var p = this.S.parse(r.text);
            if (!p.ok) {
                last = p.error + (r.truncated ? ' (התשובה נקטעה במגבלת max tokens)' : '');
                msgs.push({ role: 'assistant', content: String(r.text).substring(0, 8000) });
                msgs.push({ role: 'user', content: P.repairUser(p.error + (r.truncated ? ' — the answer was cut by the token limit; be more concise' : '')) });
                continue;
            }
            var nz = this.S.normalize(p.value, { knownRefs: ext.refs });
            if (nz.partial && k < max) {
                last = 'תשובה חלקית (חסרים שם פרויקט, תקציר או דרישות)';
                msgs.push({ role: 'assistant', content: String(r.text).substring(0, 8000) });
                msgs.push({ role: 'user', content: P.repairUser('the project is incomplete (project_name, executive_summary and requirements / work_items are mandatory when the document contains them)') });
                continue;
            }
            g = this._stillMine(id, token);
            if (!g) return;
            g.setValue('generator_raw', raws.join('\n\n').substring(0, 990000));
            this._set(g, 'generator_output', { value: nz.value, warnings: nz.warnings, unknown_refs: nz.unknown_refs, partial: nz.partial, stats: this.S.stats(nz.value), model: r.model, attempts: k, ms: r.ms, usage: r.usage || null, prompt_version: P.VERSION, schema_version: this.S.VERSION });
            this._set(g, 'draft', nz.value);
            g.setValue('draft_version', (parseInt(g.getValue('draft_version'), 10) || 0) + 1);
            meta.generator = { model: r.model, ms: r.ms, attempts: k, usage: r.usage || null };
            this._set(g, 'engine_meta', meta);
            this._warn(g, nz.warnings);
            if (nz.partial) this._warn(g, ['התוצר חלקי — יש להשלים את החסר בסקירה']);
            g.setValue('state', 'ready');
            g.setValue('stage', 'review');
            g.setValue('stage_detail', '');
            g.setValue('error', '');
            this._log(g, 'Project Generator הפיק טיוטת פרויקט (' + nz.value.functional_requirements.length + ' דרישות פונקציונליות, ' + nz.value.work_items.length + ' פריטי עבודה)' + (k > 1 ? ' לאחר ' + k + ' ניסיונות' : ''));
            g.update();
            return;
        }
        var f = this._stillMine(id, token);
        if (!f) return;
        f.setValue('generator_raw', raws.join('\n\n').substring(0, 990000));
        this._set(f, 'engine_meta', meta);
        f.setValue('state', 'failed');
        f.setValue('stage', 'generate');
        f.setValue('stage_detail', '');
        f.setValue('error', 'Project Generator נכשל: ' + last + ' (לאחר ' + meta.attempts.length + ' ניסיונות). המסמך ותוצרי הניתוח נשמרו — ניתן לנסות שוב.');
        this._log(f, 'Project Generator נכשל: ' + last, 'error');
        f.update();
    },

    /* ---------- PB-04 import ---------- */
    get: function (request) {
        var l = this._load(request);
        if (l.err) return l.err;
        return this._ok(this._view(l.gr, true));
    },

    _view: function (gr, full) {
        var ext = this._json(gr, 'extraction', null), an = this._json(gr, 'analyzer_output', null), go = this._json(gr, 'generator_output', null);
        var visuals = [];
        if (ext) for (var i = 0; i < ext.visuals.length; i++) {
            var v = ext.visuals[i], a = null;
            for (var j = 0; an && j < an.items.length; j++) if (an.items[j].visual_id == v.id) a = an.items[j];
            visuals.push({ id: v.id, label: v.label, ref: v.ref, kind: v.kind, uploaded: !!v.attachment, image_sys_id: v.attachment || '', status: a ? a.status : (v.attachment ? 'waiting' : 'not_uploaded'), attempts: a ? a.attempts : 0, error: a ? a.error : '', warning: a ? a.warning || '' : '', ms: a ? a.ms : 0, model: a ? a.model : '', result: full && a ? a.result : null });
        }
        var g = this._groupInfo(gr.getValue('assignment_group'));
        var out = {
            sys_id: gr.getUniqueValue(), file_name: gr.getValue('file_name'), file_type: gr.getValue('file_type'), file_size: parseInt(gr.getValue('file_size'), 10) || 0,
            state: gr.getValue('state'), stage: gr.getValue('stage'), legacy: gr.getValue('mode') == 'mock', stage_detail: gr.getValue('stage_detail') || '',
            progress: { done: parseInt(gr.getValue('progress_done'), 10) || 0, total: parseInt(gr.getValue('progress_total'), 10) || 0 },
            attempts: parseInt(gr.getValue('attempts'), 10) || 0, error: gr.getValue('error') || '',
            warnings: this._json(gr, 'warnings', []), timeline: this._json(gr, 'timeline', []),
            created: new GlideDateTime(gr.getValue('sys_created_on')).getNumericValue(), updated: new GlideDateTime(gr.getValue('sys_updated_on')).getNumericValue(),
            extraction: ext ? { stats: ext.stats, blocks: ext.blocks.length, chars: ext.chars, visuals: ext.visuals.length, refs: ext.refs, router: ext.router } : null,
            visuals: visuals,
            generator: go ? { model: go.model, attempts: go.attempts, ms: go.ms, usage: go.usage, partial: go.partial, warnings: go.warnings, unknown_refs: go.unknown_refs, stats: go.stats, prompt_version: go.prompt_version } : null,
            engine_meta: this._json(gr, 'engine_meta', null),
            draft: full ? this._json(gr, 'draft', null) : null,
            draft_version: parseInt(gr.getValue('draft_version'), 10) || 0,
            fields: { assignment_group: g ? { sys_id: g.sys_id, name: g.name, manager_name: g.manager_name } : null, planned_start: gr.getValue('planned_start') || '', planned_end: gr.getValue('planned_end') || '' },
            project: gr.getValue('project_task') ? { sys_id: gr.getValue('project_task'), number: gr.project_task.getDisplayValue() } : null
        };
        if (full && go && this._isAdmin()) out.generator_raw = String(gr.getValue('generator_raw') || '').substring(0, 200000);
        return out;
    },

    /* ---------- PB-10 save draft + project fields ---------- */
    saveDraft: function (request) {
        var l = this._load(request);
        if (l.err) return l.err;
        if (this._legacy(l.gr)) return this._legacy(l.gr);
        var gr = l.gr, b = this._body(request);
        if (gr.getValue('state') != 'ready') return this._err(409, gr.getValue('state') == 'created' ? 'הפרויקט כבר נוצר — הטיוטה נעולה' : 'אין טיוטה לעריכה בשלב זה');
        if (parseInt(b.version, 10) !== (parseInt(gr.getValue('draft_version'), 10) || 0)) return this._err(409, 'הטיוטה עודכנה בחלון אחר. יש לרענן את הדף');
        var ext = this._json(gr, 'extraction', { refs: {} });
        if (b.draft) {
            var nz = this.S.normalize(b.draft, { knownRefs: ext.refs, allowUser: true });
            this._set(gr, 'draft', nz.value);
        }
        var f = b.fields || {};
        if (f.assignment_group !== undefined) {
            var gid = String(f.assignment_group || '');
            if (gid && (!this._validId(gid) || !this._groupInfo(gid))) return this._err(422, 'קבוצת הביצוע לא נמצאה');
            if (gid && !this._isAdmin() && !this.A.canManageGroup(gid)) return this._err(403, 'ניתן לבחור רק קבוצת ביצוע שבאחריותך');
            gr.setValue('assignment_group', gid);
        }
        var dre = /^\d{4}-\d{2}-\d{2}$/;
        if (f.planned_start !== undefined) { if (f.planned_start && !dre.test(f.planned_start)) return this._err(422, 'תאריך התחלה לא תקין'); gr.setValue('planned_start', f.planned_start || ''); }
        if (f.planned_end !== undefined) { if (f.planned_end && !dre.test(f.planned_end)) return this._err(422, 'תאריך סיום לא תקין'); gr.setValue('planned_end', f.planned_end || ''); }
        gr.setValue('draft_version', (parseInt(gr.getValue('draft_version'), 10) || 0) + 1);
        gr.update();
        return this._ok(this._view(gr, true));
    },

    /* blocking issues before creation (also shown in the preview) */
    _issues: function (gr, d) {
        var out = [], gid = gr.getValue('assignment_group'), s = gr.getValue('planned_start'), e = gr.getValue('planned_end');
        if (!d) { out.push('אין טיוטת פרויקט'); return out; }
        if (!d.project_name) out.push('חסר שם פרויקט');
        if (d.project_name && d.project_name.length > 160) out.push('שם הפרויקט ארוך מ-160 תווים');
        if (!gid) out.push('יש לבחור קבוצת ביצוע');
        else if (!this._isAdmin() && !this.A.canManageGroup(gid)) out.push('קבוצת הביצוע אינה בתחום האחריות שלך');
        if (s && e && e < s) out.push('תאריך הסיום מוקדם מתאריך ההתחלה');
        if (!s || !e) out.push('יש להזין תאריך התחלה ותאריך סיום מתוכננים');
        return out;
    },

    _render: function (gr, d) {
        var ext = this._json(gr, 'extraction', { refs: {} });
        var go = this._json(gr, 'generator_output', {}), am = this._json(gr, 'analyzer_output', { items: [] }), amodel = '';
        for (var i = 0; i < am.items.length; i++) if (am.items[i].model) amodel = am.items[i].model;
        var meta = { file_name: gr.getValue('file_name'), generator_model: go.model || '', analyzer_model: amodel, at: new GlideDateTime().getDisplayValue() };
        return { description: this.S.description(d, meta), markdown: this.S.markdown(d, meta, ext.refs) };
    },

    /* ---------- PB-11 preview of the record that will be created ---------- */
    preview: function (request) {
        var l = this._load(request);
        if (l.err) return l.err;
        if (this._legacy(l.gr)) return this._legacy(l.gr);
        var gr = l.gr, d = this._json(gr, 'draft', null), g = this._groupInfo(gr.getValue('assignment_group'));
        if (!d) return this._err(409, 'אין טיוטת פרויקט');
        var r = this._render(gr, d);
        return this._ok({
            record: { table: this.PT, short_description: d.project_name, description: r.description, description_length: r.description.length, assignment_group: g, project_manager: g ? (g.manager_name || '') : '', project_manager_rule: 'נקבע אוטומטית לפי מנהל קבוצת הביצוע (כלל VAL-4 הקיים)', planned_start: gr.getValue('planned_start') || '', planned_end: gr.getValue('planned_end') || '', state: 'Open (1)' },
            attachments: ['project_spec.md', 'project_builder.json', 'source - ' + gr.getValue('file_name')],
            markdown: r.markdown,
            issues: this._issues(gr, d),
            existing_behaviour: 'בעת יצירת המשימה, כלל AUTO-RP הקיים יוצר עבורה תוכנית משאבים ריקה אחת. AI Project Builder אינו מנהל אותה ואינו יוצר EWT או כרטיסי שעות.'
        });
    },

    /* ---------- PB-12 create the Continuity Project Task (idempotent, user's own rights) ---------- */
    create: function (request) {
        var l = this._load(request);
        if (l.err) return l.err;
        var gr = l.gr, id = gr.getUniqueValue(), b = this._body(request);
        if (gr.getValue('owner') != this.me) return this._err(403, 'רק יוצר היבוא רשאי ליצור ממנו פרויקט');
        if (gr.getValue('state') == 'created' && gr.getValue('project_task')) return this._ok(this._createdResult(gr, true)); // replay (double click / reconnect)
        if (this._legacy(gr)) return this._legacy(gr);
        if (gr.getValue('state') == 'creating') return this._err(409, 'יצירת הפרויקט כבר מתבצעת. יש לרענן בעוד רגע');
        if (gr.getValue('state') != 'ready') return this._err(409, 'ניתן ליצור פרויקט רק מטיוטה מוכנה');
        if (b.version !== undefined && parseInt(b.version, 10) !== (parseInt(gr.getValue('draft_version'), 10) || 0)) return this._err(409, 'הטיוטה עודכנה מאז התצוגה המקדימה. יש לרענן ולבדוק שוב');
        var d = this._json(gr, 'draft', null), issues = this._issues(gr, d);
        if (issues.length) return this._err(422, issues.join(' · '), issues);
        // claim: the unique idempotency key of the (append-only) Action Log admits ONE creation per import attempt
        var ST = new ContinuityStore(), attempt = parseInt(gr.getValue('create_attempt'), 10) || 0;
        var claim = ST.append({ run_id: 'pb:' + id, source_table: this.T, source_sys_id: id, action_type: 'pb_create_claim', outcome: 'success', executed_by: this.me, idempotency_key: 'pb-create:' + id + ':' + attempt, after_snapshot: { import: id, attempt: attempt, request_id: String(b.request_id || '') } });
        if (!claim || claim.existing) return this._err(409, 'יצירת הפרויקט כבר מתבצעת. יש לרענן בעוד רגע');
        gr.setValue('state', 'creating');
        gr.update();

        var r = this._render(gr, d), t = new GlideRecordSecure(this.PT), fail = '';
        t.initialize();
        if (!t.canCreate()) fail = 'אין לך הרשאה ליצור משימת פרויקט';
        var fields = { short_description: d.project_name, description: r.description, assignment_group: gr.getValue('assignment_group'), planned_start: gr.getValue('planned_start'), planned_end: gr.getValue('planned_end'), state: '1' };
        if (!fail) for (var f in fields) { if (t[f] && t[f].canCreate && !t[f].canCreate()) { fail = 'אין הרשאה לשדה ' + f; break; } t.setValue(f, fields[f]); }
        var taskId = fail ? null : t.insert();
        if (!taskId) {
            fail = fail || ('יצירת המשימה נדחתה: ' + (t.getLastErrorMessage() || 'הפעולה נחסמה על ידי כללי המערכת'));
            gr = new GlideRecord(this.T);
            gr.get(id);
            gr.setValue('state', 'ready');
            gr.setValue('create_attempt', attempt + 1);
            this._log(gr, fail, 'error');
            gr.update();
            ST.append({ run_id: 'pb:' + id, source_table: this.T, source_sys_id: id, action_type: 'pb_create_project', outcome: 'blocked', error: fail, executed_by: this.me, idempotency_key: 'pb-create-fail:' + id + ':' + attempt });
            return this._err(403, fail);
        }
        // verify what was really stored (Business Rules may change values: VAL-4 sets the project manager)
        var chk = new GlideRecord(this.PT), mism = [];
        chk.get(taskId);
        if (chk.getValue('short_description') != fields.short_description) mism.push('short_description');
        if (chk.getValue('description') != fields.description) mism.push('description');
        if (chk.getValue('assignment_group') != fields.assignment_group) mism.push('assignment_group');
        if ((chk.getValue('planned_start') || '') != (fields.planned_start || '')) mism.push('planned_start');
        if ((chk.getValue('planned_end') || '') != (fields.planned_end || '')) mism.push('planned_end');
        // full content + link to the source document, as attachments of the new task
        var GSA = new GlideSysAttachment(), atts = [];
        var json = { schema_version: this.S.VERSION, created_from: { import_sys_id: id, file_name: gr.getValue('file_name'), engines: this._json(gr, 'engine_meta', null), created_by: this.me }, project: d, references: this._json(gr, 'extraction', { refs: {} }).refs };
        if (GSA.write(chk, 'project_spec.md', 'text/markdown', r.markdown)) atts.push('project_spec.md');
        if (GSA.write(chk, 'project_builder.json', 'application/json', JSON.stringify(json, null, 2))) atts.push('project_builder.json');
        var src = this._sourceAttachment(gr);
        if (src && GSA.writeBase64(chk, 'source - ' + gr.getValue('file_name'), src.getValue('content_type'), GSA.getContentBase64(src))) atts.push('source - ' + gr.getValue('file_name'));
        gr = new GlideRecord(this.T);
        gr.get(id);
        gr.setValue('project_task', taskId);
        gr.setValue('state', 'created');
        gr.setValue('stage', 'created');
        this._log(gr, 'נוצר פרויקט ' + chk.getValue('number') + (mism.length ? ' (שדות ששונו על ידי כללי המערכת: ' + mism.join(', ') + ')' : ''));
        gr.update();
        GSA.write(gr, 'project_spec.md', 'text/markdown', r.markdown);
        ST.append({ run_id: 'pb:' + id, source_table: this.PT, source_sys_id: taskId, action_type: 'pb_create_project', outcome: 'success', executed_by: this.me, idempotency_key: 'pb-created:' + id, after_snapshot: { import: id, task: taskId, number: chk.getValue('number'), attachments: atts, mismatches: mism } });
        var out = this._createdResult(gr, false);
        out.attachments = atts;
        out.mismatches = mism;
        return this._ok(out);
    },

    _createdResult: function (gr, replay) {
        var t = new GlideRecord(this.PT);
        t.get(gr.getValue('project_task'));
        return { replay: !!replay, sys_id: t.getUniqueValue(), number: t.getValue('number'), short_description: t.getValue('short_description'), assignment_group: t.assignment_group.getDisplayValue(), project_manager: t.project_manager.getDisplayValue(), planned_start: t.getValue('planned_start'), planned_end: t.getValue('planned_end'), state: t.state.getDisplayValue(), url: '/x/2326042/continuity-ai/record/' + this.PT + '/' + t.getUniqueValue(), classic_url: '/' + this.PT + '.do?sys_id=' + t.getUniqueValue() };
    },

    /* ---------- PB-13/14/15 admin: engine settings and connection tests ---------- */
    settings: function () {
        if (!this._isAdmin()) return this._err(403, 'הגדרות המנועים זמינות למנהל המערכת בלבד');
        var L = new ContinuityLLM(), out = { engines: {} };
        for (var i = 0; i < L.ENGINES.length; i++) { var e = L.ENGINES[i]; out.engines[e] = { config: L.config(e), connection: L.connectionStatus(e), readiness: L.readiness(e) }; }
        return this._ok(out);
    },

    saveSettings: function (request) {
        if (!this._isAdmin()) return this._err(403, 'הגדרות המנועים זמינות למנהל המערכת בלבד');
        var b = this._body(request), L = new ContinuityLLM(), P = 'x_2326042_contin.pb.', set = {};
        var lim = { timeout_ms: [5000, 600000], max_tokens: [64, 128000], retry_limit: [0, 5] };
        for (var i = 0; i < L.ENGINES.length; i++) {
            var e = L.ENGINES[i], c = b.engines && b.engines[e];
            if (!c) continue;
            if (c.model !== undefined) { if (!/^[\w.\-:\/@]{0,200}$/.test(String(c.model))) return this._err(422, 'Model ID לא תקין'); set[P + e + '.model'] = String(c.model); }
            if (c.alias !== undefined) set[P + e + '.alias'] = String(c.alias).substring(0, 200);
            if (c.endpoint !== undefined) { if (!/^\/[\w.\-\/]{0,200}$/.test(String(c.endpoint))) return this._err(422, 'Endpoint חייב להתחיל ב-/ (נתיב יחסי לכתובת החיבור)'); set[P + e + '.endpoint'] = String(c.endpoint); }
            if (c.temperature !== undefined) { var tt = parseFloat(c.temperature); if (isNaN(tt) || tt < 0 || tt > 2) return this._err(422, 'Temperature חייב להיות בין 0 ל-2'); set[P + e + '.temperature'] = String(tt); }
            for (var k in lim) if (c[k] !== undefined) { var n = parseInt(c[k], 10); if (isNaN(n) || n < lim[k][0] || n > lim[k][1]) return this._err(422, k + ' מחוץ לטווח'); set[P + e + '.' + k] = String(n); }
        }
        for (var name in set) { var g = new GlideRecord('sys_properties'); if (g.get('name', name)) { g.setValue('value', set[name]); g.update(); } }
        return this.settings();
    },

    testEngine: function (request) {
        if (!this._isAdmin()) return this._err(403, 'בדיקת חיבור זמינה למנהל המערכת בלבד');
        var e = this._path(request, 'engine');
        if (e != 'analyzer' && e != 'generator') return this._err(404, 'מנוע לא מוכר');
        return this._ok(new ContinuityLLM().test(e));
    },

    type: 'ContinuityProjectBuilder'
};
