// src/app/2027/opengraph-image.tsx
//
// /2027 링크 미리보기(1200×630) — 성장 계획 #5. 엔진의 입춘 순간(ipchunUtcOf — 출생 정보 없이 누구에게나 같은
// 순간)을 이름 붙은 한 존의 시계로 적는다: "Your 2027 starts Wed, Feb 3, 8:46 PM ET". 링크 미리보기는 보는
// 사람의 존을 모르므로 'your time' 이라고 하지 않고 존 이름(Eastern time)을 밝히고, 같은 순간을 다른 두 시계로
// 한 줄 더 적는다. 출생 쿼리가 붙은 /2027 도 같은 그림이다(개인 결과를 미리보기에 싣지 않는다). 정적 이미지.
//
// With TWO_REPORTS on: the twelve portraits and the question of the page. Like the picture above it is
// made when the site is built, so turning the switch needs a new deployment.

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'
import { enabledLocale } from '@/i18n/localeSwitch'
import { FACE_ART_SIZE, faceSrc } from '@/lib/destiny/twoReports/faceArt'
import { twoReportsEnabled } from '@/lib/destiny/twoReports/config'
import { DRAWING_TINT } from '@/lib/destiny/twoReports/sharePicture'
import { SIGN_IDS, type SignId } from '@/lib/destiny/twoReports/types'
import { YEAR_REPORT_TARGET_YEAR } from '@/lib/destiny/yearReport/config'
import { logger } from '@/lib/logger'
import { loadOgFonts } from '@/lib/share/ogFont'
import { inkFonts } from '@/lib/social/cardDesign/ink/fonts'
import { FONT, INK, INK_2, INK_3, PAPER, PAPER_SHADE } from '@/lib/social/cardDesign/ink/tokens'
import { year2027OgText } from './yearOgText'
import { yearReportOgText } from './yearReportCopy'

export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const alt = twoReportsEnabled()
  ? yearReportOgText(enabledLocale('en') === 'ko' ? 'ko' : 'en', YEAR_REPORT_TARGET_YEAR).alt
  : 'Your 2027 starts at Ipchun, the Korean new year'

const BG = 'linear-gradient(155deg, #1a1426 0%, #0f0b18 58%, #160d1a 100%)'

const channels = (colour: string) =>
  [1, 3, 5].map((at) => Number.parseInt(colour.slice(at, at + 2), 16))

/** The drawings lie on the light yellow of the site. There it is laid over them; here it is counted in. */
const TINT = channels(DRAWING_TINT)
const tinted = (colour: string) =>
  `#${channels(colour)
    .map((c, i) =>
      Math.round((c * TINT[i]) / 255)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`

async function portrait(sign: SignId): Promise<string> {
  const svg = await readFile(join(process.cwd(), 'public', faceSrc(sign)), 'utf8')
  const onYellow = svg.replace(/#[0-9a-f]{6}\b/gi, tinted)
  return `data:image/svg+xml;base64,${Buffer.from(onYellow).toString('base64')}`
}

async function facesImage(lang: 'ko' | 'en') {
  const T = yearReportOgText(lang, YEAR_REPORT_TARGET_YEAR)
  const [faces, korean] = await Promise.all([
    Promise.all(SIGN_IDS.map(portrait)).catch((error: unknown) => {
      logger.warn('[2027 preview] portraits missing, words only', { error: String(error) })
      return []
    }),
    lang === 'ko' ? loadOgFonts(T.headline, T.sub, T.cta) : [],
  ])
  const width = 156
  const height = Math.round((width * FACE_ART_SIZE.height) / FACE_ART_SIZE.width)
  const serif = `${FONT.serif}, NotoKR`
  const sans = `${FONT.sans}, NotoKR`
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 56px',
        background: PAPER,
        color: INK,
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 28,
          width: faces.length ? 548 : 1000,
        }}
      >
        <div style={{ fontFamily: serif, fontWeight: 500, fontSize: 68, lineHeight: 1.06 }}>
          {T.headline}
        </div>
        <div style={{ fontFamily: sans, fontSize: 30, lineHeight: 1.4, color: INK_2 }}>{T.sub}</div>
        <div style={{ fontFamily: sans, fontWeight: 600, fontSize: 26, color: INK_3 }}>{T.cta}</div>
      </div>
      {faces.length ? (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            width: 3 * width + 4,
            border: `2px solid ${INK}`,
            background: tinted(PAPER_SHADE),
          }}
        >
          {faces.map((src) => (
             
            <img key={src} src={src} alt="" width={width} height={height} />
          ))}
        </div>
      ) : null}
    </div>,
    { ...size, fonts: [...inkFonts(), ...korean] }
  )
}

export default async function Image() {
  const lang = enabledLocale('en') === 'ko' ? 'ko' : 'en'
  if (twoReportsEnabled()) return facesImage(lang)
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
