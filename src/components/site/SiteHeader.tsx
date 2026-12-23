'use client'

import { useState } from 'react'
import { ButtonLink, IconButton } from './Button'
import { MenuMark } from './icons'
import type { SiteLocale } from './links'
import { SiteMenu } from './SiteMenu'
import { SmartLink } from './SmartLink'
import styles from './site.module.css'

export interface SiteAction {
  label: string
  href: string
}

/** Everything behind this link works without an account. */
const FREE: Record<SiteLocale, SiteAction> = {
  en: { label: 'Try it free', href: '/free' },
  ko: { label: '무료로 해 보기', href: '/free' },
}

export interface SiteHeaderProps {
  locale: SiteLocale
  /** The one clear action at the top. Leave out for "Try it free", null for none. */
  action?: SiteAction | null
  /** Only the name: no action, no menu. For global-error, where nothing the menu needs is loaded. */
  bare?: boolean
}

/** Name, one clear action, menu button. Scrolls away with the page. */
export function SiteHeader({ locale, action = FREE[locale], bare = false }: SiteHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  return (
    <header className={styles.header}>
      <SmartLink href="/" className={styles.brand}>
        DestinyPal
      </SmartLink>
      {action && !bare && (
        <ButtonLink href={action.href} kind="second" compact>
          {action.label}
        </ButtonLink>
      )}
      {!bare && (
        <IconButton
          label={locale === 'ko' ? '메뉴' : 'Menu'}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
        >
          <MenuMark />
        </IconButton>
      )}
      {menuOpen && <SiteMenu locale={locale} onClose={() => setMenuOpen(false)} />}
    </header>
  )
}
