// src/app/calendar/opengraph-image.tsx
//
// /calendar 링크 미리보기(1200×630) — 성장 계획 #5. 쉬운 달력 한 달의 모양(날 표시 칸)을 그대로 보여 준다.
// 개인 데이터 없음: 칸은 고정된 예시 달(EXAMPLE_MARKS — 엔진이 합성(가상) 출생 하나로 만든 한 달의 표시를 글자로
// 옮긴 것, 출생 정보 · 이름 · 날짜 없음)이고 "Example month" 라고 적는다. 출생 쿼리가 붙은 /calendar 도 같은 그림이다
// (미리보기가 그 사람의 달을 드러내지 않게). 요청 · 시계를 읽지 않는 정적 이미지.

import { ImageResponse } from 'next/og'
import { enabledLocale } from '@/i18n/localeSwitch'
import { DARK_MARKS, MARK_KINDS, MARK_WORDS, decodeMarks, markDataUri } from '@/lib/share/dayMarks'
import { MonthMarksOg } from '@/lib/share/monthMarksOg'
import { dowHeads } from '@/lib/calendar-engine/plain/plainWords'
import { loadOgFonts } from '@/lib/share/ogFont'

export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt =
  'DestinyPal fortune calendar: an example month of good days and take-it-easy days'

/** 예시 달 — 31일, 화요일 시작. 표시 코드는 dayMarks(b 최고 · g 좋음 · m 들쭉날쭉 · o 보통 · e 쉬어 가기). */
const EXAMPLE_MARKS = 'gggmoeegmgebgeeomemmeggogmeooem'
const EXAMPLE_FIRST_DOW = 2

const COPY = {
  en: {
    eyebrow: 'FORTUNE CALENDAR',
    headline: 'Good days and take-it-easy days, every month',
    sub: 'From Korean saju and your birth chart, with the reason behind each day.',
    example: 'Example month',
    cta: 'Free, no sign-in · destinypal.com/calendar',
  },
  ko: {
    eyebrow: '운세 달력',
    headline: '매달 좋은 날과 쉬어 갈 날',
    sub: '사주와 내 출생 차트로 — 날마다 그 이유까지.',
    example: '예시 달',
    cta: '무료 · 로그인 없이 · destinypal.com/calendar',
  },
} as const

const BG = 'linear-gradient(155deg, #14101c 0%, #0b0812 56%, #120a14 100%)'
const CELL_BG = '#211b28'

export default async function Image() {
  const L = enabledLocale('en') === 'ko' ? 'ko' : 'en'
  const C = COPY[L]
  const kinds = decodeMarks(EXAMPLE_MARKS) ?? []
  const heads = dowHeads(L).map((h) => (L === 'ko' ? h : h.slice(0, 1)))
  const legend = MARK_KINDS.map((k) => ({ k, word: MARK_WORDS[k].word[L] }))
  const fonts = await loadOgFonts(
    C.eyebrow,
    C.headline,
    C.sub,
    C.example,
    C.cta,
    heads.join(''),
    legend.map((x) => x.word).join(' '),
    '0123456789'
  )
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        padding: 56,
        gap: 44,
        background: BG,
        color: '#f3eee6',
        fontFamily: 'NotoKR, sans-serif',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          flex: 1,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{ display: 'flex', fontSize: 26, letterSpacing: 3, color: '#f2ae45' }}>
            {C.eyebrow}
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: 58,
              fontWeight: 800,
              lineHeight: 1.12,
              fontFamily: 'HeavyKR, sans-serif',
              color: '#fbf7ef',
            }}
          >
            {C.headline}
          </div>
          <div style={{ display: 'flex', fontSize: 28, color: '#b6aec0', lineHeight: 1.4 }}>
            {C.sub}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', fontSize: 28, color: '#d9d2e2' }}>DestinyPal</div>
          <div style={{ display: 'flex', fontSize: 24, color: '#8a8398' }}>{C.cta}</div>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 14 }}>
        <div style={{ display: 'flex', fontSize: 22, letterSpacing: 1, color: '#8a8398' }}>
          {C.example}
        </div>
        <MonthMarksOg
          kinds={kinds}
          firstDow={EXAMPLE_FIRST_DOW}
          heads={heads}
          cell={60}
          gap={7}
          palette={DARK_MARKS}
          cellBg={CELL_BG}
          softBg={{ best: '#6a4a12', good: '#33291a', easy: '#222c38' }}
          numColor="#a39cae"
          headColor="#8a8398"
        />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, maxWidth: 470 }}>
          {legend.map(({ k, word }) => (
            <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <img
                src={markDataUri(k, { ...DARK_MARKS, cutout: '#14101c' }, 22)}
                alt=""
                width={22}
                height={22}
              />
              <div style={{ display: 'flex', fontSize: 20, color: '#b6aec0' }}>{word}</div>
            </div>
          ))}
        </div>
      </div>
    </div>,
    { ...size, fonts: fonts.length ? fonts : undefined }
  )
}
