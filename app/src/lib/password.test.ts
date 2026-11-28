import { describe, expect, it } from 'vitest'
import { checkPassword, explainPasswordError } from './password'

describe('checkPassword', () => {
  it('needs at least eight characters', () => {
    expect(checkPassword('short')).toMatch(/at least 8/)
    expect(checkPassword('longenough')).toBeNull()
  })

  it('counts bytes, since only the first 72 count toward the stored password', () => {
    expect(checkPassword('a'.repeat(72))).toBeNull()
    expect(checkPassword('a'.repeat(73))).toMatch(/72 characters or fewer/)
    expect(checkPassword('é'.repeat(37))).toMatch(/72 characters or fewer/) // 74 bytes
  })
})

describe('explainPasswordError', () => {
  it('explains a wrong password without saying which half was wrong', () => {
    expect(explainPasswordError('Invalid login credentials', 'sign-in')).toMatch(/email and password don’t match/)
  })

  it('points an existing email to sign in', () => {
    expect(explainPasswordError('User already registered', 'create')).toMatch(/Sign in instead/)
  })

  it('explains rate limits and unconfirmed emails', () => {
    expect(explainPasswordError('email rate limit exceeded', 'create')).toMatch(/Wait a minute/)
    expect(explainPasswordError('Email not confirmed', 'sign-in')).toMatch(/Confirm your email/)
  })

  it('passes Supabase password rules through with a full stop, and unknown errors through for reporting', () => {
    expect(explainPasswordError('Password should be at least 6 characters', 'create')).toBe('Password should be at least 6 characters.')
    expect(explainPasswordError('boom', 'sign-in')).toBe('Couldn’t sign in: boom')
  })
})
