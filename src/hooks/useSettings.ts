import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import type { Settings, SettingsUpdate } from '@/types'

export function useSettings() {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetch = useCallback(async () => {
    setLoading(true)
    setError(null)
    const { data, error: err } = await supabase
      .from('settings')
      .select('*')
      .single()

    if (err) setError(err.message)
    else setSettings(data)
    setLoading(false)
  }, [])

  useEffect(() => { fetch() }, [fetch])

  const updateSettings = useCallback(async (update: SettingsUpdate) => {
    if (!settings) return { error: 'No hay configuración cargada' }

    const { error: err } = await supabase
      .from('settings')
      .update(update)
      .eq('id', settings.id)

    if (err) return { error: err.message }
    await fetch()
    return { error: null }
  }, [settings, fetch])

  return { settings, loading, error, updateSettings, refresh: fetch }
}
