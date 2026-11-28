import { describe, expect, it } from 'vitest'
import { cleanCode, explainAuthError, isCompleteCode } from './otp'

describe('sign-in code', () => {
  it('keeps only digits, however the code was typed or pasted', () => {
    expect(cleanCode('123 456')).toBe('123456')
    expect(cleanCode('123-456\n')).toBe('123456')
    expect(cleanCode('code: 654321')).toBe('654321')
    expect(cleanCode('12345678901234')).toBe('1234567890')
  })

  it('needs at least six digits', () => {
    expect(isCompleteCode('12345')).toBe(false)
    expect(isCompleteCode('123456')).toBe(true)
    expect(isCompleteCode('')).toBe(false)
  })
})

describe('explainAuthError', () => {
  it('turns rate limits into a plain instruction', () => {
    expect(explainAuthError('For security purposes, you can only request this after 59 seconds.', 'send')).toMatch(/Wait a minute/)
    expect(explainAuthError('email rate limit exceeded', 'send')).toMatch(/Wait a minute/)
  })

  it('explains a wrong or used-up code', () => {
    expect(explainAuthError('Token has expired or is invalid', 'verify')).toMatch(/didn’t work/)
  })

  it('passes unknown errors through so they can be reported', () => {
    expect(explainAuthError('database exploded', 'send')).toBe('Couldn’t send the code: database exploded')
  })
})
