import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import type { Client, ClientInsert, ClientUpdate } from '@/types'
import { calcNextMaintenanceDate } from '@/utils/maintenance'

interface UseClientsReturn {
  clients: Client[]
  loading: boolean
  error: string | null
  createClient: (data: ClientInsert) => Promise<{ error: string | null; data: Client | null }>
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

  const createClient = useCallback(async (input: ClientInsert) => {
    const nextDate = input.next_maintenance_date || calcNextMaintenanceDate(
      input.last_maintenance_date,
      input.maintenance_frequency_months,
    )

    const { data, error: err } = await supabase
      .from('clients')
      .insert({ ...input, next_maintenance_date: nextDate })
      .select()
      .single()

    if (err) return { error: err.message, data: null }

    // Crear el primer registro de mantenimiento automáticamente
    await supabase.from('maintenance_records').insert({
      client_id: data.id,
      due_date: nextDate,
      status: 'pending',
    })

    await fetchClients()
    return { error: null, data }
  }, [fetchClients])

  const updateClient = useCallback(async (id: string, input: ClientUpdate) => {
    const current = clients.find(c => c.id === id)
    const currentNextDate = current?.next_maintenance_date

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

    if (input.next_maintenance_date && input.next_maintenance_date !== currentNextDate) {
      const { error: maintenanceError } = await supabase
        .from('maintenance_records')
        .update({ due_date: input.next_maintenance_date })
        .eq('client_id', id)
        .eq('status', 'pending')
        .is('google_event_id', null)

      if (maintenanceError) return { error: maintenanceError.message }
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
