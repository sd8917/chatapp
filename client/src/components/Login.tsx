import { useState, type FormEvent } from 'react'
import { api } from '../api'
import type { AuthResult, OtpRequestResult } from '../types'
import { loggedIn } from '../store/authSlice'
import { authScreenChanged } from '../store/uiSlice'
import { useAppDispatch } from '../store/withTypes'

export default function Login() {
  const dispatch = useAppDispatch()
  const [step, setStep] = useState<'identifier' | 'code'>('identifier')
  const [identifier, setIdentifier] = useState('')
  const [normalized, setNormalized] = useState('')
  const [sentInfo, setSentInfo] = useState<OtpRequestResult | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function requestCode(e?: FormEvent) {
    e?.preventDefault()
    setError('')
    setBusy(true)
    try {
      const res = await api<OtpRequestResult>('/auth/request-otp', { method: 'POST', body: { identifier } })
      setNormalized(res.identifier)
      setSentInfo(res)
      setStep('code')
      setCode('')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function verify(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const res = await api<AuthResult>('/auth/verify-otp', { method: 'POST', body: { identifier: normalized, code } })
      dispatch(loggedIn(res))
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-top">
          <div className="brand">
            <span className="brand-mark">💬</span>
            <span>Chat</span>
          </div>
          <button type="button" className="link" onClick={() => dispatch(authScreenChanged('landing'))}>
            Back to home
          </button>
        </div>

        {step === 'identifier' ? (
          <form onSubmit={requestCode}>
            <h1>Sign in</h1>
            <p className="muted">Use your email or phone number. We'll send you a 6-digit code.</p>
            <label className="field">
              <span>Email or phone number</span>
              <input
                autoFocus
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="you@example.com or +91 98765 43210"
                autoComplete="username"
              />
            </label>
            {error && <p className="error">{error}</p>}
            <button className="btn primary block" disabled={busy || !identifier.trim()}>
              {busy ? 'Sending…' : 'Send code'}
            </button>
          </form>
        ) : (
          <form onSubmit={verify}>
            <h1>Enter code</h1>
            <p className="muted">
              {sentInfo?.channel === 'console'
                ? 'No email/SMS provider is configured, so the code was printed in the server terminal.'
                : `We sent a code to ${sentInfo?.sentTo}.`}
            </p>
            {sentInfo?.devCode && (
              <p className="dev-code">
                Dev mode code: <b>{sentInfo.devCode}</b>
              </p>
            )}
            <label className="field">
              <span>6-digit code</span>
              <input
                autoFocus
                className="otp-input"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                placeholder="••••••"
              />
            </label>
            {error && <p className="error">{error}</p>}
            <button className="btn primary block" disabled={busy || code.length !== 6}>
              {busy ? 'Verifying…' : 'Verify & continue'}
            </button>
            <div className="auth-links">
              <button type="button" className="link" onClick={() => setStep('identifier')}>
                Change {sentInfo?.type === 'phone' ? 'number' : 'email'}
              </button>
              <button type="button" className="link" onClick={() => requestCode()} disabled={busy}>
                Resend code
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
