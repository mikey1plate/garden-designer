// Password sign-in rules and plain-language errors.

export const MIN_PASSWORD = 8
export const MAX_PASSWORD = 72 // Supabase hashes with bcrypt, which ignores everything after 72 bytes

/** An error message the gardener can act on, or null when the password is acceptable. */
export function checkPassword(password: string): string | null {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`
  if (new TextEncoder().encode(password).length > MAX_PASSWORD) return `Use ${MAX_PASSWORD} characters or fewer.`
  return null
}

export function explainPasswordError(message: string, mode: 'sign-in' | 'create'): string {
  const m = message.toLowerCase()
  if (m.includes('rate limit') || m.includes('security purposes') || m.includes('too many')) {
    return 'Too many attempts. Wait a minute, then try again.'
  }
  if (m.includes('invalid login credentials')) return 'That email and password don’t match. Check them, or create an account.'
  if (m.includes('already registered') || m.includes('already exists')) return 'An account with that email already exists. Sign in instead.'
  if (m.includes('not confirmed')) return 'Confirm your email first: open the message we sent you, then sign in.'
  if (m.includes('password')) return message.endsWith('.') ? message : `${message}.`
  if (m.includes('email') && mode === 'create') return 'That email address doesn’t look right. Check it and try again.'
  return `Couldn’t ${mode === 'create' ? 'create the account' : 'sign in'}: ${message}`
}
