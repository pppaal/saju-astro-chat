'use client'

import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button, buttonLook } from '@/components/site/Button'
import type { SiteLocale } from '@/components/site/links'
import { SmartLink } from '@/components/site/SmartLink'
import type { InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import { rememberVersion } from '@/lib/destiny/twoReports/openVersion'
import type { Answer, VersionId, YearlyReport } from '@/lib/destiny/twoReports/types'
import { MonthPath } from './MonthPath'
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
}

/** The bought yearly report. Both versions are here already: switching asks no server and costs nothing. */
export function YearReport({ report, reportId, answer, opens, locale }: YearReportProps) {
  const w = REPORT_WORDS[locale]
  const [shown, setShown] = useState(opens)
  const headline = useRef<HTMLHeadingElement>(null)
  const version = report.versions[shown] ?? Object.values(report.versions)[0]
  if (!version) return null
  const { top, share, scene, year, months, parts, sure, calendar } = version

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
    for (const fold of document.querySelectorAll('details')) fold.open = true
    window.print()
  }

  return (
    <article className={css.report} style={WARM} data-print-area="">
      <ReportTop
        top={top}
        locale={locale}
        headlineRef={headline}
        artNote={top.artNote && w.noFace[report.timeKnown ? 'city' : 'time']}
        button={
          top.button &&
          share && (
            <ShareFace share={share} locale={locale}>
              {top.button}
            </ShareFace>
          )
        }
        low
      />
      {report.timeEdge && <p className={css.edgeNote}>{report.timeEdge}</p>}
      {answer === 'unsaid' && other}
      {scene && <SceneScreen scene={scene} locale={locale} />}
      <YearInShort year={year} locale={locale} folded />
      <MonthPath
        months={months}
        locale={locale}
        note={w.download}
        button={
          // A plain link: a phone opens the file in its calendar, and nothing is fetched ahead.
          <a
            className={buttonLook({ wide: true })}
            href={`/api/year-report/${reportId}/ics?ref=all&for=${version.version}`}
          >
            {months.button}
          </a>
        }
      />
      <ReportParts parts={parts} locale={locale} />
      <HowSure sure={sure} />
      <YearGrid page={calendar} year={report.year} locale={locale} />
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
