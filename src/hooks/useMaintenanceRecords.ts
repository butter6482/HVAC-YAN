import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import type {
  MaintenanceRecord,
  MaintenanceWithClient,
  MaintenanceRecordUpdate,
  MaintenanceStatus,
} from '@/types'
import { toGoogleCalendarDateTime, puertoRicoInput } from '@/utils/calendar'
import { completedRevenue } from '@/utils/clients'
import { nudgeCalendarOutbox } from '@/services/calendarService'
import { puertoRicoDate } from '../../supabase/functions/_shared/report'

// ─────────────────────────────────────────
// Hook: registros de mantenimiento por mes
// ─────────────────────────────────────────
export function useMaintenanceByMonth(year: number, month: number, includeInactive = true) {
  const [records, setRecords] = useState<MaintenanceWithClient[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetch = useCallback(async (quiet = false) => {
    if (!quiet) { setLoading(true); setError(null) }

    // Rango del mes
    const from = `${year}-${String(month).padStart(2, '0')}-01`
    const to = `${year}-${String(month).padStart(2, '0')}-${new Date(Date.UTC(year, month, 0)).getUTCDate()}`
    const next = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10)

    const { data, error: err } = await supabase
      .from('maintenance_records')
      .select(`
        *,
        client:clients!inner(full_name, phone, address, equipment_count, is_active)
      `)
      .or(`and(status.eq.completed,completed_at.gte.${from}T00:00:00-04:00,completed_at.lt.${next}T00:00:00-04:00),and(status.neq.completed,due_date.gte.${from},due_date.lte.${to})`)
      .order('due_date')

    if (err) {
      if (!quiet) setError(err.message)
    } else {
      setRecords((data ?? []).filter(record => includeInactive || record.status === 'completed' || record.client?.is_active) as MaintenanceWithClient[])
    }
    setLoading(false)
  }, [year, month, includeInactive])

  useEffect(() => { void fetch() }, [fetch])
  const pending = records.some(record => record.google_sync_state !== 'synced' && record.google_sync_state !== 'needs_attention')
  useEffect(() => {
    const refresh = () => { if (document.visibilityState !== 'hidden') void fetch(true) }
    window.addEventListener('focus', refresh)
    const timer = pending ? window.setInterval(refresh, 10000) : undefined
    return () => { window.removeEventListener('focus', refresh); if (timer) clearInterval(timer) }
  }, [fetch, pending])

  return { records, loading, error, refresh: fetch }
}

// ─────────────────────────────────────────
// Hook: historial de un cliente específico
// ─────────────────────────────────────────
export function useClientMaintenance(clientId: string | null) {
  const [records, setRecords] = useState<MaintenanceRecord[]>([])
  const [loading, setLoading] = useState(true)

  const fetch = useCallback(async (quiet = false) => {
    if (!clientId) { setLoading(false); return }
    if (!quiet) setLoading(true)
    const {data,error} = await supabase.from('maintenance_records').select('*').eq('client_id',clientId).order('due_date',{ascending:false})
    if (!error) setRecords(data ?? [])
    setLoading(false)
  }, [clientId])
  useEffect(() => { void fetch() }, [fetch])
  const pending = records.some(record => record.google_sync_state !== 'synced' && record.google_sync_state !== 'needs_attention')
  useEffect(() => {
    const refresh = () => { if (document.visibilityState !== 'hidden') void fetch(true) }
    window.addEventListener('focus',refresh)
    const timer = pending ? window.setInterval(refresh,10000) : undefined
    return () => { window.removeEventListener('focus',refresh); if (timer) clearInterval(timer) }
  }, [fetch,pending])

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
  ): Promise<{ error: string | null; warning?: string }> => {
    if (newStatus === 'completed') {
      // Usar la función SQL atómica para completar
      const { error } = await supabase.rpc('complete_maintenance', {
        p_record_id: id,
        p_completed_at: new Date().toISOString(),
      })
      if (error) return {error:error.message}
      nudgeCalendarOutbox()
      return {error:null}
    }

    const update: MaintenanceRecordUpdate = { status: newStatus, ...extra }
    const { error } = await supabase
      .from('maintenance_records')
      .update(update)
      .eq('id', id)

    if (!error) nudgeCalendarOutbox()
    return { error: error?.message ?? null }
  }, [])

  const scheduleRecord = useCallback(async (
    id: string,
    scheduledAt: string,
    price?: number | null,
    durationHours = 1,
  ): Promise<{ error: string | null }> => {
    const { error } = await supabase
      .from('maintenance_records')
      .update({
        status: 'scheduled',
        scheduled_at: toGoogleCalendarDateTime(scheduledAt),
        due_date: puertoRicoInput(scheduledAt).slice(0, 10),
        duration_hours: durationHours,
        ...(price !== undefined ? { price } : {}),
      })
      .eq('id', id)

    if (!error) nudgeCalendarOutbox()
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

    if (!error) nudgeCalendarOutbox()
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

    if (!error) nudgeCalendarOutbox()
    return { error: error?.message ?? null }
  }, [])

  return { updateStatus, scheduleRecord, cancelRecord, rescheduleRecord }
}

// ─────────────────────────────────────────
// Hook: stats del dashboard
// ─────────────────────────────────────────
export function useDashboardStats(year: number, month: number) {
  const { records, loading, error, refresh } = useMaintenanceByMonth(year, month)
  const today = puertoRicoDate(new Date())

  const stats = {
    total:     records.length,
    pending:   records.filter(r => r.status === 'pending').length,
    scheduled: records.filter(r => r.status === 'scheduled').length,
    completed: records.filter(r => r.status === 'completed').length,
    cancelled: records.filter(r => r.status === 'cancelled').length,
    totalRevenue: completedRevenue(records),
    overdue:   records.filter(r =>
      (r.status === 'pending' || r.status === 'scheduled') && r.due_date < today
    ).length,
    totalEquipment: records.reduce(
      (sum, r) => sum + (r.client?.equipment_count ?? 0), 0
    ),
  }

  return { stats, records, loading, error, refresh }
}
