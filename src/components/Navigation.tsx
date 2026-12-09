import { NavLink, useLocation } from 'react-router-dom'
import { LayoutDashboard, Users, FileText, Settings, CalendarDays, Bell, ChevronDown, Snowflake } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'

const NAV_ITEMS = [
  { to: '/', label: 'Inicio', Icon: LayoutDashboard },
  { to: '/agenda', label: 'Agenda', Icon: CalendarDays },
  { to: '/clientes', label: 'Clientes', Icon: Users },
  { to: '/reportes', label: 'Reportes', Icon: FileText },
  { to: '/config', label: 'Configuración', Icon: Settings },
]


export function AppHeader() {
  const { user } = useAuth()
  const initials = user?.email?.slice(0, 2).toUpperCase() ?? 'YN'

  return (
    <header className="sticky top-0 z-30 flex min-h-16 items-center justify-between gap-4 border-b border-[#29435D]/60 bg-[#080F19]/80 px-4 py-3 backdrop-blur-xl sm:px-6 md:hidden">
      <div className="flex items-center gap-3">
        <img src="/innova-logo.png" alt="" aria-hidden="true" className="h-8 w-8 shrink-0 rounded-xl object-contain" />
        <div>
          <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-[#009DFF]">INNOVA AIR</p>
          <p className="text-sm font-bold text-white">Mantenimientos</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#29435D]/60 bg-[#142437] text-[#94A3B8] transition hover:border-[#009DFF]/40 hover:text-white">
          <Bell size={16} />
        </button>
        <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#29435D]/60 bg-[#003B70] text-sm font-bold text-white">
          {initials}
        </div>
      </div>
    </header>
  )
}

export function BottomNav() {
  const { pathname } = useLocation()
  return (
    <nav aria-label="Navegación principal móvil" className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#29435D]/60 bg-[#080F19]/95 backdrop-blur-xl md:hidden">
      <div className="flex gap-0.5 p-1.5 pb-safe">
        {NAV_ITEMS.map(({ to, label, Icon }) => {
          const active = to === '/' ? pathname === '/' : pathname.startsWith(to)
          return (
            <NavLink key={to} to={to} end={to === '/'}
              className={`flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[9px] font-bold uppercase tracking-wide transition-all ${
                active ? 'bg-[#009DFF]/15 text-[#009DFF]' : 'text-[#94A3B8] hover:text-white'
              }`}>
              <Icon aria-hidden="true" size={19} strokeWidth={active ? 2 : 1.6} />
              <span>{label === 'Configuración' ? 'Config' : label}</span>
            </NavLink>
          )
        })}
      </div>
    </nav>
  )
}

export function Sidebar() {
  const { pathname } = useLocation()
  const { user } = useAuth()
  const initials = user?.email?.slice(0, 2).toUpperCase() ?? 'YN'

  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto border-r border-[#29435D]/50 bg-[#080F19]/95 backdrop-blur-xl md:flex lg:w-72">
      {/* Logo area */}
      <div className="px-5 pb-4 pt-6">
        <NavLink to="/" className="flex items-center gap-3 rounded-2xl">
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#009DFF] to-[#003B70] shadow-[0_6px_20px_-4px_rgb(0_157_255_/_0.5)]">
            <img src="/innova-logo.png" alt="INNOVA" className="h-8 w-8 object-contain" />
          </div>
          <div>
            <p className="text-base font-extrabold leading-none tracking-tight text-white">
              INNOVA <span className="text-[#009DFF]">AIR</span>
            </p>
            <p className="mt-1 text-[9px] font-bold uppercase tracking-[0.25em] text-[#94A3B8]">CONDITION</p>
          </div>
        </NavLink>
      </div>

      {/* Nav label */}
      <p className="mb-2 mt-2 px-6 text-[9px] font-bold uppercase tracking-[0.25em] text-[#94A3B8]/70">Menú principal</p>

      {/* Nav items */}
      <nav aria-label="Navegación principal" className="flex flex-col gap-1 px-3">
        {NAV_ITEMS.map(({ to, label, Icon }) => {
          const isActive = to === '/' ? pathname === '/' : pathname.startsWith(to)
          return (
            <NavLink key={to} to={to} end={to === '/'}
              className={`group flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold transition-all duration-200 ${
                isActive
                  ? 'bg-gradient-to-r from-[#009DFF]/20 to-[#003B70]/30 text-[#009DFF] shadow-[0_0_0_1px_rgb(0_157_255_/_0.3),_inset_0_1px_0_rgb(0_157_255_/_0.1)] ring-1 ring-[#009DFF]/25'
                  : 'text-[#94A3B8] hover:bg-[#142437] hover:text-white'
              }`}>
              <Icon aria-hidden="true" size={18} strokeWidth={isActive ? 2 : 1.7}
                className={isActive ? 'drop-shadow-[0_0_6px_rgb(0_157_255_/_0.6)]' : ''} />
              {label}
              {isActive && (
                <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#009DFF] shadow-[0_0_6px_#009DFF]" />
              )}
            </NavLink>
          )
        })}
      </nav>

      {/* Spacer */}
      <div className="flex-1" />

      {/* AC unit decoration */}
      <div className="mx-3 mb-3 overflow-hidden rounded-2xl border border-[#29435D]/50 bg-gradient-to-br from-[#142437] to-[#0A1A2F] p-4">
        <div className="mb-3 flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#009DFF]/15">
            <Snowflake size={16} className="text-[#009DFF]" />
          </div>
          <div>
            <p className="text-xs font-bold text-white">Sistema Online</p>
            <p className="text-[10px] text-[#94A3B8]">v2.0.0</p>
          </div>
          <span className="ml-auto flex h-2 w-2 rounded-full bg-green-400 shadow-[0_0_6px_#4ade80]" />
        </div>
        <p className="text-[10px] leading-relaxed text-[#94A3B8]">Gestión profesional de mantenimientos HVAC</p>
      </div>

      {/* User info */}
      <div className="border-t border-[#29435D]/40 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#003B70] to-[#005A9E] text-sm font-bold text-white">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{user?.email ?? 'Admin'}</p>
            <p className="text-[10px] text-[#94A3B8]">Administrador</p>
          </div>
          <ChevronDown size={14} className="text-[#94A3B8]" />
        </div>
      </div>
    </aside>
  )
}
