import { useEffect, useState } from 'react'
import { CREDIT_PACKS, type CreditPackType } from '@/lib/config/pricing'
import { packAnchor } from '@/lib/credits/shortfall'

/**
 * The pack that somebody was sent for: the window for too few credits leads to /pricing#pack-standard. The page
 * brings that pack to the middle of the screen and puts the focus on its name (the element with the id), so the
 * next stop of the Tab key is its button. Null when the address names no pack of this page.
 */
export function useOfferedPack(): CreditPackType | null {
  const [offered, setOffered] = useState<CreditPackType | null>(null)

  // After the first drawing: only then the pack is there, and the router has done its own scrolling.
  useEffect(() => {
    const pack = Object.values(CREDIT_PACKS).find(
      ({ id }) => window.location.hash === `#${packAnchor(id)}`
    )
    const name = pack && document.getElementById(packAnchor(pack.id))
    if (!name) return
    setOffered(pack.id)
    name.scrollIntoView({ block: 'center', behavior: 'instant' })
    name.focus({ preventScroll: true })
  }, [])

  return offered
}
