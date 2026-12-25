'use client'

/**
 * CompatShareCard — 무료 궁합 결과의 SNS(인스타/카톡) 공유용 1080×1080 정사각 카드.
 *
 * 타로 TarotShareCard 와 같은 결: html-to-image 로 이 DOM 노드를 그대로 PNG
 * 캡처한다(ShareCompatibilityButton). 캡처 호환을 위해 CSS 변수 대신 색 상수를
 * 쓰고(종이·먹 색은 ink/tokens.ts), 바깥 그림 파일에 기대지 않는다.
 *
 * 주인공은 자극적 헤드라인(punch) + 헤드라인 총점. "숫자와 후크"가
 * 캡처되어 재공유되게 한다. 부모가 화면 밖에 1080 으로 렌더해 두고 ref 로 캡처.
 */

import React from 'react'
import { PICTURE_SANS, PICTURE_SERIF } from '@/components/share/pictureFonts'
import { INK, INK_2, INK_3, PAPER, SEAL } from '@/lib/social/cardDesign/ink/tokens'
import type { CompatVerdictTone } from '@/lib/tarot/shareLink'

export const COMPAT_SHARE_CARD_SIZE = 1080

// 카드에 얹는 "족집게 한 줄"(headline)은 길 수 있어 카드 폭에 맞게 자른다.
// 넘치면 말줄임표(…) 대신 마지막 단어 경계에서 끊고, 짝 안 맞는 따옴표·꼬리
// 접속어(— a, and …)를 떼어 완결된 절에서 끝낸다 — "spous…"처럼 단어 중간에서
// 잘리거나 따옴표가 열린 채 남는 걸 막는다(실 이름 길이에선 거의 발동 안 함).
// (export 는 유닛 테스트용 — 로직이 까다로워 회귀 방지 테스트를 붙였다.)
export function clampCard(text: string, max: number): string {
  const s = (text || '').trim()
  if (s.length <= max) return s
  const cut = s.slice(0, max)
  const lastSpace = cut.lastIndexOf(' ')
  let head = (lastSpace > max * 0.5 ? cut.slice(0, lastSpace) : cut).trim()
  // 꼬리 구두점 먼저 정리 후, 짝 안 맞는 여는 따옴표가 남으면 그 따옴표부터 잘라낸다
  // ("passion & spa → 제거). 순서 뒤집으면 닫는 따옴표를 떼며 도리어 홀수가 된다.
  head = head.replace(/[\s"'“”—–,.·:;]+$/u, '')
  if ((head.match(/["“”]/g)?.length ?? 0) % 2 === 1) {
    head = head.slice(0, head.search(/["“”][^"“”]*$/u))
  }
  // 꼬리 구두점·대시·접속어를 안정될 때까지 번갈아 제거 → "…seat — a" 대신 "…seat".
  let prev: string
  do {
    prev = head
    head = head.replace(/[\s"'“”—–,.·:;]+$/u, '').replace(/\s+(?:—|–|-|a|an|the|and|&|to)$/iu, '')
  } while (head !== prev)
  return head.trim()
}

/** 점수 칩 — 테마 차원 라벨 + 0~100. (마찰은 붉은 잉크로 구분) */
export interface CompatShareChip {
  label: string
  value: number
  clash?: boolean
}

export interface CompatShareCardData {
  isKo: boolean
  nameA: string
  nameB: string
  verdict: string
  verdictTone: CompatVerdictTone
  /** 공개 링크(/r/[token]) OG·페이지용 보조 한 줄. 이미지 카드엔 미표시. */
  headline?: string
  /** 헤드라인 총점(0~100). 없으면 숫자 없이 punch 만. */
  score?: number | null
  /** 자극적 등급 — 예: "위험할 만큼 잘 맞아". */
  grade?: string | null
  /** 자극적 헤드라인(여러 줄 가능 — \n). */
  punch?: string | null
  /** punch 안에서 붉은 잉크로 강조할 핵심 구(없으면 강조 없음). */
  accent?: string | null
  /** 상위 테마 점수 칩 2~4개 — 끌림 88 · 케미 82 · 소통 79. */
  chips?: CompatShareChip[]
  /**
   * QR 코드 data URL(선택) — 우하단 코너에 박아, 스크린샷을 찍어 올려도 스캔
   * 한 번에 무료 궁합 진입점으로 온다(재공유 시 출처·유입이 따라온다).
   */
  qrDataUrl?: string
}

// punch 한 줄을 accent 기준으로 쪼개 붉은 잉크로 강조. accent 없거나 미발견 시 통문자열.
function renderPunchLine(line: string, accent?: string | null): React.ReactNode {
  if (!accent || !line.includes(accent)) return line
  const idx = line.indexOf(accent)
  return (
    <>
      {line.slice(0, idx)}
      <span style={{ color: SEAL }}>{accent}</span>
      {line.slice(idx + accent.length)}
    </>
  )
}

/** 두 이름 사이의 먹선 고리 둘. */
function Rings() {
  return (
    <svg width={84} height={52} viewBox="0 0 84 52" fill="none" aria-hidden="true">
      <circle cx="28" cy="26" r="22" stroke={INK} strokeWidth="4" />
      <circle cx="56" cy="26" r="22" stroke={SEAL} strokeWidth="4" />
    </svg>
  )
}

export const CompatShareCard = React.forwardRef<HTMLDivElement, { data: CompatShareCardData }>(
  function CompatShareCard({ data }, ref) {
    const { isKo, nameA, nameB, score, grade, punch, accent, chips, qrDataUrl, headline } = data
    const shownChips = (chips ?? []).slice(0, 4)
    const punchLines = (punch ?? '').split('\n')
    const frame = { position: 'absolute', pointerEvents: 'none' } as const
    // 긴 이름 둘도 한 줄에 — 카드 폭 안에서 글자만 작아진다.
    const nameSize = nameA.length + nameB.length > 22 ? 38 : 52

    return (
      <div
        ref={ref}
        style={{
          width: COMPAT_SHARE_CARD_SIZE,
          height: COMPAT_SHARE_CARD_SIZE,
          boxSizing: 'border-box',
          position: 'relative',
          overflow: 'hidden',
          color: INK,
          fontFamily: PICTURE_SANS,
          background: PAPER,
        }}
      >
        {/* 먹선 테두리 — 바깥은 굵게, 안쪽은 가늘게. */}
        <div style={{ ...frame, inset: 28, border: `3px solid ${INK}` }} />
        <div style={{ ...frame, inset: 38, border: `1px solid ${INK}` }} />

        <div
          style={{
            height: '100%',
            // 패딩을 높이 안에 포함(border-box) — content-box면 상하 패딩이 1080 위에
            // 더해져 콘텐츠 박스가 1184px가 되고 푸터가 카드 밖으로 잘렸다.
            boxSizing: 'border-box',
            padding: '76px 84px 64px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'space-between',
            textAlign: 'center',
          }}
        >
          {/* 라벨 + 두 사람 */}
          <div>
            <div
              style={{
                fontSize: 22,
                fontWeight: 600,
                letterSpacing: '0.18em',
                textTransform: 'uppercase',
                color: SEAL,
              }}
            >
              {isKo ? '우리 궁합' : 'Our Match'}
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 28,
                marginTop: 24,
                fontFamily: PICTURE_SERIF,
                fontSize: nameSize,
                fontWeight: 500,
                lineHeight: 1.15,
              }}
            >
              <span>{nameA}</span>
              <Rings />
              <span>{nameB}</span>
            </div>
          </div>

          {/* 점수(주인공) */}
          {typeof score === 'number' ? (
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 18 }}>
              <span
                style={{
                  fontFamily: PICTURE_SERIF,
                  fontSize: 230,
                  fontWeight: 500,
                  letterSpacing: '-0.03em',
                  lineHeight: 0.9,
                }}
              >
                {score}
              </span>
              <span style={{ fontSize: 30, color: INK_3 }}>/ 100</span>
            </div>
          ) : (
            <div />
          )}

          {/* 자극적 헤드라인 + 등급 + 족집게 한 줄 */}
          <div style={{ maxWidth: 880 }}>
            {punch ? (
              <div
                style={{
                  fontFamily: PICTURE_SERIF,
                  fontSize: 54,
                  fontWeight: 500,
                  letterSpacing: '-0.01em',
                  lineHeight: 1.22,
                  wordBreak: 'keep-all',
                }}
              >
                {punchLines.map((line, i) => (
                  <div key={i}>{renderPunchLine(line, accent)}</div>
                ))}
              </div>
            ) : null}
            {grade ? (
              <div style={{ marginTop: 18, fontSize: 30, fontWeight: 600 }}>{grade}</div>
            ) : null}
            {/* 족집게 한 줄 — 이름+구체 신호(headlineReason). "헐 이거 우리야?"의 증거.
                톤-제네릭 punch 와 달리 이 커플에게만 나오는 문장이라 캡처를 부른다. */}
            {headline ? (
              <div
                style={{
                  marginTop: 16,
                  fontSize: 27,
                  lineHeight: 1.4,
                  color: INK_2,
                  wordBreak: 'keep-all',
                }}
              >
                {/* 클램프는 로케일별 — KO 54자(2줄)면 EN 은 반 문장에서 잘려버려
                    "구체적" 이라는 이 줄의 목적이 깨진다. EN 은 ~92자로 문장 끝까지. */}
                {clampCard(headline, isKo ? 54 : 92)}
              </div>
            ) : null}
          </div>

          {/* 상위 테마 점수 */}
          {shownChips.length ? (
            <div style={{ display: 'flex' }}>
              {shownChips.map((c, i) => (
                <div
                  key={i}
                  style={{
                    padding: '0 38px',
                    borderLeft: i === 0 ? 'none' : `1px solid ${INK}`,
                  }}
                >
                  <div style={{ fontSize: 23, color: INK_2 }}>{c.label}</div>
                  <div
                    style={{
                      marginTop: 6,
                      fontFamily: PICTURE_SERIF,
                      fontSize: 52,
                      fontWeight: 500,
                      lineHeight: 1,
                      color: c.clash ? SEAL : INK,
                    }}
                  >
                    {c.value}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div />
          )}

          <div style={{ fontSize: 21, color: INK_3 }}>
            {isKo ? '무료 궁합 · destinypal.com' : 'Free compatibility · destinypal.com'}
          </div>
        </div>

        {/* QR — 우하단 코너(절대 위치). 스크린샷만 봐도 스캔 한 번에 무료 궁합으로. */}
        {qrDataUrl ? (
          <div style={{ position: 'absolute', right: 58, bottom: 54, textAlign: 'center' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrDataUrl} alt="" width={112} height={112} style={{ display: 'block' }} />
            <div style={{ marginTop: 4, fontSize: 17, fontWeight: 600, color: INK_2 }}>
              {isKo ? '스캔 · 무료' : 'Scan · free'}
            </div>
          </div>
        ) : null}
      </div>
    )
  }
)
