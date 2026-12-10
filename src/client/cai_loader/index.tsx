// UI Builder component asset (linked to the lib component through sys_ux_lib_component_m2m_asset).
// The platform concatenates component assets into a per-page bundle and wraps each one in a plain function,
// so this file has no static import/export: it only starts a dynamic import of the real application module.
// Assets are cached for a long time, so the URL carries a stamp of the client sources (rewritten by now.prebuild.mjs).
const CAI_BUILD = '74d1d88d9689'
const CAI_APP_MODULE = '/uxasset/externals/x_2326042_contin/cai_app/index.jsdbx?v=' + CAI_BUILD

;(window as any).__caiLoad =
    (window as any).__caiLoad ||
    import(/* @vite-ignore */ CAI_APP_MODULE).catch((error: any) => {
        ;(window as any).__caiLoadError = String((error && error.message) || error)
        console.error('Continuity AI: failed to load the application module', error)
    })
