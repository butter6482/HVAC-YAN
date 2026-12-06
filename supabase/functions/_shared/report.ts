// Puerto Rico is UTC-4 year-round, without daylight saving time.
export function puertoRicoDate(now = new Date()): string {
  return new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

export function previousMonthPR(now = new Date()) {
  const local = new Date(`${puertoRicoDate(now)}T00:00:00Z`)
  const start = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - 1, 1))
  const end = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 0))
  return {
    year: start.getUTCFullYear(), month: start.getUTCMonth() + 1,
    from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10),
  }
}

export function reportStats(records: { status: string; price: number | string | null }[]) {
  const stats = { total: records.length, pending: 0, scheduled: 0, completed: 0, cancelled: 0, totalRevenue: 0 }
  let cents = 0
  for (const record of records) {
    if (record.status === 'pending' || record.status === 'scheduled' || record.status === 'completed' || record.status === 'cancelled') {
      stats[record.status]++
    }
    if (record.status === 'completed') cents += Math.round(Number(record.price ?? 0) * 100)
  }
  stats.totalRevenue = cents / 100
  return stats
}

export function escapeHtml(value: string): string {
  const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
  return value.replace(/[&<>"']/g, char => entities[char])
}
