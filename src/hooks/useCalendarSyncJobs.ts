import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { GoogleSyncState } from '@/types'

interface CalendarSyncJob {
  id: string
  maintenance_id: string
  operation: 'upsert' | 'delete'
  state: GoogleSyncState
  attempts: number
  next_attempt_at: string
  last_error: string | null
  synced_at: string | null
  updated_at: string
}

export function useCalendarSyncJobs(userId?: string) {
  const [jobs, setJobs] = useState<CalendarSyncJob[]>([])
  const [error, setError] = useState('')
  const refresh = useCallback(async () => {
    if (!userId) return
    // Explicit safe columns only: never fetch payloads, credentials, or leases.
    const {data,error} = await supabase.from('calendar_sync_jobs')
      .select('id,maintenance_id,operation,state,attempts,next_attempt_at,last_error,synced_at,updated_at')
      .eq('user_id',userId).order('updated_at',{ascending:false})
    if (error) setError('No se pudo consultar el estado de envío. Tus cambios siguen guardados.')
    else { setJobs(data ?? []); setError('') }
  }, [userId])
  useEffect(() => { void refresh() }, [refresh])
  const pending = jobs.some(job => job.state === 'pending')
  useEffect(() => {
    const update = () => { if (document.visibilityState !== 'hidden') void refresh() }
    window.addEventListener('focus',update)
    const timer = pending ? window.setInterval(update,10000) : undefined
    return () => { window.removeEventListener('focus',update); if (timer) clearInterval(timer) }
  }, [refresh,pending])
  return {jobs,error,refresh}
}
