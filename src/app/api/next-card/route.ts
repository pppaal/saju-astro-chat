// GET /api/next-card: which card stands after each free result now, and which line at the top of the free 2027 result
// (src/lib/sales/types.ts, ServedCards).
//
// The same answer for everybody, so Vercel keeps it for a minute and no page waits for it: a page shows its
// first card at once and asks later (src/components/site/NextCard.tsx). Whatever goes wrong here, the answer
// is today's cards.
import { apiSuccess, createSimpleGuard, withApiMiddleware } from '@/lib/api/middleware'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'
import { logger } from '@/lib/logger'
import { servedOnPages } from '@/lib/sales/levers'
import { servedCards } from '@/lib/sales/store'
import { FIRST_VALUES, type ServedCards } from '@/lib/sales/types'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const KEPT = 'public, s-maxage=60, stale-while-revalidate=300'

async function cardsNow(): Promise<ServedCards> {
  // While the year report is not on sale, /2027 is a dead link, whatever was chosen.
  const onSale = isYearReportEnabled()
  try {
    return servedOnPages({ ...FIRST_VALUES, ...(await servedCards()) }, onSale)
  } catch (error) {
    logger.warn('[next-card] today’s cards instead', { error: String(error) })
    return servedOnPages(FIRST_VALUES, onSale)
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
