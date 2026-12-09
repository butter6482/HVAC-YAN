// ============================================================
// Tipos centrales — HVAC Maintenance Manager
// ============================================================

export type MaintenanceStatus = 'pending' | 'scheduled' | 'completed' | 'cancelled'

// ─────────────────────────────────────────
// Clientes
// ─────────────────────────────────────────
export interface Client {
  id: string
  user_id: string
  full_name: string
  phone: string
  email: string | null
  address: string | null
  equipment_count: number
  maintenance_frequency_months: number
  last_maintenance_date: string   // DATE — 'YYYY-MM-DD'
  next_maintenance_date: string   // DATE — 'YYYY-MM-DD'
  notes: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export type ClientInsert = Omit<Client, 'id' | 'user_id' | 'created_at' | 'updated_at'>
export type ClientUpdate = Partial<ClientInsert>
export type ClientFormData = ClientInsert & { initial_maintenance_price?: number | null; creation_id?: string }

// ─────────────────────────────────────────
// Registros de mantenimiento
// ─────────────────────────────────────────
export type GoogleSyncState = 'pending' | 'synced' | 'needs_attention'

export interface MaintenanceRecord {
  id: string
  client_id: string
  due_date: string               // DATE — 'YYYY-MM-DD'
  scheduled_at: string | null    // TIMESTAMPTZ
  completed_at: string | null    // TIMESTAMPTZ
  status: MaintenanceStatus
  google_sync_state?: GoogleSyncState
  google_sync_error?: string | null
  google_synced_at?: string | null
  google_sync_version?: number
  google_event_id: string | null
  google_calendar_id: string | null
  cancellation_reason: string | null
  notes: string | null
  price: number | null
  duration_hours: number
  created_at: string
  updated_at: string
}

export type MaintenanceRecordInsert = Pick<MaintenanceRecord,
  'client_id' | 'due_date' | 'status' | 'notes' | 'price'
>

export type MaintenanceRecordUpdate = Partial<Pick<MaintenanceRecord,
  | 'status'
  | 'scheduled_at'
  | 'completed_at'
  | 'google_event_id'
  | 'google_calendar_id'
  | 'cancellation_reason'
  | 'notes'
  | 'price'
  | 'duration_hours'
>>

// ─────────────────────────────────────────
// MaintenanceRecord con datos del cliente
// ─────────────────────────────────────────
export interface MaintenanceWithClient extends MaintenanceRecord {
  client: Pick<Client, 'full_name' | 'phone' | 'address' | 'equipment_count'>
}

// ─────────────────────────────────────────
// Configuración
// ─────────────────────────────────────────
export interface Settings {
  id: string
  user_id: string
  business_name: string
  report_email: string | null
  timezone: string
  monthly_report_enabled: boolean
  reminder_days: number[]
  selected_calendar_id: string | null
  created_at: string
  updated_at: string
}

export type SettingsUpdate = Partial<Omit<Settings, 'id' | 'user_id' | 'created_at' | 'updated_at'>>

// ─────────────────────────────────────────
// Google Calendar
// ─────────────────────────────────────────
export interface GoogleCalendar {
  id: string
  summary: string
  primary?: boolean
  backgroundColor?: string
}

export interface GoogleCalendarEvent {
  id: string
  summary: string
  description?: string
  location?: string
  start: { dateTime: string; timeZone: string }
  end: { dateTime: string; timeZone: string }
  colorId?: string
  status?: string
}

export interface ScheduleEventPayload {
  maintenanceId: string
  calendarId: string
  startDateTime: string    // ISO string
  durationMinutes: number
}

// ─────────────────────────────────────────
// Dashboard
// ─────────────────────────────────────────
export interface DashboardStats {
  totalActiveClients: number
  totalMaintenancesThisMonth: number
  totalEquipmentThisMonth: number
  pending: number
  scheduled: number
  completed: number
  cancelled: number
  overdue: number
}

// ─────────────────────────────────────────
// Frecuencias de mantenimiento
// ─────────────────────────────────────────
export const FREQUENCY_OPTIONS = [
  { value: 1,  label: 'Mensual (1 mes)' },
  { value: 2,  label: 'Cada 2 meses' },
  { value: 3,  label: 'Cada 3 meses' },
  { value: 4,  label: 'Cada 4 meses' },
  { value: 6,  label: 'Cada 6 meses' },
  { value: 12, label: 'Anual (12 meses)' },
] as const

// ─────────────────────────────────────────
// Colores de Google Calendar por estado
// ─────────────────────────────────────────
export const GCAL_COLOR_BY_STATUS: Record<MaintenanceStatus, string> = {
  pending:   '5',  // Banana (amarillo)
  scheduled: '1',  // Lavanda azul / Peacock
  completed: '2',  // Sage (verde)
  cancelled: '4',  // Flamingo (rojo)
}

// ─────────────────────────────────────────
// Etiquetas en español por estado
// ─────────────────────────────────────────
export const STATUS_LABELS: Record<MaintenanceStatus, string> = {
  pending:   'Pendiente',
  scheduled: 'Confirmado',
  completed: 'Completado',
  cancelled: 'Cancelado',
}

export const STATUS_COLORS: Record<MaintenanceStatus, string> = {
  pending:   'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-900 dark:text-yellow-300 border-yellow-300 dark:border-yellow-700/50',
  scheduled: 'bg-blue-100 dark:bg-blue-900/30 text-blue-900 dark:text-blue-300 border-blue-300 dark:border-blue-700/50',
  completed: 'bg-green-100 dark:bg-green-900/30 text-green-900 dark:text-green-300 border-green-300 dark:border-green-700/50',
  cancelled: 'bg-red-100 dark:bg-red-900/30 text-red-900 dark:text-red-300 border-red-300 dark:border-red-700/50',
}
