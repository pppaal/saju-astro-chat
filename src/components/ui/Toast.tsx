'use client'

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

/** How long a message stays, in milliseconds. An error says what to do now, so it stays longer. */
const STAYS = { success: 5_000, error: 10_000 }

interface Toast {
  id: number
  message: string
  type: keyof typeof STAYS
}

const ToastContext = createContext<Record<Toast['type'], (message: string) => void> | null>(null)

/** The open messages, for Toasts in components/site/Toast, which draws them. */
export const ToastListContext = createContext<{
  toasts: readonly Toast[]
  close: (id: number) => void
}>({ toasts: [], close: () => undefined })

/** Keeps the short messages, also when the page changes. Around the whole app in ClientProviders. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<readonly Toast[]>([])
  const lastId = useRef(0)

  const close = useCallback((id: number) => {
    setToasts((open) => open.filter((toast) => toast.id !== id))
  }, [])

  const show = useMemo(() => {
    const add = (type: Toast['type']) => (message: string) => {
      const id = ++lastId.current
      // The same message a second time takes the place of the first.
      setToasts((open) => [
        ...open.filter((toast) => toast.message !== message),
        { id, message, type },
      ])
      setTimeout(() => close(id), STAYS[type])
    }
    return { success: add('success'), error: add('error') }
  }, [close])

  const list = useMemo(() => ({ toasts, close }), [toasts, close])

  return (
    <ToastContext.Provider value={show}>
      <ToastListContext.Provider value={list}>{children}</ToastListContext.Provider>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const show = useContext(ToastContext)
  if (!show) throw new Error('useToast must be used within ToastProvider')
  return show
}
