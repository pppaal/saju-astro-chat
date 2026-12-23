/** The preview of a couple link in a chat (1200 x 630): two drawings, the sentence, our name. */
import { ImageResponse } from 'next/og'
import { loadOgFonts } from '@/lib/share/ogFont'
import { inkFonts } from '@/lib/social/cardDesign/ink/fonts'
import { FONT, INK, PAPER, SEAL } from '@/lib/social/cardDesign/ink/tokens'
import type { CoupleReport } from '../coupleReport/types'
import { dayArtSvg } from './dayArt'
import { DAY_FIELDS } from './fields'

const SIZE = { width: 1200, height: 630 }
const TILE = 284
const ART = 292

/** In a chat the picture is a quarter as wide as here: the sentence is as large as it can be. */
const sentenceSize = (text: string) =>
  text.length <= 34 ? 88 : text.length <= 52 ? 76 : text.length <= 78 ? 64 : 54

/** The names in one size for both, small enough for the longer one. */
const nameSize = (names: readonly string[]) =>
  Math.min(38, Math.floor((TILE - 28) / (Math.max(...names.map((name) => name.length)) * 0.58)))

const big = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export interface PreviewOptions {
  locale: 'en' | 'ko'
  /** "destinypal.com" */
  site: string
}

export async function couplePreviewImage(
  { picture, people, form }: Pick<CoupleReport, 'picture' | 'people' | 'form'>,
  { locale, site }: PreviewOptions
): Promise<ImageResponse> {
  const line = picture.line[locale]
  const pairName = picture.pairName[locale]
  // The names stand in the link anyway. For a crush there are only the two pictures.
  const names = people.map(({ name, pictureName }) =>
    big((form !== 'crush' && name) || pictureName[locale])
  )
  const fonts = [
    ...inkFonts(),
    ...(locale === 'ko' ? await loadOgFonts(line, pairName, ...names) : []),
  ]
  const korean = locale === 'ko' ? ', NotoKR' : ''
  const serif = { fontFamily: `${FONT.serif}${korean}`, fontWeight: 500 }
  const sans = { fontFamily: `${FONT.sans}${korean}` }

  return new ImageResponse(
    <div style={{ display: 'flex', width: '100%', height: '100%', background: PAPER, color: INK }}>
      {picture.pictures.map((day, i) => {
        const { field, pen } = DAY_FIELDS[day]
        const art = Buffer.from(dayArtSvg(day, { size: ART, bare: true })).toString('base64')
        return (
          <div
            key={i}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              width: TILE,
              height: '100%',
              background: field,
              color: pen,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- this is a drawing for a picture, not a page */}
            <img src={`data:image/svg+xml;base64,${art}`} width={ART} height={ART} alt="" />
            <div style={{ ...serif, display: 'flex', marginTop: 20, fontSize: nameSize(names) }}>
              {names[i]}
            </div>
          </div>
        )
      })}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          width: SIZE.width - 2 * TILE,
          height: '100%',
          padding: '48px 48px 40px',
          borderLeft: `3px solid ${INK}`,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ ...sans, display: 'flex', color: SEAL, fontSize: 30, fontWeight: 600 }}>
            {pairName}
          </div>
          <div
            style={{
              ...serif,
              display: 'flex',
              marginTop: 18,
              fontSize: sentenceSize(line),
              letterSpacing: '-0.015em',
              lineHeight: 1.08,
            }}
          >
            {line}
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            paddingTop: 18,
            borderTop: `3px solid ${INK}`,
          }}
        >
          <div style={{ ...serif, display: 'flex', fontSize: 34 }}>DestinyPal</div>
          <div style={{ ...sans, display: 'flex', fontSize: 28 }}>{site}</div>
        </div>
      </div>
    </div>,
    { ...SIZE, fonts }
  )
}
