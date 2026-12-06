/**
 * Utilidades de formato genéricas
 */

/** Formatea un número de teléfono para enlace tel: */
export function telHref(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  return `tel:${digits.startsWith('1') ? '+' : '+1'}${digits}`
}

/** Genera URL de WhatsApp Web para un número */
export function whatsappHref(phone: string, message = ''): string {
  const digits = phone.replace(/\D/g, '')
  const number = digits.startsWith('1') ? digits : `1${digits}`
  const encoded = encodeURIComponent(message)
  return `https://wa.me/${number}${encoded ? `?text=${encoded}` : ''}`
}

/** Capitaliza la primera letra */
export function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1)
}

/** Nombre corto de mes en español */
export function monthName(month: number): string {
  const names = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
  ]
  return names[month - 1] ?? ''
}

/** Array de años desde 2024 hasta año actual + 1 */
export function yearOptions(): number[] {
  const current = new Date().getFullYear()
  const years: number[] = []
  for (let y = 2024; y <= current + 1; y++) years.push(y)
  return years
}
