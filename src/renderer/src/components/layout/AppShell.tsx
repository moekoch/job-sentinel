import React, { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { LayoutDashboard, Briefcase, Search, Tag, Plug, Bell, History, FileText, Settings, Play, Loader2, ChevronLeft, ChevronRight, Zap, Moon, Sun, Monitor } from 'lucide-react'
import { cn } from '../../lib/utils'
import { scannerApi, dashboardApi, ipcEvents } from '../../lib/ipc'
import { useTheme } from '../../providers/ThemeProvider'
import { useToast } from '../../providers/ToastProvider'
import { Button } from '../ui/Button'
import { Badge } from '../ui/Badge'
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '../ui/Tooltip'

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/jobs', label: 'Jobs', icon: Briefcase },
  { to: '/profiles', label: 'Search Profiles', icon: Search },
  { to: '/keywords', label: 'Keywords', icon: Tag },
  { to: '/providers', label: 'Providers', icon: Plug },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/history', label: 'Scan History', icon: History },
  { to: '/logs', label: 'Logs', icon: FileText },
  { to: '/settings', label: 'Settings', icon: Settings }
]

export function AppShell({ children }: { children: React.ReactNode }): React.ReactElement {
  const [collapsed, setCollapsed] = useState(false)
  const [isScanning, setIsScanning] = useState(false)
  const { theme, setTheme } = useTheme()
  const { success, error } = useToast()
  const queryClient = useQueryClient()

  const { data: scannerState } = useQuery({ queryKey: ['scanner:state'], queryFn: scannerApi.getState, refetchInterval: 5000 })
  const { data: dashboardStats } = useQuery({ queryKey: ['dashboard', 'stats', 'badges'], queryFn: dashboardApi.getStats, refetchInterval: 30_000 })

  useEffect(() => {
    const unsubStart = ipcEvents.on('scanner:scanStarted', () => setIsScanning(true))
    const unsubEnd = ipcEvents.on('scanner:scanCompleted', () => { setIsScanning(false); void queryClient.invalidateQueries({ queryKey: ['scanner:state'] }) })
    return () => { unsubStart(); unsubEnd() }
  }, [queryClient])

  const manualScanMutation = useMutation({
    mutationFn: scannerApi.triggerManual,
    onSuccess: () => success('Scan started', 'Checking all enabled providers for new jobs'),
    onError: (err) => error('Scan failed', err instanceof Error ? err.message : 'Unknown error')
  })

  useEffect(() => {
    const handler = (): void => { manualScanMutation.mutate() }
    window.addEventListener('job-sentinel:manual-scan', handler)
    return () => window.removeEventListener('job-sentinel:manual-scan', handler)
  }, [manualScanMutation])

  const newMatchesBadge = dashboardStats?.newMatches ?? 0
  const nextTheme = (): void => { const cycle: Record<typeof theme, typeof theme> = { light: 'dark', dark: 'system', system: 'light' }; setTheme(cycle[theme]) }
  const ThemeIcon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor

  return (
    <TooltipProvider>
      <div className="flex h-screen bg-background overflow-hidden">
        <aside className={cn('flex flex-col border-r border-sidebar-border bg-sidebar transition-all duration-200 ease-in-out shrink-0', collapsed ? 'w-14' : 'w-56')}>
          <div className="flex items-center gap-2.5 px-3 py-4 border-b border-sidebar-border">
            <div className="shrink-0 w-7 h-7 rounded-md bg-primary/20 flex items-center justify-center">
              <Zap className="h-4 w-4 text-primary" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-sm font-semibold text-sidebar-foreground truncate">Job Sentinel</p>
                <p className="text-2xs text-sidebar-foreground/50 truncate">{isScanning ? 'Scanning...' : scannerState?.isRunning ? 'Active' : 'Idle'}</p>
              </div>
            )}
            <button onClick={() => setCollapsed((c) => !c)} className="ml-auto shrink-0 text-sidebar-foreground/40 hover:text-sidebar-foreground transition-colors">
              {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronLeft className="h-3.5 w-3.5" />}
            </button>
          </div>

          <nav className="flex-1 px-2 py-3 space-y-0.5 overflow-y-auto">
            {NAV_ITEMS.map((item) => (
              <SidebarNavItem key={item.to} item={{ ...item, badge: item.to === '/jobs' && newMatchesBadge > 0 ? newMatchesBadge : undefined }} collapsed={collapsed} />
            ))}
          </nav>

          <div className="px-2 py-3 border-t border-sidebar-border space-y-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <button onClick={() => manualScanMutation.mutate()} disabled={isScanning || manualScanMutation.isPending} className={cn('w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-colors disabled:opacity-50 disabled:cursor-not-allowed', collapsed && 'justify-center')}>
                  {isScanning ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-400" /> : <Play className="h-4 w-4 shrink-0 text-green-400" />}
                  {!collapsed && <span className="text-sm">{isScanning ? 'Scanning...' : 'Scan Now'}</span>}
                </button>
              </TooltipTrigger>
              {collapsed && <TooltipContent side="right">Scan Now (⌘⇧S)</TooltipContent>}
            </Tooltip>
            <Tooltip>
              <TooltipTrigger asChild>
                <button onClick={nextTheme} className={cn('w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sidebar-foreground/50 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-colors', collapsed && 'justify-center')}>
                  <ThemeIcon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span className="text-sm capitalize">{theme} mode</span>}
                </button>
              </TooltipTrigger>
              {collapsed && <TooltipContent side="right">Toggle theme</TooltipContent>}
            </Tooltip>
          </div>
        </aside>

        <main className="flex-1 overflow-hidden flex flex-col min-w-0">{children}</main>
      </div>
    </TooltipProvider>
  )
}

function SidebarNavItem({ item, collapsed }: { item: { to: string; label: string; icon: React.ElementType; badge?: number }; collapsed: boolean }): React.ReactElement {
  const Icon = item.icon
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <NavLink to={item.to} className={({ isActive }) => cn('flex items-center gap-2.5 rounded-md px-2.5 py-2 transition-colors text-sm font-medium', isActive ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent/50', collapsed && 'justify-center')}>
          <Icon className="h-4 w-4 shrink-0" />
          {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
          {!collapsed && item.badge && item.badge > 0 && <Badge variant="info" className="ml-auto text-2xs px-1.5 py-0.5">{item.badge > 99 ? '99+' : item.badge}</Badge>}
        </NavLink>
      </TooltipTrigger>
      {collapsed && <TooltipContent side="right">{item.label}{item.badge && item.badge > 0 ? ` (${item.badge})` : ''}</TooltipContent>}
    </Tooltip>
  )
}
