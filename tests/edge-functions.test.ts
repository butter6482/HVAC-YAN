import { describe, expect, it } from 'vitest'
import { needsTokenRefresh, parseGoogleTokens } from '../supabase/functions/_shared/google-token'
import { escapeHtml, previousMonthPR, puertoRicoDate, reportStats } from '../supabase/functions/_shared/report'

describe('Google token validation', () => {
  const now = Date.parse('2026-12-01T11:00:00Z')

  it('refreshes expired, missing, invalid and near-expiry credentials', () => {
    for (const expires_at of [null, 'invalid', '2026-12-01T10:00:00Z', '2026-12-01T11:05:00Z']) {
      expect(needsTokenRefresh({ access_token: 'local-token', expires_at }, now)).toBe(true)
    }
    expect(needsTokenRefresh({ access_token: null, expires_at: '2026-12-01T12:00:00Z' }, now)).toBe(true)
    expect(needsTokenRefresh({ access_token: 'local-token', expires_at: '2026-12-01T12:00:00Z' }, now)).toBe(false)
  })

  it('normalizes successful tokens without discarding a stored refresh token', () => {
    expect(parseGoogleTokens({ access_token: 'new-local-token', expires_in: 3600 }, now)).toEqual({
      access_token: 'new-local-token', expires_at: '2026-12-01T12:00:00.000Z',
    })
    expect(parseGoogleTokens({ access_token: 'new-local-token', expires_in: 3600, refresh_token: 'rotated-local-token', scope: 'calendar' }, now)).toEqual({
      access_token: 'new-local-token', expires_at: '2026-12-01T12:00:00.000Z', refresh_token: 'rotated-local-token', scope: 'calendar',
    })
  })

  it('rejects malformed or error payloads without exposing their contents', () => {
    for (const body of [null, {}, { error: 'invalid_grant', error_description: 'sensitive-upstream-text' },
      { access_token: '', expires_in: 3600 }, { access_token: 'local-token' },
      { access_token: 'local-token', expires_in: -1 }, { access_token: 'local-token', expires_in: '3600' },
      { access_token: 'local-token', expires_in: Infinity }, { access_token: 'local-token', expires_in: 1e100 }]) {
      expect(() => parseGoogleTokens(body, now)).toThrow()
      try { parseGoogleTokens(body, now) } catch (e) {
        expect(String(e)).not.toContain('sensitive-upstream-text')
      }
    }
  })
})

describe('Puerto Rico job dates', () => {
  it('uses the previous local day before 04:00 UTC', () => {
    expect(puertoRicoDate(new Date('2026-12-01T03:59:59Z'))).toBe('2026-11-30')
    expect(puertoRicoDate(new Date('2026-12-01T04:00:00Z'))).toBe('2026-12-01')
  })

  it.each([
    ['2026-12-01T11:00:00Z', { year: 2026, month: 11, from: '2026-11-01', to: '2026-11-30' }],
    ['2027-01-01T11:00:00Z', { year: 2026, month: 12, from: '2026-12-01', to: '2026-12-31' }],
    ['2024-03-01T11:00:00Z', { year: 2024, month: 2, from: '2024-02-01', to: '2024-02-29' }],
    ['2026-03-01T03:00:00Z', { year: 2026, month: 1, from: '2026-01-01', to: '2026-01-31' }],
  ])('reports the previous PR month at %s', (date, expected) => {
    expect(previousMonthPR(new Date(date))).toEqual(expected)
  })
})

describe('monthly report content', () => {
  it('counts each status and includes only completed prices in revenue', () => {
    expect(reportStats([
      { status: 'pending', price: 500 }, { status: 'scheduled', price: 400 },
      { status: 'cancelled', price: 300 }, { status: 'completed', price: '19.95' },
      { status: 'completed', price: 10.1 }, { status: 'completed', price: null },
    ])).toEqual({ total: 6, pending: 1, scheduled: 1, cancelled: 1, completed: 3, totalRevenue: 30.05 })
    expect(reportStats([])).toEqual({ total: 0, pending: 0, scheduled: 0, cancelled: 0, completed: 0, totalRevenue: 0 })
  })

  it('escapes user-controlled business names for email HTML', () => {
    expect(escapeHtml('<img src="x" onerror=\'alert(1)\'> & HVAC')).toBe('&lt;img src=&quot;x&quot; onerror=&#39;alert(1)&#39;&gt; &amp; HVAC')
  })
})
