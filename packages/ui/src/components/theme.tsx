import {
  useEffect,
  useState,
  createContext,
  useContext,
  type ReactNode,
} from 'react'
import { Sun, Moon } from 'lucide-react'
import { IconButton } from './button'
import { Toaster } from 'sonner'
const Theme = createContext({ dark: false, toggle: () => {} })
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(
    () => localStorage.getItem('theme') === 'dark',
  )
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  }, [dark])
  return (
    <Theme.Provider value={{ dark, toggle: () => setDark(!dark) }}>
      {children}
      <Toaster theme={dark ? 'dark' : 'light'} closeButton />
    </Theme.Provider>
  )
}
export function ThemeToggle() {
  const { dark, toggle } = useContext(Theme)
  return (
    <IconButton
      label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={toggle}
    >
      {dark ? <Sun size={19} /> : <Moon size={19} />}
    </IconButton>
  )
}
