/* AI Project Builder — JSON contract of the Project Generator (spec §9) and its server-side validation.
 * Every LLM answer (and every user-edited draft) passes through normalize(): unknown keys are dropped, types coerced,
 * lengths / counts capped, "basis" restricted to document | inferred | recommendation, and every source reference is
 * checked against the references that really exist in the extracted document (unknown ones are reported, not trusted).
 * Also renders the Project Task description (task.description is 4000 chars) and the full Markdown specification. */
var ContinuityPBSchema = Class.create();
ContinuityPBSchema.prototype = {
    VERSION: 1,
    BASIS: { document: 'מופיע במסמך', inferred: 'הסקה מהמסמך', recommendation: 'המלצת המודל', user: 'נוסף בסקירה' },
    PRIORITY: { must: 'חובה', should: 'רצוי', could: 'אפשרי', unknown: 'לא צוין' },
    MAX: { name: 160, short: 300, text: 1500, long: 4000, item: 800, list: 60, sub: 25, subText: 400, refs: 12, work: 40 },
    // item lists of the contract: key -> [Hebrew title, kind]  (kind: item | req)
    LISTS: [
        ['business_goals', 'מטרות עסקיות', 'item'],
        ['technical_goals', 'מטרות טכניות', 'item'],
        ['functional_requirements', 'דרישות פונקציונליות', 'req'],
        ['non_functional_requirements', 'דרישות לא פונקציונליות', 'req'],
        ['technical_requirements', 'דרישות טכניות', 'req'],
        ['business_processes', 'תהליכים עסקיים', 'item'],
        ['security_and_permissions', 'הרשאות ואבטחת מידע', 'item'],
        ['data_model', 'מבנה נתונים', 'item'],
        ['ui_requirements', 'דרישות ממשק משתמש', 'item'],
        ['infrastructure', 'תשתיות נדרשות', 'item'],
        ['deliverables', 'תוצרים צפויים', 'item'],
        ['acceptance_criteria', 'קריטריוני קבלה', 'item'],
        ['dependencies', 'תלויות', 'item'],
        ['risks', 'סיכונים', 'item'],
        ['blockers', 'חסמים', 'item'],
        ['open_questions', 'שאלות פתוחות', 'item'],
        ['missing_decisions', 'החלטות חסרות', 'item'],
        ['missing_information', 'מידע חסר / שלא ניתן להסיק מהאפיון', 'item'],
        ['schedule_mentions', 'מועדים שצוינו במסמך', 'item'],
    ],
    REQUIRED: ['project_name', 'executive_summary', 'business_background', 'business_goals', 'technical_goals', 'scope',
        'functional_requirements', 'non_functional_requirements', 'technical_requirements', 'architecture', 'integrations',
        'work_items', 'required_skills', 'deliverables', 'acceptance_criteria', 'dependencies', 'risks', 'open_questions',
        'missing_information', 'source_references'],

    initialize: function () {},

    /* ---------- parsing of a raw model answer ---------- */
    parse: function (text) {
        var s = String(text || '').replace(/^﻿/, '').trim();
        if (!s) return { ok: false, error: 'תשובה ריקה מהמודל' };
        var fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
        if (fence) s = fence[1].trim();
        var a = s.indexOf('{'), b = s.lastIndexOf('}');
        if (a < 0 || b <= a) return { ok: false, error: 'התשובה אינה מכילה אובייקט JSON' };
        try {
            var o = JSON.parse(s.substring(a, b + 1));
            if (!o || typeof o != 'object' || Object.prototype.toString.call(o) == '[object Array]') return { ok: false, error: 'מבנה JSON לא צפוי' };
            return { ok: true, value: o, trimmed: a > 0 || b < s.length - 1 };
        } catch (e) {
            return { ok: false, error: 'JSON לא תקין: ' + String(e.message || e).substring(0, 200) };
        }
    },

    /* ---------- helpers ---------- */
    _isArr: function (x) { return Object.prototype.toString.call(x) == '[object Array]'; },
    _str: function (x, max, w, path) {
        if (x === null || x === undefined) return '';
        if (typeof x == 'object') x = x.text || x.description || x.title || x.name || '';
        var s = String(x).replace(/\u0000/g, '').replace(/\r\n/g, '\n').trim();
        if (max && s.length > max) { s = s.substring(0, max - 1) + '…'; if (w) w.push('הטקסט בשדה ' + path + ' קוצר ל-' + max + ' תווים'); }
        return s;
    },
    _strList: function (x, maxN, maxLen, w, path) {
        var out = [], arr = this._isArr(x) ? x : (x ? [x] : []);
        if (arr.length > maxN && w) w.push('הרשימה ' + path + ' קוצרה ל-' + maxN + ' פריטים');
        for (var i = 0; i < arr.length && out.length < maxN; i++) { var s = this._str(arr[i], maxLen, w, path); if (s) out.push(s); }
        return out;
    },
    _basis: function (b, w, path) {
        var v = String(b || '').toLowerCase().trim();
        if (v == 'document' || v == 'stated' || v == 'explicit' || v == 'source' || v == 'requirement') return 'document';
        if (v == 'inferred' || v == 'inference' || v == 'derived' || v == 'assumption' || v == 'conclusion') return 'inferred';
        if (v == 'recommendation' || v == 'recommended' || v == 'suggestion' || v == 'model') return 'recommendation';
        if (v == 'user' && this._allowUser) return 'user'; // added by the reviewer in the draft — never accepted from an engine
        if (w) w.push('סיווג מקור חסר או לא מוכר ב-' + path + ' — סומן כ"הסקה מהמסמך"');
        return 'inferred';
    },
    _refs: function (x, ctx, path) {
        var arr = this._isArr(x) ? x : (x ? [x] : []), out = [];
        for (var i = 0; i < arr.length && out.length < this.MAX.refs; i++) {
            var r = String(arr[i] === null || arr[i] === undefined ? '' : (typeof arr[i] == 'object' ? (arr[i].ref || arr[i].id || '') : arr[i])).trim();
            r = r.replace(/^\[|\]$/g, '');
            if (!r || out.indexOf(r) > -1) continue;
            out.push(r);
            if (ctx && ctx.known && !ctx.known[r] && ctx.unknown.indexOf(r) < 0) ctx.unknown.push(r);
        }
        return out;
    },
    _item: function (x, ctx, w, path) {
        if (x === null || x === undefined) return null;
        var o = typeof x == 'object' ? x : { text: x };
        var text = this._str(o.text || o.description || o.title || o.name || o.question || o.requirement, this.MAX.item, w, path);
        if (!text) return null;
        var it = { text: text, basis: this._basis(o.basis, w, path), source_refs: this._refs(o.source_refs || o.sources || o.refs, ctx, path) };
        if (it.basis == 'document' && !it.source_refs.length) ctx.noRef++;
        return it;
    },
    _items: function (x, ctx, w, path) {
        var arr = this._isArr(x) ? x : (x ? [x] : []), out = [];
        if (arr.length > this.MAX.list) w.push('הרשימה ' + path + ' קוצרה ל-' + this.MAX.list + ' פריטים');
        for (var i = 0; i < arr.length && out.length < this.MAX.list; i++) { var it = this._item(arr[i], ctx, w, path); if (it) out.push(it); }
        return out;
    },
    _reqs: function (x, ctx, w, path, prefix) {
        var arr = this._isArr(x) ? x : (x ? [x] : []), out = [], seen = {};
        if (arr.length > this.MAX.list) w.push('הרשימה ' + path + ' קוצרה ל-' + this.MAX.list + ' פריטים');
        for (var i = 0; i < arr.length && out.length < this.MAX.list; i++) {
            var it = this._item(arr[i], ctx, w, path);
            if (!it) continue;
            var o = typeof arr[i] == 'object' ? arr[i] : {};
            var id = this._str(o.id, 20, null, path).replace(/[^\w\-.]/g, '') || (prefix + '-' + (out.length + 1));
            if (seen[id]) id = prefix + '-' + (out.length + 1);
            seen[id] = 1;
            var p = String(o.priority || '').toLowerCase();
            it.id = id;
            it.title = this._str(o.title, this.MAX.short, w, path);
            it.priority = this.PRIORITY[p] ? p : 'unknown';
            out.push(it);
        }
        return out;
    },

    /* ---------- the contract ----------
     * ctx: { knownRefs: {refId: label} } -> returns { value, warnings[], unknown_refs[], missing_keys[], dropped_keys[], partial } */
    normalize: function (raw, opts) {
        opts = opts || {};
        this._allowUser = !!opts.allowUser;
        var w = [], ctx = { known: opts.knownRefs || null, unknown: [], noRef: 0 }, o = raw || {}, v = {}, i, k;
        var missing = [], dropped = [];
        for (i = 0; i < this.REQUIRED.length; i++) if (!(this.REQUIRED[i] in o)) missing.push(this.REQUIRED[i]);
        var allowed = { project_name: 1, executive_summary: 1, business_background: 1, project_goal: 1, scope: 1, architecture: 1, integrations: 1, work_items: 1, required_skills: 1, source_references: 1, _meta: 1 };
        for (i = 0; i < this.LISTS.length; i++) allowed[this.LISTS[i][0]] = 1;
        for (k in o) if (!allowed[k]) dropped.push(k);

        v.project_name = this._str(o.project_name, this.MAX.name, w, 'project_name');
        v.executive_summary = this._str(o.executive_summary, this.MAX.long, w, 'executive_summary');
        v.business_background = this._str(o.business_background, this.MAX.long, w, 'business_background');
        v.project_goal = this._str(o.project_goal, this.MAX.text, w, 'project_goal');
        for (i = 0; i < this.LISTS.length; i++) {
            var key = this.LISTS[i][0];
            v[key] = this.LISTS[i][2] == 'req'
                ? this._reqs(o[key], ctx, w, key, key == 'functional_requirements' ? 'FR' : key == 'non_functional_requirements' ? 'NFR' : 'TR')
                : this._items(o[key], ctx, w, key);
        }
        var sc = o.scope && typeof o.scope == 'object' && !this._isArr(o.scope) ? o.scope : { in_scope: o.scope };
        v.scope = { in_scope: this._items(sc.in_scope, ctx, w, 'scope.in_scope'), out_of_scope: this._items(sc.out_of_scope, ctx, w, 'scope.out_of_scope') };
        var ar = o.architecture && typeof o.architecture == 'object' && !this._isArr(o.architecture) ? o.architecture : { summary: this._isArr(o.architecture) ? '' : o.architecture, components: this._isArr(o.architecture) ? o.architecture : [] };
        v.architecture = { summary: this._str(ar.summary, this.MAX.text, w, 'architecture.summary'), components: [] };
        var comps = this._isArr(ar.components) ? ar.components : [];
        for (i = 0; i < comps.length && v.architecture.components.length < this.MAX.list; i++) {
            var c = comps[i] && typeof comps[i] == 'object' ? comps[i] : { name: comps[i] };
            var cn = this._str(c.name || c.title, this.MAX.short, w, 'architecture.components');
            if (!cn) continue;
            v.architecture.components.push({ name: cn, description: this._str(c.description || c.text, this.MAX.item, w, 'architecture.components'), basis: this._basis(c.basis, w, 'architecture.components'), source_refs: this._refs(c.source_refs || c.sources, ctx, 'architecture.components') });
        }
        v.integrations = [];
        var ints = this._isArr(o.integrations) ? o.integrations : [];
        for (i = 0; i < ints.length && v.integrations.length < this.MAX.list; i++) {
            var n = ints[i] && typeof ints[i] == 'object' ? ints[i] : { name: ints[i] };
            var nn = this._str(n.name || n.system || n.title, this.MAX.short, w, 'integrations');
            if (!nn) continue;
            v.integrations.push({ name: nn, description: this._str(n.description || n.text, this.MAX.item, w, 'integrations'), direction: this._str(n.direction, 60, w, 'integrations'), protocol: this._str(n.protocol || n.method, 80, w, 'integrations'), basis: this._basis(n.basis, w, 'integrations'), source_refs: this._refs(n.source_refs || n.sources, ctx, 'integrations') });
        }
        v.work_items = [];
        var wi = this._isArr(o.work_items) ? o.work_items : [], ids = {};
        if (wi.length > this.MAX.work) w.push('פירוק העבודה קוצר ל-' + this.MAX.work + ' פריטים');
        for (i = 0; i < wi.length && v.work_items.length < this.MAX.work; i++) {
            var x = wi[i] && typeof wi[i] == 'object' ? wi[i] : { title: wi[i] };
            var t = this._str(x.title || x.name || x.text, this.MAX.short, w, 'work_items');
            if (!t) continue;
            var wid = this._str(x.id, 20, null, 'work_items').replace(/[^\w\-.]/g, '') || ('WI-' + (v.work_items.length + 1));
            if (ids[wid]) wid = 'WI-' + (v.work_items.length + 1);
            ids[wid] = 1;
            v.work_items.push({
                id: wid,
                area: this._str(x.area || x.work_area || x.stream, this.MAX.short, w, 'work_items.area'),
                title: t,
                description: this._str(x.description, this.MAX.text, w, 'work_items.description'),
                actions: this._strList(x.actions, this.MAX.sub, this.MAX.subText, w, 'work_items.actions'),
                subtasks: this._strList(x.subtasks || x.sub_tasks, this.MAX.sub, this.MAX.subText, w, 'work_items.subtasks'),
                deliverables: this._strList(x.deliverables, this.MAX.sub, this.MAX.subText, w, 'work_items.deliverables'),
                acceptance_criteria: this._strList(x.acceptance_criteria, this.MAX.sub, this.MAX.subText, w, 'work_items.acceptance_criteria'),
                depends_on: this._strList(x.depends_on || x.dependencies, this.MAX.sub, 40, w, 'work_items.depends_on'),
                skills: this._strList(x.skills || x.required_skills, this.MAX.sub, 120, w, 'work_items.skills'),
                basis: this._basis(x.basis, w, 'work_items'),
                source_refs: this._refs(x.source_refs || x.sources, ctx, 'work_items'),
            });
        }
        // dependencies between work items must point to existing items
        for (i = 0; i < v.work_items.length; i++) {
            var deps = v.work_items[i].depends_on, keep = [];
            for (var j = 0; j < deps.length; j++) if (ids[deps[j]] && deps[j] != v.work_items[i].id) keep.push(deps[j]);
            if (keep.length < deps.length) w.push('תלות לפריט עבודה שאינו קיים הוסרה (' + v.work_items[i].id + ')');
            v.work_items[i].depends_on = keep;
        }
        v.required_skills = this._strList(o.required_skills, this.MAX.list, 120, w, 'required_skills');
        v.source_references = [];
        var srs = this._isArr(o.source_references) ? o.source_references : [];
        for (i = 0; i < srs.length && v.source_references.length < this.MAX.list; i++) {
            var s = srs[i] && typeof srs[i] == 'object' ? srs[i] : { ref: srs[i] };
            var rr = this._refs([s.ref || s.id], ctx, 'source_references');
            if (rr.length) v.source_references.push({ ref: rr[0], description: this._str(s.description || s.text, this.MAX.item, w, 'source_references') });
        }

        // dedupe warnings, keep them short
        var seenW = {}, ww = [];
        for (i = 0; i < w.length; i++) if (!seenW[w[i]]) { seenW[w[i]] = 1; ww.push(w[i]); }
        if (ctx.unknown.length) ww.push('הפניות למקור שאינן קיימות במסמך: ' + ctx.unknown.slice(0, 15).join(', '));
        if (ctx.noRef) ww.push(ctx.noRef + ' פריטים סומנו "מופיע במסמך" ללא הפניה למקור');
        if (missing.length) ww.push('שדות חסרים בתשובת המודל (הושלמו כריקים): ' + missing.join(', '));
        if (dropped.length) ww.push('שדות שאינם בחוזה הוסרו: ' + dropped.slice(0, 15).join(', '));
        var content = v.functional_requirements.length + v.technical_requirements.length + v.work_items.length + v.business_goals.length;
        var partial = !v.project_name || !v.executive_summary || content === 0;
        return { value: v, warnings: ww, unknown_refs: ctx.unknown, missing_keys: missing, dropped_keys: dropped, partial: partial };
    },

    /* counts for the UI / evidence */
    stats: function (v) {
        var s = { work_items: v.work_items.length, integrations: v.integrations.length, components: v.architecture.components.length, by_basis: { document: 0, inferred: 0, recommendation: 0 } };
        for (var i = 0; i < this.LISTS.length; i++) {
            var arr = v[this.LISTS[i][0]] || [];
            s[this.LISTS[i][0]] = arr.length;
            for (var j = 0; j < arr.length; j++) s.by_basis[arr[j].basis] = (s.by_basis[arr[j].basis] || 0) + 1;
        }
        return s;
    },

    /* ---------- rendering ---------- */
    _refLabel: function (refs, labels) {
        if (!refs || !refs.length) return '';
        var out = [];
        for (var i = 0; i < refs.length; i++) out.push(labels && labels[refs[i]] ? labels[refs[i]] : refs[i]);
        return ' [מקור: ' + out.join('; ') + ']';
    },
    _tag: function (b) { return b == 'document' ? '' : b == 'inferred' ? ' (הסקה)' : b == 'user' ? ' (נוסף בסקירה)' : ' (המלצה)'; },

    /* Full specification (Markdown) — attached to the Project Task and to the import */
    markdown: function (v, meta, labels) {
        var L = [], self = this, i, j;
        var list = function (title, arr, isReq) {
            if (!arr || !arr.length) return;
            L.push('', '## ' + title);
            for (var k = 0; k < arr.length; k++) {
                var it = arr[k];
                L.push('- ' + (isReq ? '**' + it.id + '** ' + (it.priority && it.priority != 'unknown' ? '[' + self.PRIORITY[it.priority] + '] ' : '') : '') + it.text + ' — _' + self.BASIS[it.basis] + '_' + self._refLabel(it.source_refs, labels));
            }
        };
        L.push('# ' + (v.project_name || 'פרויקט'));
        L.push('', '> נוצר ב-AI Project Builder מתוך "' + meta.file_name + '"' + (meta.generator_model ? ' · Project Generator: ' + meta.generator_model : '') + (meta.analyzer_model ? ' · Document Analyzer: ' + meta.analyzer_model : '') + ' · ' + meta.at);
        L.push('> מקרא: "מופיע במסמך" = דרישה מפורשת; "הסקה מהמסמך" = מסקנה; "המלצת המודל" = המלצה שאינה במסמך.');
        if (v.executive_summary) L.push('', '## תקציר מנהלים', v.executive_summary);
        if (v.business_background) L.push('', '## רקע עסקי', v.business_background);
        if (v.project_goal) L.push('', '## מטרת הפרויקט', v.project_goal);
        list('מטרות עסקיות', v.business_goals);
        list('מטרות טכניות', v.technical_goals);
        list('תכולת הפרויקט', v.scope.in_scope);
        list('מחוץ לתכולה', v.scope.out_of_scope);
        list('דרישות פונקציונליות', v.functional_requirements, true);
        list('דרישות לא פונקציונליות', v.non_functional_requirements, true);
        list('דרישות טכניות', v.technical_requirements, true);
        if (v.architecture.summary || v.architecture.components.length) {
            L.push('', '## ארכיטקטורה, מערכות ורכיבים');
            if (v.architecture.summary) L.push(v.architecture.summary);
            for (i = 0; i < v.architecture.components.length; i++) { var c = v.architecture.components[i]; L.push('- **' + c.name + '** — ' + c.description + ' — _' + this.BASIS[c.basis] + '_' + this._refLabel(c.source_refs, labels)); }
        }
        if (v.integrations.length) {
            L.push('', '## אינטגרציות');
            for (i = 0; i < v.integrations.length; i++) { var n = v.integrations[i]; L.push('- **' + n.name + '**' + (n.protocol ? ' (' + n.protocol + ')' : '') + (n.direction ? ' · ' + n.direction : '') + ' — ' + n.description + ' — _' + this.BASIS[n.basis] + '_' + this._refLabel(n.source_refs, labels)); }
        }
        list('תהליכים עסקיים', v.business_processes);
        list('הרשאות ואבטחת מידע', v.security_and_permissions);
        list('מבנה נתונים', v.data_model);
        list('דרישות ממשק משתמש', v.ui_requirements);
        list('תשתיות נדרשות', v.infrastructure);
        if (v.work_items.length) {
            L.push('', '## פירוק העבודה');
            for (i = 0; i < v.work_items.length; i++) {
                var w = v.work_items[i];
                L.push('', '### ' + w.id + ' · ' + (w.area ? w.area + ' — ' : '') + w.title + this._tag(w.basis));
                if (w.description) L.push(w.description);
                var sub = [['פעולות', w.actions], ['תתי-משימות', w.subtasks], ['תוצרים', w.deliverables], ['קריטריוני קבלה', w.acceptance_criteria], ['כישורים נדרשים', w.skills], ['תלוי ב', w.depends_on]];
                for (j = 0; j < sub.length; j++) if (sub[j][1].length) L.push('- **' + sub[j][0] + ':** ' + sub[j][1].join(' · '));
                if (w.source_refs.length) L.push('- ' + this._refLabel(w.source_refs, labels).trim());
            }
        }
        if (v.required_skills.length) L.push('', '## כישורים טכניים נדרשים', v.required_skills.join(' · '));
        list('תוצרים צפויים', v.deliverables);
        list('קריטריוני קבלה', v.acceptance_criteria);
        list('תלויות', v.dependencies);
        list('סיכונים', v.risks);
        list('חסמים', v.blockers);
        list('שאלות פתוחות', v.open_questions);
        list('החלטות חסרות', v.missing_decisions);
        list('מידע חסר / שלא ניתן להסיק מהאפיון', v.missing_information);
        list('מועדים שצוינו במסמך', v.schedule_mentions);
        if (v.source_references.length) {
            L.push('', '## הפניות למקור');
            for (i = 0; i < v.source_references.length; i++) L.push('- ' + (labels && labels[v.source_references[i].ref] ? labels[v.source_references[i].ref] : v.source_references[i].ref) + (v.source_references[i].description ? ' — ' + v.source_references[i].description : ''));
        }
        L.push('', '---', 'פרויקט זה אינו כולל הקצאת עובדים, שעות או לוחות זמנים (מחוץ להיקף AI Project Builder).');
        return L.join('\n');
    },

    /* Project Task description: platform limit 4000 chars (task.description) — sections are added in priority order while
     * they fit; the full specification is always attached (project_spec.md + project_builder.json). */
    description: function (v, meta) {
        var LIMIT = 3900, parts = [], used = 0, cut = false, i;
        var bullets = function (arr, n, fmt) { var o = []; for (var k = 0; k < arr.length && k < n; k++) o.push('• ' + fmt(arr[k])); if (arr.length > n) o.push('• … ועוד ' + (arr.length - n)); return o.join('\n'); };
        var txt = function (it) { return it.text + (it.basis == 'inferred' ? ' (הסקה)' : it.basis == 'recommendation' ? ' (המלצה)' : it.basis == 'user' ? ' (נוסף בסקירה)' : ''); };
        var req = function (it) { return it.id + ' ' + txt(it); };
        var head = '[AI Project Builder] נוצר מתוך המסמך "' + meta.file_name + '" (' + (meta.generator_model ? meta.generator_model + ', ' : '') + meta.at + ').';
        var tail = '\n\nהמפרט המלא (כל הדרישות, פירוק העבודה, קריטריוני הקבלה והפניות למקור) מצורף לרשומה: project_spec.md, project_builder.json וקובץ המקור.';
        var sections = [
            ['תקציר מנהלים', v.executive_summary],
            ['מטרת הפרויקט', v.project_goal],
            ['רקע עסקי', v.business_background],
            ['מטרות עסקיות', bullets(v.business_goals, 6, txt)],
            ['מטרות טכניות', bullets(v.technical_goals, 5, txt)],
            ['תכולה', bullets(v.scope.in_scope, 8, txt)],
            ['מחוץ לתכולה', bullets(v.scope.out_of_scope, 5, txt)],
            ['דרישות פונקציונליות מרכזיות', bullets(v.functional_requirements, 10, req)],
            ['דרישות טכניות ולא פונקציונליות', bullets(v.technical_requirements.concat(v.non_functional_requirements), 8, req)],
            ['אינטגרציות', bullets(v.integrations, 6, function (n) { return n.name + (n.protocol ? ' (' + n.protocol + ')' : '') + (n.description ? ' — ' + n.description : ''); })],
            ['פירוק העבודה', bullets(v.work_items, 15, function (w) { return w.id + ' ' + (w.area ? w.area + ' — ' : '') + w.title; })],
            ['קריטריוני קבלה', bullets(v.acceptance_criteria, 6, txt)],
            ['סיכונים', bullets(v.risks, 5, txt)],
            ['מידע חסר ושאלות פתוחות', bullets(v.missing_information.concat(v.open_questions), 8, txt)],
        ];
        used = head.length + tail.length;
        parts.push(head);
        for (i = 0; i < sections.length; i++) {
            if (!sections[i][1]) continue;
            var block = '\n\n' + sections[i][0] + ':\n' + sections[i][1];
            if (used + block.length > LIMIT) {
                var room = LIMIT - used - 60;
                if (room > 200) { parts.push(block.substring(0, room) + '…'); used += room + 1; }
                cut = true;
                break;
            }
            parts.push(block);
            used += block.length;
        }
        if (cut) parts.push('\n\n(התיאור קוצר בשל מגבלת אורך השדה — 4000 תווים.)');
        parts.push(tail);
        return parts.join('');
    },

    type: 'ContinuityPBSchema'
};
