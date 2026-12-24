'use client'

import { useState } from 'react'
import { Button, ButtonLink } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { SitePage } from '@/components/site/SitePage'
import { TextLink } from '@/components/site/TextLink'
import { useToast } from '@/components/site/Toast'
import type { StoredCoupleReport, Who } from '@/lib/compatibility/coupleReport/types'
import { withShareUtm } from '@/lib/share/shareUtm'
import { copy, hasShareSheet, share } from './outbox'
import css from './report.module.css'
import {
  AlsoRare,
  Arguing,
  Dates,
  Gives,
  InShortPart,
  Note,
  Pulls,
  Sources,
  tickable,
  Week,
} from './ReportBody'
import { ReportTop } from './ReportTop'
import { useToday } from './today'
import { COUPLE_WORDS } from './words'

export interface SharedCoupleReportProps {
  locale: SiteLocale
  report: StoredCoupleReport
  /** Who made the link. */
  from: Who
  /** A friend reads it, not the other one of the two. */
  toFriend: boolean
}

/** What goes back into the chat. The count only when it is a good one, as on the way there. */
export function replyFor(
  report: StoredCoupleReport,
  ticked: number,
  toFriend: boolean,
  locale: SiteLocale
): string {
  const w = COUPLE_WORDS[locale].shared
  const reply = report.messages.reply[locale]
  if (report.form === 'crush') return reply
  const all = tickable(report).length
  const good = ticked > all / 2
  if (toFriend) return good ? w.replyFriendTicks(ticked, all) : w.replyFriend
  return good ? reply.replace('{n}', String(ticked)).replace('{m}', String(all)) : w.replyPlain
}

/** The whole report behind a link, for the other one of the two or for a friend. No form, no sign-up. */
export function SharedCoupleReport({ locale, report, from, toFriend }: SharedCoupleReportProps) {
  const w = COUPLE_WORDS[locale]
  const crush = report.form === 'crush'
  /** Neither of the two. A report about a crush never goes to the person it is about. */
  const outsider = toFriend || crush
  const reader = outsider ? null : from === 0 ? 1 : 0
  const home = withShareUtm('/compatibility/free', 'compatibility')
  const today = useToday()
  const [ids, setIds] = useState<readonly string[]>([])
  const toast = useToast()

  const all = tickable(report)
  const ticks = crush
    ? null
    : {
        ids,
        toggle: (id: string) =>
          setIds((now) => (now.includes(id) ? now.filter((one) => one !== id) : [...now, id])),
      }

  const reply = async () => {
    const text = replyFor(report, ids.length, toFriend, locale)
    if (hasShareSheet()) {
      const done = await share({ text })
      if (done !== 'failed') return
    }
    if ((await copy(text)) === 'copied') toast.success(w.send.copied)
    else toast.error(w.copyFailed)
  }

  // A friend is here for a look and gets the way to an own one first. The other two came to answer.
  const mainIsMine = toFriend && !crush
  const answer = (
    <Button kind={mainIsMine ? 'second' : 'main'} wide onClick={() => void reply()}>
      {w.shared.reply}
    </Button>
  )
  const own = (
    <ButtonLink kind={mainIsMine ? 'main' : 'second'} wide href={home}>
      {outsider ? w.shared.mine : w.shared.again}
    </ButtonLink>
  )

  return (
    <SitePage locale={locale} action={null}>
      <ReportTop
        report={report}
        locale={locale}
        before={
          <p className={css.from}>
            {mainIsMine ? w.shared.friendTop : report.messages.linkTop[locale]}
          </p>
        }
      >
        {mainIsMine ? (
          <>
            {own}
            <p>{w.shared.free}</p>
          </>
        ) : (
          !crush && (
            <p>
              {w.shared.wrongDate} <TextLink href={home}>{w.shared.wrongDateLink}</TextLink>
            </p>
          )
        )}
      </ReportTop>
      <AlsoRare report={report} locale={locale} />
      <InShortPart report={report} locale={locale} />
      <Pulls report={report} locale={locale} reader={reader} />
      <Week report={report} locale={locale} ticks={ticks} />
      <Arguing report={report} locale={locale} ticks={ticks} />
      {ids.length > 0 && (
        <div className={css.answer}>
          <p role="status" className={css.count}>
            {w.ticked(ids.length, all.length)}
          </p>
          <Button kind="second" compact onClick={() => void reply()}>
            {w.shared.reply}
          </Button>
        </div>
      )}
      <Gives report={report} locale={locale} />
      <Note report={report} locale={locale} reader={reader} />
      <Dates dates={report.dates} crush={crush} locale={locale} today={today} />
      {report.closing && <p className={css.closing}>{report.closing[locale]}</p>}

      <div className={`${css.send} ${css.again}`}>
        {mainIsMine ? own : answer}
        {mainIsMine ? answer : own}
        <p>{w.shared.free}</p>
      </div>
      <div className={css.sourcesBlock}>
        <Sources report={report} locale={locale} />
      </div>
      <p className={css.aboutYou}>
        {w.shared.aboutYou} <TextLink href="/contact">{w.shared.aboutYouLink}</TextLink>
      </p>
    </SitePage>
  )
}
