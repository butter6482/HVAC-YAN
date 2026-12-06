import { ChevronDown, Monitor, Moon, Sun } from 'lucide-react'
import { useTheme, type Theme } from './ThemeProvider'

export function ThemeToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme()
  const Icon = theme === 'system' ? Monitor : resolvedTheme === 'dark' ? Moon : Sun
  return (
    <label className="theme-toggle relative inline-flex h-11 shrink-0 items-center rounded-2xl border border-gray-200 text-gray-700"
      title={resolvedTheme === 'dark' ? 'Midnight Glass' : 'Ice Glass'}>
      <Icon size={16} aria-hidden="true" className="pointer-events-none absolute left-3 text-secondary" />
      <select aria-label="Tema de apariencia" value={theme} onChange={event => setTheme(event.target.value as Theme)}
        className="h-full cursor-pointer appearance-none rounded-2xl pl-9 pr-8 text-xs font-semibold">
        <option value="light">Claro</option>
        <option value="dark">Oscuro</option>
        <option value="system">Sistema</option>
      </select>
      <ChevronDown size={13} aria-hidden="true" className="pointer-events-none absolute right-3 text-gray-500" />
    </label>
  )
}
