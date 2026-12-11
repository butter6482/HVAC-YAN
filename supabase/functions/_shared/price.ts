export function validPrice(price: number | null | undefined): boolean {
  return price == null || (Number.isFinite(price) && price >= 0 && price <= 99999999.99 && Math.abs(Math.round(price * 100) - price * 100) < 0.00001)
}
