export { validPrice } from '../../supabase/functions/_shared/price'

export function optionalAddress(value: string | null | undefined): string | null {
  return value?.trim() || null
}

export function completedRevenue(records: { status: string; price: number | null }[]): number {
  return records.filter(r => r.status === 'completed').reduce((cents, r) => cents + Math.round((r.price ?? 0) * 100), 0) / 100
}
