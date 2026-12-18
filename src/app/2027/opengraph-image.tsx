// src/app/2027/opengraph-image.tsx
//
// /2027 링크 미리보기(1200×630) — 성장 계획 #5. 엔진의 입춘 순간(ipchunUtcOf — 출생 정보 없이 누구에게나 같은
// 순간)을 이름 붙은 한 존의 시계로 적는다: "Your 2027 starts Wed, Feb 3, 8:46 PM ET". 링크 미리보기는 보는
// 사람의 존을 모르므로 'your time' 이라고 하지 않고 존 이름(Eastern time)을 밝히고, 같은 순간을 다른 두 시계로
// 한 줄 더 적는다. 출생 쿼리가 붙은 /2027 도 같은 그림이다(개인 결과를 미리보기에 싣지 않는다). 정적 이미지.

import { ImageResponse } from 'next/og'
import { enabledLocale } from '@/i18n/localeSwitch'
import { loadOgFonts } from '@/lib/share/ogFont'
import { year2027OgText } from './yearOgText'

export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt = 'Your 2027 starts at Ipchun, the Korean new year'

const BG = 'linear-gradient(155deg, #1a1426 0%, #0f0b18 58%, #160d1a 100%)'

export default async function Image() {
  const lang = enabledLocale('en') === 'ko' ? 'ko' : 'en'
  const T = year2027OgText(lang)
  const fonts = await loadOgFonts(T.eyebrow, T.headline, T.sub, T.same, T.cta)
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: 64,
        background: BG,
        color: '#f3eee6',
        fontFamily: 'NotoKR, sans-serif',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
        <div style={{ display: 'flex', fontSize: 26, letterSpacing: 3, color: '#b9a4f0' }}>
          {T.eyebrow}
        </div>
        <div
          style={{
            display: 'flex',
            fontSize: 72,
            fontWeight: 800,
            lineHeight: 1.1,
            fontFamily: 'HeavyKR, sans-serif',
            color: '#fbf7ef',
          }}
        >
          {T.headline}
        </div>
        <div style={{ display: 'flex', fontSize: 30, color: '#c9c0d6', lineHeight: 1.4 }}>
          {T.sub}
        </div>
        {T.same ? (
          <div style={{ display: 'flex', fontSize: 26, color: '#958da4' }}>{T.same}</div>
        ) : null}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
        <div
          style={{
            display: 'flex',
            width: 18,
            height: 18,
            borderRadius: 9,
            background: '#e2553f',
          }}
        />
        <div style={{ display: 'flex', fontSize: 26, color: '#d9d2e2' }}>{T.cta}</div>
      </div>
    </div>,
    { ...size, fonts: fonts.length ? fonts : undefined }
  )
}
