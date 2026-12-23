import { headers } from 'next/headers'
import { getServerLocale } from '@/components/seo/SEO'
import { idParamSchema } from '@/lib/api/zodValidation'
import { prisma } from '@/lib/db/prisma'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { logger } from '@/lib/logger'
import { rateLimit } from '@/lib/rateLimit'
import { getClientIp } from '@/lib/request-ip'
import { CountVisit } from './CountVisit'
import { Reading, type Shared } from './Reading'
import { SharedReading } from './SharedReading'
import type { SharedProblem } from './words'

export const dynamic = 'force-dynamic'

/** What was shared, by the same rules as /api/share/[id]. null: we can't look now. */
async function readShared(id: string): Promise<Shared | SharedProblem | null> {
  const ip = getClientIp(await headers())
  try {
    const { allowed } = await rateLimit(`share:page:${ip}`, { limit: 60, windowSeconds: 60 })
    if (!allowed) return null
    if (!idParamSchema.safeParse({ id }).success) return 'gone'
    const row = await prisma.sharedResult.findUnique({
      where: { id },
      select: { resultType: true, title: true, description: true, expiresAt: true },
    })
    if (!row || (row.expiresAt && row.expiresAt < new Date())) return 'gone'
    const { resultType: type, title, description } = row
    const ctaOpen = type === 'year-report' ? isYearReportEnabled() : undefined
    return { type, title, description: description ?? undefined, ctaOpen }
  } catch (error) {
    logger.warn('[shared] not read on the server', { error })
    return null
  }
}

/**
 * The reading stands in the page before any script runs. The browser still asks /api/share/[id] once, because
 * that counts the visit. It also takes over when there is nothing to show or the server couldn't look.
 */
export default async function SharedResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [locale, shared] = await Promise.all([getServerLocale(), readShared(id)])
  if (!shared || typeof shared === 'string') return <SharedReading id={id} first={shared} />
  return (
    <>
      <Reading locale={locale} shared={shared} />
      <CountVisit id={id} />
    </>
  )
}
