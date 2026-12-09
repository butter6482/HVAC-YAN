import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import type { Client, ClientFormData, ClientUpdate, MaintenanceRecord } from '@/types'
import { calcNextMaintenanceDate } from '@/utils/maintenance'
import { nudgeCalendarOutbox } from '@/services/calendarService'
import { optionalAddress, validPrice } from '@/utils/clients'
import { puertoRicoInput } from '@/utils/calendar'

export type ClientRemovalMode = 'keep' | 'future' | 'past' | 'all'

export function useClients(includeInactive = false) {
  const [clients, setClients] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchClients = useCallback(async () => {
    setLoading(true)
    setError(null)
    let query = supabase.from('clients').select('*').order('full_name')
    if (!includeInactive) query = query.eq('is_active', true)
    const { data, error: err } = await query
    if (err) setError(err.message)
    else setClients(data ?? [])
    setLoading(false)
  }, [includeInactive])
  useEffect(() => { void fetchClients() }, [fetchClients])

  const createClient = useCallback(async (input: ClientFormData) => {
    if (!validPrice(input.initial_maintenance_price)) return {error:'El precio no es válido.',data:null}
    const {initial_maintenance_price,creation_id,...fields} = input
    const nextDate = fields.next_maintenance_date || calcNextMaintenanceDate(fields.last_maintenance_date,fields.maintenance_frequency_months)
    const {data,error:err} = await supabase.rpc('create_client_with_maintenance',{
      p_client:{...fields,address:optionalAddress(fields.address),next_maintenance_date:nextDate},
      p_price:initial_maintenance_price ?? null,p_request_id:creation_id ?? crypto.randomUUID(),
    })
    if (err || !data?.client || !data?.maintenance) return {error:err?.message ?? 'No se pudo registrar el cliente.',data:null}
    const client = data.client as Client
    nudgeCalendarOutbox()
    await fetchClients()
    return {error:null,data:client}
  },[fetchClients])

  const updateClient = useCallback(async (id:string,input:ClientUpdate) => {
    const current=clients.find(client=>client.id===id)
    const fields={...input}
    if ('address' in fields) fields.address=optionalAddress(fields.address)
    if (!fields.next_maintenance_date && current && (fields.last_maintenance_date || fields.maintenance_frequency_months)) {
      fields.next_maintenance_date=calcNextMaintenanceDate(fields.last_maintenance_date ?? current.last_maintenance_date,fields.maintenance_frequency_months ?? current.maintenance_frequency_months)
    }
    const {error:err}=await supabase.from('clients').update(fields).eq('id',id)
    if (err) return {error:err.message}
    let warning:string|undefined
    if (fields.next_maintenance_date) {
      const {data:pending,error:pendingError}=await supabase.from('maintenance_records').select('*').eq('client_id',id).eq('status','pending')
      if (pendingError) { await fetchClients(); return {error:null,warning:'Cliente guardado. No se pudo consultar su mantenimiento para actualizar el calendario.'} }
      for (const record of (pending ?? []) as MaintenanceRecord[]) {
        const start = record.scheduled_at ? `${fields.next_maintenance_date}T${puertoRicoInput(record.scheduled_at).slice(11)}` : null
        const {error:recordError}=await supabase.from('maintenance_records').update({due_date:fields.next_maintenance_date,...(start ? {scheduled_at:`${start}-04:00`} : {})}).eq('id',record.id)
        if (recordError) warning='El cliente se guardó, pero no se pudo actualizar su mantenimiento.'
      }
    }
    nudgeCalendarOutbox()
    await fetchClients()
    return {error:null,warning}
  },[clients,fetchClients])

  const removeClient=useCallback(async(id:string,mode:ClientRemovalMode)=>{
    const {error}=await supabase.rpc('remove_client',{p_client_id:id,p_mode:mode})
    if (error) return {error:error.message}
    nudgeCalendarOutbox()
    await fetchClients()
    return {error:null}
  },[fetchClients])
  return {clients,loading,error,createClient,updateClient,removeClient,refreshClients:fetchClients}
}
