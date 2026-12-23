'use client'

import { useRef, useState, type Ref } from 'react'
import { Button, ButtonLink } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import type { CoupleReport } from '@/lib/compatibility/coupleReport/types'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import { makeLink, takeLinkBack, type Trouble } from './api'
import { today } from './BirthdayField'
import { hasShareSheet, share } from './outbox'
import css from './report.module.css'
import { PicturePart } from './PicturePart'
import { AlsoRare, Arguing, Dates, Gives, Note, Sources, tickable, Week } from './ReportBody'
import { quoted, ReportTop } from './ReportTop'
import { SendWindow } from './SendWindow'
import type { MadeLink, Shown } from './storage'
import { COUPLE_WORDS } from './words'

export interface CoupleReportViewProps {
  locale: SiteLocale
  shown: Shown
  onShown: (change: (now: Shown | null) => Shown | null) => void
  datesFailed: boolean
  onRetryDates: () => void
  onStartOver: () => void
  onChangeBirthdays: () => void
  headline: Ref<HTMLHeadingElement>
}

/** "2027-01-04", in the visitor's own time zone. */
export function todayIso(): string {
  const { y, m, d } = today()
  return [y, String(m).padStart(2, '0'), String(d).padStart(2, '0')].join('-')
}

/** The visitor's message. The count goes in only when it is a good one. */
export function messageFor(report: CoupleReport, ticked: readonly string[], locale: SiteLocale) {
  const all = tickable(report).length
  const { message, messageWithTicks } = report.messages
  return ticked.length > all / 2
    ? messageWithTicks[locale].replace('{n}', String(ticked.length)).replace('{m}', String(all))
    : message[locale]
}

interface Sending {
  message: string
  toFriend: boolean
  link: MadeLink | null
  trouble: Trouble | null
}

/** The finished report on the phone of the person who asked for it. */
export function CoupleReportView({
  locale,
  shown,
  onShown,
  datesFailed,
  onRetryDates,
  onStartOver,
  onChangeBirthdays,
  headline,
}: CoupleReportViewProps) {
  const w = COUPLE_WORDS[locale]
  const { report, request, dates, sealed, ticked, links } = shown
  const { under18, form } = report
  const crush = form === 'crush'

  const [sending, setSending] = useState<Sending | null>(null)
  /** The window that is open now. A link that comes after it was closed opens nothing. */
  const current = useRef<object | null>(null)

  const all = tickable(report)
  const ticks = {
    ids: ticked,
    toggle: (id: string) =>
      onShown(
        (now) =>
          now && {
            ...now,
            ticked: now.ticked.includes(id)
              ? now.ticked.filter((one) => one !== id)
              : [...now.ticked, id],
          }
      ),
  }

  const send = async (message: string, toFriend = false) => {
    trackFunnel('compat_free.share_clicked')
    const mine = {}
    current.current = mine
    let link = links.at(-1) ?? null
    // The dates come some seconds after the report. A link from before does not have them.
    if (!link || (sealed && !link.dated)) {
      setSending({ message, toFriend, link: null, trouble: null })
      const made = await makeLink({ what: 'result', sealedDates: sealed, ...request })
      if (!made.data) {
        if (current.current === mine) {
          setSending({ message, toFriend, link: null, trouble: made.trouble })
        }
        return
      }
      trackFunnel('compat_free.share_link')
      const fresh: MadeLink = { ...made.data, dated: Boolean(sealed) }
      link = fresh
      onShown((now) => now && { ...now, links: [...now.links, fresh] })
      if (current.current !== mine) return
    }
    setSending({ message, toFriend, link, trouble: null })
    // On a phone the sheet opens by itself, as long as the browser still counts the first tap.
    if (hasShareSheet() && navigator.userActivation?.isActive) {
      const done = await share({ text: message, url: addressFor(link, toFriend) })
      if (done === 'shared' && current.current === mine) setSending(null)
    }
  }

  const button = (
    <Button wide onClick={() => void send(messageFor(report, ticked, locale))}>
      {report.messages.button[locale]}
    </Button>
  )
  const kept = <p>{crush ? w.linkKeptCrush : w.linkKept}</p>

  return (
    <>
      <ReportTop report={report} locale={locale} headline={headline}>
        {under18 ? (
          <p>{report.basis.ageNote?.[locale]}</p>
        ) : (
          <>
            {button}
            {!crush && (
              <Button kind="quiet" compact onClick={() => void send(w.friendMessage, true)}>
                {w.sendToFriend}
              </Button>
            )}
            {kept}
          </>
        )}
      </ReportTop>
      <p className={css.who}>
        {report.pairName.who[locale]} {report.pairName.odds.text[locale]}
      </p>

      <AlsoRare report={report} locale={locale} />
      <Week report={report} locale={locale} ticks={crush ? null : ticks} />
      <Arguing
        report={report}
        locale={locale}
        ticks={crush ? null : ticks}
        send={
          !under18 &&
          report.messages.argument && (
            <div className={css.send}>
              <Button
                kind="second"
                compact
                onClick={() => void send(report.messages.argument?.[locale] ?? '')}
              >
                {w.send.part}
              </Button>
              {links.length === 0 && kept}
            </div>
          )
        }
      />
      {ticked.length > 0 && (
        <p role="status" className={css.count}>
          {w.ticked(ticked.length, all.length)}
        </p>
      )}
      <Gives report={report} locale={locale} />
      <Note report={report} locale={locale} reader={report.you} />
      <Dates
        dates={dates}
        locale={locale}
        today={todayIso()}
        failed={datesFailed}
        onRetry={onRetryDates}
      />
      {report.closing && <p className={css.closing}>{report.closing[locale]}</p>}
      {!under18 && (
        <>
          <PicturePart report={report} locale={locale} />
          <div className={`${css.send} ${css.again}`}>
            {button}
            {kept}
          </div>
        </>
      )}

      {report.ask && !('invite' in request.second) && (
        <Section title={w.counselor}>
          <div className={css.asking}>
            <p className={css.sentence}>{quoted(report.ask[locale])}</p>
            <ButtonLink
              kind="second"
              href={`/compatibility/counselor?draft=${encodeURIComponent(report.ask[locale])}`}
              onClick={() => trackFunnel('compat_free.counselor_cta')}
            >
              {w.counselorButton}
            </ButtonLink>
            <p>{w.counselorPrice}</p>
          </div>
        </Section>
      )}

      <div className={css.next}>
        <Button kind="second" onClick={onStartOver}>
          {form === 'friends' ? w.againFriends : w.again}
        </Button>
        <Button kind="quiet" onClick={onChangeBirthdays}>
          {w.change}
        </Button>
      </div>
      <Sources report={report} locale={locale} />

      {sending && (
        <SendWindow
          locale={locale}
          message={sending.message}
          url={sending.link && addressFor(sending.link, sending.toFriend)}
          trouble={sending.trouble}
          onRetry={() => void send(sending.message, sending.toFriend)}
          onRemove={async () => {
            const gone = await Promise.all(links.map((link) => takeLinkBack(link)))
            if (gone.some(({ trouble }) => trouble)) return false
            onShown((now) => now && { ...now, links: [] })
            return true
          }}
          onClose={() => {
            current.current = null
            setSending(null)
          }}
        />
      )}
    </>
  )
}

/** A friend is not one of the two: the page behind the link then speaks to somebody else. */
const addressFor = ({ url }: MadeLink, toFriend: boolean) => (toFriend ? `${url}?to=friend` : url)
