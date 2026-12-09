import { useEffect, useState, useCallback } from 'react'
import { getPushStatus, subscribePush, unsubscribePush, type PushStatus } from '@/services/pushService'

export function usePushNotifications() {
  const [status, setStatus] = useState<PushStatus>('unsupported')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => { void getPushStatus().then(setStatus) }, [])

  const subscribe = useCallback(async () => {
    setBusy(true); setError(null)
    const { error: err } = await subscribePush()
    if (err) setError(err)
    else setStatus('subscribed')
    setBusy(false)
  }, [])

  const unsubscribe = useCallback(async () => {
    setBusy(true); setError(null)
    const { error: err } = await unsubscribePush()
    if (err) setError(err)
    else setStatus('unsubscribed')
    setBusy(false)
  }, [])

  return { status, busy, error, subscribe, unsubscribe }
}
