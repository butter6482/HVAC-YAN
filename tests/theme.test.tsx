import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ThemeProvider, useTheme } from '@/components/ThemeProvider'
import { ThemeToggle } from '@/components/ThemeToggle'

function ThemeProbe() {
  const { theme, resolvedTheme, setTheme, toggleTheme } = useTheme()
  return <>
    <output>{theme}/{resolvedTheme}</output>
    <button onClick={() => setTheme('light')}>light</button>
    <button onClick={() => setTheme('dark')}>dark</button>
    <button onClick={() => setTheme('system')}>system</button>
    <button onClick={toggleTheme}>toggle</button>
    <ThemeToggle />
  </>
}

describe('glass theme preferences', () => {
  let host: HTMLDivElement
  let root: Root
  let media: MediaQueryList

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    // Node's experimental global storage can shadow jsdom's window storage.
    const frame = document.createElement('iframe')
    document.body.append(frame)
    vi.stubGlobal('localStorage', frame.contentWindow!.localStorage)
    frame.remove()
    localStorage.clear()
    document.documentElement.className = ''
    document.head.innerHTML = '<meta name="theme-color" content="#EEF4FA">'
    media = Object.assign(new EventTarget(), {
      matches: false, media: '(prefers-color-scheme: dark)', onchange: null,
      addListener: vi.fn(), removeListener: vi.fn(),
    }) as MediaQueryList
    vi.stubGlobal('matchMedia', () => media)
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
  })

  afterEach(() => {
    act(() => root.unmount())
    host.remove()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    document.documentElement.className = ''
    document.documentElement.removeAttribute('style')
    document.documentElement.removeAttribute('data-theme')
  })

  function mount() {
    act(() => root.render(<StrictMode><ThemeProvider><ThemeProbe /></ThemeProvider></StrictMode>))
  }

  function click(label: string) {
    const button = [...host.querySelectorAll('button')].find(item => item.textContent === label)!
    act(() => button.click())
  }

  function systemDark(matches: boolean) {
    Object.defineProperty(media, 'matches', { value: matches, configurable: true })
    act(() => media.dispatchEvent(new Event('change')))
  }

  it('defaults to system and follows operating-system changes live', () => {
    mount()
    expect(host.querySelector('output')?.textContent).toBe('system/light')
    systemDark(true)
    expect(host.querySelector('output')?.textContent).toBe('system/dark')
    expect(document.documentElement).toHaveClass('dark')
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute('content', '#081321')
    systemDark(false)
    expect(document.documentElement).not.toHaveClass('dark')
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute('content', '#EEF4FA')
  })

  it.each(['light', 'dark'] as const)('restores an explicit %s preference without following the OS', preference => {
    localStorage.setItem('hvac-theme', preference)
    mount()
    systemDark(true)
    expect(host.querySelector('output')?.textContent).toBe(`${preference}/${preference}`)
  })

  it('saves explicit selection and can return to following the system', () => {
    mount()
    click('dark')
    expect(localStorage.getItem('hvac-theme')).toBe('dark')
    expect(document.documentElement).toHaveClass('dark')
    click('system')
    expect(localStorage.getItem('hvac-theme')).toBe('system')
    expect(host.querySelector('output')?.textContent).toBe('system/light')
    systemDark(true)
    expect(host.querySelector('output')?.textContent).toBe('system/dark')
  })

  it('toggles from the resolved system theme to the opposite explicit theme', () => {
    Object.defineProperty(media, 'matches', { value: true, configurable: true })
    mount()
    click('toggle')
    expect(host.querySelector('output')?.textContent).toBe('light/light')
    click('toggle')
    expect(host.querySelector('output')?.textContent).toBe('dark/dark')
  })

  it('treats invalid stored values as system preferences', () => {
    localStorage.setItem('hvac-theme', 'sepia')
    mount()
    expect(host.querySelector('output')?.textContent).toBe('system/light')
  })

  it('keeps theme selection usable when storage is unavailable', () => {
    vi.spyOn(localStorage, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    mount()
    click('dark')
    expect(document.documentElement).toHaveClass('dark')
    expect(host.querySelector('output')?.textContent).toBe('dark/dark')
  })

  it('syncs changes and resets from another tab without reacting to unrelated keys', () => {
    mount()
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'hvac-theme', newValue: 'dark' })))
    expect(host.querySelector('output')?.textContent).toBe('dark/dark')
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'other', newValue: 'light' })))
    expect(host.querySelector('output')?.textContent).toBe('dark/dark')
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'hvac-theme', newValue: null })))
    expect(host.querySelector('output')?.textContent).toBe('system/light')
  })

  it('offers all three preferences through a labelled keyboard-native control', () => {
    mount()
    const select = host.querySelector('select')!
    expect(select).toHaveAccessibleName('Tema de apariencia')
    expect([...select.options].map(option => option.value)).toEqual(['light', 'dark', 'system'])
    act(() => {
      select.value = 'dark'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(host.querySelector('output')?.textContent).toBe('dark/dark')
    expect(select.value).toBe('dark')
  })

  it('removes system listeners on unmount', () => {
    const remove = vi.spyOn(media, 'removeEventListener')
    mount()
    const callsBeforeUnmount = remove.mock.calls.length
    act(() => root.unmount())
    expect(remove.mock.calls.length).toBe(callsBeforeUnmount + 1)
    root = createRoot(host)
  })
})
