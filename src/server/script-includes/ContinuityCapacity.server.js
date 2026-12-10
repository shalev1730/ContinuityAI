/* Phase 10 §4.2 — per-day capacity. System context (GlideRecord); access checks live in the REST layer.
 * capacity(user, day) = 0 on a non-workday or when available = false, else max(0, min(max_daily_hours, 8) − freeze − absence)
 * free(user, day)     = max(0, capacity − work)
 * Results are cached per instance; call reset() after writing Time Cards. */
var ContinuityCapacity = Class.create();
ContinuityCapacity.prototype = {
    P: 'x_2326042_contin_',

    initialize: function () {
        this.D = new ContinuityDates();
        this._prof = {};
        this._cards = {};
    },

    reset: function () {
        this._cards = {};
        this._prof = {};
    },

    profile: function (userId) {
        if (!userId) return null;
        if (this._prof[userId] !== undefined) return this._prof[userId];
        var g = new GlideRecord(this.P + 'employee_profile');
        g.addQuery('employee', userId);
        g.setLimit(1);
        g.query();
        var p = null;
        if (g.next()) {
            p = {
                sys_id: g.getUniqueValue(),
                user: userId,
                name: String(g.employee.getDisplayValue() || '').trim(),
                available: g.getValue('available') == '1',
                max: Math.min(8, parseFloat(g.getValue('max_daily_hours') || '0')),
                team: g.getValue('team') || '',
                teamName: g.team.getDisplayValue(),
                department: g.getValue('department') || '',
                skills: g.getValue('skills') || '',
                work: {}
            };
            for (var i = 0; i < 7; i++) p.work[this.D.DAYS[i]] = g.getValue('work_' + this.D.DAYS[i]) == '1';
        }
        this._prof[userId] = p;
        return p;
    },

    isWorkday: function (userId, d) {
        var p = this.profile(userId);
        return !!p && !!p.work[this.D.dayField(d)];
    },

    /* All Time Cards of a user for one week (cached) */
    weekCards: function (userId, weekStart) {
        var k = userId + '|' + weekStart;
        if (this._cards[k]) return this._cards[k];
        var c = [];
        var g = new GlideRecord(this.P + 'time_card');
        g.addQuery('user', userId);
        g.addQuery('week_start', weekStart);
        g.query();
        while (g.next()) {
            var o = { sys_id: g.getUniqueValue(), type: g.getValue('report_type'), task: g.getValue('task') || '', ewt: g.getValue('employee_work_time') || '', h: {} };
            for (var i = 0; i < 7; i++) o.h[this.D.DAYS[i]] = parseFloat(g.getValue(this.D.DAYS[i]) || '0');
            c.push(o);
        }
        this._cards[k] = c;
        return c;
    },

    dayHours: function (userId, d) {
        var r = { work: 0, freeze: 0, absence: 0 };
        var c = this.weekCards(userId, this.D.weekStart(d)), f = this.D.dayField(d);
        for (var i = 0; i < c.length; i++) if (r[c[i].type] !== undefined) r[c[i].type] += c[i].h[f];
        return r;
    },

    /* work hours of a user on one task (via that task's Time Cards) on one day */
    taskDayWork: function (userId, taskId, d) {
        var c = this.weekCards(userId, this.D.weekStart(d)), f = this.D.dayField(d), s = 0;
        for (var i = 0; i < c.length; i++) if (c[i].type == 'work' && c[i].task == taskId) s += c[i].h[f];
        return s;
    },

    capacity: function (userId, d) {
        var p = this.profile(userId);
        if (!p || !p.available || !p.work[this.D.dayField(d)]) return 0;
        var h = this.dayHours(userId, d);
        return Math.max(0, p.max - h.freeze - h.absence);
    },

    free: function (userId, d) {
        return Math.max(0, this.capacity(userId, d) - this.dayHours(userId, d).work);
    },

    /* D-2: active group members that have an Employee Profile */
    members: function (groupId) {
        var r = [];
        if (!groupId) return r;
        var m = new GlideRecord('sys_user_grmember');
        m.addQuery('group', groupId);
        m.addQuery('user.active', true);
        m.query();
        while (m.next()) {
            var u = m.getValue('user');
            if (this.profile(u) && r.indexOf(u) < 0) r.push(u);
        }
        return r;
    },

    teamDay: function (groupId, d, members) {
        members = members || this.members(groupId);
        var a = 0, w = 0, abs = false;
        for (var i = 0; i < members.length; i++) {
            a += this.capacity(members[i], d);
            var h = this.dayHours(members[i], d);
            w += h.work;
            if (h.freeze > 0 || h.absence > 0) abs = true;
        }
        return { date: d, work: w, available: a, pct: a > 0 ? Math.round(w / a * 100) : 0, hasAbsence: abs };
    },

    /* Every day of the month on which at least one member works that weekday */
    teamMonth: function (groupId, ym) {
        var mem = this.members(groupId);
        var p = String(ym).split('-');
        var first = ym + '-01';
        var last = this.D._iso(Date.UTC(+p[0], +p[1], 0));
        var dates = this.D.range(first, last), days = [], tw = 0, ta = 0;
        for (var i = 0; i < dates.length; i++) {
            var d = dates[i], any = false;
            for (var j = 0; j < mem.length; j++) if (this.isWorkday(mem[j], d)) { any = true; break; }
            if (!any) continue;
            var td = this.teamDay(groupId, d, mem);
            days.push(td);
            tw += td.work;
            ta += td.available;
        }
        return { totals: { work: tw, available: ta, pct: ta > 0 ? Math.round(tw / ta * 100) : 0 }, days: days };
    },

    type: 'ContinuityCapacity'
};
