'use client'

import { signOut } from 'next-auth/react'
import { useId, useState, type FormEvent } from 'react'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import { TextField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import { clearClientCache } from '@/lib/auth/clearClientCache'
import { AI_PROVIDER_COPY } from '@/lib/legal/aiProviderCopy'
import { logger } from '@/lib/logger'

const WORDS = {
  en: {
    title: 'Delete your account?',
    text: `Your profile, the people you saved, your readings, and your credits are deleted for good. We can’t bring them back. Payment records are kept for 5 years, because the law requires it. Links you’ve shared can work for up to 90 days. ${AI_PROVIDER_COPY.en}`,
    credits: (n: number) => ` You still have ${n} ${n === 1 ? 'credit' : 'credits'}.`,
    type: (words: string) => `To confirm, type ${words}`,
    yes: 'Delete forever',
    busy: 'Deleting…',
    no: 'Keep my account',
    mismatch: 'That doesn’t match. Type it exactly as it’s shown above.',
    failed: 'Your account wasn’t deleted. Wait a minute, then try again.',
    noAnswer:
      'We lost the connection, so we can’t tell whether your account was deleted. Try again. If it’s already gone, you’ll just be signed out.',
  },
  ko: {
    title: '정말 계정을 삭제할까요?',
    text: `프로필, 저장한 지인, 리딩, 크레딧이 모두 영구히 삭제되고 되돌릴 수 없어요. 결제 기록은 법에 따라 5년 동안 남고, 공유한 링크는 최대 90일까지 열려요. ${AI_PROVIDER_COPY.ko}`,
    credits: (n: number) => ` 아직 ${n}크레딧이 남아 있어요.`,
    type: (words: string) => `확인을 위해 ${words} 을(를) 입력해 주세요`,
    yes: '영구 삭제',
    busy: '삭제하는 중이에요',
    no: '계정 그대로 두기',
    mismatch: '확인 문구가 맞지 않아요. 위에 보이는 그대로 입력해 주세요.',
    failed: '계정을 삭제하지 못했어요. 1분 뒤에 다시 시도해 주세요.',
    noAnswer:
      '연결이 끊겨서 계정이 삭제됐는지 알 수 없어요. 다시 시도해 주세요. 이미 삭제됐다면 로그아웃만 돼요.',
  },
} as const

interface DeleteAccountWindowProps {
  locale: SiteLocale
  /** What has to be typed: the e-mail address, or DELETE for an account without one. */
  expected: string
  /** The credits that would be lost, if we know. */
  credits?: number
  onClose: () => void
}

export default function DeleteAccountWindow({
  locale,
  expected,
  credits,
  onClose,
}: DeleteAccountWindowProps) {
  const words = WORDS[locale]
  const form = useId()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const confirm = typed.trim()
  const matches = confirm.toLowerCase() === expected.toLowerCase()

  const deleteAccount = async (event: FormEvent) => {
    event.preventDefault()
    if (!matches) return
    setBusy(true)
    setError(undefined)
    try {
      const res = await fetch('/api/me/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm }),
      })
      if (!res.ok) {
        const code = (await res.json().catch(() => null))?.error?.code
        // NOT_FOUND: no such account any more. An earlier try got through, only its answer was lost.
        if (code !== 'NOT_FOUND') {
          setError(code === 'VALIDATION_ERROR' ? words.mismatch : words.failed)
          setBusy(false)
          return
        }
      }
    } catch (err) {
      logger.warn('[profile] account delete failed', err)
      setError(words.noAnswer)
      setBusy(false)
      return
    }
    // The account is gone. Purge the service worker's caches too, so nothing of it stays on the device.
    await clearClientCache()
    await signOut({ callbackUrl: '/' }).catch(() => window.location.assign('/'))
  }

  return (
    <Dialog
      title={words.title}
      text={credits ? words.text + words.credits(credits) : words.text}
      onClose={() => {
        if (!busy) onClose()
      }}
      actions={
        <>
          <Button type="submit" form={form} busy={busy} busyLabel={words.busy} disabled={!matches}>
            {words.yes}
          </Button>
          <Button kind="second" disabled={busy} onClick={onClose}>
            {words.no}
          </Button>
        </>
      }
    >
      <form id={form} onSubmit={(event) => void deleteAccount(event)}>
        <TextField
          label={words.type(expected)}
          error={error}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value)
            setError(undefined)
          }}
          readOnly={busy}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
      </form>
    </Dialog>
  )
}
