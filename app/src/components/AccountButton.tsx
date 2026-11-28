import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

export function AccountButton() {
  const [session, setSession] = useState<Session | null>(null)
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<string | null>(null)

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!supabase) return <span className="account-note">Not connected: plans stay on this device</span>

  if (session) {
    return (
      <div className="account">
        <span className="account-note">{session.user.email}</span>
        <button type="button" onClick={() => supabase!.auth.signOut()}>Sign out</button>
      </div>
    )
  }

  async function sendLink(e: FormEvent) {
    e.preventDefault()
    setStatus('Sending…')
    const { error } = await supabase!.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin } })
    setStatus(error ? `Couldn't send the link: ${error.message}` : 'Check your email for a sign-in link.')
  }

  return (
    <form className="account" onSubmit={sendLink}>
      <label htmlFor="account-email" className="visually-hidden">Email</label>
      <input id="account-email" type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <button type="submit">Sign in</button>
      {status && <span className="account-note" role="status">{status}</span>}
    </form>
  )
}
