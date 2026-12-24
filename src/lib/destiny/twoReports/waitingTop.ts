/**
 * What the page of a report shows while the AI still writes: the label, the sentence with the best day and
 * the drawing. The table report has them before the charge, so nothing is worked out a second time. They
 * lie in the cache under the id of the report for as long as an attempt can take, without birth data. The
 * page asks only for its owner. When the cache is empty, the page waits without them.
 */
import { cacheGet, cacheSet } from '@/lib/cache/redis-cache'
import type { ReportTop } from './types'

export type WaitingTop = Pick<ReportTop, 'label' | 'headline' | 'art'>

const FIFTEEN_MINUTES = 15 * 60
const keyOf = (reportId: string) => `year-waiting:v1:${reportId}`

/** Never throws, and nobody has to wait for it. */
export async function keepWaitingTop(
  reportId: string,
  { label, headline, art }: ReportTop
): Promise<void> {
  await cacheSet(keyOf(reportId), { label, headline, art }, FIFTEEN_MINUTES).catch(() => false)
}

export async function waitingTop(reportId: string): Promise<WaitingTop | null> {
  const top = await cacheGet<Partial<WaitingTop>>(keyOf(reportId)).catch(() => null)
  return top?.label && top.headline && top.art ? (top as WaitingTop) : null
}
