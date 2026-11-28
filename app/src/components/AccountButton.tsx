import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { CODE_LENGTH, RESEND_SECONDS, cleanCode, explainAuthError, isCompleteCode } from '../lib/otp'

type Step = { kind: 'email' } | { kind: 'code'; email: string }

export function AccountButton({ session }: { session: Session | null }) {
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<Step>({ kind: 'email' })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null)
  const [wait, setWait] = useState(0) // seconds until another code can be requested

  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  // Once signed in, forget the half-finished sign-in so signing out starts again from the email box.
  useEffect(() => {
    if (!session) return
    setStep({ kind: 'email' })
    setCode('')
    setMessage(null)
  }, [session])

  if (!supabase) return null
  const auth = supabase.auth

  if (session) {
    return (
      <div className="account">
        <span className="account-note">{session.user.email}</span>
        <button type="button" onClick={() => auth.signOut()}>Sign out</button>
      </div>
    )
  }

  async function sendCode(to: string) {
    setBusy(true)
    setMessage(null)
    // The email carries both a 6-digit code and a link; the link returns here if it is opened in this browser.
    const { error } = await auth.signInWithOtp({ email: to, options: { emailRedirectTo: window.location.origin } })
    setBusy(false)
    if (error) return setMessage({ text: explainAuthError(error.message, 'send'), error: true })
    setStep({ kind: 'code', email: to })
    setCode('')
    setWait(RESEND_SECONDS)
    setMessage({ text: `We emailed a code to ${to}. It may take a minute; check spam too.` })
  }

  function onEmail(e: FormEvent) {
    e.preventDefault()
    void sendCode(email.trim())
  }

  async function onCode(e: FormEvent) {
    e.preventDefault()
    if (step.kind !== 'code') return
    if (!isCompleteCode(code)) return setMessage({ text: `Enter the ${CODE_LENGTH}-digit code from the email.`, error: true })
    setBusy(true)
    setMessage(null)
    const { error } = await auth.verifyOtp({ email: step.email, token: code, type: 'email' })
    setBusy(false)
    if (error) {
      setMessage({ text: explainAuthError(error.message, 'verify'), error: true })
      setCode('')
    }
    // On success the session arrives through onAuthStateChange and this form is replaced.
  }

  if (step.kind === 'code') {
    return (
      <form className="account account-code" onSubmit={onCode}>
        <label htmlFor="account-code" className="visually-hidden">{CODE_LENGTH}-digit code from your email</label>
        <input
          id="account-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          maxLength={14}
          placeholder="6-digit code"
          value={code}
          onChange={(e) => setCode(cleanCode(e.target.value))}
          aria-invalid={message?.error || undefined}
          aria-describedby="account-message"
        />
        <button type="submit" className="primary" disabled={busy}>{busy ? 'Checking…' : 'Sign in'}</button>
        <button type="button" disabled={busy || wait > 0} onClick={() => sendCode(step.email)}>
          {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
        </button>
        <button type="button" onClick={() => { setStep({ kind: 'email' }); setMessage(null) }}>Use a different email</button>
        {message && <span id="account-message" className={message.error ? 'account-note field-error-inline' : 'account-note'} role={message.error ? 'alert' : 'status'}>{message.text}</span>}
      </form>
    )
  }

  return (
    <form className="account" onSubmit={onEmail}>
      <label htmlFor="account-email" className="visually-hidden">Email</label>
      <input id="account-email" type="email" required placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <button type="submit" disabled={busy}>{busy ? 'Sending…' : 'Email me a code'}</button>
      {message && <span className={message.error ? 'account-note field-error-inline' : 'account-note'} role={message.error ? 'alert' : 'status'}>{message.text}</span>}
    </form>
  )
}
