import { NavLink } from 'react-router-dom'
import { Moon, Sun } from 'lucide-react'
import { useTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'

export function Header() {
  const { theme, toggle } = useTheme()
  const link = ({ isActive }: { isActive: boolean }) =>
    cn('rounded-lg px-3 py-1.5 text-sm transition-colors', isActive ? 'bg-surface text-fg' : 'text-muted hover:text-fg')
  return (
    <header className="sticky top-0 z-20 border-b border-line/70 bg-bg/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4">
        <NavLink to="/" className="mr-2 flex items-center gap-2 font-semibold tracking-tight">
          <img src="/favicon.svg" alt="" className="h-5 w-5" />
          <span>HyperTFT</span>
        </NavLink>
        <nav className="flex items-center gap-1">
          <NavLink to="/" end className={link}>Tier list</NavLink>
          <NavLink to="/builder" className={link}>Builder</NavLink>
        </nav>
        <div className="flex-1" />
        <button
          onClick={toggle}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className="grid h-9 w-9 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-fg"
        >
          {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
        </button>
      </div>
    </header>
  )
}
