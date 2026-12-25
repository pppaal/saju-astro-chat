import Link from 'next/link'
import type { ReactNode } from 'react'

export interface SmartLinkProps {
  href: string
  /** Opens a new tab. Say so in the words when it leaves the site. */
  newTab?: boolean
  /** Off in long lists: a link in view asks the server twice before anybody taps it. */
  prefetch?: false
  onClick?: () => void
  className?: string
  children: ReactNode
}

/** Fetched ahead, this page brings 93 KB of font rules from Google along, and most visitors never open it. */
const HEAVY = '/integrated-report'

/** Used by the other parts: next/link for our own pages, a plain link for everything else. */
export function SmartLink({
  href,
  newTab = false,
  prefetch = href === HEAVY ? false : undefined,
  onClick,
  className,
  children,
}: SmartLinkProps) {
  const tab = newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {}
  if (href.startsWith('/') && !newTab) {
    return (
      <Link href={href} prefetch={prefetch} onClick={onClick} className={className}>
        {children}
      </Link>
    )
  }
  return (
    <a href={href} onClick={onClick} className={className} {...tab}>
      {children}
    </a>
  )
}
