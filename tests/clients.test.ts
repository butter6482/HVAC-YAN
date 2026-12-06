import { describe, expect, it } from 'vitest'
import { optionalAddress, completedRevenue, validPrice } from '@/utils/clients'

describe('clientes y precios por servicio', () => {
  it('admite y limpia direcciones opcionales', () => {
    expect(optionalAddress(null)).toBeNull()
    expect(optionalAddress('  ')).toBeNull()
    expect(optionalAddress(' San Juan ')).toBe('San Juan')
  })
  it('suma solo completados en centavos', () => {
    expect(completedRevenue([{status:'completed',price:0.1},{status:'completed',price:0.2},{status:'pending',price:500},{status:'completed',price:null}])).toBe(0.3)
  })
  it('rechaza importes negativos, infinitos o con más de dos decimales', () => {
    expect(validPrice(null)).toBe(true)
    expect(validPrice(0)).toBe(true)
    for (const price of [-1, NaN, Infinity, 0.123]) expect(validPrice(price)).toBe(false)
  })
})
