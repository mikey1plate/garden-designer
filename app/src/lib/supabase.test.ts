import { describe, expect, it } from 'vitest'
import { readSupabaseConfig } from './supabase'

describe('readSupabaseConfig', () => {
  it('returns null when values are missing', () => {
    expect(readSupabaseConfig({})).toBeNull()
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: 'https://x.supabase.co' })).toBeNull()
  })

  it('rejects malformed or insecure URLs', () => {
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: 'not a url', VITE_SUPABASE_ANON_KEY: 'k' })).toBeNull()
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: 'http://x.supabase.co', VITE_SUPABASE_ANON_KEY: 'k' })).toBeNull()
  })

  it('accepts https and local development URLs', () => {
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: ' https://x.supabase.co ', VITE_SUPABASE_ANON_KEY: 'k' }))
      .toEqual({ url: 'https://x.supabase.co', anonKey: 'k' })
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: 'http://localhost:54321', VITE_SUPABASE_ANON_KEY: 'k' })).not.toBeNull()
  })
})
