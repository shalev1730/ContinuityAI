/* Phase 02 §3 — Access-scope answers for ACL scripts ONLY.
 * No validation, calculation, matching or write logic here.
 * Uses GlideRecord on purpose so ACL evaluation does not recurse into these same ACLs. */
var ContinuityAccess = Class.create();
ContinuityAccess.prototype = {
    PROFILE: 'x_2326042_contin_employee_profile',

    initialize: function () {
        this.me = gs.getUserID();
        this._depts = null;
        this._groups = null;
        this._myTeam = undefined;
    },

    /* Departments where the current user is cmn_department.dept_head */
    headedDepartments: function () {
        if (this._depts) return this._depts;
        this._depts = [];
        var gr = new GlideRecord('cmn_department');
        gr.addQuery('dept_head', this.me);
        gr.query();
        while (gr.next()) this._depts.push(gr.getUniqueValue());
        return this._depts;
    },

    /* Groups where the current user is sys_user_group.manager */
    managedGroups: function () {
        if (this._groups) return this._groups;
        this._groups = [];
        var gr = new GlideRecord('sys_user_group');
        gr.addQuery('manager', this.me);
        gr.query();
        while (gr.next()) this._groups.push(gr.getUniqueValue());
        return this._groups;
    },

    /* employee_profile.team of the current user ('' if none) */
    myTeam: function () {
        if (this._myTeam !== undefined) return this._myTeam;
        var p = this._profileOf(this.me);
        this._myTeam = p ? p.getValue('team') : '';
        return this._myTeam;
    },

    _profileOf: function (userId) {
        if (!userId) return null;
        var gr = new GlideRecord(this.PROFILE);
        gr.addQuery('employee', userId);
        gr.setLimit(1);
        gr.query();
        return gr.next() ? gr : null;
    },

    _in: function (arr, val) {
        return !!val && arr.indexOf(val) > -1;
    },

    /* Department head of the target's department, or team lead of the target's team */
    canManageUser: function (targetUserId) {
        if (!targetUserId) return false;
        var p = this._profileOf(targetUserId);
        if (!p) return false;
        return this._in(this.headedDepartments(), p.getValue('department')) ||
               this._in(this.managedGroups(), p.getValue('team'));
    },

    /* Self, manager of the target, or a member of the same team */
    canSeeUser: function (targetUserId) {
        if (!targetUserId) return false;
        if (targetUserId == this.me) return true;
        if (this.canManageUser(targetUserId)) return true;
        var p = this._profileOf(targetUserId);
        var team = p ? p.getValue('team') : '';
        return !!team && team == this.myTeam();
    },

    /* Team lead of the group, member of the group, or department head of
       a department that has a profile in that group */
    canSeeGroup: function (groupId) {
        if (!groupId) return false;
        if (this._in(this.managedGroups(), groupId)) return true;
        if (groupId == this.myTeam()) return true;
        var depts = this.headedDepartments();
        if (!depts.length) return false;
        var gr = new GlideRecord(this.PROFILE);
        gr.addQuery('team', groupId);
        gr.addQuery('department', 'IN', depts.join(','));
        gr.setLimit(1);
        gr.query();
        return gr.hasNext();
    },

    /* HF-08 — work management (create / update of tasks, plans, EWT, work cards). Team lead of the group, or department
     * head of a department that has a profile in that group (D-6 / D-7). Team membership alone gives read only. */
    canManageGroup: function (groupId) {
        if (!groupId) return false;
        if (this._in(this.managedGroups(), groupId)) return true;
        var depts = this.headedDepartments();
        if (!depts.length) return false;
        var gr = new GlideRecord(this.PROFILE);
        gr.addQuery('team', groupId);
        gr.addQuery('department', 'IN', depts.join(','));
        gr.setLimit(1);
        gr.query();
        return gr.hasNext();
    },

    /* HF-08 — department head or team lead (may open a new work record; the server guard checks the values on save) */
    isWorkManager: function () {
        return this.headedDepartments().length > 0 || this.managedGroups().length > 0;
    },

    type: 'ContinuityAccess'
};
