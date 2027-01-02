// GET /api/next-card: which card stands after each free result now (src/lib/sales/types.ts, CardChoice).
//
// The same answer for everybody, so Vercel keeps it for a minute and no page waits for it: a page shows its
// first card at once and asks later (src/components/site/NextCard.tsx). Whatever goes wrong here, the answer
// is today's cards.
import { apiSuccess, createSimpleGuard, withApiMiddleware } from '@/lib/api/middleware'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { logger } from '@/lib/logger'
import { leadsToYear } from '@/lib/sales/cards'
import { servedCards } from '@/lib/sales/store'
import { CARD_PLACES, FIRST_CARDS, type CardChoice } from '@/lib/sales/types'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const KEPT = 'public, s-maxage=60, stale-while-revalidate=300'

async function cardsNow(): Promise<CardChoice> {
  try {
    const cards = { ...FIRST_CARDS, ...(await servedCards()) }
    // While the year report is not on sale, /2027 is a dead link.
    if (!isYearReportEnabled()) {
      for (const place of CARD_PLACES) {
        if (leadsToYear(cards[place])) cards[place] = FIRST_CARDS[place]
      }
    }
    return cards
  } catch (error) {
    logger.warn('[next-card] today’s cards instead', { error: String(error) })
    return FIRST_CARDS
  }
}

export const GET = withApiMiddleware(
  async () => ({
    ...apiSuccess({ cards: await cardsNow() }),
    headers: {
      'Cache-Control': KEPT,
      // vercel.json puts no-store on every /api answer. This one is only for Vercel's own store.
      'Vercel-CDN-Cache-Control': KEPT,
    },
  }),
  createSimpleGuard({ route: '/api/next-card', limit: 60, windowSeconds: 60 })
)
