'use client'

import { useId, useState, type FormEvent } from 'react'
import { BirthFields, EMPTY_BIRTH } from '@/components/birth/paper/BirthFields'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import { SelectField, TextField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import { logger } from '@/lib/logger'
import styles from '../profile.module.css'
import { PROFILE_WORDS } from '../words'
import type { SavedPerson } from './profileShared'

const LONGEST_NAME = 100

interface PersonWindowProps {
  locale: SiteLocale
  onClose: () => void
  /** With the new entry, unless the server's answer can't be read. */
  onSaved: (person?: SavedPerson) => void
}

/** Somebody whose birth details are worth keeping. A name is enough: the rest can stay empty. */
export default function PersonWindow({ locale, onClose, onSaved }: PersonWindowProps) {
  const words = PROFILE_WORDS[locale]
  const w = words.people
  const formId = useId()
  const [name, setName] = useState('')
  const [relation, setRelation] = useState('friend')
  const [birth, setBirth] = useState(EMPTY_BIRTH)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setFailed(false)
    try {
      const res = await fetch('/api/me/circle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          relation,
          birthDate: birth.birthDate || null,
          birthTime: birth.birthTime || null,
          // No time is an unknown time, whether the box is ticked or not.
          birthTimeUnknown: !birth.birthTime,
          gender: birth.gender || null,
          birthCity: birth.city || null,
          latitude: birth.latitude,
          longitude: birth.longitude,
          tzId: birth.timeZone,
        }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const answer = (await res.json().catch(() => null)) as {
        data?: { person?: SavedPerson }
      } | null
      onSaved(answer?.data?.person)
    } catch (err) {
      logger.warn('[profile/circle] add failed', err)
      setFailed(true)
      setSaving(false)
    }
  }

  return (
    <Dialog
      title={w.window}
      cross={words.cancel}
      onClose={onClose}
      actions={
        <>
          <Button type="submit" form={formId} busy={saving} busyLabel={words.saving}>
            {words.save}
          </Button>
          <Button kind="second" disabled={saving} onClick={onClose}>
            {words.cancel}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={(event) => void submit(event)} className={styles.fields}>
        <TextField
          label={w.name}
          value={name}
          maxLength={LONGEST_NAME}
          autoComplete="off"
          required
          // Spaces alone are no name.
          pattern=".*\S.*"
          onChange={(event) => setName(event.target.value)}
        />
        <SelectField
          label={w.relation}
          value={relation}
          onChange={(event) => setRelation(event.target.value)}
        >
          {Object.entries(w.relations).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </SelectField>
        <BirthFields
          locale={locale}
          value={birth}
          onChange={(patch) => setBirth((before) => ({ ...before, ...patch }))}
        />
      </form>
      {failed && <p role="alert">{words.notSaved}</p>}
    </Dialog>
  )
}
