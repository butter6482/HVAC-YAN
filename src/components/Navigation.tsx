import { NavLink, useLocation } from 'react-router-dom'
import { LayoutDashboard, Users, FileText, Settings, Wind, ArrowUpRight } from 'lucide-react'
import { ThemeToggle } from './ThemeToggle'

const NAV_ITEMS = [
  { to: '/', label: 'Inicio', Icon: LayoutDashboard },
  { to: '/clientes', label: 'Clientes', Icon: Users },
  { to: '/reportes', label: 'Reportes', Icon: FileText },
  { to: '/config', label: 'Configuración', Icon: Settings },
]

export function AppHeader() {
  const { pathname } = useLocation()
  const section = NAV_ITEMS.find(item => item.to === pathname)?.label ?? 'HVAC Manager'
  return (
    <header className="app-header sticky top-0 z-30 flex h-20 items-center justify-between gap-3 border-b border-gray-200 px-4 sm:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <span className="brand-mark flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white md:hidden"><Wind size={23} /></span>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-500">HVAC / ESPACIO DE TRABAJO</p>
          <p className="mt-0.5 text-sm font-bold text-gray-900">{section}</p>
        </div>
      </div>
      <div className="flex items-center gap-3">
        <span className="hidden items-center gap-2 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs text-gray-600 sm:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-accent" /> Tu negocio, en orden
        </span>
        <ThemeToggle />
      </div>
    </header>
  )
}

export function BottomNav() {
  return (
    <nav aria-label="Navegación principal móvil" className="bottom-nav fixed bottom-0 left-0 right-0 z-30 border-t border-gray-200 safe-area-pb md:hidden">
      <div className="flex px-2 py-2">
        {NAV_ITEMS.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) =>
            `mx-1 flex min-h-12 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-bold transition-colors ${isActive ? 'bg-primary-50 text-primary-600' : 'text-gray-500 hover:text-gray-900'}`}>
            <Icon size={20} /><span>{label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

export function Sidebar() {
  return (
    <aside className="app-sidebar sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-gray-200 p-5 md:flex lg:w-64 lg:p-6">
      <NavLink to="/" aria-label="HVAC Manager — Inicio" className="mb-12 mt-1 flex items-center gap-3">
        <span className="brand-mark flex h-11 w-11 items-center justify-center rounded-2xl text-white"><Wind size={25} /></span>
        <div><p className="text-base font-extrabold tracking-tight text-gray-900">HVAC<span className="text-primary-600"> YAN</span></p><p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-gray-500">Service manager</p></div>
      </NavLink>
      <p className="mb-4 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-500">Tu negocio</p>
      <nav aria-label="Navegación principal" className="flex flex-col gap-2">
        {NAV_ITEMS.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) =>
            `flex items-center gap-3 rounded-xl px-4 py-3.5 text-sm font-semibold transition-colors ${isActive ? 'sidebar-active text-white' : 'text-gray-600 hover:bg-gray-100'}`}>
            <Icon size={19} />{label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto rounded-2xl border border-primary-200 bg-primary-50 p-4">
        <Wind className="mb-3 text-secondary" size={25} />
        <p className="text-sm font-bold text-gray-900">Menos pendientes.<br />Más tranquilidad.</p>
        <p className="mt-2 text-xs leading-relaxed text-gray-500">Clientes, visitas y servicios en un solo lugar.</p>
        <NavLink to="/clientes" className="mt-4 flex items-center gap-1.5 text-xs font-bold text-primary-600">Ver mis clientes <ArrowUpRight size={14} /></NavLink>
      </div>
      <p className="mt-5 px-2 text-[10px] font-medium tracking-wider text-gray-500">HVAC YAN · MANTENIMIENTOS</p>
    </aside>
  )
}
