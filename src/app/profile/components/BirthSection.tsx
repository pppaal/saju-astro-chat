'use client'

import { useState } from 'react'
import { birthDay, clock } from '@/components/personal/birthWords'
import { FactList } from '@/components/personal/FactList'
import { Button } from '@/components/site/Button'
import { lazyWindow, LoadPageAgain } from '@/components/site/lazyWindow'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import { useToast } from '@/components/site/Toast'
import { isBirthTimeUnknown } from '@/lib/saju/birthTimeAnchor'
import styles from '../profile.module.css'
import type { Part } from '../useProfileData'
import { PROFILE_WORDS } from '../words'
import { Failed } from './Failed'
import { genderOf, type MeProfile } from './profileShared'

const BirthWindow = lazyWindow(() => import('./BirthWindow'), LoadPageAgain)

interface BirthSectionProps {
  locale: SiteLocale
  profile: Part<MeProfile>
  /** Saved: ask the server for the new details. */
  onSaved: () => void
  onTryAgain: () => void
}

/** Birth date, time, city and gender, and the window to change them. */
export function BirthSection({ locale, profile, onSaved, onTryAgain }: BirthSectionProps) {
  const words = PROFILE_WORDS[locale]
  const w = words.birth
  const toast = useToast()
  const [editing, setEditing] = useState(false)

  if (profile === null) {
    return (
      <Section title={w.title}>
        <Failed locale={locale} text={w.failed} onTryAgain={onTryAgain} />
      </Section>
    )
  }

  const { birthDate, birthTime, birthTimeUnknown, birthCity, gender } = profile ?? {}
  // A stored '00:00' without the flag is an old "unknown", with the flag it is a real midnight.
  const timeKnown = !isBirthTimeUnknown(birthTime, birthTimeUnknown)
  const sex = genderOf(gender)
  const items = [
    { label: w.date, value: birthDate ? birthDay(birthDate, locale) : w.notSet },
    {
      label: w.time,
      value: timeKnown && birthTime ? clock(birthTime, locale) : birthDate ? w.notKnown : w.notSet,
    },
    { label: w.city, value: birthCity || w.notSet },
    { label: w.gender, value: sex ? w[sex] : w.notSet },
  ]

  return (
    <Section title={w.title} lead={w.lead}>
      <FactList items={items} busy={!profile} />
      <div className={styles.under}>
        <Button
          kind={profile && !birthDate ? 'main' : 'second'}
          disabled={!profile}
          onClick={() => setEditing(true)}
        >
          {profile && !birthDate ? w.add : w.change}
        </Button>
      </div>
      {editing && profile && (
        <BirthWindow
          locale={locale}
          profile={profile}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false)
            toast.success(words.saved)
            onSaved()
          }}
        />
      )}
    </Section>
  )
}
