import { describe, expect, it } from 'vitest'
import { getSupabaseConfig } from '@/lib/config'

describe('getSupabaseConfig', () => {
  it('detects when both Supabase values are present', () => {
    expect(getSupabaseConfig('https://example.supabase.co', 'anon-key').configured).toBe(true)
  })

  it('detects missing Supabase values without throwing', () => {
    expect(getSupabaseConfig('', '').configured).toBe(false)
  })
})
