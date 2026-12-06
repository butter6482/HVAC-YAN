import { describe, it, expect } from 'vitest'
import {
  addMonthsToDate,
  calcNextMaintenanceDate,
  isOverdue,
  isInMonth,
  formatDateES,
  todayPR,
  calcLastMaintenanceDate,
} from '@/utils/maintenance'

describe('addMonthsToDate', () => {
  it('suma 1 mes a fecha normal', () => {
    expect(addMonthsToDate('2025-03-15', 1)).toBe('2025-04-15')
  })

  it('maneja fin de mes 31 enero + 1 mes → 28 feb (año no bisiesto)', () => {
    expect(addMonthsToDate('2025-01-31', 1)).toBe('2025-02-28')
  })

  it('maneja fin de mes 31 enero + 1 mes → 29 feb (año bisiesto)', () => {
    expect(addMonthsToDate('2024-01-31', 1)).toBe('2024-02-29')
  })

  it('31 marzo + 1 mes → 30 abril', () => {
    expect(addMonthsToDate('2025-03-31', 1)).toBe('2025-04-30')
  })

  it('suma 6 meses', () => {
    expect(addMonthsToDate('2025-01-15', 6)).toBe('2025-07-15')
  })

  it('suma 12 meses incrementa el año', () => {
    expect(addMonthsToDate('2025-06-15', 12)).toBe('2026-06-15')
  })

  it('31 dic + 1 mes → 31 enero del año siguiente', () => {
    expect(addMonthsToDate('2024-12-31', 1)).toBe('2025-01-31')
  })
})

describe('calcNextMaintenanceDate', () => {
  it('calcula próxima fecha a partir de lastDate', () => {
    expect(calcNextMaintenanceDate('2025-01-15', 3)).toBe('2025-04-15')
  })

  it('frecuencia 12 meses', () => {
    expect(calcNextMaintenanceDate('2025-06-01', 12)).toBe('2026-06-01')
  })

  it('frecuencia 1 mes', () => {
    expect(calcNextMaintenanceDate('2025-01-31', 1)).toBe('2025-02-28')
  })
})

describe('calcLastMaintenanceDate', () => {
  it('calcula la fecha anterior a partir de la próxima', () => {
    expect(calcLastMaintenanceDate('2025-04-15', 3)).toBe('2025-01-15')
  })

  it('maneja fin de mes al retroceder', () => {
    expect(calcLastMaintenanceDate('2025-02-28', 1)).toBe('2025-01-28')
  })
})

describe('isOverdue', () => {
  it('fecha pasada con status pending es vencido', () => {
    expect(isOverdue('2020-01-01', 'pending')).toBe(true)
  })

  it('fecha pasada con status scheduled es vencido', () => {
    expect(isOverdue('2020-01-01', 'scheduled')).toBe(true)
  })

  it('fecha futura con status pending no es vencido', () => {
    expect(isOverdue('2099-01-01', 'pending')).toBe(false)
  })

  it('status completed nunca es vencido aunque la fecha sea pasada', () => {
    expect(isOverdue('2020-01-01', 'completed')).toBe(false)
  })

  it('status cancelled nunca es vencido', () => {
    expect(isOverdue('2020-01-01', 'cancelled')).toBe(false)
  })
})

describe('isInMonth', () => {
  it('fecha del mes correcto devuelve true', () => {
    expect(isInMonth('2025-03-15', 2025, 3)).toBe(true)
  })

  it('fecha de otro mes devuelve false', () => {
    expect(isInMonth('2025-04-15', 2025, 3)).toBe(false)
  })

  it('fecha de otro año devuelve false', () => {
    expect(isInMonth('2024-03-15', 2025, 3)).toBe(false)
  })
})

describe('formatDateES', () => {
  it('formatea fecha en español', () => {
    const result = formatDateES('2025-03-15')
    // Debe contener el año
    expect(result).toContain('2025')
  })

  it('no falla con fecha inválida', () => {
    expect(() => formatDateES('invalid')).not.toThrow()
  })
})

describe('todayPR', () => {
  it('devuelve string con formato YYYY-MM-DD', () => {
    const today = todayPR()
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})
