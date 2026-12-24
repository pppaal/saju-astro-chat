/** Which version of a stored report opens. A reader who switched finds the same one again next time. */
import { versionFor, type Answer, type VersionId, type YearlyReport } from './types'

/** Holds one word and goes only to the page of this one report. */
export const VERSION_COOKIE = 'report-version'
const ONE_YEAR = 60 * 60 * 24 * 365

export const rememberVersion = (reportId: string, version: VersionId): string =>
  `${VERSION_COOKIE}=${version}; path=/year-report/${reportId}; max-age=${ONE_YEAR}; samesite=lax`

export function versionToOpen(
  report: Pick<YearlyReport, 'versions'>,
  answer: Answer,
  asked?: string | null
): VersionId | null {
  const known = Object.values(report.versions).find(({ version }) => version === asked)
  return (known ?? versionFor(report, answer))?.version ?? null
}
