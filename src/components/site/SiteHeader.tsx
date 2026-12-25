'use client'

import { useCallback, useState, type ReactNode } from 'react'
import { ButtonLink, IconButton } from './Button'
import { MenuMark } from './icons'
import { LoadPageAgain, lazyWindow } from './lazyWindow'
import type { SiteLocale } from './links'
import { SmartLink } from './SmartLink'
import styles from './site.module.css'

// Most visits never open the menu, so no page carries its code. It comes when a pointer, a finger or
// the keyboard reaches the button, and is usually there before the tap is over.
const loadMenu = () => import('./SiteMenu')
const SiteMenu = lazyWindow(loadMenu, LoadPageAgain)
const getMenuReady = () => void loadMenu().catch(() => undefined)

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
  /** A way back in front of the name: an IconButton with BackMark. */
  before?: ReactNode
  /** A few words or marks beside the menu button. */
  note?: ReactNode
  /** What this page adds at the top of the menu. */
  menuTop?: (closeMenu: () => void) => ReactNode
}

/** Name, one clear action, menu button. Scrolls away with the page. */
export function SiteHeader({
  locale,
  action = FREE[locale],
  before,
  note,
  menuTop,
}: SiteHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = useCallback(() => setMenuOpen(false), [])
  return (
    <header className={styles.header}>
      {before}
      <SmartLink href="/" className={styles.brand}>
        DestinyPal
      </SmartLink>
      {action && (
        <ButtonLink href={action.href} kind="second" compact>
          {action.label}
        </ButtonLink>
      )}
      {note && (
        <div className={styles.headerNote}>
          <div>{note}</div>
        </div>
      )}
      <IconButton
        label={locale === 'ko' ? '메뉴' : 'Menu'}
        aria-haspopup="dialog"
        aria-expanded={menuOpen}
        onPointerEnter={getMenuReady}
        onFocus={getMenuReady}
        onClick={() => setMenuOpen(true)}
      >
        <MenuMark />
      </IconButton>
      {menuOpen && <SiteMenu locale={locale} onClose={closeMenu} top={menuTop?.(closeMenu)} />}
    </header>
  )
}
