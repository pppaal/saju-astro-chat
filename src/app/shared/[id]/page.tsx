import { headers } from 'next/headers'
import { idParamSchema } from '@/lib/api/zodValidation'
import { prisma } from '@/lib/db/prisma'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { logger } from '@/lib/logger'
import { rateLimit } from '@/lib/rateLimit'
import { getClientIp } from '@/lib/request-ip'
import { SharedReading, type Shared } from './SharedReading'
import type { SharedProblem } from './words'

export const dynamic = 'force-dynamic'

/**
 * What was shared, so that it stands there before any script runs. The rules are those of
 * /api/share/[id], which the page asks as well: it counts the visit, and it answers when this can't.
 */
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

export default async function SharedResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <SharedReading id={id} first={await readShared(id)} />
}
