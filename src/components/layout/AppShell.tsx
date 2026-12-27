import { Menu, Search, Settings, X } from 'lucide-react'
import { Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import logo from '../../assets/media/logo.png'
import { appBrand, navItems, visibleNavItems } from '../../config/nav'
import { useAuth } from '../../features/auth/AuthContext'
import { cn } from '../../lib/utils'
import { useOrganization } from '../../services/organization.service'
import { ErrorBoundary } from '../feedback/ErrorBoundary'
import { PageSkeleton } from '../feedback/Skeleton'
import { Button } from '../ui/button'
import { DialogClose, DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle, DialogTrigger } from '../ui/dialog'
import { Separator } from '../ui/separator'
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip'
import { CommandPalette } from './CommandPalette'
import { ThemeToggleButton } from './ThemeToggleButton'
import { UserMenu } from './UserMenu'

const sidebarSections = [
  { section: 'daily', label: 'Accesos principales', className: 'rounded-lg bg-sidebar-accent/70 p-1' },
  { section: undefined, label: 'Operativa', className: 'border-t border-sidebar-border/60 pt-2' },
  { section: 'settings', label: 'Configuración', className: 'mt-auto border-t border-sidebar-border/60 pt-2' },
] as const

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { profile, signOut } = useAuth()
  const { data: organization } = useOrganization()
  const items = visibleNavItems(profile?.role, profile)

  return (
    <div className="flex h-full flex-col bg-sidebar border-r border-sidebar-border/60">
      {/* Brand */}
      <div className="flex h-16 shrink-0 items-center gap-2 px-4">
        <Link to="/dashboard" onClick={onNavigate} className="focus-ring flex min-w-0 flex-1 items-center rounded-md transition-opacity hover:opacity-80">
          <img src={logo} alt={appBrand.name} className="h-auto max-h-10 w-full object-contain object-left brightness-0 dark:invert" />
        </Link>
        {onNavigate && (
          <DialogClose asChild>
            <Button variant="ghost" size="icon" className="shrink-0" aria-label="Cerrar menú"><X /></Button>
          </DialogClose>
        )}
      </div>

      <Separator className="mx-4 w-auto bg-sidebar-border/50" />

      {/* Nav */}
      <nav aria-label="Navegación principal" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-3">
        {sidebarSections.map(({ section, label, className }) => {
          const sectionItems = items.filter((item) => item.section === section)
          if (!sectionItems.length) return null
          return (
            <ul key={label} aria-label={label} className={cn('shrink-0 space-y-0.5', className)}>
              {sectionItems.map(({ href, label: itemLabel, icon: Icon, description }) => (
                <li key={href}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="block">
                        <NavLink
                          to={href}
                          onClick={onNavigate}
                          className={({ isActive }) => cn(
                            'focus-ring flex min-h-10 items-center gap-2.5 rounded-md px-2.5 text-sm outline-none transition-colors lg:min-h-9',
                            isActive
                              ? 'bg-sidebar-primary text-sidebar-primary-foreground font-semibold'
                              : section === 'daily'
                                ? 'font-semibold text-sidebar-foreground hover:bg-sidebar-accent'
                                : 'font-medium text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground',
                          )}
                        >
                          <Icon className="size-4 shrink-0" aria-hidden="true" />
                          <span className="min-w-0 flex-1 truncate">{itemLabel}</span>
                        </NavLink>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent side="right" sideOffset={8} className="max-w-56">
                      {description}
                    </TooltipContent>
                  </Tooltip>
                </li>
              ))}
            </ul>
          )
        })}
      </nav>

      {/* Footer — user menu */}
      <Separator className="mx-4 w-auto bg-sidebar-border/50" />
      <div className="m-3 flex items-center gap-2">
        <UserMenu
          fullName={profile?.full_name ?? ''}
          email={profile?.email ?? ''}
          role={profile?.role ?? 'viewer'}
          organizationName={organization?.name ?? ''}
          onLogout={signOut}
        />
      </div>
    </div>
  )
}

export function AppShell() {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const location = useLocation()
  const currentNav = navItems.find((item) => location.pathname.startsWith(item.href))

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setPaletteOpen((v) => !v)
      }
    }
    const desktop = window.matchMedia('(min-width: 64rem)')
    const closeMobileMenu = (event: MediaQueryListEvent) => {
      if (event.matches) setDrawerOpen(false)
    }
    window.addEventListener('keydown', handler)
    desktop.addEventListener('change', closeMobileMenu)
    return () => {
      window.removeEventListener('keydown', handler)
      desktop.removeEventListener('change', closeMobileMenu)
    }
  }, [])

  return (
    <DialogRoot open={drawerOpen} onOpenChange={setDrawerOpen}>
      <div className="h-dvh overflow-hidden bg-background">
        {/* Desktop sidebar */}
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
          <SidebarContent />
        </aside>

        {/* Mobile drawer via Radix Dialog */}
        <DialogPortal>
          <DialogOverlay className="animate-fade-in fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden" />
          <DialogContent
            aria-describedby={undefined}
            className="animate-slide-in-left fixed inset-y-0 left-0 z-50 w-64 max-w-[85vw] shadow-2xl shadow-black/10 lg:hidden"
          >
            <DialogTitle className="sr-only">Menú de navegación</DialogTitle>
            <SidebarContent onNavigate={() => setDrawerOpen(false)} />
          </DialogContent>
        </DialogPortal>

        <div className="flex h-dvh flex-col lg:pl-64">
          <header className="z-20 flex h-14 shrink-0 items-center gap-3 border-b border-border/60 bg-background/90 px-4 backdrop-blur-md">
            {/* Left — mobile menu + page title */}
            <div className="flex min-w-0 items-center gap-2">
              <DialogTrigger asChild>
                <Button variant="ghost" size="icon" className="lg:hidden shrink-0" aria-label="Abrir menú">
                  <Menu className="h-4 w-4" />
                </Button>
              </DialogTrigger>
              <h1 className="truncate text-sm font-semibold text-foreground">{currentNav?.label ?? 'Dashboard'}</h1>
            </div>

            {/* Center — search */}
            <div className="flex flex-1 justify-center">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="focus-ring hidden h-9 w-full max-w-xs cursor-text items-center gap-2 rounded-lg border border-border/60 bg-muted/50 px-3 text-sm text-muted-foreground transition-colors hover:bg-muted md:flex"
              >
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span className="flex-1 text-left">Buscar...</span>
                <kbd className="pointer-events-none flex h-5 select-none items-center rounded-md border border-border/60 bg-background px-1.5 font-mono text-[10px]">
                  ⌘K
                </kbd>
              </button>
            </div>
            <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />

            {/* Right — actions */}
            <div className="flex shrink-0 items-center gap-1">
              <ThemeToggleButton />
              {/* Mobile search */}
              <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setPaletteOpen(true)} aria-label="Buscar">
                <Search className="h-4 w-4" />
              </Button>
              {/* Settings shortcut */}
              <Button variant="ghost" size="icon" asChild aria-label="Ajustes">
                <Link to="/settings">
                  <Settings className="h-4 w-4" />
                </Link>
              </Button>
            </div>
          </header>

          <main className="mx-auto w-full min-h-0 max-w-screen-2xl flex-1 flex flex-col overflow-hidden p-4 md:p-6">
            <ErrorBoundary level="page">
              <Suspense fallback={<PageSkeleton />}>
                <Outlet />
              </Suspense>
            </ErrorBoundary>
          </main>
        </div>
      </div>
    </DialogRoot>
  )
}
