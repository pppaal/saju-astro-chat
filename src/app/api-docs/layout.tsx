import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'API docs',
  description: 'For developers: an early description of how our own pages talk to our server.',
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
}

export default function ApiDocsLayout({ children }: { children: React.ReactNode }) {
  return children
}
