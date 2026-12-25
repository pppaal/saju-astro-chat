'use client'

import type { SiteLocale } from '@/components/site/links'
import { Notice } from '@/components/site/Notice'
import styles from './chat/chat.module.css'

const WORDS = {
  en: {
    title: 'The chat stopped working',
    text: 'This one’s on us. If you’re signed in, your chat is saved. Open it again to go on. If an answer was on its way, you won’t pay for it twice.',
    open: 'Open the chat again',
    fresh: 'Start a new chat',
  },
  ko: {
    title: '채팅이 멈췄어요',
    text: '저희 쪽 문제예요. 로그인했다면 대화는 저장돼 있어요. 다시 열어서 이어 가세요. 답변을 받던 중이었더라도 두 번 결제되지 않아요.',
    open: '채팅 다시 열기',
    fresh: '새 채팅 시작하기',
  },
}

/**
 * In place of a chat that broke. Loading the page again opens the saved chat and fetches a finished
 * answer. It comes with the page: after a crash nothing should have to be fetched first.
 */
export function ChatErrorFallback({
  locale,
  onNewChat,
}: {
  locale: SiteLocale
  onNewChat: () => void
}) {
  const w = WORDS[locale]
  return (
    <div className={styles.thread}>
      <Notice
        kind="error"
        locale={locale}
        title={w.title}
        text={w.text}
        actions={[
          { label: w.open, onClick: () => window.location.reload() },
          { label: w.fresh, onClick: onNewChat },
        ]}
      />
    </div>
  )
}
