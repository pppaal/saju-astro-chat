'use client'

import { useState, type ReactNode } from 'react'
import { Button } from '@/components/site/Button'
import { Dialog } from '@/components/site/Dialog'
import type { SiteLocale } from '@/components/site/links'
import site from '@/components/site/site.module.css'
import { ChatButton } from './ChatButton'
import { CHAT_WORDS, clockWords, dayWords, type ChatKind } from './words'
import styles from './chat.module.css'

/** What we know about somebody. An empty text is the same as nothing. */
export interface KnownPerson {
  name?: string
  /** 1991-03-04 */
  date?: string
  /** 14:35 */
  time?: string
  timeUnknown?: boolean
  city?: string
  /** 'female' or 'male'. Anything else counts as not told. */
  sex?: string
  /** Two people: who the second one is to the first. */
  relation?: string
}

export interface AboutYouProps {
  kind: ChatKind
  locale: SiteLocale
  /** One person, or two. None: nobody has told us anything yet. */
  people: readonly KnownPerson[]
  open: boolean
  onOpen: () => void
  onClose: () => void
  /** Opens the form, filled in. */
  onCorrect: () => void
  /** Opens the form, empty. */
  onSomeoneElse: () => void
  /** Other pairs from before, by name. */
  others?: readonly { label: string; onPick: () => void }[]
  /** The line under the title may be put away; the menu still opens the sheet. */
  hidden: boolean
  onHide: (hidden: boolean) => void
  /** The start of the chat has the same button to add somebody: the line does not say it again. */
  askedBelow?: boolean
}

/** The line under the title, "Maya, born Mar 4, 1991", and the sheet behind it. */
export function AboutYou(props: AboutYouProps) {
  const { kind, locale, people, open, onOpen, onClose, onCorrect, hidden, askedBelow } = props
  const known = isKnown(people)
  return (
    <>
      {!hidden && (known || !askedBelow) && (
        <ChatButton
          look="line"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={known ? onOpen : onCorrect}
        >
          {known ? whoWords(people, locale) : addWords(kind, locale)}
        </ChatButton>
      )}
      {open && <AboutSheet {...props} onClose={onClose} />}
    </>
  )
}

const isKnown = (people: readonly KnownPerson[]) => people.some((person) => person.date)

const addWords = (kind: ChatKind, locale: SiteLocale) =>
  kind === 'compat' ? CHAT_WORDS[locale].noPeople : CHAT_WORDS[locale].noBirthday

function whoWords(people: readonly KnownPerson[], locale: SiteLocale): string {
  const w = CHAT_WORDS[locale]
  const [first, second] = people
  if (second) return w.pair(first.name || w.you, second.name || w.partner)
  return w.born(first.name, dayWords(first.date ?? '', locale))
}

function AboutSheet({
  kind,
  locale,
  people,
  onClose,
  onCorrect,
  onSomeoneElse,
  others = [],
  hidden,
  onHide,
}: AboutYouProps) {
  const w = CHAT_WORDS[locale]
  const known = isKnown(people)
  const then = (go: () => void) => () => {
    onClose()
    go()
  }
  return (
    <Dialog
      title={w.about[kind]}
      text={known ? undefined : w.nothingYet}
      onClose={onClose}
      cross={w.close}
      actions={
        <>
          <Button onClick={then(onCorrect)}>{known ? w.correct : addWords(kind, locale)}</Button>
          {(known || kind === 'destiny') && (
            <Button kind="second" onClick={then(onSomeoneElse)}>
              {w.someoneElse[kind]}
            </Button>
          )}
          <Button kind="quiet" onClick={then(() => onHide(!hidden))}>
            {hidden ? w.showLine : w.hideLine}
          </Button>
        </>
      }
    >
      {known &&
        people.map((person, i) => (
          <Facts key={i} person={person} locale={locale} withName={people.length === 1} />
        ))}
      {others.length > 0 && (
        <>
          <h3 className={`${site.h3} ${styles.sheetTitle}`}>{w.recentPairs}</h3>
          <ul className={styles.rows}>
            {others.map((pair, i) => (
              <li key={i}>
                <ChatButton look="row" onClick={then(pair.onPick)}>
                  {pair.label}
                </ChatButton>
              </li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  )
}

function Facts({
  person,
  locale,
  withName,
}: {
  person: KnownPerson
  locale: SiteLocale
  /** The name is a row of its own. Of two people, each name is a title. */
  withName: boolean
}) {
  const w = CHAT_WORDS[locale]
  const rows: [string, ReactNode][] = [
    [w.date, person.date && dayWords(person.date, locale)],
    [w.time, person.timeUnknown || !person.time ? w.timeUnknown : clockWords(person.time, locale)],
    [w.city, person.city],
    [w.sex, person.sex === 'female' ? w.female : person.sex === 'male' && w.male],
  ]
  if (withName) rows.unshift([w.name, person.name])
  if (person.relation) rows.push([w.relation, person.relation])
  return (
    <>
      {!withName && <h3 className={`${site.h3} ${styles.sheetTitle}`}>{person.name || w.you}</h3>}
      <dl className={styles.facts}>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || w.missing}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}

const HIDDEN = 'destinypal.chat.aboutHidden'

/** Whether the line is put away, kept on this device. */
export function useAboutLine(): [boolean, (hidden: boolean) => void] {
  const [hidden, setHidden] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(HIDDEN) === '1'
    } catch {
      return false
    }
  })
  const hide = (next: boolean) => {
    setHidden(next)
    try {
      if (next) window.localStorage.setItem(HIDDEN, '1')
      else window.localStorage.removeItem(HIDDEN)
    } catch {
      // Storage is switched off: it stays like this until the page is left.
    }
  }
  return [hidden, hide]
}
