'use client'

import { useState } from 'react'
import { useSession } from 'next-auth/react'
import { Button } from '@/components/site/Button'
import { SelectField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import type { PersonDraft } from './draft'
import type { SavedPerson } from './saved'
import { COUPLE_WORDS } from './words'

/** Signed-in visitors can pick somebody from their own list instead of typing. Loads it only on demand. */
export function SavedPeople({
  locale,
  onPick,
}: {
  locale: SiteLocale
  onPick: (person: PersonDraft) => void
}) {
  const { status } = useSession()
  const [people, setPeople] = useState<SavedPerson[] | null>(null)
  const [loading, setLoading] = useState(false)
  const w = COUPLE_WORDS[locale]
  if (status !== 'authenticated') return null

  if (!people) {
    return (
      <div>
        <Button
          kind="quiet"
          compact
          busy={loading}
          onClick={async () => {
            setLoading(true)
            setPeople(
              await import('./saved')
                .then(({ loadSavedPeople }) => loadSavedPeople(locale))
                .catch(() => [])
            )
            setLoading(false)
          }}
        >
          {w.saved}
        </Button>
      </div>
    )
  }
  if (people.length === 0) return <p role="status">{w.savedNone}</p>
  return (
    <SelectField
      label={w.savedWho}
      defaultValue=""
      onChange={({ target }) => {
        const person = people[Number(target.value)]
        if (target.value && person) onPick(person.draft)
      }}
    >
      <option value="" disabled>
        {w.savedChoose}
      </option>
      {people.map((person, i) => (
        <option key={person.id} value={i}>
          {person.name}
        </option>
      ))}
    </SelectField>
  )
}
