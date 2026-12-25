'use client'

import { useId, useState, type FormEvent } from 'react'
import { useSession } from 'next-auth/react'
import {
  clearBirthInfo,
  getStoredBirthInfo,
  saveBirthInfo,
  type StoredBirthInfo,
} from '@/app/(main)/birthInfoStorage'
import { BirthFields, EMPTY_BIRTH } from '@/components/birth/paper/BirthFields'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import { TextField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import { useDialog } from '@/components/site/useDialog'
import { logger } from '@/lib/logger'
import { Problem } from './Problem'
import { cityLeftOpen, draftOf, SavedPeople, useSavedPeople, type KeptBirth } from './savedPeople'
import { CHAT_WORDS } from './words'
import styles from './chat.module.css'

export { savedPeopleReady } from './savedPeople'

export interface BirthWindowProps {
  locale: SiteLocale
  /**
   * The visitor's own birthday: kept on this device and in the account, and used on every page. That
   * of somebody else stays in this chat, or it would take the place of the visitor's.
   */
  own: boolean
  /** What stands in the fields at first. Without it: the visitor's saved birthday, or nothing. */
  start?: KeptBirth | null
  /** Questions were asked already. They were read from what stood here before, so a new chat begins. */
  restarts?: boolean
  onClose: () => void
  onSaved: (birth: StoredBirthInfo) => void
  /** The visitor's own birthday is gone from this device and from the account. */
  onDeleted?: () => void
}

/** One person's birthday: the visitor's, or that of somebody else to ask about. */
export default function BirthWindow({
  locale,
  own,
  start,
  restarts,
  onClose,
  onSaved,
  onDeleted,
}: BirthWindowProps) {
  const w = CHAT_WORDS[locale]
  const formId = useId()
  // While the session is still on its way, the account is asked too: a "no" from it does no harm.
  const account = useSession().status !== 'unauthenticated'
  const people = useSavedPeople(!own)
  const { ask, dialog } = useDialog(locale)
  const [kept] = useState(() => start ?? (own ? getStoredBirthInfo() : null))
  const [name, setName] = useState(kept?.name ?? '')
  const [birth, setBirth] = useState(() => (kept ? draftOf(kept) : EMPTY_BIRTH))
  /** Which saved person the fields were filled with. They start afresh with each. */
  const [from, setFrom] = useState<string>()
  const [problem, setProblem] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const { birthDate, birthTime, timeUnknown, gender, latitude, longitude, timeZone } = birth
    if (cityLeftOpen(birth)) return setProblem(w.pickCity)
    if (!gender) return
    const city = birth.city.trim() || undefined
    const info = {
      name: name.trim() || undefined,
      birthDate,
      birthTime: timeUnknown ? '00:00' : birthTime,
      birthTimeUnknown: timeUnknown,
      gender,
      city,
      latitude: city ? (latitude ?? undefined) : undefined,
      longitude: city ? (longitude ?? undefined) : undefined,
      timeZone: (city && timeZone) || undefined,
    }
    if (own) {
      setSaving(true)
      saveBirthInfo(info)
      if (account) {
        await tellAccount({
          ...(info.name ? { name: info.name } : {}),
          birthDate,
          birthTime: timeUnknown ? null : birthTime,
          // '00:00' can be a real midnight, so the flag says it.
          birthTimeUnknown: timeUnknown,
          gender,
          birthCity: city ?? null,
          latitude,
          longitude,
          tzId: info.timeZone ?? null,
        })
      }
    }
    onSaved({ ...info, savedAt: new Date().toISOString() })
  }

  const forget = async () => {
    if (!(await ask(w.deleteBirthAsk))) return
    clearBirthInfo()
    if (account) {
      await tellAccount({
        birthDate: null,
        birthTime: null,
        birthTimeUnknown: null,
        birthCity: null,
        tzId: null,
      })
    }
    onDeleted?.()
  }

  const text = own ? w.yourBirthText : w.theirBirthText
  return (
    <Dialog
      title={own ? w.yourBirth : w.someoneElse.destiny}
      text={own && restarts ? `${text} ${w.restarts}` : text}
      cross={w.cancel}
      onClose={onClose}
      actions={
        <>
          <Button type="submit" form={formId} busy={saving} busyLabel={w.saving}>
            {own ? w.save : w.startOther}
          </Button>
          <Button kind="second" disabled={saving} onClick={onClose}>
            {w.cancel}
          </Button>
          {own && kept?.birthDate && (
            <Button kind="quiet" disabled={saving} onClick={() => void forget()}>
              {w.deleteBirth}
            </Button>
          )}
        </>
      }
    >
      <form id={formId} className={styles.form} onSubmit={(event) => void submit(event)}>
        {!own && (
          <SavedPeople
            locale={locale}
            people={people}
            onPick={(person) => {
              setFrom(person.id)
              setName(person.name)
              setBirth(person.birth)
              setProblem(null)
            }}
          />
        )}
        <TextField
          label={w.name}
          hint={w.nameNote}
          value={name}
          maxLength={64}
          autoComplete={own ? 'name' : 'off'}
          onChange={(event) => setName(event.target.value)}
        />
        <BirthFields
          key={from}
          locale={locale}
          value={birth}
          onChange={(patch) => {
            setBirth((before) => ({ ...before, ...patch }))
            setProblem(null)
          }}
          own={own}
          required
        />
        <Problem>{problem}</Problem>
      </form>
      {dialog}
    </Dialog>
  )
}

/** The account is only a second place. What is on this device counts for this visit. */
async function tellAccount(birth: Record<string, unknown>) {
  try {
    await fetch('/api/me/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(birth),
    })
  } catch (error) {
    logger.warn('[chat] birthday not kept in the account', { error })
  }
}
