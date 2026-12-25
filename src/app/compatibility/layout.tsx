import type { Metadata } from 'next'
import type { ReactNode } from 'react'

// Every page below has its own title, description and address. Nothing of that stands here: a page takes
// over what its layout says, and that is how /compatibility/free once told Google it was another page.
export const metadata: Metadata = {
  title: {
    default: 'Compatibility',
    // The titles below come as they are. Without this line the root layout would add " | DestinyPal" to
    // the 78 zodiac pairs, which are long enough.
    template: '%s',
  },
}

export default function CompatibilityLayout({ children }: { children: ReactNode }) {
  return children
}
