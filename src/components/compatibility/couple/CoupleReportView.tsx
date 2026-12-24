'use client'

import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { Section } from '@/components/site/Section'
import { argumentPictureText } from '@/lib/compatibility/couplePicture/text'
import type { CoupleReport } from '@/lib/compatibility/coupleReport/types'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import { shareBrandDomain } from '@/lib/share/storyBrand'
import { makeLink, takeLinkBack, type Trouble } from './api'
import { ArgumentPicture } from './ArgumentPicture'
import { AskCounselor } from './AskCounselor'
import { InviteRow } from './InviteRow'
import { hasShareSheet, share } from './outbox'
import css from './report.module.css'
import { PicturePart } from './PicturePart'
import {
  AlsoRare,
  Arguing,
  Dates,
  InShortPart,
  MoreAboutYou,
  Note,
  Pulls,
  Sources,
  tickable,
  Week,
} from './ReportBody'
import { atStart, ReportTop } from './ReportTop'
import { SendWindow } from './SendWindow'
import type { MadeLink, Shown } from './storage'
import { TicksBox } from './TicksBox'
import { withTicks } from './ticksInAddress'
import { useToday } from './today'
import { COUPLE_WORDS } from './words'

export interface CoupleReportViewProps {
  locale: SiteLocale
  shown: Shown
  onShown: (change: (now: Shown | null) => Shown | null) => void
  datesFailed: boolean
  onRetryDates: () => void
  onStartOver: () => void
  onChangeBirthdays: () => void
}

/** The visitor's message, with the count as soon as there is one. */
function messageFor(report: CoupleReport, ticked: readonly string[], locale: SiteLocale) {
  const all = tickable(report).length
  const { message, messageWithTicks } = report.messages
  return ticked.length > 0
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
}: CoupleReportViewProps) {
  const w = COUPLE_WORDS[locale]
  const { report, request, dates, sealed, ticked, links } = shown
  const { under18, form, people } = report
  const crush = form === 'crush'
  const today = useToday()

  const [sending, setSending] = useState<Sending | null>(null)
  /** The window that is open now. A link that comes after it was closed opens nothing. */
  const current = useRef<object | null>(null)

  /**
   * The dates come some seconds after the report. A link from before gets them quietly afterwards:
   * the address that was sent already stays the only one.
   */
  const last = links.at(-1)
  const late = sealed && last && !last.dated ? last : null
  const renewal = useRef<{ token: string; done: Promise<unknown> } | null>(null)
  useEffect(() => {
    if (!late || renewal.current?.token === late.token) return
    const { token, undo } = late
    const done = makeLink({
      what: 'result',
      sealedDates: sealed,
      again: { token, undo },
      ...request,
    }).then(({ data }) => {
      if (!data) return
      onShown(
        (now) =>
          now && {
            ...now,
            links: now.links.map((link) =>
              link.token === token ? { ...link, dated: true } : link
            ),
          }
      )
    })
    renewal.current = { token, done }
  }, [late, sealed, request, onShown])

  const lines = tickable(report)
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
    if (!link) {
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

  /** A friend is not one of the two: the page behind the link then speaks to somebody else. */
  const addressFor = ({ url }: MadeLink, toFriend: boolean) =>
    toFriend ? `${url}?to=friend` : withTicks(url, lines, ticked)

  const sendTo = (label: string) => (
    <Button wide onClick={() => void send(messageFor(report, ticked, locale))}>
      {label}
    </Button>
  )
  const button = sendTo(report.messages.button[locale])
  const other = people[report.you === 0 ? 1 : 0].label[locale]
  const along = ticked.length > 0 && ` ${w.ticksGoAlong}`
  const named = people.filter(({ name }) => name).length
  const kept = crush
    ? w.linkKept[people[report.you ?? 0].name ? 'crush' : 'crushNoName']
    : w.linkKept[named === 2 ? 'twoNames' : named === 1 ? 'oneName' : 'noName']

  const argued = argumentPictureText(report, {
    locale,
    saying: w.argumentPicture.saying,
    hearing: w.argumentPicture.hearing,
    question: w.argumentPicture.question,
    from: w.argumentPicture.from,
    site: shareBrandDomain(),
  })

  return (
    <>
      <ReportTop report={report} locale={locale}>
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
            <p>
              {kept}
              {!crush && along}
            </p>
          </>
        )}
      </ReportTop>
      <div className={css.report}>
        <AlsoRare report={report} locale={locale} />
        <InShortPart report={report} locale={locale} />
        <Pulls report={report} locale={locale} reader={report.you} />
        <Week report={report} locale={locale} ticks={crush ? null : ticks} />
        <Arguing
          report={report}
          locale={locale}
          ticks={crush ? null : ticks}
          picture={argued && <ArgumentPicture text={argued} locale={locale} />}
        />
        {ticked.length > 0 && (
          <TicksBox right={ticked.length} of={lines.length} locale={locale}>
            {!under18 && (
              <>
                <p>{w.sameList(atStart(other))}</p>
                {sendTo(w.askHowMany(other))}
                {links.length === 0 && <p className={css.small}>{w.linkKept.again}</p>}
              </>
            )}
          </TicksBox>
        )}
        <MoreAboutYou report={report} locale={locale} />
        <Note report={report} locale={locale} reader={report.you} />
        <Dates
          dates={dates}
          crush={crush}
          locale={locale}
          today={today}
          failed={datesFailed}
          onRetry={onRetryDates}
        />
        {report.closing && <p className={css.closing}>{report.closing[locale]}</p>}
        {!under18 && !argued && (
          <Section title={w.picture.title} lead={w.picture.lead}>
            <PicturePart report={report} locale={locale} />
          </Section>
        )}
        {!under18 && (
          <div className={`${css.send} ${css.again}`}>
            {button}
            <p>
              {w.linkKept.again}
              {!crush && along}
            </p>
          </div>
        )}

        {/* Whoever came by a link does not have the other birthday, so there is no pair to hand over. */}
        {!('invite' in request.second) && (
          <AskCounselor locale={locale} report={report} births={[request.first, request.second]} />
        )}

        <div className={css.next}>
          <Button kind="second" onClick={onStartOver}>
            {form === 'friends' ? w.againFriends : w.again}
          </Button>
          <Button kind="quiet" onClick={onChangeBirthdays}>
            {w.change}
          </Button>
        </div>
        <Sources
          report={report}
          locale={locale}
          before={
            argued && {
              title: w.picture.second,
              body: (
                <>
                  <p>{w.picture.lead}</p>
                  <PicturePart report={report} locale={locale} />
                </>
              ),
            }
          }
        />
        <InviteRow locale={locale} />
      </div>

      {sending && (
        <SendWindow
          locale={locale}
          message={sending.message}
          url={sending.link && addressFor(sending.link, sending.toFriend)}
          trouble={sending.trouble}
          onRetry={() => void send(sending.message, sending.toFriend)}
          onRemove={async () => {
            // Nothing may be written behind an address after it was deleted.
            await renewal.current?.done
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
