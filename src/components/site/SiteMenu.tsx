'use client'

import type { ReactNode } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { KO_ENABLED } from '@/i18n/localeSwitch'
import { Button, IconButton } from './Button'
import { ArrowMark, CloseMark } from './icons'
import { SMALL_LINKS, type SiteLocale } from './links'
import { menuPlaces } from './offers'
import { Overlay } from './Overlay'
import { SignIn } from './SignIn'
import { SmartLink } from './SmartLink'
import { useMenuAccount } from './useMenuAccount'
import styles from './site.module.css'

const LOGIN_PANEL_ID = 'site-menu-login'

interface SiteMenuProps {
  locale: SiteLocale
  onClose: () => void
  /** What this page adds (SiteHeader's menuTop). */
  top?: ReactNode
}

/** The menu: what this page adds, our services, the visitor's own things, then the small links. */
export default function SiteMenu({ locale, onClose, top }: SiteMenuProps) {
  const { isAuthed, userName, loginPanelOpen, openLoginPanel, accountLinks, signOutNow } =
    useMenuAccount(true, onClose)
  const { setLocale } = useI18n()
  const ko = locale === 'ko'
  // The menu is only ever drawn after a tap. The root layout says when /2027 is not there.
  const yearOpen = !document.documentElement.hasAttribute('data-year-closed')

  return (
    <Overlay place="side" label={ko ? '메뉴' : 'Menu'} onClose={onClose}>
      <div className={styles.menuTop}>
        <SmartLink href="/" onClick={onClose} className={styles.brand}>
          DestinyPal
        </SmartLink>
        <IconButton label={ko ? '메뉴 닫기' : 'Close menu'} onClick={onClose}>
          <CloseMark />
        </IconButton>
      </div>

      {top}

      <nav aria-label={ko ? '메뉴' : 'Menu'}>
        <ul className={styles.menuPlaces}>
          {menuPlaces(locale, { yearOpen }).map((place) => (
            <li key={place.href}>
              <SmartLink href={place.href} onClick={onClose}>
                {place.label}
                <ArrowMark />
              </SmartLink>
            </li>
          ))}
        </ul>

        <ul className={styles.menuAccount}>
          {accountLinks.map((link) => (
            <li key={link.href}>
              <SmartLink href={link.href} onClick={onClose}>
                {link[locale]}
              </SmartLink>
            </li>
          ))}
        </ul>

        <div className={styles.menuSignIn}>
          {isAuthed ? (
            <>
              <p>{ko ? `${userName}님으로 로그인됨` : `Signed in as ${userName}`}</p>
              <Button kind="second" onClick={signOutNow}>
                {ko ? '로그아웃' : 'Sign out'}
              </Button>
            </>
          ) : loginPanelOpen ? (
            <SignIn locale={locale} onLinkNavigate={onClose} panelId={LOGIN_PANEL_ID} />
          ) : (
            <Button
              wide
              onClick={openLoginPanel}
              aria-expanded={false}
              aria-controls={LOGIN_PANEL_ID}
            >
              {ko ? '로그인' : 'Sign in'}
            </Button>
          )}
        </div>

        <ul className={styles.smallLinks}>
          {SMALL_LINKS.map((link) => (
            <li key={link.href}>
              <SmartLink href={link.href} onClick={onClose}>
                {link[locale]}
              </SmartLink>
            </li>
          ))}
        </ul>

        {KO_ENABLED && (
          <Button kind="quiet" onClick={() => setLocale(ko ? 'en' : 'ko')}>
            {ko ? 'English' : '한국어'}
          </Button>
        )}
      </nav>
    </Overlay>
  )
}
