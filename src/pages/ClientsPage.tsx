import { useState } from 'react'
import { Search, Plus, Phone, MessageCircle, ChevronRight, UserX } from 'lucide-react'
import { useClients } from '@/hooks/useClients'
import { ClientForm } from '@/components/ClientForm'
import { LoadingSpinner } from '@/components/LoadingSpinner'
import type { Client, ClientFormData } from '@/types'
import { formatDateES } from '@/utils/maintenance'
import { telHref, whatsappHref } from '@/utils/format'
import { ClientDetailPage } from './ClientDetailPage'
import { Modal } from '@/components/Modal'

export function ClientsPage() {
  const { clients, loading, error, createClient, updateClient, deactivateClient } = useClients(false)
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editClient, setEditClient] = useState<Client | null>(null)
  const [detailClient, setDetailClient] = useState<Client | null>(null)
  const [confirmDeactivate, setConfirmDeactivate] = useState<Client | null>(null)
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
    setNotice(result.warning ?? null)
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
    const result=await deactivateClient(confirmDeactivate.id)
    if (result.error) setNotice(result.error)
    else setConfirmDeactivate(null)
  }

  if (loading) return <LoadingSpinner />

  return (
    <div className="page-content max-w-5xl mx-auto p-4 sm:p-8 pb-28 sm:pb-28 md:pb-8 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div><h1 className="text-2xl font-extrabold text-gray-900">Tus clientes</h1><p className="mt-1 text-xs text-gray-500">El cuidado empieza por conocerlos.</p></div>
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-1.5 px-3 py-2 bg-primary-600 hover:bg-primary-700 rounded-xl text-sm font-semibold text-white"
        >
          <Plus className="w-4 h-4" /> Nuevo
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
          className="w-full border border-gray-200 rounded-xl pl-9 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
        />
      </div>

      {/* Lista */}
      {filtered.length === 0 ? (
        <div className="py-16 text-center text-gray-400">
          <UserX className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p className="text-sm">{search ? 'Sin resultados para esa búsqueda' : 'Aún no hay clientes registrados'}</p>
          {!search && (
            <button
              onClick={() => setShowForm(true)}
              className="mt-4 px-4 py-2 bg-primary-600 rounded-xl text-sm font-semibold text-white"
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
              className="bg-white rounded-xl border border-gray-100 p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  onClick={() => setDetailClient(client)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="font-semibold text-gray-900 text-sm">{client.full_name}</p>
                  <p className="text-xs text-gray-500 mt-0.5 truncate">{client.address || 'Sin dirección'}</p>
                  <p className="text-xs text-gray-400 mt-1">
                    {client.equipment_count} {client.equipment_count === 1 ? 'aire' : 'aires'} ·{' '}
                    Próximo: <span className="text-primary-700 font-medium">
                      {formatDateES(client.next_maintenance_date)}
                    </span>
                  </p>
                </button>
                <ChevronRight className="w-4 h-4 text-gray-300 mt-1 shrink-0" />
              </div>

              <div className="flex flex-wrap items-center gap-2 mt-3">
                <a
                  href={telHref(client.phone)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs text-gray-700 hover:bg-gray-50"
                >
                  <Phone className="w-3 h-3" /> {client.phone}
                </a>
                <a
                  href={whatsappHref(client.phone)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs text-gray-700 hover:bg-gray-50"
                >
                  <MessageCircle className="w-3 h-3" /> WhatsApp
                </a>
                <div className="ml-auto flex gap-2">
                  <button
                    onClick={() => setEditClient(client)}
                    className="text-xs text-primary-600 hover:underline"
                  >
                    Editar
                  </button>
                  <button
                    onClick={() => setConfirmDeactivate(client)}
                    className="text-xs text-red-500 hover:underline"
                  >
                    Desactivar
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
        <Modal title="Desactivar cliente" onClose={() => setConfirmDeactivate(null)}>
          <div className="p-6">
            <p className="text-sm text-gray-600 mb-5">
              Se desactivará a <strong>{confirmDeactivate.full_name}</strong>. El historial se conservará.
            </p>
            <div className="flex gap-3">
              <button onClick={() => setConfirmDeactivate(null)} className="flex-1 py-2.5 border border-gray-300 rounded-xl text-sm font-medium">Cancelar</button>
              <button onClick={handleDeactivate} className="flex-1 py-2.5 bg-red-600 text-white rounded-xl text-sm font-semibold">Desactivar</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
