'use client'

import React from 'react'
import ChatBubbleContent from '@/components/chat/ChatBubbleContent'
import CutOffNote from '@/components/counselor/CutOffNote'
import type { Message } from './chat-constants'

interface MessageRowProps {
  message: Message
  index: number
  lang: string
  styles: Record<string, string>
  /** 잘림 감지된 마지막 assistant 메시지에 한해 부모가 핸들러 주입. */
  onRetry?: () => void
}

// 한쪽 소스만으로 만든 답 밑에 다는 작은 표시(ko/en) — 사용자가 이 답이 무엇을 보고 나온 건지
// 바로 안다(예전엔 토글 상태를 확인할 길이 없어 "점성만 골랐는데 점성이 안 간다"로 읽혔다).
// 둘 다로 만든 답·태그 없는 옛 답엔 달지 않는다.
const SOURCE_BADGE: Record<'saju' | 'astro', { ko: string; en: string }> = {
  saju: { ko: '사주만으로 본 답', en: 'Saju only' },
  astro: { ko: '점성만으로 본 답', en: 'Astrology only' },
}

function singleSourceOf(message: Message): 'saju' | 'astro' | null {
  const src = message.sources
  if (!src || src.saju === src.astro) return null
  return src.astro ? 'astro' : 'saju'
}

// 말풍선 내부 콘텐츠는 공통 ChatBubbleContent (Phase 2 리팩토링) — 카드
// 이미지 추출 + markdown 처리는 거기서 단일 출처. 외부 wrapper (row class /
// avatar / bubble container) 는 destiny 디자인을 그대로 유지.
const MessageRow = React.memo(function MessageRow({
  message,
  index,
  lang,
  styles: s,
  onRetry,
}: MessageRowProps) {
  const isAssistant = message.role === 'assistant'
  const rowClass = `${s.messageRow} ${isAssistant ? s.assistantRow : s.userRow}`
  const messageClass = isAssistant ? s.assistantMessage : s.userMessage
  const single = isAssistant && message.content.trim() ? singleSourceOf(message) : null
  const badge = single ? SOURCE_BADGE[single][lang === 'ko' ? 'ko' : 'en'] : null

  return (
    <div
      key={message.id || index}
      className={rowClass}
      style={{ animationDelay: `${index * 0.1}s` }}
    >
      {isAssistant && <div className={s.counselorAvatar} />}

      <div className={s.messageBubble}>
        <div className={messageClass}>
          <ChatBubbleContent role={message.role} content={message.content} theme="dark" />
        </div>
        {badge && (
          <span className={s.sourceBadge} data-source={single}>
            {badge}
          </span>
        )}
        {isAssistant && message.incomplete && (
          <CutOffNote
            lang={lang === 'ko' ? 'ko' : 'en'}
            message={message}
            onRetry={onRetry}
            buttonClassName={s.retryButton}
          />
        )}
      </div>

      {!isAssistant && (
        <div className={s.avatar}>
          <span className={s.avatarIcon}>{'\u{1F464}'}</span>
        </div>
      )}
    </div>
  )
})

export default MessageRow
export type { MessageRowProps }
