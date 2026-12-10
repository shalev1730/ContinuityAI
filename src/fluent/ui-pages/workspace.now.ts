/**
 * Phase 05 Shell B (spike result: the Workspace API documents no way to place a custom element → FAIL → UiPage).
 * React UI Page secured to the app role, plus an application navigator entry.
 */
import { UiPage, Acl, ApplicationMenu, Record } from '@servicenow/sdk/core'
import page from '../../client/index.html'
import { continuityUser } from '../security/security.now'

export const continuityWorkspacePage = UiPage({
    $id: Now.ID['ui_page_workspace'],
    endpoint: 'x_2326042_contin_workspace.do',
    description: 'Continuity AI Workspace (React, RTL Hebrew)',
    category: 'general',
    html: page,
    direct: true,
})

// Only app users may open the page
Acl({
    $id: Now.ID['acl_ui_page_workspace'],
    type: 'ui_page',
    operation: 'read',
    name: 'x_2326042_contin_workspace',
    roles: [continuityUser],
    adminOverrides: true,
    active: true,
})

export const continuityMenu = ApplicationMenu({
    $id: Now.ID['app_menu'],
    title: 'Continuity AI',
    hint: 'ניהול רציפות תפקודית בהיעדרות עובדים',
    roles: [continuityUser],
    active: true,
})

Record({
    $id: Now.ID['app_module_workspace'],
    table: 'sys_app_module',
    data: {
        // Shell B is kept as a backup entry point only; the Workspace (Shell A) is the main UI
        title: 'Continuity AI – Shell B (גיבוי)',
        application: continuityMenu,
        link_type: 'DIRECT',
        query: 'x_2326042_contin_workspace.do',
        window_name: '_blank',
        roles: [continuityUser],
        active: true,
        order: 200,
    },
})

// Main entry point: the native Workspace (Shell A) — also listed under the "Workspaces" menu
Record({
    $id: Now.ID['app_module_workspace_shell_a'],
    table: 'sys_app_module',
    data: {
        title: 'Continuity AI Workspace',
        application: continuityMenu,
        link_type: 'URL' as any, // platform choice "URL (from Arguments)", missing from the SDK type list
        arguments: '/x/2326042/continuity-ai/app',
        roles: [continuityUser],
        active: true,
        order: 100,
    } as any,
})
