'use client'

import { signOut } from 'next-auth/react'
import { useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import { TextField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import { clearClientCache } from '@/lib/auth/clearClientCache'
import { logger } from '@/lib/logger'
import { PROFILE_WORDS } from '../words'

interface AccountSectionProps {
  locale: SiteLocale
  email: string | null | undefined
  /** What would be lost with it, if we know. */
  credits: number | undefined
}

/** Deleting the account: easy to find, and nothing happens until the e-mail address is typed in. */
export function AccountSection(props: AccountSectionProps) {
  const w = PROFILE_WORDS[props.locale].account
  const [open, setOpen] = useState(false)
  return (
    <Section title={w.title} lead={w.lead}>
      <Button kind="second" onClick={() => setOpen(true)}>
        {w.delete}
      </Button>
      {open && <DeleteWindow {...props} onClose={() => setOpen(false)} />}
    </Section>
  )
}

function DeleteWindow({
  locale,
  email,
  credits,
  onClose,
}: AccountSectionProps & { onClose: () => void }) {
  const w = PROFILE_WORDS[locale].account
  const formId = useId()
  const [typed, setTyped] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // 계정 삭제 확인 문구: 이메일이 있으면 이메일, 없으면 "DELETE".
  const expected = email || 'DELETE'
  const matches = typed.trim().toLowerCase() === expected.toLowerCase()

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!matches) return
    setDeleting(true)
    setError(null)
    try {
      const res = await fetch('/api/me/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: typed.trim() }),
      })
      if (res.ok) {
        // Nothing of this visitor may stay in the caches of this device.
        await clearClientCache()
        await signOut({ callbackUrl: '/' })
        return
      }
      const data = await res.json().catch(() => null)
      setError(data?.error?.code === 'VALIDATION_ERROR' ? w.mismatch : w.failed)
    } catch (err) {
      logger.warn('[profile] account delete failed', err)
      setError(w.failed)
    }
    setDeleting(false)
  }

  return (
    <Dialog
      title={w.ask}
      text={credits ? `${w.askText} ${w.creditsLeft(credits)}` : w.askText}
      onClose={() => !deleting && onClose()}
      actions={
        <>
          <Button
            type="submit"
            form={formId}
            disabled={!matches}
            busy={deleting}
            busyLabel={w.busy}
          >
            {w.yes}
          </Button>
          <Button kind="second" disabled={deleting} onClick={onClose}>
            {w.no}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={(event) => void submit(event)}>
        <TextField
          label={w.type(expected)}
          value={typed}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          error={error ?? undefined}
          onChange={(event) => {
            setTyped(event.target.value)
            setError(null)
          }}
        />
      </form>
    </Dialog>
  )
}
