'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useSession } from 'next-auth/react'
import { Button } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { Loading } from '@/components/site/Loading'
import { SitePage } from '@/components/site/SitePage'
import type { CoupleKind, CoupleReportRequest } from '@/lib/compatibility/coupleReport/types'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import { getUserTimezone } from '@/lib/saju/timezone'
import { fetchDates, fetchInvite, fetchReport, type Trouble } from './api'
import { CoupleForm, goToFirst, type Invited } from './CoupleForm'
import { CoupleReportView } from './CoupleReportView'
import {
  changeDraft,
  EMPTY_DRAFT,
  NOBODY,
  readDraft,
  underTyped,
  type CoupleDraft,
  type DraftChange,
  type DraftErrors,
} from './draft'
import css from './form.module.css'
import { InviteWindow } from './InviteWindow'
import {
  keepForm,
  keepInvites,
  keepShown,
  readForm,
  readInvites,
  readShown,
  type InviteLink,
  type Shown,
} from './storage'
import { today } from './today'
import { COUPLE_WORDS } from './words'

/** The way in from an invite, as far as the server has come. */
export interface Landing {
  /** Who sent it. */
  invited: Invited | null
  /** open: nobody has looked yet, so this page asks. gone, failed: a note above the whole form. */
  opening: 'open' | 'gone' | 'failed' | null
}

const NO_INVITE: Landing = { invited: null, opening: null }
/** What did not load would only have saved some typing. */
const noHelp = () => {}
const HOME = '/compatibility/free'
const inviteInAddress = () => new URLSearchParams(window.location.search).get('invite')
/** The report has its own step in the browser's history, so "back" leads to the filled form. */
const REPORT_HASH = '#report'

/** The free couple report, from two birthdays to the finished page. */
export function CouplePage({
  locale,
  landing = NO_INVITE,
  example,
  children,
}: {
  locale: SiteLocale
  landing?: Landing
  /** Beside the form, under it on a phone: a piece of a finished report. */
  example: ReactNode
  /** Below: the questions. Both are written on the server. */
  children: ReactNode
}) {
  const w = COUPLE_WORDS[locale]
  const { status } = useSession()

  const [draft, setDraft] = useState<CoupleDraft>(EMPTY_DRAFT)
  const [errors, setErrors] = useState<DraftErrors>({})
  const [busy, setBusy] = useState(false)
  const [trouble, setTrouble] = useState<Trouble | null>(null)
  /** The sentence of the server when somebody is under 18 and this kind of report is not for them. */
  const [refused, setRefused] = useState<string | null>(null)

  const [invited, setInvited] = useState(landing.invited)
  const [opening, setOpening] = useState(landing.opening)
  const [inviting, setInviting] = useState(false)
  const [inviteLinks, setInviteLinks] = useState<InviteLink[]>([])

  const [shown, setShown] = useState<Shown | null>(null)
  const [atReport, setAtReport] = useState(false)
  const [datesFailed, setDatesFailed] = useState(false)
  /** The memory of this tab was read, so it is known whether a report belongs here. */
  const [looked, setLooked] = useState(false)
  /** The filled form is one step back in the browser's history. After a reload nobody knows. */
  const formIsBehind = useRef(false)

  /* ----------------------------------------------- memory and the way in -- */

  /** Who sent the invite? The server knows it in the first moment. This is for when it did not. */
  const openInvite = useCallback(async (token: string) => {
    setOpening('open')
    const { data } = await fetchInvite(token)
    if (data?.invite) {
      trackFunnel('compat_free.invite_prefilled')
      setInvited({ token, ...data.invite })
    }
    setOpening(!data ? 'failed' : data.invite ? null : 'gone')
  }, [])

  const restored = useRef(false)
  useEffect(() => {
    if (restored.current) return
    restored.current = true
    const form = readForm()
    if (form) setDraft((typed) => underTyped(form, typed))
    setInviteLinks(readInvites())

    const token = inviteInAddress()
    if (token) {
      trackFunnel('compat_free.invite_landed')
      if (landing.invited) trackFunnel('compat_free.invite_prefilled')
      else if (landing.opening !== 'gone') void openInvite(token)
    }

    const before = readShown()
    if (before) setShown(before)
    if (window.location.hash === REPORT_HASH) {
      if (before) setAtReport(true)
      else window.history.replaceState(null, '', window.location.pathname + window.location.search)
    }
    setLooked(true)
  }, [landing, openInvite])

  useEffect(() => {
    const onStep = () => {
      formIsBehind.current = false
      setAtReport(window.location.hash === REPORT_HASH)
    }
    window.addEventListener('popstate', onStep)
    return () => window.removeEventListener('popstate', onStep)
  }, [])

  // Form and report follow each other like two pages, so reading starts at the title of the new one.
  const lastView = useRef(atReport)
  useEffect(() => {
    if (lastView.current === atReport) return
    lastView.current = atReport
    const title = document.querySelector<HTMLElement>('main h1')
    if (title) title.tabIndex = -1
    title?.focus({ preventScroll: true })
  }, [atReport])

  useEffect(() => {
    if (restored.current && draft !== EMPTY_DRAFT) keepForm(draft)
  }, [draft])

  useEffect(() => {
    if (shown) keepShown(shown)
  }, [shown])

  // Nobody types their own birthday twice. Never over something that stands in the form already.
  useEffect(() => {
    if (status === 'loading') return
    import('./saved')
      .then(({ loadMyBirth }) => loadMyBirth(status === 'authenticated', locale))
      .then((me) => {
        if (me) setDraft((now) => (now.me.birthday || now.me.name ? now : { ...now, me }))
      })
      .catch(noHelp)
  }, [status, locale])

  /* ------------------------------------------------------------- report -- */

  const loadDates = useCallback(async (request: CoupleReportRequest) => {
    setDatesFailed(false)
    const { data } = await fetchDates(request)
    if (!data) return setDatesFailed(true)
    setShown((now) =>
      now?.request === request ? { ...now, dates: data.dates, sealed: data.sealed } : now
    )
  }, [])

  // After a reload in the middle of it, the dates are asked for once more.
  const waiting = atReport && shown && !shown.dates ? shown.request : null
  const asked = useRef<CoupleReportRequest | null>(null)
  useEffect(() => {
    if (!waiting || asked.current === waiting) return
    asked.current = waiting
    void loadDates(waiting)
  }, [waiting, loadDates])

  // What the two are stands in the invite. An answer from before, for somebody else, does not count.
  const submit = async (kind: CoupleKind | null = invited?.kind ?? draft.kind) => {
    const read = readDraft(
      { ...draft, kind },
      {
        locale,
        today: today(),
        timeZone: getUserTimezone(),
        invite: invited && { ...invited, kind },
      }
    )
    setTrouble(null)
    setRefused(null)
    if ('errors' in read) {
      flushSync(() => setErrors(read.errors))
      goToFirst(read.errors)
      return
    }
    setBusy(true)
    const { data, trouble: failed } = await fetchReport(read.request)
    setBusy(false)
    if (failed === 'gone') {
      // The sender took the link back a moment ago. What was typed here stays.
      setInvited(null)
      setOpening('gone')
      window.scrollTo(0, 0)
      return
    }
    if (!data) return setTrouble(failed)
    if (!data.report) return setRefused(data.refused.text[locale])

    trackFunnel('compat_free.report_viewed')
    if (invited) trackFunnel('compat_free.invite_converted')
    window.history.pushState(null, '', REPORT_HASH)
    formIsBehind.current = true
    flushSync(() => {
      setShown({
        report: data.report,
        request: read.request,
        dates: null,
        sealed: null,
        ticked: [],
        links: [],
      })
      setAtReport(true)
    })
    window.scrollTo(0, 0)
  }

  const readAsFriends = () => {
    setDraft((now) => ({ ...now, kind: 'friends' }))
    setInvited((now) => now && { ...now, kind: 'friends' })
    void submit('friends')
  }

  const openForm = (address: string) => {
    window.history.pushState(null, '', address)
    setAtReport(false)
    window.scrollTo(0, 0)
  }

  /** Back to the form for somebody new. The visitor's own birthday stays. */
  const startOver = () => {
    setInvited(null)
    setDraft((now) => ({ ...now, them: NOBODY }))
    openForm(HOME)
  }

  const changeBirthdays = () => {
    if (formIsBehind.current) window.history.back()
    else openForm(window.location.pathname + window.location.search)
  }

  if (atReport && shown) {
    return (
      <SitePage locale={locale} action={null}>
        <CoupleReportView
          locale={locale}
          shown={shown}
          onShown={setShown}
          datesFailed={datesFailed}
          onRetryDates={() => void loadDates(shown.request)}
          onStartOver={startOver}
          onChangeBirthdays={changeBirthdays}
        />
      </SitePage>
    )
  }

  const change = (part: DraftChange) => setDraft((now) => changeDraft(now, part))
  const problem = refused ? (
    <div className={css.problem} role="alert">
      <p>{refused}</p>
      <Button kind="second" compact onClick={readAsFriends}>
        {w.asFriends}
      </Button>
    </div>
  ) : trouble ? (
    <p className={css.problem} role="alert">
      {trouble === 'offline'
        ? w.failed.offline
        : trouble === 'busy'
          ? w.failed.busy
          : w.failed.text}
    </p>
  ) : null

  return (
    <SitePage
      locale={locale}
      title={invited ? w.invitedTitle(invited.name) : w.title}
      lead={invited ? w.invitedLead : w.lead}
      action={null}
    >
      <div
        className={looked ? css.columns : `${css.columns} ${css.looking}`}
        id={looked ? undefined : REPORT_HASH.slice(1)}
      >
        <div className={css.start}>
          {opening === 'open' ? (
            <Loading locale={locale} label={w.invitedOpening} />
          ) : (
            <>
              {opening && (
                <div role="alert" className={css.problem}>
                  <p>{opening === 'gone' ? w.inviteGone : w.inviteFailed}</p>
                  {opening === 'failed' && (
                    <Button
                      kind="second"
                      compact
                      onClick={() => void openInvite(inviteInAddress() ?? '')}
                    >
                      {w.failed.again}
                    </Button>
                  )}
                </div>
              )}
              <CoupleForm
                locale={locale}
                draft={draft}
                onChange={(part, field) => {
                  change(part)
                  setErrors((now) => (now[field] ? { ...now, [field]: undefined } : now))
                }}
                invited={invited}
                errors={errors}
                busy={busy}
                problem={problem}
                onSubmit={() => void submit()}
                onPickSaved={(them) => change({ them })}
                onLetThemAdd={draft.kind === 'crush' ? null : () => setInviting(true)}
              />
            </>
          )}
        </div>
        {example}
      </div>
      {children}
      {inviting && (
        <InviteWindow
          locale={locale}
          draft={draft}
          onChange={change}
          links={inviteLinks}
          onLinks={(links) => {
            setInviteLinks(links)
            keepInvites(links)
          }}
          onClose={() => setInviting(false)}
        />
      )}
    </SitePage>
  )
}
