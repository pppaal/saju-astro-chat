// /og/<page>: the share picture of a page (src/lib/share/pageCards.tsx). Made once, at build time.

import { PAGE_CARD_FILES, pageCardImage, parsePageCardFile } from '@/lib/share/pageCards'

export const dynamic = 'force-static'
export const dynamicParams = false

export function generateStaticParams() {
  return PAGE_CARD_FILES.map((page) => ({ page }))
}

export async function GET(_request: Request, { params }: { params: Promise<{ page: string }> }) {
  const card = parsePageCardFile((await params).page)
  if (!card) return new Response('Not found', { status: 404 })
  return pageCardImage(card.id, card.locale)
}
