import { Moon, Sun } from 'lucide-react'
import { useTheme } from './ThemeProvider'

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme()
  const label = theme === 'light' ? 'Activar modo oscuro' : 'Activar modo claro'
  return (
    <button type="button" onClick={toggleTheme} aria-label={label} title={label} aria-pressed={theme === 'dark'}
      className="theme-toggle flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-700 hover:text-primary-600">
      {theme === 'light' ? <Moon size={19} /> : <Sun size={19} />}
    </button>
  )
}
