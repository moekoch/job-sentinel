import React, { createContext, useContext, useEffect, useState } from 'react'
import { settingsApi } from '../lib/ipc'

type Theme = 'light' | 'dark' | 'system'
type ResolvedTheme = 'light' | 'dark'

interface ThemeContextValue { theme: Theme; resolvedTheme: ResolvedTheme; setTheme: (theme: Theme) => void }
const ThemeContext = createContext<ThemeContextValue>({ theme: 'system', resolvedTheme: 'dark', setTheme: () => undefined })

export function ThemeProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const [theme, setThemeState] = useState<Theme>('dark')
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>('dark')

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    const resolve = (): ResolvedTheme => theme === 'system' ? (mediaQuery.matches ? 'dark' : 'light') : theme
    const update = (): void => {
      const resolved = resolve()
      setResolvedTheme(resolved)
      document.documentElement.classList.toggle('dark', resolved === 'dark')
    }
    update()
    mediaQuery.addEventListener('change', update)
    return () => mediaQuery.removeEventListener('change', update)
  }, [theme])

  useEffect(() => {
    settingsApi.get().then((settings) => { setThemeState(settings.theme) }).catch(() => { setThemeState('dark') })
  }, [])

  const setTheme = (newTheme: Theme): void => {
    setThemeState(newTheme)
    settingsApi.update({ theme: newTheme }).catch(() => undefined)
  }

  return <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue { return useContext(ThemeContext) }
