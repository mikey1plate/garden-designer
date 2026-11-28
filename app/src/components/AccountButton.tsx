import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { CODE_LENGTH, RESEND_SECONDS, cleanCode, explainAuthError, isCompleteCode } from '../lib/otp'
import { checkPassword, explainPasswordError } from '../lib/password'

type Message = { text: string; error?: boolean }
type Mode = 'password' | 'code'

export function AccountButton({ session }: { session: Session | null }) {
  const [mode, setMode] = useState<Mode>('password')
  // Once signed in, drop any half-finished sign-in so signing out starts again from a clean form.
  const [resetKey, setResetKey] = useState(0)
  useEffect(() => { if (session) setResetKey((k) => k + 1) }, [session])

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

  return mode === 'password'
    ? <PasswordForm key={resetKey} onSwitch={() => setMode('code')} />
    : <CodeForm key={resetKey} onSwitch={() => setMode('password')} />
}

function Note({ message, id }: { message: Message | null; id?: string }) {
  if (!message) return null
  return <span id={id} className={message.error ? 'account-note field-error-inline' : 'account-note'} role={message.error ? 'alert' : 'status'}>{message.text}</span>
}

function PasswordForm({ onSwitch }: { onSwitch: () => void }) {
  const auth = supabase!.auth
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Message | null>(null)

  async function submit(mode: 'sign-in' | 'create') {
    const problem = mode === 'create' ? checkPassword(password) : password ? null : 'Enter your password.'
    if (!email.trim()) return setMessage({ text: 'Enter your email address.', error: true })
    if (problem) return setMessage({ text: problem, error: true })
    setBusy(true)
    setMessage(null)
    const creds = { email: email.trim(), password }
    if (mode === 'sign-in') {
      const { error } = await auth.signInWithPassword(creds)
      if (error) setMessage({ text: explainPasswordError(error.message, mode), error: true })
    } else {
      const { data, error } = await auth.signUp(creds)
      if (error) setMessage({ text: explainPasswordError(error.message, mode), error: true })
      // With email confirmation on, Supabase hides whether an address exists by returning a user with no identities.
      else if (data.user && data.user.identities?.length === 0) setMessage({ text: explainPasswordError('already registered', mode), error: true })
      else if (!data.session) setMessage({ text: 'Account created. Open the email we sent you to confirm it, then sign in.' })
    }
    setBusy(false)
    // On success the session arrives through onAuthStateChange and this form is replaced.
  }

  return (
    <form className="account account-password" onSubmit={(e: FormEvent) => { e.preventDefault(); void submit('sign-in') }}>
      <label htmlFor="account-email" className="visually-hidden">Email</label>
      <input id="account-email" type="email" placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <label htmlFor="account-password" className="visually-hidden">Password</label>
      <input
        id="account-password"
        type={show ? 'text' : 'password'}
        placeholder="Password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        aria-describedby="account-message"
      />
      <button type="button" aria-pressed={show} onClick={() => setShow(!show)}>{show ? 'Hide password' : 'Show password'}</button>
      <button type="submit" className="primary" disabled={busy}>{busy ? 'Please wait…' : 'Sign in'}</button>
      <button type="button" disabled={busy} onClick={() => submit('create')}>Create account</button>
      <button type="button" className="link" onClick={onSwitch}>Email me a code instead</button>
      <Note id="account-message" message={message} />
    </form>
  )
}

type Step = { kind: 'email' } | { kind: 'code'; email: string }

function CodeForm({ onSwitch }: { onSwitch: () => void }) {
  const auth = supabase!.auth
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<Step>({ kind: 'email' })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<Message | null>(null)
  const [wait, setWait] = useState(0) // seconds until another code can be requested

  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(t)
  }, [wait])

  async function sendCode(to: string) {
    setBusy(true)
    setMessage(null)
    // The email carries a 6-digit code (and a link too if the template includes one).
    const { error } = await auth.signInWithOtp({ email: to, options: { emailRedirectTo: window.location.origin } })
    setBusy(false)
    if (error) return setMessage({ text: explainAuthError(error.message, 'send'), error: true })
    setStep({ kind: 'code', email: to })
    setCode('')
    setWait(RESEND_SECONDS)
    setMessage({ text: `We emailed a code to ${to}. It may take a minute; check spam too.` })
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
        <Note id="account-message" message={message} />
      </form>
    )
  }

  return (
    <form className="account" onSubmit={(e) => { e.preventDefault(); void sendCode(email.trim()) }}>
      <label htmlFor="account-email" className="visually-hidden">Email</label>
      <input id="account-email" type="email" required placeholder="Email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <button type="submit" disabled={busy}>{busy ? 'Sending…' : 'Email me a code'}</button>
      <button type="button" className="link" onClick={onSwitch}>Use a password instead</button>
      <Note message={message} />
    </form>
  )
}
