'use client'

/**
 * StoryShareFrame — 인스타/스레드 스토리용 1080×1920(9:16) 캡처 프레임.
 *
 * 정사각(1080) 공유 카드를 가운데에 960 으로 줄여 얹고, 위에 워드마크, 아래에
 * 도메인 + (설정돼 있으면) @핸들을 박는다. 위·아래 250px 은 스토리 UI(프로필·
 * 답장창)가 덮는 자리라 비워 둔다. 캡처 호환성 규칙은 카드들과 같다 — 명시 hex
 * 색, 평범한 <img>, CSS 변수 없음.
 */

import React from 'react'
import { STORY_HEIGHT, STORY_WIDTH } from '@/lib/share/storyBrand'

export interface StoryTheme {
  /** 프레임 배경(카드 배경과 같은 계열). */
  background: string
  /** 워드마크·도메인 강조색. */
  accent: string
  /** 핸들 등 보조 글자색. */
  muted: string
  /** 강조색 버튼 위 글자색. */
  onAccent: string
}

export const STORY_THEME_NIGHT: StoryTheme = {
  background: '#070a1a',
  accent: '#e8cc8a',
  muted: '#9aa3b8',
  onAccent: '#1a1305',
}

export const STORY_THEME_AMBER: StoryTheme = {
  background: '#1c0f0a',
  accent: '#ffd9a3',
  muted: '#a98c74',
  onAccent: '#2a1c08',
}

const SAFE_ZONE = 250
const CARD_SOURCE = 1080
const CARD_SHOWN = 960

export interface StoryShareFrameProps {
  theme: StoryTheme
  domain: string
  /** 앞에 @ 없이. null/빈 값이면 줄 자체를 그리지 않는다. */
  handle?: string | null
  /** 1080×1080 정사각 카드(스토리 안전 데이터로 렌더한 것). */
  children: React.ReactNode
}

export const StoryShareFrame = React.forwardRef<HTMLDivElement, StoryShareFrameProps>(
  function StoryShareFrame({ theme, domain, handle, children }, ref) {
    const scale = CARD_SHOWN / CARD_SOURCE
    return (
      <div
        ref={ref}
        data-testid="story-share-frame"
        style={{
          width: STORY_WIDTH,
          height: STORY_HEIGHT,
          boxSizing: 'border-box',
          padding: `${SAFE_ZONE}px 60px`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 56,
          overflow: 'hidden',
          background:
            `radial-gradient(900px 700px at 50% 0%, rgba(255,255,255,0.06), transparent 65%),` +
            theme.background,
          color: theme.accent,
          fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo/logo.png" alt="" width={60} height={60} style={{ display: 'block' }} />
          <span style={{ fontSize: 40, fontWeight: 700, letterSpacing: '0.06em' }}>DestinyPal</span>
        </div>

        <div
          style={{
            width: CARD_SHOWN,
            height: CARD_SHOWN,
            borderRadius: 36,
            overflow: 'hidden',
            boxShadow: '0 30px 80px rgba(0,0,0,0.55)',
            border: `1px solid ${theme.accent}40`,
            flexShrink: 0,
          }}
        >
          <div
            style={{
              width: CARD_SOURCE,
              height: CARD_SOURCE,
              transform: `scale(${scale})`,
              transformOrigin: 'top left',
            }}
          >
            {children}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <span
            data-testid="story-domain"
            style={{ fontSize: 46, fontWeight: 700, letterSpacing: '0.02em' }}
          >
            {domain}
          </span>
          {handle ? (
            <span data-testid="story-handle" style={{ fontSize: 34, color: theme.muted }}>
              @{handle}
            </span>
          ) : null}
        </div>
      </div>
    )
  }
)

export default StoryShareFrame
