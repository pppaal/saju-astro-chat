'use client'

import { useId, useState, type FormEvent } from 'react'
import { BirthFields, type BirthDraft } from '@/components/birth/paper/BirthFields'
import { storedCity } from '@/components/birth/paper/cityName'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import type { SiteLocale } from '@/components/site/links'
import { logger } from '@/lib/logger'
import { isBirthTimeUnknown } from '@/lib/saju/birthTimeAnchor'
import { PROFILE_WORDS } from '../words'
import { genderOf, type MeProfile } from './profileShared'

interface BirthWindowProps {
  locale: SiteLocale
  profile: MeProfile
  onClose: () => void
  onSaved: (saved: Partial<MeProfile>) => void
}

function draftOf(profile: MeProfile): BirthDraft {
  const { birthDate, birthTime, birthTimeUnknown } = profile
  const timeUnknown = isBirthTimeUnknown(birthTime, birthTimeUnknown)
  return {
    birthDate: birthDate ?? '',
    birthTime: timeUnknown ? '' : (birthTime ?? ''),
    // Somebody who hasn't told us anything yet isn't somebody who doesn't know the time.
    timeUnknown: timeUnknown && Boolean(birthDate),
    gender: genderOf(profile.gender),
    city: storedCity(profile.birthCity, profile.latitude != null),
    // Without these a save would wipe the place, and other pages would ask for the city again.
    latitude: profile.latitude ?? null,
    longitude: profile.longitude ?? null,
    timeZone: profile.tzId ?? null,
  }
}

/** Your own birth details. */
export default function BirthWindow({ locale, profile, onClose, onSaved }: BirthWindowProps) {
  const w = PROFILE_WORDS[locale]
  const formId = useId()
  const [draft, setDraft] = useState(() => draftOf(profile))
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    // Never made up: an older account may not have one.
    if (!draft.gender) return
    setSaving(true)
    setFailed(false)
    const details: Partial<MeProfile> = {
      birthDate: draft.birthDate,
      birthTime: draft.timeUnknown ? null : draft.birthTime,
      // '00:00' can be a real midnight, so the flag says it.
      birthTimeUnknown: draft.timeUnknown,
      gender: draft.gender === 'female' ? 'F' : 'M',
      birthCity: draft.city || null,
      latitude: draft.latitude,
      longitude: draft.longitude,
      // A new city that was only typed has no time zone yet, and the old one isn't its own.
      tzId: draft.timeZone,
    }
    try {
      const res = await fetch('/api/me/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(details),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      // What the server keeps now. When its answer can't be read: what we sent.
      const answer = (await res.json().catch(() => null)) as { user?: MeProfile | null } | null
      onSaved(answer?.user ?? details)
    } catch (err) {
      logger.warn('[profile/edit] save failed', err)
      setFailed(true)
      setSaving(false)
    }
  }

  return (
    <Dialog
      title={w.birth.window}
      cross={w.cancel}
      onClose={onClose}
      actions={
        <>
          <Button type="submit" form={formId} busy={saving} busyLabel={w.saving}>
            {w.save}
          </Button>
          <Button kind="second" disabled={saving} onClick={onClose}>
            {w.cancel}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={(event) => void submit(event)}>
        <BirthFields
          locale={locale}
          value={draft}
          onChange={(patch) => setDraft((before) => ({ ...before, ...patch }))}
          own
          required
        />
      </form>
      {failed && <p role="alert">{w.notSaved}</p>}
    </Dialog>
  )
}
