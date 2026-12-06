import { useState } from 'react'
import type { Client, ClientInsert } from '@/types'
import { FREQUENCY_OPTIONS } from '@/types'
import { X } from 'lucide-react'

interface Props {
  initial?: Client
  onSubmit: (data: ClientInsert) => Promise<{ error: string | null }>
  onCancel: () => void
}

const EMPTY: ClientInsert = {
  full_name: '',
  phone: '',
  email: null,
  address: '',
  equipment_count: 1,
  maintenance_frequency_months: 3,
  last_maintenance_date: new Date().toISOString().slice(0, 10),
  next_maintenance_date: '', // se calcula automáticamente
  notes: null,
  is_active: true,
}

export function ClientForm({ initial, onSubmit, onCancel }: Props) {
  const [form, setForm] = useState<ClientInsert>(initial ?? EMPTY)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = (field: keyof ClientInsert) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const val = e.target.type === 'number' ? Number(e.target.value) : e.target.value || null
    setForm(prev => ({ ...prev, [field]: val }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    // next_maintenance_date se calcula en el hook, no aquí
    const { error: err } = await onSubmit(form)
    if (err) {
      setError(err)
      setLoading(false)
    }
    // Si no hay error el padre cierra el formulario
  }

  const isEdit = !!initial

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-100 sticky top-0 bg-white z-10">
          <h2 className="text-lg font-semibold text-gray-900">
            {isEdit ? 'Editar cliente' : 'Nuevo cliente'}
          </h2>
          <button onClick={onCancel} className="p-2 rounded-lg hover:bg-gray-100">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
              {error}
            </div>
          )}

          {/* Nombre */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Nombre completo <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={200}
              value={form.full_name}
              onChange={set('full_name')}
              placeholder="Juan Pérez"
              className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>

          {/* Teléfono */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Teléfono <span className="text-red-500">*</span>
            </label>
            <input
              type="tel"
              required
              value={form.phone}
              onChange={set('phone')}
              placeholder="787-555-1234"
              className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>

          {/* Email */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Correo electrónico <span className="text-gray-400 font-normal">(opcional)</span>
            </label>
            <input
              type="email"
              value={form.email ?? ''}
              onChange={set('email')}
              placeholder="juan@ejemplo.com"
              className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>

          {/* Dirección */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Dirección <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={form.address}
              onChange={set('address')}
              placeholder="Calle 1 #2, Urb. El Señorial, San Juan, PR 00901"
              className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>

          {/* Aires y frecuencia en fila */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Cantidad de aires <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                required
                min={1}
                max={50}
                value={form.equipment_count}
                onChange={set('equipment_count')}
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Frecuencia <span className="text-red-500">*</span>
              </label>
              <select
                value={form.maintenance_frequency_months}
                onChange={e => setForm(prev => ({ ...prev, maintenance_frequency_months: Number(e.target.value) }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                {FREQUENCY_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Fecha último mantenimiento */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Fecha del último mantenimiento / instalación <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              required
              value={form.last_maintenance_date}
              onChange={set('last_maintenance_date')}
              className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
            <p className="text-xs text-gray-400 mt-1">
              La próxima fecha se calculará automáticamente.
            </p>
          </div>

          {/* Notas */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Notas <span className="text-gray-400 font-normal">(opcional)</span>
            </label>
            <textarea
              rows={3}
              value={form.notes ?? ''}
              onChange={set('notes')}
              placeholder="Acceso por portón lateral, llamar antes de llegar…"
              className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
            />
          </div>

          {/* Botones */}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 py-3 border border-gray-300 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 py-3 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 rounded-xl text-sm font-semibold text-white"
            >
              {loading ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Registrar cliente'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
