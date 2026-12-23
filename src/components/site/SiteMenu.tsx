'use client'

import GoogleLoginPanel from '@/components/auth/GoogleLoginPanel'
import { ENABLED_SERVICES } from '@/config/enabledServices'
import { useI18n } from '@/i18n/I18nProvider'
import { KO_ENABLED } from '@/i18n/localeSwitch'
import { Button, IconButton } from './Button'
import { ArrowMark, CloseMark } from './icons'
import { SMALL_LINKS, type SiteLocale } from './links'
import { Overlay } from './Overlay'
import { SmartLink } from './SmartLink'
import { useMenuAccount } from './useMenuAccount'
import styles from './site.module.css'

const LOGIN_PANEL_ID = 'site-menu-login'

/** The menu: our services, the visitor's own things, then the small links. */
export function SiteMenu({ locale, onClose }: { locale: SiteLocale; onClose: () => void }) {
  const { isAuthed, userName, loginPanelOpen, openLoginPanel, accountLinks, signOutNow } =
    useMenuAccount(true, onClose)
  const { setLocale } = useI18n()
  const ko = locale === 'ko'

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

      <nav aria-label={ko ? '메뉴' : 'Menu'}>
        <ul className={styles.menuPlaces}>
          {ENABLED_SERVICES.map((service) => (
            <li key={service.id}>
              <SmartLink href={service.href} onClick={onClose}>
                {service.label[locale]}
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
            <GoogleLoginPanel
              locale={locale}
              callbackUrl="/"
              onLinkNavigate={onClose}
              panelId={LOGIN_PANEL_ID}
              variant="light"
              className={styles.loginPanel}
            />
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
