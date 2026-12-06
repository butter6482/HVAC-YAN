import { useState } from 'react'
import type { Client, ClientFormData } from '@/types'
import { FREQUENCY_OPTIONS } from '@/types'
import { X } from 'lucide-react'
import { calcLastMaintenanceDate, calcNextMaintenanceDate } from '@/utils/maintenance'

interface Props {
  initial?: Client
  onSubmit: (data: ClientFormData) => Promise<{ error: string | null }>
  onCancel: () => void
}

const EMPTY: ClientFormData = {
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
  initial_maintenance_price: null,
}

export function ClientForm({ initial, onSubmit, onCancel }: Props) {
  const [form, setForm] = useState<ClientFormData>(() => initial ?? {
    ...EMPTY,
    next_maintenance_date: calcNextMaintenanceDate(
      EMPTY.last_maintenance_date,
      EMPTY.maintenance_frequency_months,
    ),
  })
  const [dateMode, setDateMode] = useState<'last' | 'next'>('last')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const set = (field: keyof ClientFormData) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const val = e.target.type === 'number' ? Number(e.target.value) : e.target.value || null
    setForm(prev => ({ ...prev, [field]: val }))
  }

  function changeDateMode(mode: 'last' | 'next') {
    setDateMode(mode)
    setForm(prev => {
      if (mode === 'last') {
        const lastDate = prev.last_maintenance_date || new Date().toISOString().slice(0, 10)
        return {
          ...prev,
          last_maintenance_date: lastDate,
          next_maintenance_date: calcNextMaintenanceDate(lastDate, prev.maintenance_frequency_months),
        }
      }

      const nextDate = prev.next_maintenance_date || calcNextMaintenanceDate(
        prev.last_maintenance_date,
        prev.maintenance_frequency_months,
      )
      return {
        ...prev,
        next_maintenance_date: nextDate,
        last_maintenance_date: calcLastMaintenanceDate(nextDate, prev.maintenance_frequency_months),
      }
    })
  }

  function changeFrequency(value: number) {
    setForm(prev => dateMode === 'last'
      ? {
          ...prev,
          maintenance_frequency_months: value,
          next_maintenance_date: calcNextMaintenanceDate(prev.last_maintenance_date, value),
        }
      : {
          ...prev,
          maintenance_frequency_months: value,
          last_maintenance_date: calcLastMaintenanceDate(prev.next_maintenance_date, value),
        })
  }

  function changeMaintenanceDate(value: string) {
    setForm(prev => dateMode === 'last'
      ? {
          ...prev,
          last_maintenance_date: value,
          next_maintenance_date: calcNextMaintenanceDate(value, prev.maintenance_frequency_months),
        }
      : {
          ...prev,
          next_maintenance_date: value,
          last_maintenance_date: calcLastMaintenanceDate(value, prev.maintenance_frequency_months),
        })
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)

    // Mantener ambas fechas coherentes según el modo elegido.
    const dates = dateMode === 'last'
      ? {
          last_maintenance_date: form.last_maintenance_date,
          next_maintenance_date: calcNextMaintenanceDate(
            form.last_maintenance_date,
            form.maintenance_frequency_months,
          ),
        }
      : {
          last_maintenance_date: calcLastMaintenanceDate(
            form.next_maintenance_date,
            form.maintenance_frequency_months,
          ),
          next_maintenance_date: form.next_maintenance_date,
        }
    const { error: err } = await onSubmit({ ...form, ...dates })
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
                onChange={e => changeFrequency(Number(e.target.value))}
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
            <div className="grid grid-cols-2 gap-2 mb-3">
              <label className="flex items-center gap-2 border rounded-lg px-3 py-2 text-sm cursor-pointer">
                <input type="radio" name="maintenance-date-mode" checked={dateMode === 'last'} onChange={() => changeDateMode('last')} />
                Último mantenimiento
              </label>
              <label className="flex items-center gap-2 border rounded-lg px-3 py-2 text-sm cursor-pointer">
                <input type="radio" name="maintenance-date-mode" checked={dateMode === 'next'} onChange={() => changeDateMode('next')} />
                Próximo mantenimiento
              </label>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-gray-500 mb-1">Último / instalación</label>
                <input
                  type="date"
                  required
                  disabled={dateMode !== 'last'}
                  value={form.last_maintenance_date}
                  onChange={e => changeMaintenanceDate(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm disabled:bg-gray-100 disabled:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Próximo mantenimiento</label>
                <input
                  type="date"
                  required
                  disabled={dateMode !== 'next'}
                  value={form.next_maintenance_date}
                  onChange={e => changeMaintenanceDate(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm disabled:bg-gray-100 disabled:text-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>
            </div>
            <p className="text-xs text-gray-400 mt-1">
              La otra fecha se calcula automáticamente según la frecuencia. El mantenimiento pendiente se añadirá al calendario en amarillo.
            </p>
          </div>

          {!isEdit && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Precio de este mantenimiento ($) <span className="text-gray-400 font-normal">(opcional)</span>
              </label>
              <input
                type="number" min="0" step="0.01"
                value={form.initial_maintenance_price ?? ''}
                onChange={e => setForm(prev => ({ ...prev, initial_maintenance_price: e.target.value === '' ? null : Number(e.target.value) }))}
                placeholder="0.00"
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>
          )}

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
