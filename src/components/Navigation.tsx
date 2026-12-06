import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Users, FileText, Settings } from 'lucide-react'

const NAV_ITEMS = [
  { to: '/',          label: 'Inicio',       Icon: LayoutDashboard },
  { to: '/clientes',  label: 'Clientes',     Icon: Users },
  { to: '/reportes',  label: 'Reportes',     Icon: FileText },
  { to: '/config',    label: 'Configuración', Icon: Settings },
]

/** Navegación inferior en móvil */
export function BottomNav() {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-gray-200 safe-area-pb md:hidden">
      <div className="flex">
        {NAV_ITEMS.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex-1 flex flex-col items-center gap-1 py-2.5 text-xs font-medium transition-colors ${
                isActive ? 'text-primary-600' : 'text-gray-500 hover:text-gray-900'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon className={`w-5 h-5 ${isActive ? 'stroke-primary-600' : ''}`} />
                <span>{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

/** Sidebar en escritorio */
export function Sidebar() {
  return (
    <aside className="hidden md:flex flex-col w-56 bg-white border-r border-gray-200 min-h-screen p-4">
      <div className="mb-8 px-2">
        <h1 className="text-lg font-bold text-primary-800">HVAC Manager</h1>
        <p className="text-xs text-gray-400 mt-0.5">Mantenimientos</p>
      </div>

      <nav className="flex flex-col gap-1">
        {NAV_ITEMS.map(({ to, label, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-primary-50 text-primary-700'
                  : 'text-gray-600 hover:bg-gray-100'
              }`
            }
          >
            <Icon className="w-4.5 h-4.5 w-5 h-5" />
            {label}
          </NavLink>
        ))}
      </nav>
    </aside>
  )
}
