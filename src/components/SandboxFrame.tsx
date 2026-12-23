import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { SANDBOX_URL } from '../lib/customCode'

// Sandboxed iframe for Code Studio JS / custom pages / custom widgets.
// sandbox="allow-scripts" only (opaque origin, NO allow-same-origin): the
// code cannot see sign-in, storage, cookies or the app DOM.
//
// Why not srcDoc? The app CSP is script-src 'self', and a srcdoc document
// inherits the parent CSP — inline scripts and onclick handlers inside it
// are blocked, which rendered the Custom JS panel blank (live proof
// 2026-12-23). Instead we load /sandbox.html, served by the worker with
// its own CSP allowing inline script/eval, and deliver html/css/js by
// postMessage. window.FORGE (orgName/sector/role/theme/navigate/toast) is
// the only bridge back; errors are surfaced under the frame, never silent.
export function SandboxFrame({ title, html, css, js, orgName, sector, role, theme, className, style }: {
  title: string
  html: string
  css: string
  js: string
  orgName: string
  sector: string
  role: string
  theme: string
  className?: string
  style?: CSSProperties
}) {
  const ref = useRef<HTMLIFrameElement>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const payload = { type: 'fs-sandbox-render', html, css, js, orgName, sector, role, theme }
  const payloadRef = useRef(payload)
  payloadRef.current = payload

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (!ref.current || e.source !== ref.current.contentWindow) return
      const d = e.data as { type?: string; message?: string }
      if (d?.type === 'fs-sandbox-ready') {
        setReady(true)
        ref.current.contentWindow?.postMessage(payloadRef.current, '*')
      } else if (d?.type === 'fs-sandbox-rendered') {
        // Render succeeded; keep any error the code itself reported.
      } else if (d?.type === 'fs-custom-error' && d.message) {
        setError(d.message)
      }
    }
    window.addEventListener('message', onMsg)
    const timer = window.setTimeout(() => {
      setReady((r) => {
        if (!r) setError('Sandbox did not load — custom code cannot run. Check /sandbox.html is deployed, or open with ?safe-mode=1.')
        return r
      })
    }, 4000)
    return () => { window.removeEventListener('message', onMsg); window.clearTimeout(timer) }
  }, [])

  useEffect(() => {
    if (!ready) return
    setError('')
    ref.current?.contentWindow?.postMessage(payload, '*')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, html, css, js, orgName, sector, role, theme])

  return (
    <div>
      <iframe ref={ref} title={title} src={SANDBOX_URL} sandbox="allow-scripts"
        className={className} style={style} />
      {error && (
        <div role="alert" className="mt-2 rounded-xl px-3 py-2 text-sm font-semibold"
          style={{ background: '#fef2f2', color: '#991b1b' }}>
          Custom code error: {error}
        </div>
      )}
    </div>
  )
}
