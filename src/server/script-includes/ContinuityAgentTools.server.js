/* Phase 12 §4–§6 — agent TOOLS (server back-ends + validators) and the simulated agent "brains" (POC decision).
 *
 *  Tools (§5, names as specified; every tool returns a JSON string { ok, data, errors[] }):
 *    Agent 1: cai_get_context → getContext · cai_get_work_sources → getWorkSources · cai_save_scan → saveScan
 *    Agent 2: cai_get_items → getItems · cai_get_candidates → getCandidates · cai_check_option → checkOption · cai_save_candidates → saveCandidates
 *    Agent 3: cai_get_decisions → getDecisions · cai_execute → execute · cai_get_handover_sources → getHandoverSources · cai_save_handover → saveHandover
 *  Simulated agents (simAgent1 / simAgent2 / simAgent3) call ONLY these tools, exactly as a real AI Agent would.
 *  To switch to real ServiceNow AI Agents later: create Script tools that call these methods and point
 *  ContinuityAgentRunner at the agents — nothing else in the app changes.
 *  Grounding: text only from task description / work notes; skills only from the Skill catalog with evidence;
 *  missing evidence → 'לא נמצא תיעוד מאומת'; dependencies only when the sources mention them (confirmed=false);
 *  no numeric percentage anywhere. scan_only writes NOTHING. */
var ContinuityAgentTools = Class.create();
ContinuityAgentTools.prototype = {
    P: 'x_2326042_contin_',
    NO_EVIDENCE: 'לא נמצא תיעוד מאומת',
    LEXICON: {
        'API': ['api', 'rest', 'שירות ממשקי'],
        'HTML': ['html', 'מסך', 'ממשק משתמש'],
        'CSS': ['css', 'ממשק משתמש', 'עיצוב'],
        'JavaScript': ['javascript', 'ממשק משתמש', 'מסך'],
        'Python': ['python', 'שירות', 'אינטגרציה'],
        'SQL': ['sql', 'נתונים', 'דוח'],
        'Selenium': ['selenium', 'בדיקות מערכת', 'בדיקות אוטומטיות'],
        'Security': ['security', 'הרשאות', 'אימות'],
        'Management': ['ניהול צוות', 'management']
    },
    DEPENDENCY_PATTERNS: [/תלוי[הים]?\s+ב/, /תלות/, /ממתין\s+ל/, /ממתינה\s+ל/, /דורש\s+אישור/, /שדורש\s+אישור/, /depends\s+on/i, /blocked\s+by/i, /PRJTASK\d{6}/],

    initialize: function () {
        this.CV = new ContinuityCoverage();
        this.ST = this.CV.ST;
        this.D = this.CV.D;
        this.C = this.CV.C;
        this._catalog = null;
    },

    _out: function (ok, data, errors) { return JSON.stringify({ ok: !!ok, data: data === undefined ? null : data, errors: errors || [] }); },
    _parse: function (s) { if (s && typeof s == 'object') return s; try { return JSON.parse(String(s)); } catch (e) { return null; } },
    _id: function (s) { return /^[0-9a-f]{32}$/.test(String(s || '')); },

    catalog: function () {
        if (this._catalog) return this._catalog;
        var a = [], s = new GlideRecord(this.P + 'skill');
        s.addQuery('active', true);
        s.query();
        while (s.next()) a.push(s.getValue('name'));
        this._catalog = a;
        return a;
    },

    /* ================= Agent 1 tools ================= */

    /* §4.1 context resolution. mode: formal | scan_only | manual */
    getContext: function (mode, ritmId, userId, taskId) {
        if (mode == 'formal') {
            if (!this._id(ritmId)) return this._out(false, null, ['invalid ritm_sys_id']);
            var ctx = this.CV.ritmContext(ritmId);
            if (!ctx) return this._out(false, null, ['RITM not found']);
            if (ctx.phase != 'other' && ctx.phase != 'replacement_review') return this._out(false, null, ['RITM is not approved and active']);
            return this._out(true, { mode: mode, ritm_sys_id: ritmId, user_sys_id: ctx.info.absent_user, from: ctx.info.start, to: ctx.info.end, run_id: 'ritm:' + ritmId });
        }
        if (mode == 'scan_only') {
            if (!this._id(userId)) return this._out(false, null, ['invalid user_sys_id']);
            if (!new ContinuityAccess().canSeeUser(userId) && !gs.hasRole('admin') && gs.getUserID() != 'system') return this._out(false, null, ['caller may not see this user']);
            return this._out(true, { mode: mode, user_sys_id: userId, run_id: '', today: this.D.today() });
        }
        if (mode == 'manual') {
            if (!this._id(userId) || !this._id(taskId)) return this._out(false, null, ['invalid user_sys_id / task_sys_id']);
            var p = this.C.profile(userId), A = new ContinuityAccess();
            if (!p || (A.headedDepartments().indexOf(p.department) < 0 && gs.getUserID() != 'system' && !gs.hasRole('admin'))) return this._out(false, null, ['caller is not the department head of the target (D-6)']);
            return this._out(true, { mode: mode, user_sys_id: userId, task_sys_id: taskId, run_id: this.ST.manualRunId(userId) });
        }
        return this._out(false, null, ['unknown mode']);
    },

    taskSource: function (taskId) {
        var t = new GlideRecord(this.P + 'project_task');
        if (!t.get(taskId)) return null;
        var notes = [], j = new GlideRecord('sys_journal_field');
        j.addQuery('element_id', taskId);
        j.addQuery('element', 'IN', 'work_notes,comments');
        j.orderBy('sys_created_on');
        j.query();
        while (j.next()) notes.push({ sys_id: j.getUniqueValue(), text: j.getValue('value'), at: j.getValue('sys_created_on') });
        return {
            sys_id: taskId, number: t.getValue('number'), short_description: t.getValue('short_description') || '',
            description: t.getValue('description') || '', state_label: t.state.getDisplayValue(),
            planned_start: t.getValue('planned_start') || '', planned_end: t.getValue('planned_end') || '',
            team: t.assignment_group.getDisplayValue(), notes: notes
        };
    },

    /* Per task linked by EWT (or the single manual task): fields, notes, the user's work hours per day in the period, catalog */
    getWorkSources: function (contextJson) {
        var c = this._parse(contextJson);
        if (!c || !c.mode) return this._out(false, null, ['invalid context']);
        var tasks = [], seen = {}, e = new GlideRecord(this.P + 'employee_work_time');
        e.addQuery('employee', c.user_sys_id);
        if (c.mode == 'manual') e.addQuery('resource_plan.project_task', c.task_sys_id);
        e.query();
        while (e.next()) {
            var tId = String(e.resource_plan.project_task);
            // HF-04: work whose hours were all moved away is no longer the employee's (U-1) — not scanned again
            if (!(parseFloat(e.getValue('planned_hours') || '0') > 0)) continue;
            if (seen[tId]) continue;
            seen[tId] = true;
            var src = this.taskSource(tId);
            if (!src) continue;
            src.plan_start = String(e.resource_plan.start_date);
            src.plan_end = String(e.resource_plan.end_date);
            src.ewt_sys_id = e.getUniqueValue();
            src.planned_hours = parseFloat(e.getValue('planned_hours') || '0');
            src.hours_by_day = [];
            if (c.from && c.to) {
                var days = this.D.range(c.from, c.to);
                for (var i = 0; i < days.length; i++) {
                    var h = this.C.taskDayWork(c.user_sys_id, tId, days[i]);
                    if (h > 0) src.hours_by_day.push({ date: days[i], hours: h });
                }
            }
            tasks.push(src);
        }
        return this._out(true, { tasks: tasks, skill_catalog: this.catalog() });
    },

    /* §5.4 validation; formal / manual append scan_items, scan_only returns the validated result WITHOUT writing */
    saveScan: function (contextJson, json, keySuffix) {
        var c = this._parse(contextJson), out = this._parse(json);
        if (!c || !out) return this._out(false, null, ['invalid input']);
        var src = this._parse(this.getWorkSources(c));
        var allowed = {};
        if (src && src.ok) for (var i = 0; i < src.data.tasks.length; i++) allowed[src.data.tasks[i].sys_id] = src.data.tasks[i];
        var errors = this._validateScan(c, out, allowed);
        if (c.mode == 'scan_only') return this._out(!errors.length, errors.length ? null : out, errors);
        if (errors.length && !keySuffix) return this._out(false, null, errors); // the agent may fix and retry once
        var row = this.ST.append({
            run_id: c.run_id, absence_ritm: c.mode == 'formal' ? c.ritm_sys_id : '',
            source_table: c.mode == 'formal' ? 'sc_req_item' : this.P + 'project_task', source_sys_id: c.mode == 'formal' ? c.ritm_sys_id : c.task_sys_id,
            action_type: 'scan_items', target_user: c.user_sys_id, outcome: errors.length ? 'failed' : 'success', error: errors.join('; '),
            idempotency_key: 'scan:' + c.run_id + ':' + (keySuffix && keySuffix !== true ? keySuffix : gs.generateGUID()), before_snapshot: {}, after_snapshot: out
        });
        return this._out(!errors.length, { row: row ? row.sys_id : '', items: (out.items || []).length }, errors);
    },

    _validateScan: function (c, out, allowed) {
        var errors = [], cat = this.catalog(), self = this;
        var checkList = function (list, label, needWork) {
            for (var i = 0; i < (list || []).length; i++) {
                var it = list[i];
                if (!allowed[it.task_sys_id]) { errors.push(label + ': task not returned by the source tool'); continue; }
                for (var j = 0; j < (it.required_skills || []).length; j++) if (cat.indexOf(it.required_skills[j]) < 0) errors.push(label + ': unknown skill ' + it.required_skills[j]);
                for (var k = 0; k < (it.evidence || []).length; k++) {
                    var ev = it.evidence[k];
                    if (!ev.source_table || !ev.source_sys_id || !ev.field) errors.push(label + ': evidence row is incomplete');
                }
                if (!it.llm_summary) it.llm_summary = self.NO_EVIDENCE;
            }
        };
        checkList(out.items, 'items');
        checkList(out.future_involvement, 'future_involvement');
        // items only for tasks per D-3' (U-1); in formal mode compare with the derived item list
        if (c.mode == 'formal') {
            var ctx = this.CV.ritmContext(c.ritm_sys_id), derived = ctx ? this.CV.derivedRitmItems(ctx.info) : [], ids = {};
            for (var d = 0; d < derived.length; d++) ids[derived[d].task_sys_id] = true;
            for (var x = 0; x < (out.items || []).length; x++) if (!ids[out.items[x].task_sys_id]) errors.push('items: task has no planned hours overlapping the absence (D-3\') — use future_involvement');
        }
        for (var y = 0; y < (out.dependencies || []).length; y++) {
            if (out.dependencies[y].confirmed !== true) out.dependencies[y].confirmed = false;
            if (!out.dependencies[y].evidence || !out.dependencies[y].evidence.length) errors.push('dependencies: a dependency without evidence is not allowed');
        }
        if (/\d+\s*%/.test(JSON.stringify(out))) errors.push('numeric percentage is not allowed');
        return errors;
    },

    /* ================= Agent 2 tools ================= */

    getItems: function (contextJson) {
        var c = this._parse(contextJson);
        if (!c) return this._out(false, null, ['invalid context']);
        var items = c.mode == 'formal' ? (this.CV.ritmContext(c.ritm_sys_id) || { items: [] }).items : c.item_id ? [this.CV.getItem(c.item_id)] : this.CV.manualItems(c.user_sys_id);
        var out = [];
        for (var i = 0; i < items.length; i++) if (items[i]) out.push({ item_id: items[i].item_id, task: items[i].task, required_hours: items[i].required_hours, itemDays: items[i].days, required_skills: items[i].required_skills, absent_user: items[i].absent_user });
        return this._out(true, out);
    },

    getCandidates: function (itemId) {
        var item = this.CV.getItem(itemId);
        if (!item) return this._out(false, null, ['item not found']);
        var pool = this.CV.pool(item), others = this.CV.manualOptions(item, pool), list = [], i, j;
        var add = function (self, u, isTeam) {
            var v = self.CV.candidateView(u, item.days, item.required_skills), p = self.C.profile(u), wd = [];
            for (j = 0; j < 7; j++) if (p.work[self.D.DAYS[j]]) wd.push(self.D.DAYS[j]);
            list.push({ user_sys_id: u, name: v.user.name, team: v.team, is_team_member: isTeam, needs_is_replacement: !isTeam, free_by_day: v.available_hours_by_day, available_hours: v.available_hours, matched_skills: v.matched_skills, missing_skills: v.missing_skills, skills: v.skills, workdays: wd });
        };
        for (i = 0; i < pool.length; i++) add(this, pool[i], true);
        for (i = 0; i < others.length; i++) add(this, others[i], false);
        return this._out(true, { item_id: itemId, required_hours: item.required_hours, itemDays: item.days, required_skills: item.required_skills, candidates: list });
    },

    /* Per-day validation of one option (no write) */
    checkOption: function (itemId, allocationJson) {
        var item = this.CV.getItem(itemId), rows = this._parse(allocationJson);
        if (!item || !rows) return this._out(false, null, ['invalid input']);
        var head = this.CV.S.deptHeadOf(item.absent_user);
        var v = this.CV.validate(item, rows, head); // validated as the deciding department head (V-7 is re-checked at decision time)
        return this._out(v.valid, v, v.errors);
    },

    saveCandidates: function (itemId, json, retried) {
        var out = this._parse(json), item = this.CV.getItem(itemId), errors = [];
        if (!out || !item) return this._out(false, null, ['invalid input']);
        var pool = this.CV.pool(item), allowed = pool.concat(this.CV.manualOptions(item, pool)), i, k;
        for (i = 0; i < (out.candidates || []).length; i++) if (allowed.indexOf(out.candidates[i].user_sys_id) < 0) errors.push('candidate not in pool / manualOptions');
        for (i = 0; i < (out.options || []).length; i++) {
            var rows = out.options[i].rows || [];
            if (rows.length < 1 || rows.length > 2) errors.push('option must have 1–2 rows');
            for (k = 0; k < rows.length; k++) if (allowed.indexOf(rows[k].user_sys_id) < 0) errors.push('option user not allowed');
            if (!this._parse(this.checkOption(itemId, rows)).ok) errors.push('option fails per-day validation');
        }
        if (out.status == 'pending_manual' && !out.reason) errors.push('pending_manual requires a reason');
        if (/\d+\s*%/.test(JSON.stringify(out))) errors.push('numeric percentage is not allowed');
        if (errors.length && !retried) return this._out(false, null, errors);
        var p = this.ST.parseItem(itemId);
        var row = this.ST.append({
            run_id: p.mode == 'ritm' ? 'ritm:' + p.ritm : this.ST.manualRunId(item.absent_user), absence_ritm: p.mode == 'ritm' ? p.ritm : '',
            source_table: this.P + 'project_task', source_sys_id: item.task_sys_id, action_type: 'match_candidates', target_user: item.absent_user,
            outcome: errors.length ? 'failed' : 'success', error: errors.join('; '),
            idempotency_key: 'match:' + itemId + ':' + gs.generateGUID(), before_snapshot: {}, after_snapshot: out
        });
        return this._out(!errors.length, { row: row ? row.sys_id : '', status: out.status }, errors);
    },

    /* ================= Agent 3 tools ================= */

    getDecisions: function (id) {
        var ids = [];
        if (this._id(id)) { var ctx = this.CV.ritmContext(id); if (ctx) for (var i = 0; i < ctx.items.length; i++) ids.push(ctx.items[i].item_id); }
        else if (this.ST.parseItem(id)) ids.push(id);
        else return this._out(false, null, ['invalid id']);
        var E = new ContinuityExecution(), out = [];
        for (var k = 0; k < ids.length; k++) {
            var dec = this.ST.decision(ids[k]);
            var sigOk = dec ? this.CV.signature(ids[k], dec.after.allocation) == dec.signature : false;
            out.push({ item_id: ids[k], decision: dec ? { sys_id: dec.sys_id, allocation: dec.after.allocation, approved_by: dec.approved_by, approved_at: dec.approved_at } : null, signature_ok: sigOk, executed: E.isExecuted(ids[k]) });
        }
        return this._out(true, out);
    },

    /* Never executes without a success decision (the engine enforces it) */
    execute: function (id) {
        var E = new ContinuityExecution();
        if (this._id(id)) return this._out(true, E.executeRun(id));
        if (this.ST.parseItem(id)) { var r = E.executeItem(id); return this._out(r.status == 'success' || r.status == 'already_done', r, r.messages); }
        return this._out(false, null, ['invalid id']);
    },

    /* Only after a transfer_hours success for the item's latest decision */
    getHandoverSources: function (itemId) {
        var dec = this.ST.decision(itemId), xs = this.ST.transfers(itemId), rows = [];
        for (var i = 0; i < xs.length; i++) if (dec && xs[i].after && xs[i].after.decision_id == dec.sys_id) rows.push({ row_sys_id: xs[i].sys_id, replacement: xs[i].target_user, replacement_name: this.C.profile(xs[i].target_user) ? this.C.profile(xs[i].target_user).name : '', hours: xs[i].after.hours, days: xs[i].after.days, absent_user: xs[i].after.absent ? xs[i].after.absent.user : '' });
        if (!rows.length) return this._out(false, null, ['no transfer_hours success for the latest decision']);
        var p = this.ST.parseItem(itemId), src = this.taskSource(p.task);
        return this._out(true, { item_id: itemId, decision_id: dec.sys_id, run_id: dec.run_id, absence_ritm: dec.absence_ritm || '', task: src, transfers: rows });
    },

    saveHandover: function (itemId, json) {
        var out = this._parse(json), s = this._parse(this.getHandoverSources(itemId)), errors = [];
        if (!out || !s || !s.ok) return this._out(false, null, ['handover sources unavailable']);
        if (out.task_sys_id != s.data.task.sys_id) errors.push('task does not match the handover sources');
        for (var i = 0; i < (out.evidence || []).length; i++) if (!out.evidence[i].source_sys_id) errors.push('evidence row is incomplete');
        if ((out.done || []).length && !(out.evidence || []).some(function (e) { return e.source_table == 'sys_journal_field'; })) errors.push('done items need work-note evidence');
        // no invented progress figures: checked on the text the agent writes itself (quoted source text is kept verbatim)
        var own = [out.purpose || ''];
        if (out.handover) own.push(out.handover.order ? out.handover.order.note : '', out.handover.responsibility_note || '');
        if (/\d+\s*%/.test(own.join(' '))) errors.push('numeric percentage is not allowed');
        if (errors.length) return this._out(false, null, errors);
        var reps = [];
        for (var k = 0; k < s.data.transfers.length; k++) reps.push(s.data.transfers[k].replacement);
        out.replacements = reps;
        var row = this.ST.append({
            run_id: s.data.run_id, absence_ritm: s.data.absence_ritm, source_table: this.P + 'project_task', source_sys_id: s.data.task.sys_id,
            action_type: 'handover_summary', target_user: s.data.transfers[0].absent_user, outcome: 'success',
            idempotency_key: 'handover:' + s.data.decision_id, before_snapshot: {}, after_snapshot: out
        });
        return this._out(true, { row: row ? row.sys_id : '', existing: row ? !!row.existing : false });
    },

    /* ================= deterministic analysis used by the simulated "brain" ================= */

    analyzeTask: function (src) {
        var text = { short_description: String(src.short_description).toLowerCase(), description: String(src.description).toLowerCase() };
        var skills = [], evidence = [], cat = this.catalog(), i, j, f;
        for (i = 0; i < cat.length; i++) {
            var terms = this.LEXICON[cat[i]] || [cat[i].toLowerCase()], hit = null;
            for (j = 0; j < terms.length && !hit; j++) for (f in text) if (text[f].indexOf(terms[j].toLowerCase()) > -1) { hit = { table: this.P + 'project_task', id: src.sys_id, field: f, term: terms[j] }; break; }
            for (j = 0; j < src.notes.length && !hit; j++) for (var t = 0; t < terms.length; t++) if (String(src.notes[j].text).toLowerCase().indexOf(terms[t].toLowerCase()) > -1) { hit = { table: 'sys_journal_field', id: src.notes[j].sys_id, field: 'value', term: terms[t] }; break; }
            if (hit) { skills.push(cat[i]); evidence.push({ source_table: hit.table, source_sys_id: hit.id, field: hit.field, quote: hit.term, skill: cat[i] }); }
        }
        // R4-16: the task title is already shown next to the summary — use the description, the title only as a fallback
        var summary = src.description ? String(src.description) : src.short_description ? src.short_description + '.' : '';
        var done = [], todo = [], deps = [];
        for (i = 0; i < src.notes.length; i++) {
            var n = String(src.notes[i].text || '').replace(/\s+/g, ' ').trim();
            if (/בוצע|הושלם|הסתיים|done/i.test(n)) done.push(n.substring(0, 200));
            else if (/נותר|להשלים|ממתין|todo|pending/i.test(n)) todo.push(n.substring(0, 200));
        }
        if (src.notes.length) summary += ' עדכון אחרון: ' + String(src.notes[src.notes.length - 1].text).replace(/\s+/g, ' ').substring(0, 160);
        var texts = [{ table: this.P + 'project_task', id: src.sys_id, field: 'description', text: src.description }];
        for (i = 0; i < src.notes.length; i++) texts.push({ table: 'sys_journal_field', id: src.notes[i].sys_id, field: 'value', text: src.notes[i].text });
        for (i = 0; i < texts.length; i++) {
            for (j = 0; j < this.DEPENDENCY_PATTERNS.length; j++) {
                var m = String(texts[i].text || '').match(this.DEPENDENCY_PATTERNS[j]);
                if (!m) continue;
                var sentence = String(texts[i].text).replace(/\s+/g, ' ').trim().substring(0, 200), related = null;
                var num = String(texts[i].text).match(/PRJTASK\d{6}/);
                if (num) { var rt = new GlideRecord(this.P + 'project_task'); if (rt.get('number', num[0])) related = { sys_id: rt.getUniqueValue(), label: num[0] + ' · ' + rt.getValue('short_description') }; }
                deps.push({ task_sys_id: src.sys_id, text: src.number + ': ' + sentence, related: related, evidence: [{ source_table: texts[i].table, source_sys_id: texts[i].id, field: texts[i].field, quote: m[0] }], confirmed: false });
                break;
            }
        }
        if (src.description) evidence.push({ source_table: this.P + 'project_task', source_sys_id: src.sys_id, field: 'description' });
        return {
            llm_summary: summary || this.NO_EVIDENCE, required_skills: skills, done: done, todo: todo, evidence: evidence, dependencies: deps,
            uncertainty: src.notes.length ? 'הסיכום מבוסס על תיאור המשימה והערות העבודה' : 'אין הערות עבודה מתועדות; הסיכום מבוסס על תיאור המשימה בלבד, וההתקדמות אינה מתועדת'
        };
    },

    /* ================= simulated Agent 1 — Work Impact ================= */
    simAgent1: function (mode, ritmId, userId, taskId, keySuffix) {
        var c = this._parse(this.getContext(mode, ritmId, userId, taskId));
        if (!c.ok) return c;
        var ctx = c.data, src = this._parse(this.getWorkSources(ctx));
        if (!src.ok) return src;
        var items = [], future = [], deps = [], i;
        var derived = {}, list = mode == 'formal' ? this.CV.derivedRitmItems(this.CV.ritmContext(ctx.ritm_sys_id).info) : mode == 'manual' ? this.CV.manualItems(ctx.user_sys_id) : [];
        for (i = 0; i < list.length; i++) derived[list[i].task_sys_id] = list[i];
        var today = this.D.today();
        for (i = 0; i < src.data.tasks.length; i++) {
            var t = src.data.tasks[i], an = this.analyzeTask(t), d = derived[t.sys_id];
            deps = deps.concat(an.dependencies);
            if (mode == 'scan_only') {
                var row = { task_sys_id: t.sys_id, task: { sys_id: t.sys_id, number: t.number, short_description: t.short_description, state_label: t.state_label, start: t.plan_start }, explanation: an.llm_summary, llm_summary: an.llm_summary, required_skills: an.required_skills, evidence: an.evidence };
                if (t.plan_start <= today && t.plan_end >= today) items.push(row); else if (t.plan_start > today) future.push(row);
                continue;
            }
            if (d) items.push({ item_id: d.item_id, task_sys_id: t.sys_id, ewt: d.ewt, absent_user: ctx.user_sys_id, required_hours: d.required_hours, days: d.days, llm_summary: an.llm_summary, required_skills: an.required_skills, done: an.done, todo: an.todo, evidence: an.evidence, uncertainty: an.uncertainty });
            else if (mode == 'formal' && t.plan_start > ctx.to) future.push({ task_sys_id: t.sys_id, llm_summary: an.llm_summary, required_skills: an.required_skills, evidence: an.evidence });
        }
        var out = { items: items, future_involvement: future, dependencies: deps };
        var saved = this._parse(this.saveScan(ctx, out, keySuffix));
        if (!saved.ok && mode != 'scan_only') saved = this._parse(this.saveScan(ctx, out, keySuffix || true)); // one retry, then logged as failed
        if (mode == 'scan_only') return { ok: saved.ok, data: saved.ok ? { current: items, future: future, dependencies: deps } : null, errors: saved.errors };
        return saved;
    },

    /* ================= simulated Agent 2 — Coverage Recommendation ================= */
    /* R4-03 — the simulated "brain" applies the shared recommendation rules (CV.rankCandidates) to the tool data:
     * nobody without free hours, nobody without any required skill; full matches first; partial matches only when the
     * full matches cannot cover the hours. Each saved candidate keeps the data its explanation was written from, so C-10
     * can tell when the text is no longer current (R4-01). */
    simAgent2Item: function (itemId) {
        var g = this._parse(this.getCandidates(itemId));
        if (!g.ok) return g;
        var req = g.data, team = [], cross = [], i, j;
        for (i = 0; i < req.candidates.length; i++) (req.candidates[i].is_team_member ? team : cross).push(req.candidates[i]);
        // one ranking over the team AND the rest of the department, so a partial match elsewhere is never recommended
        // while a full match can cover the hours; cards show the team members, options may use the whole set
        var rec = this.CV.rankCandidates(team.concat(cross), req.required_hours, req.required_skills).recommended;
        var teamRec = [], crossRec = [];
        for (i = 0; i < rec.length; i++) (rec[i].is_team_member ? teamRec : crossRec).push(rec[i]);
        var candidates = [], options = [], all = teamRec.concat(crossRec);
        for (i = 0; i < teamRec.length; i++) {
            var c = teamRec[i];
            candidates.push({ user_sys_id: c.user_sys_id, explanation: this.CV.explain(c, req.required_hours, req.required_skills), required_hours: req.required_hours, available_hours: c.available_hours, matched_skills: c.matched_skills, missing_skills: c.missing_skills });
        }
        for (i = 0; i < all.length && options.length < 3; i++) {
            var r1 = [{ user_sys_id: all[i].user_sys_id, hours: req.required_hours }];
            if (this._parse(this.checkOption(itemId, r1)).ok) options.push({ rows: r1, explanation: 'כיסוי מלא: ' + all[i].name + (all[i].is_team_member ? '' : ' (צוות ' + (all[i].team || 'אחר') + ')') + '.' });
        }
        if (!options.length) {
            for (i = 0; i < all.length && options.length < 2; i++) {
                var h1 = Math.min(all[i].available_hours, req.required_hours);
                if (h1 <= 0) continue;
                for (j = 0; j < all.length; j++) {
                    var h2 = Math.round((req.required_hours - h1) * 100) / 100;
                    if (i == j || h2 <= 0 || all[j].available_hours < h2) continue;
                    var r2 = [{ user_sys_id: all[i].user_sys_id, hours: h1 }, { user_sys_id: all[j].user_sys_id, hours: h2 }];
                    if (this._parse(this.checkOption(itemId, r2)).ok) {
                        options.push({ rows: r2, explanation: 'חלוקה: ' + all[i].name + ' ' + h1 + ' שעות ו' + all[j].name + ' ' + h2 + ' שעות.' });
                        break;
                    }
                }
            }
        }
        var out = { item_id: itemId, candidates: candidates, options: options, status: options.length ? 'ok' : 'pending_manual', reason: options.length ? '' : 'לא נמצאו מחליפים מתאימים וזמינים בתקופה שנבחרה.' };
        var s = this._parse(this.saveCandidates(itemId, out));
        if (!s.ok) s = this._parse(this.saveCandidates(itemId, out, true));
        return s;
    },

    simAgent2: function (contextJson) {
        var items = this._parse(this.getItems(contextJson)), res = [];
        if (!items.ok) return items;
        for (var i = 0; i < items.data.length; i++) res.push(this.simAgent2Item(items.data[i].item_id));
        return { ok: true, data: res, errors: [] };
    },

    /* ================= HF-09 — simulated Handover agent: structured handover from the documented sources =================
     * Deterministic and generic (no task-specific text): every work note / comment line becomes an action with its
     * documented status, the ORIGINAL author and date, and its source row. A responsible person is set ONLY when the text
     * names one explicitly ("באחריות <name>", "אחראי/ת: <name>", "<name> אחראי/ת", "owner: <name>") — the author of a
     * note is never assumed to be the owner. Labelled description lines ("מטרה עסקית:", "מטרה טכנית:", "הקשר:" …) fill the
     * overview. Nothing is invented: a section without documentation says so. No percentages, no per-action hours. */
    HO_LABELS: [
        { key: 'business_goal', re: /^(מטרה עסקית|המטרה העסקית|מטרת העבודה העסקית|business goal)\s*[:\-]\s*/i },
        { key: 'technical_goal', re: /^(מטרה טכנית|המטרה הטכנית|מטרת העבודה הטכנית|technical goal)\s*[:\-]\s*/i },
        { key: 'context', re: /^(הקשר בפרויקט|הקשר|רקע|context)\s*[:\-]\s*/i },
        { key: 'scope', re: /^(תכולה|היקף|scope)\s*[:\-]\s*/i },
        { key: 'technical', re: /^(תיאור טכני|פרטים טכניים|technical details)\s*[:\-]\s*/i },
        { key: 'notes', re: /^(דגשים|הערות|מגבלות|constraints)\s*[:\-]\s*/i }
    ],
    HO_STATUS: [
        { status: 'done', re: /(תוקן|תוקנה|תוקנו|נפתר|נפתרה|נפתרו|resolved|fixed)/i },
        { status: 'issue', re: /(תקלה|באג|שגיאה|שגיאות|נכשל|נכשלה|נכשלו|כשל|HTTP\s*\d{3}|exception|bug)/i },
        { status: 'blocker', re: /(חסם|חסום|חסומה|תלוי|תלויה|תלויים|תלות|ממתין ל|ממתינה ל|ממתינים ל|מחכים ל|דורש אישור|blocked|depends on)/i },
        { status: 'constraint', re: /(שימו לב|חשוב:|דגש|מגבלה|מגבלת|אין להריץ|אין לבצע|יש להקפיד|constraint|note:)/i },
        { status: 'open', re: /(נותר|נותרו|להשלים|יש לבצע|יש להשלים|טרם|לא בוצע|לא הושלם|צריך ל|todo|pending)/i },
        { status: 'progress', re: /(בתהליך|בעבודה|מתבצע|מתבצעת|בביצוע|התחלנו|התחלתי|in progress)/i },
        { status: 'done', re: /(בוצע|בוצעה|בוצעו|הושלם|הושלמה|הושלמו|הסתיים|הסתיימה|הסתיימו|נפרס|נפרסה|עבר בדיקות|עברו בדיקות|done|completed)/i }
    ],

    _people: function () {
        if (this._ppl) return this._ppl;
        var a = [], g = new GlideRecord(this.P + 'employee_profile');
        g.query();
        while (g.next()) {
            var full = String(g.employee.getDisplayValue() || '').trim();
            if (!full) continue;
            a.push({ sys_id: g.getValue('employee'), name: full, first: full.split(/\s+/)[0], user_name: String(g.employee.user_name || '') });
        }
        a.sort(function (x, y) { return y.name.length - x.name.length; }); // full names before first names
        this._ppl = a;
        return a;
    },

    _personByUserName: function (userName) {
        var ppl = this._people();
        for (var i = 0; i < ppl.length; i++) if (ppl[i].user_name == userName) return ppl[i];
        var u = new GlideRecord('sys_user');
        return u.get('user_name', userName) ? { sys_id: u.getUniqueValue(), name: u.getDisplayValue() || userName, user_name: userName } : { sys_id: '', name: userName || '', user_name: userName || '' };
    },

    /* explicit owner only */
    _ownerOf: function (line) {
        var ppl = this._people(), l = ' ' + line + ' ';
        for (var i = 0; i < ppl.length; i++) {
            var names = [ppl[i].name, ppl[i].first];
            for (var k = 0; k < names.length; k++) {
                var n = names[k];
                if (!n) continue;
                if (l.indexOf('באחריות ' + n) > -1 || l.indexOf('באחריות של ' + n) > -1 || l.indexOf('באחריותו של ' + n) > -1 || l.indexOf('באחריותה של ' + n) > -1 ||
                    l.indexOf('אחראי: ' + n) > -1 || l.indexOf('אחראית: ' + n) > -1 || l.indexOf('אחריות: ' + n) > -1 || l.indexOf('owner: ' + n) > -1 ||
                    l.indexOf(' ' + n + ' אחראי') > -1 || l.indexOf(' ' + n + ' אחראית') > -1)
                    return { sys_id: ppl[i].sys_id, name: ppl[i].name };
            }
        }
        return null;
    },

    HO_VERSION: 3, // analysis rules version; C-13 recomputes a saved handover written with older rules

    _statusOf: function (line) {
        // "טרם נפתרה" / "לא תוקן" is NOT resolved
        var unresolved = /(טרם|לא|עדיין לא)\s+(נפתר|תוקן|תוקנה|תוקנו)/.test(line);
        for (var i = 0; i < this.HO_STATUS.length; i++) {
            if (i === 0 && unresolved) continue;
            if (this.HO_STATUS[i].re.test(line)) return this.HO_STATUS[i].status;
        }
        return 'info';
    },

    _notesOf: function (taskId) {
        var out = [], j = new GlideRecord('sys_journal_field');
        j.addQuery('element_id', taskId);
        j.addQuery('element', 'IN', 'work_notes,comments');
        j.orderBy('sys_created_on');
        j.query();
        while (j.next()) {
            var who = this._personByUserName(j.getValue('sys_created_by'));
            out.push({ sys_id: j.getUniqueValue(), kind: j.getValue('element') == 'comments' ? 'תגובה' : 'הערת עבודה', text: j.getValue('value') || '', at: j.getValue('sys_created_on'), author: { sys_id: who.sys_id, name: who.name } });
        }
        return out;
    },

    /* absentUser: the employee whose work was handed over ('' when unknown) */
    analyzeHandover: function (taskId, absentUser) {
        var t = new GlideRecord(this.P + 'project_task');
        if (!t.get(taskId)) return null;
        var i, k, ov = { number: t.getValue('number'), short_description: t.getValue('short_description') || '', group: t.assignment_group.getDisplayValue() || '', start: t.getValue('planned_start') || '', end: t.getValue('planned_end') || '', state_label: t.state.getDisplayValue() || '', business_goal: '', technical_goal: '', context: '', scope: '', technical: '', notes: '', description_rest: '' };
        var rest = [], desc = String(t.getValue('description') || '').split(/\r?\n/);
        for (i = 0; i < desc.length; i++) {
            var dl = desc[i].trim(), hit = false;
            if (!dl) continue;
            for (k = 0; k < this.HO_LABELS.length && !hit; k++) if (this.HO_LABELS[k].re.test(dl)) { ov[this.HO_LABELS[k].key] += (ov[this.HO_LABELS[k].key] ? ' ' : '') + dl.replace(this.HO_LABELS[k].re, ''); hit = true; }
            if (!hit) rest.push(dl);
        }
        ov.description_rest = rest.join('\n');
        var notes = this._notesOf(taskId), actions = [], ordered = false;
        for (i = 0; i < notes.length; i++) {
            var lines = String(notes[i].text).split(/\r?\n|•/);
            for (k = 0; k < lines.length; k++) {
                var raw = lines[k].trim();
                if (/^(שלב\s*\d+|\d+[.)])\s*/.test(raw)) ordered = true;
                var line = raw.replace(/^[-*–·\d.)\s]+/, '').trim();
                if (line.length < 3) continue;
                actions.push({ text: line, status: this._statusOf(line), owner: this._ownerOf(line), author: notes[i].author, at: notes[i].at, kind: notes[i].kind, source: { table: 'sys_journal_field', sys_id: notes[i].sys_id } });
            }
        }
        var isOpen = function (a) { return a.status == 'open' || a.status == 'progress' || a.status == 'issue' || a.status == 'blocker'; };
        var absentResp = [], othersOpen = [], unowned = [], risks = [], done = [], progress = [], open = [];
        for (i = 0; i < actions.length; i++) {
            var a = actions[i];
            if (a.status == 'done') done.push(a);
            if (a.status == 'progress') progress.push(a);
            if (a.status == 'open') open.push(a);
            if (a.status == 'issue' || a.status == 'blocker' || a.status == 'constraint') risks.push(a);
            if (a.owner && absentUser && a.owner.sys_id == absentUser) absentResp.push(a);
            else if (isOpen(a) && a.owner) othersOpen.push(a);
            else if (isOpen(a) && !a.owner) unowned.push(a);
        }
        var latest = notes.length ? notes[notes.length - 1] : null;
        var absentName = absentUser && this.C.profile(absentUser) ? this.C.profile(absentUser).name : '';
        return {
            v: this.HO_VERSION, generated_at: new GlideDateTime().getValue(), task_sys_id: taskId,
            absent_user: absentUser ? { sys_id: absentUser, name: String(absentName).trim() } : null,
            overview: ov,
            status: { state_label: ov.state_label, latest: latest ? { text: latest.text, author: latest.author, at: latest.at, kind: latest.kind } : null, counts: { done: done.length, progress: progress.length, open: open.length, risks: risks.length, notes: notes.length } },
            actions: actions, absent_responsibility: absentResp, others_open: othersOpen, unowned_open: unowned, risks: risks,
            order: { documented: ordered, note: ordered ? 'סדר הפעולות מוצג כפי שתועד (שלבים / מספור בהערות).' : 'לא תועד סדר עבודה מחייב; הפעולות מוצגות לפי סדר התיעוד.' },
            responsibility_note: !absentUser ? 'לא נמצאה רשומת העברה, ולכן לא ניתן לקבוע את אחריות העובד הנעדר.'
                : absentResp.length ? 'האחריות של ' + String(absentName).trim() + ' נקבעה לפי ציון מפורש בתיעוד.'
                : 'התיעוד אינו מציין במפורש אילו פעולות היו באחריות ' + String(absentName).trim() + '. הפעולות הפתוחות מוצגות ללא שיוך.',
            sources: { task: ['short_description', 'description', 'assignment_group', 'planned_start', 'planned_end', 'state'], notes: notes.length, authors: (function () { var m = {}, r = []; for (var q = 0; q < notes.length; q++) if (!m[notes[q].author.name]) { m[notes[q].author.name] = true; r.push(notes[q].author.name); } return r; })() }
        };
    },

    /* ================= simulated Agent 3 — Approved Execution & Handover ================= */
    simHandover: function (itemId) {
        var s = this._parse(this.getHandoverSources(itemId));
        if (!s.ok) return s;
        var an = this.analyzeTask(s.data.task), ev = an.evidence.slice(0), i;
        var absent = s.data.transfers[0].absent_user, ho = this.analyzeHandover(s.data.task.sys_id, absent);
        // HF-09: "נותר לבצע" no longer lists every note with "נותר" nor the other replacements' rows — only open work that the
        // documentation assigns to the absent employee, or that has no documented owner (other people's work is kept apart).
        var todo = [];
        for (i = 0; i < ho.absent_responsibility.length; i++) if (ho.absent_responsibility[i].status != 'done') todo.push(ho.absent_responsibility[i].text);
        for (i = 0; i < ho.unowned_open.length; i++) todo.push(ho.unowned_open[i].text);
        var done = [];
        for (i = 0; i < ho.actions.length; i++) if (ho.actions[i].status == 'done') { done.push(ho.actions[i].text); ev.push({ source_table: 'sys_journal_field', source_sys_id: ho.actions[i].source.sys_id, field: 'value' }); }
        for (i = 0; i < s.data.transfers.length; i++) ev.push({ source_table: this.P + 'action_log', source_sys_id: s.data.transfers[i].row_sys_id, field: 'after_snapshot' });
        var out = { item_id: itemId, task_sys_id: s.data.task.sys_id, purpose: an.llm_summary, done: done, todo: todo, evidence: ev, required_skills: an.required_skills, handover: ho };
        return this._parse(this.saveHandover(itemId, out));
    },

    simAgent3: function (id) {
        var decisions = this._parse(this.getDecisions(id));
        if (!decisions.ok) return decisions;
        var ex = this._parse(this.execute(id)), handovers = [];
        var executed = this._id(id) ? (ex.data ? ex.data.executed : []) : (ex.data && ex.data.status == 'success' ? [id] : []);
        for (var i = 0; i < executed.length; i++) handovers.push(this.simHandover(executed[i]));
        return { ok: true, data: { execution: ex.data, handovers: handovers.length }, errors: [] };
    },

    type: 'ContinuityAgentTools'
};
