'use client'

import { useEffect, useState } from 'react'
import { Button, ButtonLink } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { SitePage } from '@/components/site/SitePage'
import { TextLink } from '@/components/site/TextLink'
import { useToast } from '@/components/site/Toast'
import type { StoredCoupleReport, Who } from '@/lib/compatibility/coupleReport/types'
import { withShareUtm } from '@/lib/share/shareUtm'
import { lineAbout } from './lineAbout'
import { copy, hasShareSheet, share } from './outbox'
import css from './report.module.css'
import {
  AlsoRare,
  Arguing,
  Dates,
  InShortPart,
  Note,
  Pulls,
  Sources,
  tickable,
  Week,
  WhereItHurts,
} from './ReportBody'
import { atStart, ReportTop } from './ReportTop'
import { BothTicks, TicksBox } from './TicksBox'
import { takeTicks } from './ticksInAddress'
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

/**
 * What goes back into the chat. It has to be something one can answer: a line the other one ticked
 * about the reader and the reader did not, once the two lists have been compared.
 */
export function replyFor(
  report: StoredCoupleReport,
  mine: readonly string[],
  {
    toFriend,
    reader,
    theirs,
  }: { toFriend: boolean; reader: Who; theirs: readonly string[] | null },
  locale: SiteLocale
): string {
  const w = COUPLE_WORDS[locale].shared
  const reply = report.messages.reply[locale]
  if (report.form === 'crush') return reply
  const lines = tickable(report)
  if (mine.length === 0) return toFriend ? w.replyFriend : w.replyPlain
  if (toFriend) return w.replyFriendTicks(mine.length, lines.length)
  const count = reply.replace('{n}', String(mine.length)).replace('{m}', String(lines.length))
  const { name, label } = report.people[reader]
  if (!theirs || !name) return count
  const disputed = lines
    .filter(({ id }) => theirs.includes(id) && !mine.includes(id))
    .map(({ text }) => lineAbout(text[locale], label[locale]))
    .find((line) => line.includes(label[locale]))
  return disputed ? w.replyDisputed(mine.length, lines.length, disputed) : count
}

/** The whole report behind a link, for the other one of the two or for a friend. No form, no sign-up. */
export function SharedCoupleReport({ locale, report, from, toFriend }: SharedCoupleReportProps) {
  const w = COUPLE_WORDS[locale]
  const crush = report.form === 'crush'
  /** Neither of the two. A report about a crush never goes to the person it is about. */
  const outsider = toFriend || crush
  const other: Who = from === 0 ? 1 : 0
  const reader = outsider ? null : other
  const home = withShareUtm('/compatibility/free', 'compatibility')
  const today = useToday()
  const [ids, setIds] = useState<readonly string[]>([])
  const toast = useToast()

  /** What the sender ticked. It came with the link and is only shown to the other one of the two. */
  const [theirs, setTheirs] = useState<readonly string[] | null>(null)
  const [compared, setCompared] = useState(false)
  useEffect(() => {
    const found = takeTicks(tickable(report))
    if (found && !outsider) setTheirs(found)
  }, [report, outsider])

  const lines = tickable(report)
  const sender = report.people[from].label[locale]
  const ticks = crush
    ? null
    : {
        ids,
        toggle: (id: string) =>
          setIds((now) => (now.includes(id) ? now.filter((one) => one !== id) : [...now, id])),
      }

  const reply = async () => {
    const known = { toFriend, reader: other, theirs: compared ? theirs : null }
    const text = replyFor(report, ids, known, locale)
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
      <div className={css.report}>
        <AlsoRare report={report} locale={locale} />
        <InShortPart report={report} locale={locale} />
        <Pulls report={report} locale={locale} reader={reader} />
        <Week
          report={report}
          locale={locale}
          ticks={ticks}
          tap={toFriend ? w.shared.friendTap : undefined}
        />
        <WhereItHurts report={report} locale={locale} />
        <Arguing report={report} locale={locale} ticks={ticks} />
        {(ids.length > 0 || theirs) && (
          <TicksBox right={ids.length} of={lines.length} locale={locale}>
            {theirs &&
              (compared ? (
                <BothTicks
                  report={report}
                  locale={locale}
                  mine={ids}
                  theirs={theirs}
                  reader={other}
                />
              ) : (
                <>
                  <p>{w.shared.theirs(atStart(sender))}</p>
                  <Button kind="second" compact onClick={() => setCompared(true)}>
                    {w.shared.showTheirs(sender)}
                  </Button>
                </>
              ))}
            {ids.length > 0 && answer}
          </TicksBox>
        )}
        <Note report={report} locale={locale} reader={reader} />
        <Dates dates={report.dates} crush={crush} locale={locale} today={today} />
        {report.closing && <p className={css.closing}>{report.closing[locale]}</p>}

        <div className={`${css.send} ${css.again}`}>
          {mainIsMine && own}
          {/* With ticks the answer stands under the list already. */}
          {(ids.length === 0 || mainIsMine) && answer}
          {!mainIsMine && own}
          <p>{w.shared.free}</p>
        </div>
        <Sources report={report} locale={locale} />
        <p className={css.aboutYou}>
          {w.shared.aboutYou} <TextLink href="/contact">{w.shared.aboutYouLink}</TextLink>
        </p>
      </div>
    </SitePage>
  )
}
