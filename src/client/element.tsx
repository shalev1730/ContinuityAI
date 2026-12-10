// Shell A mount layer (Phase 05 §2 / §3): native custom element for the Continuity AI Workspace.
// The React app is identical to Shell B; only this file differs. The UI lives in the element's shadow root,
// so it does not style or script the surrounding Workspace; --now-* theme variables inherit into it.
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './app'
import { CSS } from './styles'

export const TAG = 'x-2326042-contin-app'

class ContinuityAppElement extends HTMLElement {
    private _root: ReactDOM.Root | null = null

    connectedCallback() {
        if (this._root) return
        const shadow = this.shadowRoot || this.attachShadow({ mode: 'open' })
        if (!shadow.querySelector('style[data-cai]')) {
            const style = document.createElement('style')
            style.setAttribute('data-cai', '')
            style.textContent = CSS
            shadow.appendChild(style)
        }
        let mount = shadow.querySelector('[data-cai-mount]') as HTMLElement | null
        if (!mount) {
            mount = document.createElement('div')
            mount.setAttribute('data-cai-mount', '')
            shadow.appendChild(mount)
        }
        this._root = ReactDOM.createRoot(mount)
        this._root.render(<App />)
    }

    disconnectedCallback() {
        if (this._root) {
            this._root.unmount()
            this._root = null
        }
    }
}

if (!customElements.get(TAG)) customElements.define(TAG, ContinuityAppElement)
