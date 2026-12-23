'use client'

import { useState } from 'react'
import { handOff } from '@/components/calendar/fortune/shareLink'
import { SHARE_BUTTON_TEXT } from '@/components/calendar/shareColors'

export interface MadeLink {
  url: string
  title: string
  text: string
}

/**
 * The link is made, but the browser refused to send or copy it: Safari allows both only right after a tap, and that tap
 * was used up while we waited for the link. So here is the link, big enough to read, and a button for the next tap.
 */
export function ReadyLink({
  link: { url, title, text },
  isKo,
  color = SHARE_BUTTON_TEXT,
}: {
  link: MadeLink
  isKo: boolean
  color?: string
}) {
  const [copied, setCopied] = useState(false)
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  const label = copied
    ? { en: 'Link copied', ko: '링크를 복사했어요' }
    : canShare
      ? { en: 'Send the link', ko: '링크 보내기' }
      : { en: 'Copy link', ko: '링크 복사' }

  return (
    <div
      role="status"
      style={{
        display: 'grid',
        justifyItems: 'center',
        gap: 8,
        color,
        fontSize: 16,
        lineHeight: 1.4,
      }}
    >
      <span>{isKo ? '링크가 준비됐어요.' : 'Your link is ready.'}</span>
      <span style={{ overflowWrap: 'anywhere', textAlign: 'center', userSelect: 'all' }}>
        {url}
      </span>
      <button
        type="button"
        onClick={async () => setCopied((await handOff(url, title, text)) === 'copied')}
        style={{
          minHeight: 48,
          padding: '0 24px',
          border: '1px solid currentColor',
          borderRadius: 999,
          background: 'transparent',
          color: 'inherit',
          fontWeight: 700,
          cursor: 'pointer',
        }}
      >
        {isKo ? label.ko : label.en}
      </button>
    </div>
  )
}
