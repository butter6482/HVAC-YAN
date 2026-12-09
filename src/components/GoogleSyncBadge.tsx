import type { MaintenanceRecord } from '@/types'

type SyncRecord = Pick<MaintenanceRecord, 'google_sync_state' | 'google_sync_error' | 'google_synced_at'> & {google_event_id?: string | null}

export function GoogleSyncBadge({record}: {record: SyncRecord}) {
  const state = record.google_sync_state ?? 'pending'
  const label = state === 'synced' ? 'Sincronizada' : state === 'needs_attention' ? 'Necesita atención' : 'Pendiente de enviar'
  const color = state === 'synced' ? 'text-green-800 bg-green-50' : state === 'needs_attention' ? 'text-red-800 bg-red-50' : 'text-yellow-900 bg-yellow-50'
  return <div className="space-y-1 text-xs">
    <span className={`inline-block rounded-full px-2 py-1 font-medium ${color}`}>{label}</span>
    {state !== 'synced' && record.google_sync_error && <p className="break-words text-gray-500 dark:text-gray-400">{record.google_sync_error}</p>}
    {state === 'synced' && record.google_synced_at && <p className="text-gray-500 dark:text-gray-400">Google: {new Date(record.google_synced_at).toLocaleString('es-PR', {timeZone:'America/Puerto_Rico'})}</p>}
  </div>
}
