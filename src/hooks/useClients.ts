import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import type { Client, ClientFormData, ClientUpdate } from '@/types'
import { calcNextMaintenanceDate } from '@/utils/maintenance'
import { createAllDayCalendarEvent, updateAllDayCalendarEvent } from '@/services/calendarService'
import { GCAL_COLOR_BY_STATUS } from '@/types'

interface UseClientsReturn {
  clients: Client[]
  loading: boolean
  error: string | null
  createClient: (data: ClientFormData) => Promise<{ error: string | null; data: Client | null }>
  updateClient: (id: string, data: ClientUpdate) => Promise<{ error: string | null }>
  deactivateClient: (id: string) => Promise<{ error: string | null }>
  refreshClients: () => Promise<void>
}

export function useClients(includeInactive = false): UseClientsReturn {
  const [clients, setClients] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchClients = useCallback(async () => {
    setLoading(true)
    setError(null)
    let query = supabase
      .from('clients')
      .select('*')
      .order('full_name')

    if (!includeInactive) {
      query = query.eq('is_active', true)
    }

    const { data, error: err } = await query
    if (err) {
      setError(err.message)
    } else {
      setClients(data ?? [])
    }
    setLoading(false)
  }, [includeInactive])

  useEffect(() => { fetchClients() }, [fetchClients])

  const createClient = useCallback(async (input: ClientFormData) => {
    const { initial_maintenance_price, ...clientInput } = input
    const nextDate = input.next_maintenance_date || calcNextMaintenanceDate(
      input.last_maintenance_date,
      input.maintenance_frequency_months,
    )

    const { data, error: err } = await supabase
      .from('clients')
      .insert({ ...clientInput, next_maintenance_date: nextDate })
      .select()
      .single()

    if (err) return { error: err.message, data: null }

    // Crear el primer registro de mantenimiento automáticamente
    const { data: maintenance, error: maintenanceError } = await supabase.from('maintenance_records').insert({
      client_id: data.id,
      due_date: nextDate,
      status: 'pending',
      price: initial_maintenance_price ?? null,
    }).select().single()
    if (maintenanceError || !maintenance) return { error: maintenanceError?.message ?? 'No se pudo crear el mantenimiento', data: null }

    const { data: settings } = await supabase.from('settings').select('selected_calendar_id').single()
    if (settings?.selected_calendar_id) {
      const event = await createAllDayCalendarEvent({
        calendarId: settings.selected_calendar_id,
        title: `Mantenimiento - ${data.full_name}`,
        description: `Mantenimiento de aire acondicionado\nDirección: ${data.address}`,
        location: data.address,
        date: nextDate,
        colorId: GCAL_COLOR_BY_STATUS.pending,
      })
      if (!event.eventId) return { error: `Cliente creado, pero no se pudo crear la cita en Google Calendar: ${event.error ?? 'error desconocido'}`, data }
      const { error: linkError } = await supabase.from('maintenance_records')
        .update({ google_event_id: event.eventId, google_calendar_id: settings.selected_calendar_id }).eq('id', maintenance.id)
      if (linkError) return { error: `Cliente creado, pero no se pudo guardar el enlace de Calendar: ${linkError.message}`, data }
    }

    await fetchClients()
    return { error: null, data }
  }, [fetchClients])

  const updateClient = useCallback(async (id: string, input: ClientUpdate) => {
    const current = clients.find(c => c.id === id)

    // Si no llega una próxima fecha explícita, calcularla desde la última.
    if (!input.next_maintenance_date && (input.last_maintenance_date || input.maintenance_frequency_months)) {
      if (current) {
        const lastDate = input.last_maintenance_date ?? current.last_maintenance_date
        const freq = input.maintenance_frequency_months ?? current.maintenance_frequency_months
        input.next_maintenance_date = calcNextMaintenanceDate(lastDate, freq)
      }
    }

    const { error: err } = await supabase
      .from('clients')
      .update(input)
      .eq('id', id)

    if (err) return { error: err.message }

    if (input.next_maintenance_date) {
      const { data: pendingRecords, error: maintenanceError } = await supabase
        .from('maintenance_records')
        .select('id, google_event_id, google_calendar_id')
        .eq('client_id', id)
        .eq('status', 'pending')

      if (maintenanceError) return { error: maintenanceError.message }
      const { error: dueDateError } = await supabase.from('maintenance_records')
        .update({ due_date: input.next_maintenance_date }).eq('client_id', id).eq('status', 'pending')
      if (dueDateError) return { error: dueDateError.message }
      for (const record of pendingRecords ?? []) {
        if (record.google_event_id && record.google_calendar_id) {
          const moved = await updateAllDayCalendarEvent(record.google_calendar_id, record.google_event_id, input.next_maintenance_date)
          if (!moved) return { error: 'La fecha se guardó, pero no se pudo mover la cita en Google Calendar' }
        }
      }
    }

    await fetchClients()
    return { error: null }
  }, [clients, fetchClients])

  const deactivateClient = useCallback(async (id: string) => {
    const { error: err } = await supabase
      .from('clients')
      .update({ is_active: false })
      .eq('id', id)

    if (err) return { error: err.message }
    await fetchClients()
    return { error: null }
  }, [fetchClients])

  return {
    clients,
    loading,
    error,
    createClient,
    updateClient,
    deactivateClient,
    refreshClients: fetchClients,
  }
}
