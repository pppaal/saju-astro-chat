import Link from 'next/link'
import type { ReactNode } from 'react'

export interface SmartLinkProps {
  href: string
  /** Opens a new tab. Say so in the words when it leaves the site. */
  newTab?: boolean
  onClick?: () => void
  className?: string
  children: ReactNode
}

/** Used by the other parts: next/link for our own pages, a plain link for everything else. */
export function SmartLink({ href, newTab = false, onClick, className, children }: SmartLinkProps) {
  const tab = newTab ? { target: '_blank', rel: 'noopener noreferrer' } : {}
  if (href.startsWith('/') && !newTab) {
    return (
      <Link href={href} onClick={onClick} className={className}>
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
