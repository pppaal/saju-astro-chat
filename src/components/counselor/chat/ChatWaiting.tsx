'use client'

import type { SiteLocale } from '@/components/site/links'
import { Loading } from '@/components/site/Loading'
import { useI18n } from '@/i18n/I18nProvider'
import { ChatScreen } from './ChatScreen'
import { ChatStart } from './ChatStart'
import { Composer } from './Composer'
import { CHAT_WORDS, type ChatKind } from './words'
import styles from './chat.module.css'

/**
 * A counselor before its page is ready: what the server sends first. The words can be read at once,
 * and everything has its final place, so nothing jumps when the chat itself takes over.
 */
export function ChatWaiting({ kind }: { kind: ChatKind }) {
  const locale: SiteLocale = useI18n().locale === 'ko' ? 'ko' : 'en'
  return (
    <ChatScreen locale={locale} title={CHAT_WORDS[locale].title[kind]}>
      <WaitingChat kind={kind} locale={locale} />
    </ChatScreen>
  )
}

/** Instead of the start, while an earlier chat is on its way that somebody picked from the menu. */
export function OpeningChat({ locale }: { locale: SiteLocale }) {
  return <Loading locale={locale} label={CHAT_WORDS[locale].openingChat} />
}

/** The same, for a page that shows its own title and only waits for what belongs to the visitor. */
export function WaitingChat({
  kind,
  locale,
  opening = false,
}: {
  kind: ChatKind
  locale: SiteLocale
  opening?: boolean
}) {
  return (
    <>
      <div className={styles.thread}>
        {opening ? <OpeningChat locale={locale} /> : <ChatStart kind={kind} locale={locale} />}
      </div>
      <Composer
        waiting
        kind={kind}
        locale={locale}
        value=""
        onChange={nothing}
        onSend={nothing}
        busy={false}
        sources={{ saju: true, astro: true }}
        onSources={nothing}
        file={{ name: '', reading: false, onPick: nothing, onTakeOff: nothing }}
        onTarot={nothing}
        onChart={nothing}
      />
    </>
  )
}

const nothing = () => {}
