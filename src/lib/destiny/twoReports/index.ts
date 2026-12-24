/**
 * The yearly report out of facts and tables. No clock and no chance: the same birth, year and day give
 * the same text. The caller works out the facts first (./facts) and charges only when they are there.
 */
import type { Bi, VersionId, YearFree, YearlyReport, YearVersion } from './types'
import { TWO_REPORTS_YEAR_KIND } from './types'
import type { ReportFacts, VersionFacts } from './facts'
import { frameOf } from './compose/frame'
import { buildMonths } from './compose/months'
import { buildParts } from './compose/parts'
import { buildScene } from './compose/scene'
import { buildSure } from './compose/sure'
import { buildFree, buildShare, buildTop } from './compose/top'
import { typeset } from './compose/typeset'
import { buildYearKind } from './compose/year'
import { b } from './words'

function buildVersion(f: ReportFacts, v: VersionFacts): YearVersion {
  const x = frameOf(f, v)
  return {
    version: v.version,
    top: buildTop(x),
    share: buildShare(x, 'day'),
    scene: buildScene(x),
    year: buildYearKind(x, 'day'),
    ...buildMonths(x),
    parts: buildParts(x),
    sure: buildSure(x),
  }
}

const timeEdgeLine = (f: ReportFacts): Bi | null =>
  f.timeEdge && f.partner?.west
    ? b(
        'Is your birth time exact? Ten minutes could change the face and the place.',
        '태어난 시간이 정확한가요? 10분만 달라도 얼굴과 장소가 바뀔 수 있어요.'
      )
    : null

export function buildYearlyReport(f: ReportFacts): YearlyReport {
  const { context } = f
  return typeset({
    kind: TWO_REPORTS_YEAR_KIND,
    v: 1,
    year: context.year,
    madeOn: context.today,
    datesTz: context.tz,
    timeKnown: !context.facts.meta.timeUnknown,
    timeEdge: timeEdgeLine(f),
    versions: Object.fromEntries(f.versions.map((v) => [v.version, buildVersion(f, v)])),
  })
}

/** What /2027 shows before anybody pays: the drawing, one sentence and the month. */
export function buildYearFree(f: ReportFacts): Partial<Record<VersionId, YearFree>> {
  return typeset(Object.fromEntries(f.versions.map((v) => [v.version, buildFree(frameOf(f, v))])))
}

export { readYear, readYearWithCalendar, type EasyDayLoader, type ReportFacts } from './facts'
export { ReportFactsError } from './facts/context'
export { QUESTION } from './question'
