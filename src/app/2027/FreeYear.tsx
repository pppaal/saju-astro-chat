'use client'

/**
 * /2027 with TWO_REPORTS on: the free part of the new yearly report, and what it leads to.
 *   Screen 1: the drawing, one question (single or with someone), one sentence, the month and why. The
 *   exact day is what is sold. Nobody has to answer the question. When the birth time or the city is
 *   missing there is no face, and the page asks for it here.
 *   Screen 2: what kind of year it is, with a line for love, work and money, and one month of the twelve
 *   as it stands in the report.
 *   Then the same purchase card as before (UnlockYearReport): sign-in, price window and money steps are
 *   its own. The answer only decides which version opens first; both are in the report.
 */

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ButtonLink } from '@/components/site/Button'
import { AskMissing, AskWho } from '@/components/twoReports/AskWho'
import { MonthFold } from '@/components/twoReports/MonthPath'
import css from '@/components/twoReports/report.module.css'
import { ReportTop } from '@/components/twoReports/ReportTop'
import { ShareFace } from '@/components/twoReports/ShareFace'
import { WARM } from '@/components/twoReports/warm'
import { YearInShort } from '@/components/twoReports/YearInShort'
import styles from '@/components/yearReport/yearCalendar.module.css'
import type { InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { Answer, QuestionWords } from '@/lib/destiny/twoReports/types'
import type { YearReportBirthBody } from '@/lib/destiny/yearReport/input'
import { currentViewKey, trackFunnelOnce } from '@/lib/metrics/funnelOnce'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import { keepAnswer, keptAnswer } from './keptAnswer'
import type { FreeYearVersions } from './loadFreeYear'
import UnlockYearReport from './UnlockYearReport'
import { useChangeBirthday } from './useChangeBirthday'
import { yearFreeWords, yearReportInside, yearReportLandingCopy } from './yearReportCopy'

export interface FreeYearProps {
  lang: 'ko' | 'en'
  year: number
  price: number
  free: FreeYearVersions
  question: InLanguage<QuestionWords>
  birth: YearReportBirthBody
  place: string | null
  viewerTz: string | null
  owned: { reportId: string | null; hasAny: boolean }
}

const TO_BUY = 'full'

export default function FreeYear({
  lang,
  year,
  price,
  free,
  question,
  birth,
  place,
  viewerTz,
  owned,
}: FreeYearProps) {
  const w = yearFreeWords(lang, year)
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [knowsNot, setKnowsNot] = useState(false)
  const change = useChangeBirthday({
    lang,
    title: yearReportLandingCopy(lang, year, price).formTitle,
    birth,
    place,
    viewerTz,
  })

  // One view of the free page, by name only, as before.
  useEffect(() => {
    trackFunnelOnce('year.preview_view', currentViewKey())
  }, [])

  // Signing in leaves the page: the answer is still there afterwards, in this tab and for this birthday.
  useEffect(() => {
    setAnswer(keptAnswer(birth))
  }, [birth])

  const say = (next: Answer) => {
    setAnswer(next)
    keepAnswer(birth, next)
  }

  const shown = free.young ?? (answer === 'with' ? free.with : free.single) ?? free.single
  if (!shown) return null
  const adult = shown.version !== 'young'
  // Only the person to meet has a face, and only a time and a city can draw it.
  const missing =
    shown.art.kind !== 'thing' || owned.reportId || knowsNot
      ? null
      : birth.birthTimeUnknown
        ? question.time
        : question.city

  return (
    <div className={css.free} style={WARM} data-testid="year-free">
      <ReportTop
        top={shown}
        locale={lang}
        promise={shown.promise}
        before={
          adult && free.single && free.with ? (
            <AskWho
              words={question}
              shown={shown.version === 'with' ? 'with' : 'single'}
              onAnswer={say}
            />
          ) : undefined
        }
        button={
          owned.reportId ? (
            <ButtonLink wide href={`/year-report/${owned.reportId}`}>
              {w.openOwn}
            </ButtonLink>
          ) : (
            <ButtonLink wide href={`#${TO_BUY}`}>
              {!shown.days ? w.getAll : adult ? w.seeDay : w.seeDates}
            </ButtonLink>
          )
        }
      />
      {missing && (
        <AskMissing words={missing} onAdd={change.open} onSkip={() => setKnowsNot(true)} />
      )}
      {shown.share && (
        <div className={css.fromFree}>
          <ShareFace share={shown.share} kind="quiet" locale={lang}>
            {shown.art.kind === 'face' ? w.askFriend : w.askFriendWho}
          </ShareFace>
        </div>
      )}
      <YearInShort year={shown.year} locale={lang} folded={!adult} />
      {shown.sample && !owned.reportId && (
        <section className={css.sample}>
          <h2 className={css.label}>{w.sampleTitle}</h2>
          <div className={css.months}>
            <MonthFold row={shown.sample} locale={lang} />
          </div>
        </section>
      )}

      {owned.reportId ? (
        <p className={css.reason}>{w.haveOwn}</p>
      ) : (
        <section id={TO_BUY} className={css.unlock}>
          <div className={styles.root} data-card="">
            <UnlockYearReport
              lang={lang}
              price={price}
              year={year}
              inside={yearReportInside(lang, shown)}
              birth={birth}
              place={place}
              viewerTz={viewerTz}
              report={{ answer: answer ?? 'unsaid', title: w.getAll, working: w.working }}
              change={change}
            />
          </div>
        </section>
      )}

      <div className={css.end}>
        {!owned.reportId && owned.hasAny && (
          <Link href="/year-report" className={css.link}>
            {w.saved}
          </Link>
        )}
        <Link
          href="/calendar"
          className={css.link}
          data-cross="calendar"
          prefetch={false}
          referrerPolicy="origin"
          onClick={() => trackFunnel('year.calendar_click')}
        >
          {w.calendar}
        </Link>
      </div>
      {change.form}
    </div>
  )
}
