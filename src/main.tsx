import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

// Saved accessibility preferences apply before first paint where possible.
const scale = localStorage.getItem('fs-text-scale')
if (scale) document.documentElement.style.fontSize = `${Number(scale)}%`
document.documentElement.dataset.reducedMotion = localStorage.getItem('fs-reduced-motion') ?? 'off'

createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>)

// Installable PWA + offline app shell (production only; API/auth never cached).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* offline is progressive enhancement */ })
  })
}
