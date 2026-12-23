'use client'

import { useState } from 'react'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import { TextField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import { makeLink, takeLinkBack, type Trouble } from './api'
import { BirthdayField } from './BirthdayField'
import { Choices } from './Choices'
import { readMe, type CoupleDraft, type DraftErrors } from './draft'
import css from './form.module.css'
import { HandOver } from './HandOver'
import type { InviteLink } from './storage'
import { today } from './today'
import { COUPLE_WORDS } from './words'

export interface InviteWindowProps {
  locale: SiteLocale
  draft: CoupleDraft
  onChange: (part: Partial<CoupleDraft>) => void
  links: InviteLink[]
  onLinks: (links: InviteLink[]) => void
  onClose: () => void
}

/** "Let them add it": keeps the visitor's own birthday, and only that one, until the other one comes. */
export function InviteWindow({
  locale,
  draft,
  onChange,
  links,
  onLinks,
  onClose,
}: InviteWindowProps) {
  const w = COUPLE_WORDS[locale]
  const { me, kind } = draft
  const about = JSON.stringify([kind, me])
  /** The link on the screen. Made before, if nothing has changed in the form since then. */
  const [ready, setReady] = useState(() => links.find((link) => link.about === about) ?? null)
  const [errors, setErrors] = useState<DraftErrors>({})
  const [busy, setBusy] = useState(false)
  const [trouble, setTrouble] = useState<Trouble | null>(null)

  const make = async () => {
    const mine = readMe(me, { locale, today: today() })
    const wrong = {
      ...('errors' in mine && mine.errors),
      ...(!kind && { kind: w.wrong.kind }),
    }
    setErrors(wrong)
    if ('errors' in mine || !kind || kind === 'crush') return
    trackFunnel('compat_free.share_clicked')
    setBusy(true)
    setTrouble(null)
    const made = await makeLink({ what: 'invite', kind, person: mine.person, agreed: true })
    setBusy(false)
    if (!made.data) return setTrouble(made.trouble)
    trackFunnel('compat_free.share_link')
    const link = { ...made.data, dated: false, about }
    setReady(link)
    onLinks([...links, link])
  }

  if (ready) {
    return (
      <Dialog
        title={w.invite.ready}
        onClose={onClose}
        actions={
          <Button kind="second" onClick={onClose}>
            {w.send.close}
          </Button>
        }
      >
        <HandOver
          locale={locale}
          message={w.invite.message}
          url={ready.url}
          onRemove={async () => {
            const { trouble: kept } = await takeLinkBack(ready)
            if (!kept) onLinks(links.filter(({ token }) => token !== ready.token))
            return !kept
          }}
        />
      </Dialog>
    )
  }

  return (
    <Dialog
      title={w.invite.title}
      onClose={onClose}
      actions={
        <>
          <Button busy={busy} busyLabel={w.invite.making} onClick={() => void make()}>
            {w.invite.make}
          </Button>
          <Button kind="second" onClick={onClose}>
            {w.send.cancel}
          </Button>
        </>
      }
    >
      <div className={css.form}>
        <p>{w.invite.text}</p>
        <div className={css.person}>
          <BirthdayField
            locale={locale}
            label={w.yourBirthday}
            own
            value={me.birthday}
            onChange={(birthday) => {
              onChange({ me: { ...me, birthday } })
              setErrors(({ me: _mended, ...rest }) => rest)
            }}
            error={errors.me}
          />
          <TextField
            label={w.name}
            aria-label={w.yourName}
            placeholder={w.nameEmpty}
            autoComplete="given-name"
            autoCapitalize="words"
            maxLength={40}
            value={me.name}
            onChange={({ target }) => onChange({ me: { ...me, name: target.value } })}
          />
        </div>
        <Choices
          label={w.ask}
          options={(['dating', 'married', 'friends'] as const).map((value) => ({
            value,
            label: w.kinds[value],
          }))}
          value={kind === 'crush' ? null : kind}
          onChange={(chosen) => {
            onChange({ kind: chosen })
            setErrors(({ kind: _mended, ...rest }) => rest)
          }}
          error={errors.kind}
        />
        <p className={css.kept}>{w.invite.kept}</p>
        {trouble && (
          <p role="alert">
            {trouble === 'under18'
              ? w.invite.under18
              : trouble === 'offline'
                ? w.failed.offline
                : w.invite.failed}
          </p>
        )}
      </div>
    </Dialog>
  )
}
