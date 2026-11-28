// Sign-in codes: people paste or type them with spaces, dashes or stray letters from an email.

export const CODE_LENGTH = 6 // matches Supabase's default; accept up to 10 in case the project's setting was raised
export const RESEND_SECONDS = 60 // Supabase allows one email per address per minute

/** Digits only, so "123 456", "123-456" and " 123456\n" all work. */
export const cleanCode = (input: string) => input.replace(/\D/g, '').slice(0, 10)

export const isCompleteCode = (code: string) => code.length >= CODE_LENGTH && code.length <= 10

/** Turns Supabase's wording into something a gardener can act on. */
export function explainAuthError(message: string, step: 'send' | 'verify'): string {
  const m = message.toLowerCase()
  if (m.includes('rate limit') || m.includes('security purposes') || m.includes('only request this')) {
    return 'Too many emails were requested. Wait a minute, then try again.'
  }
  if (step === 'verify') {
    if (m.includes('expired') || m.includes('invalid') || m.includes('token')) return 'That code didn’t work. Check it, or send a new one.'
    return `Couldn’t sign in: ${message}`
  }
  if (m.includes('email')) return 'That email address doesn’t look right. Check it and try again.'
  return `Couldn’t send the code: ${message}`
}
