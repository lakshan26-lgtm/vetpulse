import { useState, type ReactNode } from 'react'
import { DropdownMenu as Menu } from 'radix-ui'
import {
  ChevronDown,
  ChevronRight,
  PanelLeft,
  Menu as Bars,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { Logo } from './brand'
import { Drawer } from './overlays'
import { ThemeToggle } from './theme'
import { Button, IconButton } from './button'
import { Card } from './elements'
export function AuthenticationLayout({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <Card className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <Logo />
          <ThemeToggle />
        </div>
        {children}
      </Card>
    </main>
  )
}
type ShellProps = {
  children: ReactNode
  links: { label: string; href?: string; icon: LucideIcon }[]
  current: string
  user: string
  actions: Record<string, () => void>
}
export function PortalLayout({
  title,
  children,
  links,
  user,
  current,
  actions,
}: ShellProps & { title: string }) {
  const [collapsed, collapse] = useState(false)
  const [open, setOpen] = useState(false)
  function navigation(small: boolean) {
    return (
      <nav aria-label="Sections" className="grid gap-1">
        {links.map(({ label, href, icon: Icon }) =>
          !href ? (
            <button
              key={label}
              disabled
              title={label + ' · Coming soon'}
              className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground"
            >
              <Icon size={18} aria-hidden />
              <span className={small ? 'sr-only' : ''}>{label}</span>
              <span className={small ? 'sr-only' : 'ml-auto text-xs'}>
                Soon
              </span>
            </button>
          ) : (
            <a
              key={href}
              href={href}
              aria-current={current === label ? 'location' : undefined}
              onClick={() => setOpen(false)}
              className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-muted-foreground hover:bg-muted aria-current:bg-muted aria-current:text-primary"
            >
              <Icon size={18} aria-hidden />
              <span className={small ? 'sr-only' : ''}>{label}</span>
            </a>
          ),
        )}
      </nav>
    )
  }
  return (
    <div className="flex min-h-dvh">
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-card focus:p-4"
        href="#content"
      >
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-dvh shrink-0 overflow-auto border-r border-line bg-card p-4 lg:block">
        <div className={collapsed ? 'w-11' : 'w-52'}>
          {!collapsed && (
            <div className="px-3 pt-2 pb-8">
              <Logo />
              <p className="mt-9 text-xs font-bold uppercase tracking-widest text-muted-foreground">
                {title}
              </p>
            </div>
          )}
          {navigation(collapsed)}
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="flex items-center gap-2 border-b border-line bg-card px-3 py-3 sm:px-6">
          <div className="hidden lg:block">
            <IconButton
              label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
              onClick={() => collapse(!collapsed)}
            >
              <PanelLeft size={19} />
            </IconButton>
          </div>
          <div className="lg:hidden">
            <Drawer
              open={open}
              onOpenChange={setOpen}
              title={title}
              description="Choose a section"
              trigger={
                <IconButton label="Open navigation">
                  <Bars />
                </IconButton>
              }
            >
              {navigation(false)}
            </Drawer>
          </div>
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-2 text-sm"
          >
            <span className="hidden items-center gap-2 text-muted-foreground sm:flex">
              {title}
              <ChevronRight size={15} />
            </span>
            <strong aria-current="page">{current}</strong>
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <Menu.Root>
              <Menu.Trigger asChild>
                <Button
                  variant="ghost"
                  aria-label={user + ' User menu'}
                  className="px-2"
                >
                  <UserRound size={18} />
                  <span className="hidden max-w-40 truncate sm:block">
                    {user}
                  </span>
                  <ChevronDown size={14} />
                </Button>
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Content
                  align="end"
                  className="z-50 min-w-44 rounded-xl border border-line bg-card p-2 shadow-lg"
                >
                  <Menu.Label className="p-2 text-sm font-bold">
                    {user}
                  </Menu.Label>
                  {Object.entries(actions).map(([name, action]) => (
                    <Menu.Item
                      className="cursor-pointer rounded-lg p-3 text-sm data-highlighted:bg-muted"
                      key={name}
                      onSelect={action}
                    >
                      {name}
                    </Menu.Item>
                  ))}
                </Menu.Content>
              </Menu.Portal>
            </Menu.Root>
          </div>
        </header>
        <main
          tabIndex={-1}
          id="content"
          className="mx-auto max-w-6xl p-4 sm:p-8 lg:p-10"
        >
          {children}
        </main>
      </div>
    </div>
  )
}
export function SuperAdminLayout(props: ShellProps) {
  return <PortalLayout {...props} title="Super Admin" />
}
export function HospitalAdminLayout(props: ShellProps) {
  return <PortalLayout {...props} title="Hospital Admin" />
}
export function VeterinaryStaffLayout(props: ShellProps) {
  return <PortalLayout {...props} title="Veterinary staff" />
}
