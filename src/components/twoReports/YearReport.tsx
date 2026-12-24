'use client'

import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button, buttonLook } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { SmartLink } from '@/components/site/SmartLink'
import type { InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import { rememberVersion } from '@/lib/destiny/twoReports/openVersion'
import type { Answer, VersionId, YearlyReport } from '@/lib/destiny/twoReports/types'
import { AiBody, AiTop } from './AiReport'
import type { AiText } from './aiText'
import { MonthFold, MonthPath } from './MonthPath'
import css from './report.module.css'
import { HowSure, ReportParts } from './ReportParts'
import { ReportTop } from './ReportTop'
import { SceneScreen } from './SceneScreen'
import { ShareFace } from './ShareFace'
import { WARM } from './warm'
import { REPORT_WORDS } from './words'
import { YearGrid } from './YearGrid'
import { YearInShort } from './YearInShort'

export interface YearReportProps {
  report: InLanguage<YearlyReport>
  reportId: string
  /** What the reader said before paying. */
  answer: Answer
  /** The version that opens first. */
  opens: VersionId
  locale: SiteLocale
  /** The longer text of one version (switch YEAR_AI). The other one shows the text of the tables. */
  ai?: AiText | null
}

const openAllFolds = () => {
  for (const fold of document.querySelectorAll('details')) fold.open = true
}

/** The bought yearly report. Both versions are here already: switching asks no server and costs nothing. */
export function YearReport({ report, reportId, answer, opens, locale, ai }: YearReportProps) {
  const w = REPORT_WORDS[locale]
  const [shown, setShown] = useState(opens)
  const headline = useRef<HTMLHeadingElement>(null)
  // Paper has no taps. This also holds for whoever prints from the menu of the browser.
  useEffect(() => {
    window.addEventListener('beforeprint', openAllFolds)
    return () => window.removeEventListener('beforeprint', openAllFolds)
  }, [])
  const version = report.versions[shown] ?? Object.values(report.versions)[0]
  if (!version) return null
  const { top, share, scene, year, months, parts, sure, calendar } = version
  const written = ai?.version === version.version ? ai : null

  const turnTo = (to: VersionId) => {
    document.cookie = rememberVersion(reportId, to)
    flushSync(() => setShown(to))
    window.scrollTo({ top: 0 })
    headline.current?.focus({ preventScroll: true })
  }
  const other = top.otherVersion && report.versions[top.otherVersion.to] && (
    <aside className={css.other}>
      <p>{top.otherVersion.line}</p>
      <Button kind="second" onClick={() => top.otherVersion && turnTo(top.otherVersion.to)}>
        {top.otherVersion.button}
      </Button>
    </aside>
  )
  const print = () => {
    openAllFolds()
    window.print()
  }
  const send = top.button && share && (
    <ShareFace share={share} locale={locale}>
      {top.button}
    </ShareFace>
  )
  const toCalendar = (
    // A plain link: a phone opens the file in its calendar, and nothing is fetched ahead.
    <a
      className={buttonLook({ wide: true })}
      href={`/api/year-report/${reportId}/ics?ref=all&for=${version.version}`}
    >
      {months.button}
    </a>
  )
  const afterTop = (
    <>
      {report.timeEdge && <p className={css.edgeNote}>{report.timeEdge}</p>}
      {answer === 'unsaid' && other}
    </>
  )
  // The version for two draws no face, so only the other one knows what was missing.
  const missing = Object.values(report.versions).some((one) => one.top.artNote)
    ? report.timeKnown
      ? 'city'
      : 'time'
    : null
  const withSomeone = answer === 'with' || version.version === 'with'

  return (
    <article className={css.report} style={WARM} data-print-area="">
      {written ? (
        <>
          <AiTop
            text={written.text}
            label={top.label}
            art={top.art}
            note={missing && w.ai.without[missing]}
            locale={locale}
            headlineRef={headline}
          />
          {afterTop}
          <AiBody text={written.text} version={version} locale={locale} button={toCalendar} />
          {send && (
            <div className={css.mainButton} data-print-hide="">
              {send}
            </div>
          )}
        </>
      ) : (
        <>
          <ReportTop
            top={top}
            locale={locale}
            headlineRef={headline}
            artNote={missing && (top.artNote ? w.noFace : w.ai.without)[missing]}
            button={send}
            low
          />
          {afterTop}
          {scene && <SceneScreen scene={scene} locale={locale} />}
          <YearInShort year={year} locale={locale} folded />
          <MonthPath title={months.title} lead={months.lead} note={w.download} button={toCalendar}>
            {months.rows.map((row) => (
              <MonthFold key={row.month} row={row} locale={locale} />
            ))}
          </MonthPath>
          <ReportParts parts={parts} locale={locale} />
          <HowSure sure={sure} />
        </>
      )}
      <YearGrid
        page={written ? { ...calendar, days: [...calendar.days, ...written.days] } : calendar}
        year={report.year}
        locale={locale}
      />
      {(withSomeone || written) && (
        <div className={css.closing}>
          {withSomeone && (
            <p>
              {w.help.ask} <a href={`tel:${w.help.call.replaceAll('-', '')}`}>{w.help.call}</a>
            </p>
          )}
          {written && <p>{w.ai.by}</p>}
        </div>
      )}
      <div className={css.end} data-print-hide="">
        {answer !== 'unsaid' && other}
        <p className={css.promise}>{top.promise}</p>
        <Button kind="second" onClick={print}>
          {w.print}
        </Button>
        <SmartLink href="/year-report" className={css.link}>
          {w.all}
        </SmartLink>
      </div>
    </article>
  )
}
