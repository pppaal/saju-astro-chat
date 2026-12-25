'use client'

import { lazyWindow, LoadPageAgain } from '@/components/site/lazyWindow'

interface Shared {
  title: string
  message?: string
  confirmLabel: string
  cancelLabel: string
  onClose: () => void
  /** The button deletes something. Its words say so; it looks like every other button. */
  danger?: boolean
}

export type PromptWindowProps = Shared &
  (
    | { mode: 'confirm'; onConfirm: () => void }
    | {
        mode: 'prompt'
        /** Stands above the line to type in. */
        inputLabel: string
        initialValue?: string
        /** Gets the line without spaces around it, never an empty one. */
        onConfirm: (value: string) => void
      }
  )

export type PromptModalProps = { open: boolean } & PromptWindowProps

const PromptWindow = lazyWindow(() => import('./PromptWindow'), LoadPageAgain)

/**
 * The chat menus' "Rename" and "Delete": one line to type, or a yes and a no. In-app browsers block
 * window.prompt and window.confirm. For a new question use useDialog from components/site.
 */
export default function PromptModal({ open, ...window }: PromptModalProps) {
  return open ? <PromptWindow {...window} /> : null
}
