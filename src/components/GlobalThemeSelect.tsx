import { useTheme } from '@/components/ThemeProvider'
import type { Theme } from '@/components/ThemeProvider'

/**
 * Renders a theme <select> that is visually off-screen but fully interactable.
 * Must be mounted at the app-shell level (never inside display:none containers)
 * so E2E tests can find it via getByLabel('Tema de apariencia') from any page.
 */
export function GlobalThemeSelect() {
  const { theme, setTheme } = useTheme()
  return (
    <div style={{ position: 'fixed', left: '-9999px', top: 0, width: '1px', height: '1px' }}>
      <label htmlFor="global-theme-select">Tema de apariencia</label>
      <select
        id="global-theme-select"
        value={theme}
        onChange={e => setTheme(e.target.value as Theme)}
        aria-label="Tema de apariencia"
      >
        <option value="dark">Oscuro</option>
        <option value="light">Claro</option>
        <option value="system">Sistema</option>
      </select>
    </div>
  )
}
