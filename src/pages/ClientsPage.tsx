import { useState } from 'react'
import { Search, Plus, Phone, MessageCircle, ChevronRight, UserX } from 'lucide-react'
import { useClients, type ClientRemovalMode } from '@/hooks/useClients'
import { useSettings } from '@/hooks/useSettings'
import { ClientForm } from '@/components/ClientForm'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import type { Client, ClientFormData } from '@/types'
import { formatDateES } from '@/utils/maintenance'
import { telHref, whatsappHref } from '@/utils/format'
import { ClientDetailPage } from './ClientDetailPage'
import { Modal } from '@/components/Modal'

export function ClientsPage() {
  const { clients, loading, error, createClient, updateClient, removeClient } = useClients(false)
  const { settings } = useSettings()
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editClient, setEditClient] = useState<Client | null>(null)
  const [detailClient, setDetailClient] = useState<Client | null>(null)
  const [confirmDeactivate, setConfirmDeactivate] = useState<Client | null>(null)
  const [removalMode,setRemovalMode] = useState<ClientRemovalMode>('future')
  const [removing,setRemoving] = useState(false)
  const [removalError,setRemovalError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  if (detailClient) {
    return (
      <ClientDetailPage
        client={detailClient}
        onBack={() => setDetailClient(null)}
        onEdit={c => { setDetailClient(null); setEditClient(c) }}
      />
    )
  }

  const filtered = clients.filter(c => {
    const q = search.toLowerCase()
    return (
      c.full_name.toLowerCase().includes(q) ||
      c.phone.includes(q) ||
      (c.address ?? '').toLowerCase().includes(q)
    )
  })

  async function handleCreate(data: ClientFormData) {
    const result = await createClient(data)
    setNotice(result.error ? null : settings?.selected_calendar_id
      ? 'Cliente guardado. Su cita se enviará a Google en segundo plano.'
      : 'Cliente guardado. La cita aún no aparece en Google; conecta un calendario en Configuración.'
    )
    if (!result.error) setShowForm(false)
    return result
  }

  async function handleEdit(data: ClientFormData) {
    if (!editClient) return { error: 'No hay cliente seleccionado' }
    const clientData = { ...data }
    delete clientData.initial_maintenance_price
    delete clientData.creation_id
    const result = await updateClient(editClient.id, clientData)
    setNotice(result.warning ?? null)
    if (!result.error) setEditClient(null)
    return result
  }

  async function handleDeactivate() {
    if (!confirmDeactivate) return
    if (removing) return
    setRemoving(true)
    setRemovalError(null)
    try {
      const result=await removeClient(confirmDeactivate.id,removalMode)
      if (result.error) setRemovalError(result.error)
      else { setNotice('Cliente eliminado de la lista. Los cambios de calendario se enviarán en segundo plano.'); setConfirmDeactivate(null) }
    } catch { setRemovalError('No se pudo completar el borrado. Revisa la conexión e inténtalo de nuevo.') }
    finally { setRemoving(false) }
  }

  if (loading) return <LoadingSpinner />

  return (
    <div className="page-content max-w-5xl mx-auto p-4 sm:p-8 pb-28 sm:pb-28 md:pb-8 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-900 dark:text-white">Tus clientes</h1>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">El cuidado empieza por conocerlos.</p>
        </div>
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90"
          style={{ background: 'linear-gradient(135deg, #FFAA00 0%, #FF8C00 100%)' }}
        >
          <Plus className="h-4 w-4" /> Nuevo
        </button>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">{error}</div>
      )}
      {notice && <div role="status" className="glass-notice rounded-xl border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-800">{notice}</div>}

      {/* Búsqueda */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="search"
          aria-label="Buscar clientes"
          placeholder="Buscar por nombre, teléfono o dirección…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full rounded-xl border border-gray-200 bg-white pl-9 pr-4 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500 dark:border-white/10 dark:text-white dark:placeholder:text-gray-500"
        />
      </div>

      {/* Lista */}
      {filtered.length === 0 ? (
        <div className="py-16 text-center text-gray-400 dark:text-gray-500">
          <UserX className="mx-auto mb-3 h-10 w-10 opacity-30" />
          <p className="text-sm">{search ? 'Sin resultados para esa búsqueda' : 'Aún no hay clientes registrados'}</p>
          {!search && (
            <button
              onClick={() => setShowForm(true)}
              className="mt-4 rounded-xl px-4 py-2.5 text-sm font-semibold text-white"
              style={{ background: 'linear-gradient(135deg, #FFAA00 0%, #FF8C00 100%)' }}
            >
              Registrar primer cliente
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filtered.map(client => (
            <div
              key={client.id}
              className="bg-white rounded-2xl border p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  onClick={() => setDetailClient(client)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="text-sm font-semibold text-gray-900 dark:text-white">{client.full_name}</p>
                  <p className="mt-0.5 truncate text-xs text-gray-500 dark:text-gray-400">{client.address || 'Sin dirección'}</p>
                  <p className="mt-1 text-xs text-gray-400 dark:text-gray-500">
                    {client.equipment_count} {client.equipment_count === 1 ? 'aire' : 'aires'} ·{' '}
                    Próximo: <span className="font-medium text-primary-700 dark:text-sky-400">
                      {formatDateES(client.next_maintenance_date)}
                    </span>
                  </p>
                </button>
                <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-gray-300 dark:text-gray-600" />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <a
                  href={telHref(client.phone)}
                  className="flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs text-gray-700 transition-colors hover:bg-gray-50 dark:border-white/10 dark:text-gray-300 dark:hover:bg-white/8"
                >
                  <Phone className="h-3 w-3" /> {client.phone}
                </a>
                <a
                  href={whatsappHref(client.phone)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs text-gray-700 transition-colors hover:bg-gray-50 dark:border-white/10 dark:text-gray-300 dark:hover:bg-white/8"
                >
                  <MessageCircle className="h-3 w-3" /> WhatsApp
                </a>
                <div className="ml-auto flex gap-2">
                  <button
                    onClick={() => setEditClient(client)}
                    className="text-xs text-primary-600 hover:underline dark:text-sky-400"
                  >
                    Editar
                  </button>
                  <button
                    onClick={() => { setRemovalMode('future'); setRemovalError(null); setConfirmDeactivate(client) }}
                    className="text-xs text-red-500 hover:underline dark:text-red-400"
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal nuevo cliente */}
      {showForm && (
        <ClientForm
          onSubmit={handleCreate}
          onCancel={() => setShowForm(false)}
        />
      )}

      {/* Modal editar cliente */}
      {editClient && (
        <ClientForm
          initial={editClient}
          onSubmit={handleEdit}
          onCancel={() => setEditClient(null)}
        />
      )}

      {/* Confirm deactivate */}
      {confirmDeactivate && (
        <Modal title="Eliminar cliente" onClose={() => setConfirmDeactivate(null)} busy={removing}>
          <div className="p-6 space-y-4">
            <p className="text-sm text-gray-600">Se quitará a <strong>{confirmDeactivate.full_name}</strong> de tus clientes activos. ¿Qué quieres hacer con sus citas?</p>
            <fieldset disabled={removing} className="space-y-2">
              <legend className="sr-only">Citas del cliente</legend>
              {([
                ['keep','Conservar todas las citas'],
                ['future','Borrar futuras y conservar historial'],
                ['past','Borrar historial y conservar futuras'],
                ['all','Borrar todas las citas'],
              ] as const).map(([value,label]) => (
                <label key={value} className="flex items-center gap-3 p-3 border border-gray-200 rounded-xl text-sm text-gray-900 cursor-pointer">
                  <input type="radio" name="removal-mode" value={value} checked={removalMode===value} onChange={() => setRemovalMode(value)} />
                  {label}
                </label>
              ))}
            </fieldset>
            <p className="text-xs text-gray-500">Las completadas siempre forman parte del historial. Las demás se clasifican por fecha y hora de Puerto Rico; las de hoy sin hora son futuras. Si conservas citas, se guardará su ficha para identificarlas, pero no se crearán nuevos mantenimientos automáticos.</p>
            <p className="text-sm text-red-600">Las citas seleccionadas se borrarán también de Google Calendar. El borrado no se puede deshacer.</p>
            {removalError && <p role="alert" className="text-sm text-red-600">{removalError}</p>}
            <div className="flex gap-3">
              <button disabled={removing} onClick={() => setConfirmDeactivate(null)} className="flex-1 py-2.5 border border-gray-300 rounded-xl text-sm font-medium">Cancelar</button>
              <button disabled={removing} onClick={handleDeactivate} className="flex-1 py-2.5 bg-red-600 text-white rounded-xl text-sm font-semibold disabled:opacity-50">{removing ? 'Eliminando…' : 'Eliminar cliente'}</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
