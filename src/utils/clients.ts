export function optionalAddress(value: string | null | undefined): string | null {
  return value?.trim() || null
}

export function completedRevenue(records: { status: string; price: number | null }[]): number {
  return records.filter(r => r.status === 'completed').reduce((cents, r) => cents + Math.round((r.price ?? 0) * 100), 0) / 100
}

export function validPrice(price: number | null | undefined): boolean {
  return price == null || (Number.isFinite(price) && price >= 0 && price <= 99999999.99 && Math.abs(Math.round(price * 100) - price * 100) < 0.00001)
}
