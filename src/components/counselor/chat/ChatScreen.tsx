'use client'

import { useEffect, useRef, type ReactNode, type RefObject } from 'react'
import { IconButton } from '@/components/site/Button'
import { preloadSiteFonts, siteFonts } from '@/components/site/fonts'
import { MenuMark } from '@/components/site/icons'
import type { SiteLocale } from '@/components/site/links'
import { SiteMain } from '@/components/site/SiteMain'
import { Toasts } from '@/components/site/Toast'
import site from '@/components/site/site.module.css'
import { langOf } from './AnswerText'
import { chatName } from './chatName'
import { CreditsLink } from './CreditsLink'
import { CHAT_WORDS } from './words'
import styles from './chat.module.css'

export interface ChatScreenProps {
  locale: SiteLocale
  /** The h1: the name of the counselor, or of this chat once it has one. */
  title: string
  /** Who the chat is about: AboutYou. */
  about?: ReactNode
  /** Leave out while the page is still getting ready. */
  onMenu?: () => void
  menuOpen?: boolean
  /** The thread, then the box to write in. */
  children: ReactNode
}

/**
 * The whole page of a counselor. It stands still between the edges of the screen, only the
 * conversation in the middle moves, and it ends where the keyboard of a phone begins.
 */
export function ChatScreen({ locale, title, about, onMenu, menuOpen, children }: ChatScreenProps) {
  const screen = useRef<HTMLDivElement>(null)
  const name = chatName(title)
  const lang = langOf(name)
  // More than one line on a phone. Korean letters are twice as wide.
  const long = name.length > (lang === 'ko' ? 12 : 24)
  preloadSiteFonts()
  useVisibleScreen(screen)
  return (
    <>
      <div ref={screen} data-paper="" className={`${siteFonts} ${site.ground} ${styles.screen}`}>
        <SiteMain className={styles.main}>
          <div className={styles.bar}>
            <div>
              <h1
                lang={lang}
                className={`${site.h3} ${styles.title} ${long ? styles.titleLong : ''}`}
              >
                {name}
              </h1>
              <IconButton
                label={CHAT_WORDS[locale].menu}
                aria-haspopup="dialog"
                aria-expanded={menuOpen ?? false}
                aria-disabled={onMenu ? undefined : true}
                onClick={onMenu}
              >
                <MenuMark />
              </IconButton>
            </div>
            <div>
              <div className={styles.aboutPlace}>{about}</div>
              <CreditsLink locale={locale} />
            </div>
          </div>
          {children}
        </SiteMain>
      </div>
      {/* Beside the screen, not in it, so a message also shows above an open window. */}
      <Toasts locale={locale} />
    </>
  )
}

/**
 * An iPhone lays its keyboard over the page and pushes the page up. This keeps the screen on the part
 * that can be seen. Other phones make the page smaller themselves; then both numbers are 0.
 */
function useVisibleScreen(screen: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const view = window.visualViewport
    const element = screen.current
    if (!view || !element) return
    const fit = () => {
      // Zoomed in with two fingers, to read: the page must not follow.
      const top = view.scale > 1.01 ? 0 : Math.max(0, Math.round(view.offsetTop))
      const below =
        view.scale > 1.01 ? 0 : Math.max(0, Math.round(window.innerHeight - view.height - top))
      element.style.setProperty('--chat-top', `${top}px`)
      element.style.setProperty('--chat-below', `${below}px`)
    }
    fit()
    view.addEventListener('resize', fit)
    view.addEventListener('scroll', fit)
    return () => {
      view.removeEventListener('resize', fit)
      view.removeEventListener('scroll', fit)
    }
  }, [screen])
}
