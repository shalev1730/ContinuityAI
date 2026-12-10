// Shell B mount layer (UI Page). Same React app and same CSS as the Workspace element (Shell A).
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './app'
import { CSS } from './styles'

const style = document.createElement('style')
style.textContent = CSS
document.head.appendChild(style)

const rootElement = document.getElementById('root')
if (rootElement) {
    ReactDOM.createRoot(rootElement).render(
        <React.StrictMode>
            <App />
        </React.StrictMode>
    )
}
