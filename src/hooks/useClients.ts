import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import type { Client, ClientFormData, ClientUpdate, MaintenanceRecord } from '@/types'
import { calcNextMaintenanceDate } from '@/utils/maintenance'
import { ensurePendingEvent, updateCalendarEvent, updateAllDayCalendarEvent, deleteCalendarEvent } from '@/services/calendarService'
import { optionalAddress, validPrice } from '@/utils/clients'
import { addDurationToDateTime, puertoRicoInput } from '@/utils/calendar'
import { GCAL_COLOR_BY_STATUS } from '@/types'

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
    const maintenance = data.maintenance as MaintenanceRecord
    let warning: string | undefined
    try {
      const {data:settings,error:settingsError} = await supabase.from('settings').select('selected_calendar_id').single()
      if (settingsError) warning='Cliente guardado. No se pudo consultar el calendario; reintenta desde Inicio.'
      else if (settings?.selected_calendar_id) {
        const event = await ensurePendingEvent({...maintenance,client},settings.selected_calendar_id)
        if (!event.eventId) warning=`Cliente guardado. ${event.error}`
        else {
          const {error:linkError} = await supabase.from('maintenance_records').update({google_event_id:event.eventId,google_calendar_id:settings.selected_calendar_id}).eq('id',maintenance.id)
          if (linkError) warning='Cliente guardado. El evento está en Google; reintenta sincronizar desde Inicio para guardar su enlace.'
        }
      }
      else warning='Cliente guardado. Su cita sigue pendiente, pero aún no aparece en Google: conecta y elige un calendario en Configuración para sincronizarla en amarillo.'
    } catch { warning='Cliente guardado. No se pudo sincronizar con Google Calendar; reintenta desde Inicio.' }
    await fetchClients()
    return {error:null,data:client,warning}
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
        if (record.google_event_id && record.google_calendar_id) {
          const ok=start ? (await updateCalendarEvent({calendarId:record.google_calendar_id,eventId:record.google_event_id,
            title:`Mantenimiento - ${fields.full_name ?? current?.full_name ?? ''}`,description:'Mantenimiento de aire acondicionado',
            location:fields.address === undefined ? current?.address : fields.address,startDateTime:start,endDateTime:addDurationToDateTime(start,record.duration_hours ?? 1),colorId:GCAL_COLOR_BY_STATUS.pending})).ok
            : await updateAllDayCalendarEvent(record.google_calendar_id,record.google_event_id,fields.next_maintenance_date,{
              title:`Mantenimiento - ${fields.full_name ?? current?.full_name ?? ''}`,description:'Mantenimiento de aire acondicionado',
              location:fields.address === undefined ? current?.address : fields.address,colorId:GCAL_COLOR_BY_STATUS.pending,
            })
          if (!ok) warning='El cliente se guardó, pero Google Calendar no pudo actualizarse. Revisa la conexión y reintenta.'
        }
        const {error:recordError}=await supabase.from('maintenance_records').update({due_date:fields.next_maintenance_date,...(start ? {scheduled_at:`${start}-04:00`} : {})}).eq('id',record.id)
        if (recordError) warning='El cliente se guardó, pero no se pudo actualizar su mantenimiento.'
      }
    }
    await fetchClients()
    return {error:null,warning}
  },[clients,fetchClients])

  const removeClient=useCallback(async(id:string,mode:ClientRemovalMode)=>{
    const {data,error}=await supabase.rpc('remove_client',{p_client_id:id,p_mode:mode})
    if (error) return {error:error.message}
    let failed=0
    for (const event of (data ?? []) as Pick<MaintenanceRecord,'google_calendar_id'|'google_event_id'>[]) {
      if (!event.google_calendar_id || !event.google_event_id) continue
      try {
        if (!await deleteCalendarEvent(event.google_calendar_id,event.google_event_id)) failed++
      } catch { failed++ }
    }
    await fetchClients()
    return {error:null,warning:failed ? `Cliente eliminado de la lista. No se pudieron borrar ${failed} eventos de Google Calendar; elimínalos allí manualmente.` : undefined}
  },[fetchClients])
  return {clients,loading,error,createClient,updateClient,removeClient,refreshClients:fetchClients}
}
