import React, { createContext, useCallback, useContext, useState } from 'react'
import * as RadixToast from '@radix-ui/react-toast'
import { X, CheckCircle, AlertCircle, Info } from 'lucide-react'
import { cn } from '../lib/utils'

type ToastType = 'success' | 'error' | 'info' | 'warning'
interface Toast { id: string; type: ToastType; title: string; description?: string; duration?: number }
interface ToastContextValue { toast: (options: Omit<Toast, 'id'>) => void; success: (title: string, description?: string) => void; error: (title: string, description?: string) => void; info: (title: string, description?: string) => void; warning: (title: string, description?: string) => void }
const ToastContext = createContext<ToastContextValue>({ toast: () => undefined, success: () => undefined, error: () => undefined, info: () => undefined, warning: () => undefined })

export function ToastProvider({ children }: { children: React.ReactNode }): React.ReactElement {
  const [toasts, setToasts] = useState<Toast[]>([])
  const addToast = useCallback((options: Omit<Toast, 'id'>): void => { const id = Math.random().toString(36).slice(2); setToasts((prev) => [...prev, { ...options, id }]) }, [])
  const removeToast = useCallback((id: string): void => { setToasts((prev) => prev.filter((t) => t.id !== id)) }, [])
  const value: ToastContextValue = { toast: addToast, success: (title, description) => addToast({ type: 'success', title, description }), error: (title, description) => addToast({ type: 'error', title, description, duration: 7000 }), info: (title, description) => addToast({ type: 'info', title, description }), warning: (title, description) => addToast({ type: 'warning', title, description }) }

  return (
    <ToastContext.Provider value={value}>
      <RadixToast.Provider swipeDirection="right">
        {children}
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onDismiss={() => removeToast(toast.id)} />
        ))}
        <RadixToast.Viewport className="fixed bottom-4 right-4 z-[9999] flex flex-col gap-2 w-[380px] max-w-[100vw]" />
      </RadixToast.Provider>
    </ToastContext.Provider>
  )
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }): React.ReactElement {
  const iconMap: Record<ToastType, React.ReactElement> = { success: <CheckCircle className="h-4 w-4 text-green-500" />, error: <AlertCircle className="h-4 w-4 text-red-500" />, warning: <AlertCircle className="h-4 w-4 text-yellow-500" />, info: <Info className="h-4 w-4 text-blue-500" /> }
  const borderMap: Record<ToastType, string> = { success: 'border-l-green-500', error: 'border-l-red-500', warning: 'border-l-yellow-500', info: 'border-l-blue-500' }
  return (
    <RadixToast.Root duration={toast.duration ?? 4000} onOpenChange={(open) => { if (!open) { onDismiss() } }} className={cn('bg-card border border-border rounded-lg shadow-lg border-l-4 p-4 flex items-start gap-3 data-[state=open]:animate-slide-in-right', borderMap[toast.type])}>
      <div className="mt-0.5 shrink-0">{iconMap[toast.type]}</div>
      <div className="flex-1 min-w-0">
        <RadixToast.Title className="text-sm font-semibold text-foreground leading-tight">{toast.title}</RadixToast.Title>
        {toast.description && <RadixToast.Description className="text-xs text-muted-foreground mt-0.5">{toast.description}</RadixToast.Description>}
      </div>
      <RadixToast.Close onClick={onDismiss} className="shrink-0 text-muted-foreground hover:text-foreground transition-colors"><X className="h-4 w-4" /></RadixToast.Close>
    </RadixToast.Root>
  )
}

export function useToast(): ToastContextValue { return useContext(ToastContext) }
