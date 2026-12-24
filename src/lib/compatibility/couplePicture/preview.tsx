/** The preview of a couple link in a chat (1200 x 630): two drawings, a sentence, our name. */
import { ImageResponse } from 'next/og'
import { loadOgFonts } from '@/lib/share/ogFont'
import { inkFonts } from '@/lib/social/cardDesign/ink/fonts'
import { FONT, INK, PAPER, SEAL } from '@/lib/social/cardDesign/ink/tokens'
import type { CoupleReport, DayPicture } from '../coupleReport/types'
import { dayArtSvg } from './dayArt'
import { DAY_FIELDS } from './fields'

const SIZE = { width: 1200, height: 630 }
const TILE = 284
const ART = 292
/** The card that waits for a drawing. */
const EMPTY = { width: 176, height: 236 }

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

/** One half of the left side: a drawing on its colour, or an empty card that waits for one. */
interface Tile {
  name: string
  day: DayPicture | null
}

interface Card extends PreviewOptions {
  tiles: readonly Tile[]
  kicker: string
  line: string
}

export function couplePreviewImage(
  { picture, people, form }: Pick<CoupleReport, 'picture' | 'people' | 'form'>,
  { locale, site }: PreviewOptions
): Promise<ImageResponse> {
  // The names stand in the link anyway. For a crush there are only the two pictures.
  const tiles = people.map(({ name, pictureName }, i) => ({
    name: big((form !== 'crush' && name) || pictureName[locale]),
    day: picture.pictures[i],
  }))
  const [kicker, line] = [picture.pairName[locale], picture.line[locale]]
  return drawCard({ tiles, kicker, line, locale, site })
}

const INVITE = {
  en: {
    kicker: 'Korean compatibility test',
    line: 'One birthday is in. Add yours.',
    them: 'Them',
    you: 'You?',
  },
  ko: {
    kicker: '생일로 보는 궁합',
    line: '생일 하나는 넣었어요. 이제 내 차례예요.',
    them: '상대',
    you: '나?',
  },
}

/** The preview of an invite. It is the same for everybody: scripts/site/couple-invite-card.ts. */
export function inviteCardImage({ locale, site }: PreviewOptions): Promise<ImageResponse> {
  const { kicker, line, them, you } = INVITE[locale]
  const tiles: Tile[] = [
    { name: them, day: 'flower' },
    { name: you, day: null },
  ]
  return drawCard({ tiles, kicker, line, locale, site })
}

async function drawCard({ tiles, kicker, line, locale, site }: Card): Promise<ImageResponse> {
  const names = tiles.map(({ name }) => name)
  const fonts = [
    ...inkFonts(),
    ...(locale === 'ko' ? await loadOgFonts(line, kicker, ...names) : []),
  ]
  const korean = locale === 'ko' ? ', NotoKR' : ''
  const serif = { fontFamily: `${FONT.serif}${korean}`, fontWeight: 500 }
  const sans = { fontFamily: `${FONT.sans}${korean}` }

  return new ImageResponse(
    <div style={{ display: 'flex', width: '100%', height: '100%', background: PAPER, color: INK }}>
      {tiles.map(({ name, day }, i) => {
        const { field, pen } = day ? DAY_FIELDS[day] : { field: PAPER, pen: INK }
        const art = day && Buffer.from(dayArtSvg(day, { size: ART, bare: true })).toString('base64')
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
            {art ? (
              // eslint-disable-next-line @next/next/no-img-element -- a drawing for a picture, not a page
              <img src={`data:image/svg+xml;base64,${art}`} width={ART} height={ART} alt="" />
            ) : (
              <div
                style={{
                  display: 'flex',
                  width: EMPTY.width,
                  height: EMPTY.height,
                  margin: (ART - EMPTY.height) / 2,
                  border: `4px dashed ${INK}`,
                  borderRadius: 14,
                }}
              />
            )}
            <div style={{ ...serif, display: 'flex', marginTop: 20, fontSize: nameSize(names) }}>
              {name}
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
            {kicker}
          </div>
          <div
            style={{
              ...serif,
              display: 'flex',
              marginTop: 18,
              fontSize: sentenceSize(line),
              letterSpacing: '-0.015em',
              lineHeight: 1.08,
              wordBreak: locale === 'ko' ? 'keep-all' : 'normal',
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
