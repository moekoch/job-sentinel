import React from 'react'
import { Bell } from 'lucide-react'

export function NotificationsPage(): React.ReactElement {
  return (
    <div className="flex-1 overflow-auto p-6">
      <div className="flex items-center gap-3 mb-6">
        <Bell className="h-6 w-6 text-primary" />
        <h1 className="text-2xl font-bold text-foreground">Notification Settings</h1>
      </div>
      <div className="rounded-lg border border-border bg-card p-8 text-center">
        <Bell className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
        <h2 className="text-lg font-semibold text-foreground mb-2">Notification Settings</h2>
        <p className="text-muted-foreground">This page will be fully implemented in Phase 2.</p>
      </div>
    </div>
  )
}
