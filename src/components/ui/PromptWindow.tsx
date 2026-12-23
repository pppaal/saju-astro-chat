'use client'

import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import { TextField } from '@/components/site/Field'
import type { PromptWindowProps } from './PromptModal'

type OneLineProps = Extract<PromptWindowProps, { mode: 'prompt' }>

/** What PromptModal opens. */
export default function PromptWindow(props: PromptWindowProps) {
  if (props.mode === 'prompt') return <OneLine {...props} />
  const { title, message, confirmLabel, cancelLabel, onConfirm, onClose } = props
  return (
    <Dialog
      title={title}
      text={message}
      onClose={onClose}
      actions={
        <>
          <Button onClick={() => onConfirm()}>{confirmLabel}</Button>
          <Button kind="second" onClick={onClose}>
            {cancelLabel}
          </Button>
        </>
      }
    />
  )
}

function OneLine(props: OneLineProps) {
  const { title, message, inputLabel, initialValue, confirmLabel, cancelLabel } = props
  const form = useId()
  const field = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState(initialValue ?? '')
  const line = value.trim()

  // A moment after the window took the focus, or closing it could not give the focus back.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      field.current?.focus()
      field.current?.select()
    }, 30)
    return () => window.clearTimeout(timer)
  }, [])

  const save = (event: FormEvent) => {
    event.preventDefault()
    if (line) props.onConfirm(line)
  }

  return (
    <Dialog
      title={title}
      text={message}
      onClose={props.onClose}
      actions={
        <>
          <Button type="submit" form={form} disabled={!line}>
            {confirmLabel}
          </Button>
          <Button kind="second" onClick={props.onClose}>
            {cancelLabel}
          </Button>
        </>
      }
    >
      <form id={form} onSubmit={save}>
        <TextField
          ref={field}
          label={inputLabel}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          maxLength={120}
          autoComplete="off"
        />
      </form>
    </Dialog>
  )
}
