import { NavLink, useLocation } from 'react-router-dom'
import { LayoutDashboard, Users, FileText, Settings, CalendarDays, Bell, ChevronDown } from 'lucide-react'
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
    <aside className="sticky top-0 z-10 hidden h-screen w-64 shrink-0 p-3 md:block lg:w-72">
      <div className="relative flex h-full flex-col overflow-hidden rounded-3xl border border-[#009DFF]/40 bg-gradient-to-b from-[#0B1C32]/90 via-[#08121F]/92 to-[#0A1424]/92 shadow-[0_0_44px_-14px_rgb(0_157_255_/_0.6),inset_0_1px_0_rgb(255_255_255_/_0.07)] backdrop-blur-xl">
        <div aria-hidden="true" className="pointer-events-none absolute -left-20 -top-16 h-64 w-64 rounded-full bg-[#009DFF]/35 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-10 -left-24 h-80 w-64 rounded-full bg-[#FF8A00]/40 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 top-1/3 h-56 w-40 rounded-full bg-[#009DFF]/10 blur-3xl" />

        <NavLink to="/" aria-label="INNOVA AIR CONDITION — Inicio" className="relative block shrink-0 px-2 pb-1 pt-3">
          <img src="/brand/innova-wordmark.jpg" alt="INNOVA AIR CONDITION" width={560} height={295}
            className="sidebar-mask-fade h-auto w-full select-none object-contain mix-blend-screen" draggable={false} />
        </NavLink>

        <nav aria-label="Navegación principal" className="relative mt-2 flex flex-col gap-1.5 px-3">
          {NAV_ITEMS.map(({ to, label, Icon }) => {
            const isActive = to === '/' ? pathname === '/' : pathname.startsWith(to)
            return (
              <NavLink key={to} to={to} end={to === '/'}
                className={`group flex items-center gap-3 rounded-2xl px-4 py-3 text-[15px] font-semibold transition-all duration-200 ${
                  isActive
                    ? 'bg-gradient-to-r from-[#0A84FF] to-[#0A5FD0] text-white shadow-[0_0_26px_-4px_rgb(0_157_255_/_0.75),inset_0_1px_0_rgb(255_255_255_/_0.3)] ring-1 ring-[#5CC8FF]/60'
                    : 'text-[#CBD5E1] hover:bg-[#009DFF]/10 hover:text-white hover:ring-1 hover:ring-[#009DFF]/30'
                }`}>
                <Icon aria-hidden="true" size={20} strokeWidth={isActive ? 2.2 : 1.8}
                  className={isActive ? 'drop-shadow-[0_0_6px_rgb(255_255_255_/_0.6)]' : 'text-[#7DB8E8] group-hover:text-[#5CC8FF]'} />
                {label}
              </NavLink>
            )
          })}
        </nav>

        <div className="min-h-2 flex-1" />

        <div className="relative mx-3 mb-2 shrink [@media(max-height:780px)]:hidden">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-4 bottom-8 h-16 rounded-full bg-[#009DFF]/35 blur-2xl" />
          <img src="/brand/ac-unit.jpg" alt="" aria-hidden="true" width={420} height={416} loading="lazy"
            className="sidebar-mask-fade relative mx-auto h-auto w-[82%] select-none object-contain mix-blend-screen" draggable={false} />
          <p className="relative mt-1 text-center text-sm font-bold leading-tight text-white">Gestión Profesional</p>
          <p className="relative text-center text-xs text-[#94A3B8]">de Mantenimientos HVAC</p>
        </div>

        <div className="relative mx-3 mb-2 flex items-center justify-between rounded-xl border border-[#29435D]/70 bg-[#0A1A2F]/80 px-3 py-2.5">
          <span className="flex items-center gap-2 text-xs font-semibold text-white">
            <span className="h-2 w-2 rounded-full bg-green-400 shadow-[0_0_8px_#4ade80]" />Sistema Online
          </span>
          <span className="text-[10px] text-[#94A3B8]">v2.0.0</span>
        </div>

        <div className="relative border-t border-[#29435D]/50 p-3">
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
      </div>
    </aside>
  )
}
