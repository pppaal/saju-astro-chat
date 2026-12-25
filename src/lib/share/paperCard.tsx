/* eslint-disable @next/next/no-img-element -- the program that draws the picture knows only plain <img> */
import type { ReactElement } from 'react'
import { paperMarksSvg, paperStyle } from '@/lib/social/cardDesign/ink/art/paper'
import { svgUri } from '@/lib/social/cardDesign/ink/art/svg'
import { FONT, INK, INK_2, INK_3, PAPER, SEAL } from '@/lib/social/cardDesign/ink/tokens'
import type { CardArt } from './pageCardArt'

/** What link previews expect. */
export const PAPER_CARD_SIZE = { width: 1200, height: 630 }
const { width: WIDTH, height: HEIGHT } = PAPER_CARD_SIZE

export interface PaperCardProps {
  /** A small line above the headline: a date, two names, what this is. */
  over?: string
  headline: string
  sub?: string
  /** One more line under it, smaller. */
  more?: string
  /** What it costs, in a few words. */
  price: string
  address: string
  /** Stands on the right half. A drawing of the main screen brings the colour of its band. */
  picture: CardArt | ReactElement
}

const isArt = (picture: CardArt | ReactElement): picture is CardArt => 'src' in picture

/** Three lines at most, so that everything below keeps its room. Korean letters are twice as wide. */
function headlineSize(headline: string): number {
  const length = headline.length + (headline.match(/[\u1100-\uffff]/g)?.length ?? 0)
  return length <= 26 ? 82 : length <= 34 ? 68 : length <= 52 ? 52 : 44
}

/** The one look of our link previews: words on paper on the left, a picture on the right. Draw it with inkFonts(). */
export function PaperCard({ over, headline, sub, more, price, address, picture }: PaperCardProps) {
  const art = isArt(picture) ? picture : null
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        position: 'relative',
        color: INK,
        fontFamily: `${FONT.sans}, NotoKR`,
        ...paperStyle('day', PAPER),
      }}
    >
      <img
        src={svgUri(paperMarksSvg(WIDTH, HEIGHT, 'day', 9))}
        alt=""
        width={WIDTH}
        height={HEIGHT}
        style={{ position: 'absolute', top: 0, left: 0 }}
      />
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          width: 660,
          padding: '64px 0 60px 72px',
          // Korean words stay whole at the end of a line. In English this would tear a comma off its word.
          wordBreak: /[가-힣]/.test(headline) ? 'keep-all' : 'normal',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ display: 'flex', width: 18, height: 18, background: SEAL }} />
          <div style={{ display: 'flex', fontSize: 30, fontWeight: 600 }}>DestinyPal</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
          {over && (
            <div style={{ display: 'flex', marginBottom: -12, fontSize: 28, color: INK_3 }}>
              {over}
            </div>
          )}
          <div
            style={{
              display: 'flex',
              fontFamily: `${FONT.serif}, HeavyKR`,
              fontWeight: 500,
              fontSize: headlineSize(headline),
              lineHeight: 1.06,
              letterSpacing: -1,
            }}
          >
            {headline}
          </div>
          {sub && (
            <div
              style={{ display: 'flex', fontSize: more ? 29 : 32, lineHeight: 1.38, color: INK_2 }}
            >
              {sub}
            </div>
          )}
          {more && (
            <div style={{ display: 'flex', fontSize: 24, lineHeight: 1.38, color: INK_3 }}>
              {more}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', fontSize: 28, fontWeight: 600 }}>{price}</div>
          <div style={{ display: 'flex', fontSize: 26, color: INK_3 }}>{address}</div>
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          flex: 1,
          alignItems: art?.above === undefined ? 'center' : 'flex-end',
          justifyContent: 'center',
          paddingBottom: art?.above ?? 0,
          ...(art?.ground
            ? { marginLeft: 48, background: art.ground, borderLeft: `4px solid ${INK}` }
            : { paddingRight: 48 }),
        }}
      >
        {isArt(picture) ? (
          <img src={picture.src} alt="" width={picture.width} height={picture.height} />
        ) : (
          picture
        )}
      </div>
    </div>
  )
}
