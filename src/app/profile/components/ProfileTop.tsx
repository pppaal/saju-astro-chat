'use client'

import Image from 'next/image'
import { signOut, useSession } from 'next-auth/react'
import { useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Button } from '@/components/site/Button'
import { TextField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import { clearClientCacheAndSignOut } from '@/lib/auth/clearClientCache'
import { logger } from '@/lib/logger'
import styles from '../profile.module.css'
import { PROFILE_WORDS } from '../words'
import type { MeProfile } from './profileShared'

const LONGEST_NAME = 64

interface ProfileTopProps {
  locale: SiteLocale
  name: string
  email: string | null | undefined
  image: string | null
  /** The new photo or name is saved. */
  onChange: (patch: Partial<MeProfile>) => void
}

const saveProfile = (patch: Partial<MeProfile>) =>
  fetch('/api/me/profile', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  })

/** Under the name: the account, the photo, and what can be done right here. */
export function ProfileTop({ locale, name, email, image, onChange }: ProfileTopProps) {
  const w = PROFILE_WORDS[locale]
  const { data: session, update: updateSession } = useSession()
  const fileId = useId()
  const fileInput = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [photoError, setPhotoError] = useState<string | null>(null)
  /** 'done': the form is gone again, and the keyboard goes back to the button that opened it. */
  const [naming, setNaming] = useState<'no' | 'open' | 'done'>('no')

  const uploadPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = '' // the same file can be picked again
    if (!file) return
    if (!session?.user?.id) {
      setPhotoError(w.top.signInFirst)
      return
    }

    setPhotoError(null)
    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', file)
      const res = await fetch('/api/me/upload-photo', { method: 'POST', body: form })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        // The route says exactly what is wrong with the file: its type, or its size.
        setPhotoError(json?.error?.message || w.top.photoFailed)
        return
      }
      const url = (json?.data ?? json)?.url as string | undefined
      if (!url || !(await saveProfile({ image: url })).ok) throw new Error('not saved')
      onChange({ image: url })
    } catch (err) {
      logger.warn('[profile/photo] upload failed', err)
      setPhotoError(w.top.photoFailed)
    } finally {
      setUploading(false)
    }
  }

  const nameSaved = async (next: string) => {
    onChange({ name: next })
    setNaming('done')
    try {
      // The menu reads the name from the session.
      await updateSession({ name: next })
    } catch (err) {
      logger.warn('[profile] session update failed', err)
    }
  }

  return (
    <div className={styles.top}>
      {email && <p className={styles.account}>{w.signedInAs(email)}</p>}
      <label htmlFor={fileId} className={styles.photo}>
        {image ? (
          <Image src={image} alt="" width={72} height={72} />
        ) : (
          <span aria-hidden="true">{name[0]?.toUpperCase()}</span>
        )}
      </label>
      <input
        id={fileId}
        ref={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label={w.top.photo}
        disabled={uploading}
        onChange={(event) => void uploadPhoto(event)}
        hidden
      />
      {naming === 'open' ? (
        <NameForm
          locale={locale}
          name={name}
          onSaved={nameSaved}
          onCancel={() => setNaming('done')}
        />
      ) : (
        <div className={styles.topButtons}>
          <Button
            kind="quiet"
            busy={uploading}
            busyLabel={w.top.photoBusy}
            onClick={() => fileInput.current?.click()}
          >
            {w.top.photo}
          </Button>
          <Button kind="quiet" autoFocus={naming === 'done'} onClick={() => setNaming('open')}>
            {w.top.name}
          </Button>
          <Button
            kind="quiet"
            onClick={() => void clearClientCacheAndSignOut(() => signOut({ callbackUrl: '/' }))}
          >
            {w.top.signOut}
          </Button>
        </div>
      )}
      {photoError && (
        <p role="alert" className={styles.problem}>
          {photoError}
        </p>
      )}
    </div>
  )
}

function NameForm({
  locale,
  name,
  onSaved,
  onCancel,
}: {
  locale: SiteLocale
  name: string
  onSaved: (name: string) => void
  onCancel: () => void
}) {
  const w = PROFILE_WORDS[locale]
  const [draft, setDraft] = useState(name)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const next = draft.trim()
    if (!next) {
      setError(w.top.nameEmpty)
      return
    }
    setError(null)
    setSaving(true)
    try {
      const res = await saveProfile({ name: next })
      if (res.ok) {
        onSaved(next)
        return
      }
      setError(w.notSaved)
    } catch (err) {
      logger.warn('[profile] name save failed', err)
      setError(w.notSaved)
    }
    setSaving(false)
  }

  return (
    <form onSubmit={(event) => void submit(event)} className={styles.nameForm}>
      <TextField
        label={w.top.nameLabel}
        value={draft}
        maxLength={LONGEST_NAME}
        autoComplete="name"
        autoFocus
        error={error ?? undefined}
        onChange={(event) => {
          setDraft(event.target.value)
          setError(null)
        }}
      />
      <Button type="submit" compact busy={saving} busyLabel={w.saving}>
        {w.save}
      </Button>
      <Button kind="second" compact disabled={saving} onClick={onCancel}>
        {w.cancel}
      </Button>
    </form>
  )
}
