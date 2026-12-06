import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import type {
  MaintenanceRecord,
  MaintenanceWithClient,
  MaintenanceRecordUpdate,
  MaintenanceStatus,
} from '@/types'

// ─────────────────────────────────────────
// Hook: registros de mantenimiento por mes
// ─────────────────────────────────────────
export function useMaintenanceByMonth(year: number, month: number) {
  const [records, setRecords] = useState<MaintenanceWithClient[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetch = useCallback(async () => {
    setLoading(true)
    setError(null)

    // Rango del mes
    const from = `${year}-${String(month).padStart(2, '0')}-01`
    const to = new Date(year, month, 0).toISOString().slice(0, 10) // último día del mes

    const { data, error: err } = await supabase
      .from('maintenance_records')
      .select(`
        *,
        client:clients(full_name, phone, address, equipment_count)
      `)
      .gte('due_date', from)
      .lte('due_date', to)
      .order('due_date')

    if (err) {
      setError(err.message)
    } else {
      setRecords(data as MaintenanceWithClient[])
    }
    setLoading(false)
  }, [year, month])

  useEffect(() => { fetch() }, [fetch])

  return { records, loading, error, refresh: fetch }
}

// ─────────────────────────────────────────
// Hook: historial de un cliente específico
// ─────────────────────────────────────────
export function useClientMaintenance(clientId: string | null) {
  const [records, setRecords] = useState<MaintenanceRecord[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!clientId) { setLoading(false); return }

    supabase
      .from('maintenance_records')
      .select('*')
      .eq('client_id', clientId)
      .order('due_date', { ascending: false })
      .then(({ data }) => {
        setRecords(data ?? [])
        setLoading(false)
      })
  }, [clientId])

  return { records, loading }
}

// ─────────────────────────────────────────
// Acciones sobre registros de mantenimiento
// ─────────────────────────────────────────
export function useMaintenanceActions() {
  const updateStatus = useCallback(async (
    id: string,
    newStatus: MaintenanceStatus,
    extra?: MaintenanceRecordUpdate,
  ): Promise<{ error: string | null }> => {
    if (newStatus === 'completed') {
      // Usar la función SQL atómica para completar
      const { error } = await supabase.rpc('complete_maintenance', {
        p_record_id: id,
        p_completed_at: new Date().toISOString(),
      })
      return { error: error?.message ?? null }
    }

    const update: MaintenanceRecordUpdate = { status: newStatus, ...extra }
    const { error } = await supabase
      .from('maintenance_records')
      .update(update)
      .eq('id', id)

    return { error: error?.message ?? null }
  }, [])

  const scheduleRecord = useCallback(async (
    id: string,
    scheduledAt: string,
    googleEventId?: string,
    googleCalendarId?: string,
    price?: number | null,
  ): Promise<{ error: string | null }> => {
    const { error } = await supabase
      .from('maintenance_records')
      .update({
        status: 'scheduled',
        scheduled_at: scheduledAt,
        google_event_id: googleEventId ?? null,
        google_calendar_id: googleCalendarId ?? null,
        ...(price !== undefined ? { price } : {}),
      })
      .eq('id', id)

    return { error: error?.message ?? null }
  }, [])

  const linkCalendarEvent = useCallback(async (
    id: string,
    googleEventId: string,
    googleCalendarId: string,
  ): Promise<{ error: string | null }> => {
    const { error } = await supabase.from('maintenance_records').update({
      google_event_id: googleEventId,
      google_calendar_id: googleCalendarId,
    }).eq('id', id)
    return { error: error?.message ?? null }
  }, [])

  const cancelRecord = useCallback(async (
    id: string,
    reason?: string,
  ): Promise<{ error: string | null }> => {
    const { error } = await supabase
      .from('maintenance_records')
      .update({
        status: 'cancelled',
        cancellation_reason: reason ?? null,
      })
      .eq('id', id)

    return { error: error?.message ?? null }
  }, [])

  const rescheduleRecord = useCallback(async (
    clientId: string,
    newDueDate: string,
  ): Promise<{ error: string | null }> => {
    // Crear nuevo registro pending para la nueva fecha
    const { error } = await supabase
      .from('maintenance_records')
      .insert({ client_id: clientId, due_date: newDueDate, status: 'pending' })

    return { error: error?.message ?? null }
  }, [])

  return { updateStatus, scheduleRecord, linkCalendarEvent, cancelRecord, rescheduleRecord }
}

// ─────────────────────────────────────────
// Hook: stats del dashboard
// ─────────────────────────────────────────
export function useDashboardStats(year: number, month: number) {
  const { records, loading, error, refresh } = useMaintenanceByMonth(year, month)
  const today = new Date().toISOString().slice(0, 10)

  const stats = {
    total:     records.length,
    pending:   records.filter(r => r.status === 'pending').length,
    scheduled: records.filter(r => r.status === 'scheduled').length,
    completed: records.filter(r => r.status === 'completed').length,
    cancelled: records.filter(r => r.status === 'cancelled').length,
    overdue:   records.filter(r =>
      (r.status === 'pending' || r.status === 'scheduled') && r.due_date < today
    ).length,
    totalEquipment: records.reduce(
      (sum, r) => sum + (r.client?.equipment_count ?? 0), 0
    ),
  }

  return { stats, records, loading, error, refresh }
}
