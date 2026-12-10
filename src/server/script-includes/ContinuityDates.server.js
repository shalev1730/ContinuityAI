/* Phase 10 §4.1 — date helpers. All dates are 'YYYY-MM-DD' strings; arithmetic in UTC days. */
var ContinuityDates = Class.create();
ContinuityDates.prototype = {
    DAYS: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'],

    initialize: function () {},

    /* "Today" = real system date (no date property) */
    today: function () {
        return new GlideDate().getValue();
    },

    _ms: function (d) {
        var p = String(d).split('-');
        return Date.UTC(+p[0], +p[1] - 1, +p[2]);
    },

    _iso: function (t) {
        var d = new Date(t);
        function z(n) { return (n < 10 ? '0' : '') + n; }
        return d.getUTCFullYear() + '-' + z(d.getUTCMonth() + 1) + '-' + z(d.getUTCDate());
    },

    isDate: function (s) {
        return /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && this._iso(this._ms(s)) === String(s);
    },

    addDays: function (d, n) {
        return this._iso(this._ms(d) + n * 86400000);
    },

    diffDays: function (a, b) {
        return Math.round((this._ms(b) - this._ms(a)) / 86400000);
    },

    /* 0 = Sunday … 6 = Saturday */
    dow: function (d) {
        return new Date(this._ms(d)).getUTCDay();
    },

    /* Spec convention: 1 = Monday … 7 = Sunday */
    weekday: function (d) {
        var w = this.dow(d);
        return w === 0 ? 7 : w;
    },

    weekStart: function (d) {
        return this.addDays(d, -this.dow(d));
    },

    dayField: function (d) {
        return this.DAYS[this.dow(d)];
    },

    workdayField: function (d) {
        return 'work_' + this.dayField(d);
    },

    range: function (from, to) {
        var r = [];
        if (!from || !to || from > to) return r;
        for (var d = from; d <= to; d = this.addDays(d, 1)) r.push(d);
        return r;
    },

    isSunday: function (d) {
        return this.dow(d) === 0;
    },

    /* dd/mm/yyyy for Hebrew messages */
    dmy: function (d) {
        var p = String(d).split('-');
        return p[2] + '/' + p[1] + '/' + p[0];
    },

    type: 'ContinuityDates'
};
