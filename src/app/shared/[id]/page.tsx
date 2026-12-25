import { headers } from 'next/headers'
import { SharedFrame } from '@/components/personal/SharedFrame'
import { getServerLocale } from '@/components/seo/SEO'
import { ERROR_WORDS } from '@/components/site/errorWords'
import { NEXT_STEPS, type NextStepTopic } from '@/components/site/nextSteps'
import { Notice } from '@/components/site/Notice'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { StepSheet } from '@/components/site/StepSheet'
import { idParamSchema } from '@/lib/api/zodValidation'
import { prisma } from '@/lib/db/prisma'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { logger } from '@/lib/logger'
import { rateLimit } from '@/lib/rateLimit'
import { getClientIp } from '@/lib/request-ip'
import { CountVisit } from './CountVisit'
import { Told } from './Told'
import { SHARED_WORDS, type SharedProblem } from './words'

export const dynamic = 'force-dynamic'

interface Shared {
  resultType: string
  title: string
  description: string | null
}

/** What was shared, or why it can't be shown. The rules are those of /api/share/[id]. */
async function readShared(id: string): Promise<Shared | SharedProblem> {
  const ip = getClientIp(await headers())
  try {
    const { allowed } = await rateLimit(`share:page:${ip}`, { limit: 60, windowSeconds: 60 })
    if (!allowed) return 'tooMany'
    if (!idParamSchema.safeParse({ id }).success) return 'gone'
    const row = await prisma.sharedResult.findUnique({
      where: { id },
      select: { resultType: true, title: true, description: true, expiresAt: true },
    })
    return row && !(row.expiresAt && row.expiresAt < new Date()) ? row : 'gone'
  } catch (error) {
    logger.error('[shared] could not read a shared result', { error })
    return 'failed'
  }
}

/** What a visitor who liked it can do next. The report is only offered while it is sold. */
function nextTopic(type: string): NextStepTopic {
  if (type === 'year-report' && isYearReportEnabled()) return 'year'
  if (type === 'tarot') return 'cards'
  if (type === 'compatibility') return 'match'
  return 'calendar'
}

/** A reading somebody shared with a link. No account needed, and nothing about the person's birth. */
export default async function SharedResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [locale, shared] = await Promise.all([getServerLocale(), readShared(id)])
  const w = SHARED_WORDS[locale]

  if (typeof shared === 'string') {
    const { again, home } = ERROR_WORDS[locale]
    const gone = shared === 'gone'
    return (
      <SitePage locale={locale}>
        <Notice
          as="h1"
          kind={gone ? 'expired' : 'error'}
          locale={locale}
          {...w.problems[shared]}
          actions={[
            // "?" is this same page, asked for once more.
            gone ? { label: w.free, href: '/free' } : { label: again, href: '?' },
            { label: home, href: '/' },
          ]}
        />
      </SitePage>
    )
  }

  const { resultType, title, description } = shared
  const topic = nextTopic(resultType)
  const { href, [locale]: step } = NEXT_STEPS[topic]
  const button = { href, label: topic === 'year' ? w.preview : step.button }
  return (
    <SharedFrame
      locale={locale}
      title={w.kinds[resultType] ?? w.other}
      lead={resultType === 'year-report' ? w.fromReport : w.from}
      button={button}
      next={
        <StepSheet
          title={step.title}
          text={step.text}
          button={button}
          note={step.note}
          also={{ href: '/free', label: w.free }}
        />
      }
    >
      <Section title={w.theirs(title)}>{description && <Told text={description} />}</Section>
      <CountVisit id={id} />
    </SharedFrame>
  )
}
