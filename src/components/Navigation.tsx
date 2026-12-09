import { NavLink, useLocation } from 'react-router-dom'
import { LayoutDashboard, Users, FileText, Settings, ArrowUpRight, CalendarDays } from 'lucide-react'
import { ThemeToggle } from './ThemeToggle'

const NAV_ITEMS = [
  { to: '/', label: 'Inicio', Icon: LayoutDashboard },
  { to: '/agenda', label: 'Agenda', Icon: CalendarDays },
  { to: '/clientes', label: 'Clientes', Icon: Users },
  { to: '/reportes', label: 'Reportes', Icon: FileText },
  { to: '/config', label: 'Config', Icon: Settings },
]

export function AppHeader() {
  const { pathname } = useLocation()
  const section = NAV_ITEMS.find(item => item.to === '/' ? pathname === '/' : pathname.startsWith(item.to))?.label ?? 'INNOVA AIR'
  return (
    <header className="app-header sticky z-30 flex min-h-20 items-center justify-between gap-3 border px-4 py-3 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <img src="/innova-logo.png" alt="" aria-hidden="true" className="h-10 w-10 shrink-0 rounded-2xl object-contain md:hidden" />
        <div>
          <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-gray-400 dark:text-gray-500 sm:text-[10px]">INNOVA AIR <span aria-hidden="true" className="hidden sm:inline">/</span> <span className="hidden sm:inline">AIRE ACONDICIONADO</span></p>
          <p className="mt-1 text-sm font-semibold tracking-tight text-gray-900 dark:text-white sm:text-base">{section}</p>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className="workspace-pill hidden items-center gap-2 rounded-full border px-3 py-2 text-[11px] font-medium text-gray-500 dark:text-gray-400 lg:flex">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-secondary" /> Tu negocio, en orden
        </span>
        <ThemeToggle />
      </div>
    </header>
  )
}

export function BottomNav() {
  return (
    <nav aria-label="Navegación principal móvil" className="bottom-nav fixed z-30 border md:hidden">
      <div className="flex gap-1 p-1.5">
        {NAV_ITEMS.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) =>
            `mobile-nav-link flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl px-1 text-[10px] font-semibold transition-colors ${isActive ? 'mobile-nav-active' : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'}`}>
            <Icon aria-hidden="true" size={20} strokeWidth={1.7} /><span>{label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

export function Sidebar() {
  return (
    <aside className="app-sidebar sticky hidden w-56 shrink-0 flex-col overflow-y-auto border p-4 md:flex lg:w-60 lg:p-5">
      <NavLink to="/" aria-label="INNOVA AIR CONDITION — Inicio" className="mb-10 mt-1 flex items-center gap-3 rounded-xl">
        <img src="/innova-logo.png" alt="INNOVA AIR CONDITION" className="h-11 w-11 shrink-0 rounded-xl object-contain" />
        <div>
          <p className="text-base font-extrabold tracking-tight text-gray-900 dark:text-white">INNOVA<span className="text-secondary"> AIR</span></p>
          <p className="mt-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-gray-400 dark:text-gray-500">Control de servicios</p>
        </div>
      </NavLink>
      <p className="mb-4 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400 dark:text-gray-500">Tu negocio</p>
      <nav aria-label="Navegación principal" className="flex flex-col gap-1.5">
        {NAV_ITEMS.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) =>
            `sidebar-link flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition-all ${isActive ? 'sidebar-active text-white shadow-sm' : 'text-gray-600 dark:text-gray-300 hover:bg-white/60 dark:hover:bg-white/8 hover:text-gray-900 dark:hover:text-white'}`}>
            <Icon aria-hidden="true" size={18} strokeWidth={1.8} />{label}
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-note mt-auto rounded-2xl border p-4">
        <img src="/innova-logo.png" alt="" aria-hidden="true" className="mb-3 h-7 w-7 object-contain" />
        <p className="text-sm font-bold text-gray-900 dark:text-white">Menos pendientes.<br />Más tranquilidad.</p>
        <p className="mt-2 text-xs leading-relaxed text-gray-500 dark:text-gray-400">Clientes, visitas y servicios en un solo lugar.</p>
        <NavLink to="/clientes" className="mt-4 flex min-h-8 items-center gap-1.5 text-xs font-semibold text-primary-600 dark:text-sky-400">Ver mis clientes <ArrowUpRight aria-hidden="true" size={14} /></NavLink>
      </div>
      <p className="mt-5 px-2 text-[10px] font-medium tracking-wider text-gray-400 dark:text-gray-600">INNOVA AIR · MANTENIMIENTOS</p>
    </aside>
  )
}
