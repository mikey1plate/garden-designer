import { useEffect, useState } from 'react'
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'

/** Returns the Supabase URL and anon key, or null when either is missing or malformed. */
export function readSupabaseConfig(env: Record<string, string | undefined>) {
  const url = env.VITE_SUPABASE_URL?.trim()
  const anonKey = env.VITE_SUPABASE_ANON_KEY?.trim()
  if (!url || !anonKey) return null
  try {
    if (new URL(url).protocol !== 'https:' && !url.startsWith('http://localhost')) return null
  } catch {
    return null
  }
  return { url, anonKey }
}

const config = readSupabaseConfig(import.meta.env)

// null when no backend is configured, so the app still runs locally without accounts.
export const supabase: SupabaseClient | null = config ? createClient(config.url, config.anonKey) : null

/** The signed-in session, or null when signed out or no backend is configured. */
export function useSession() {
  const [session, setSession] = useState<Session | null>(null)
  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  return session
}
