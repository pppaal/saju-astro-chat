// The picture a messenger shows for a shared link (1200x630): our paper card with what the link holds.
// Reads the link from the store, so it is made on request. It shows only what the shared page shows too.
// Letters our own fonts don't have (Korean, a name in another script) are fetched; without them the
// picture still comes, only those letters are missing.

import type { ReactElement } from 'react'
import { ImageResponse } from 'next/og'
import { KO_ENABLED } from '@/i18n/localeSwitch'
import { drawnState, drawnTitle } from '@/lib/calendar-engine/plain/plainWords'
import { buildCurveSvg, curveSvgDataUri } from '@/lib/share/curveSvg'
import { decodeMarks } from '@/lib/share/dayMarks'
import { MarkPicture, MonthPicture, monthPictureWords } from '@/lib/share/monthPicture'
import { kindArt } from '@/lib/share/kindArt'
import { loadOgFonts } from '@/lib/share/ogFont'
import { deckCard, oneDeckCard } from '@/lib/share/deckCardArt'
import { pillarsInWheel, twoRings, type CardArt } from '@/lib/share/pageCardArt'
import { PAPER_CARD_SIZE, PaperCard, type PaperCardProps } from '@/lib/share/paperCard'
import { inkFonts } from '@/lib/social/cardDesign/ink/fonts'
import {
  ELEMENT_INK,
  FONT,
  INK,
  INK_2,
  INK_3,
  PAPER,
  SEAL,
} from '@/lib/social/cardDesign/ink/tokens'
import tarotDeck from '@/lib/tarot/data'
import {
  getShareLink,
  isCalendarShare,
  isCompatShare,
  isDayShare,
  isLifeShare,
  isReportShare,
  siteBaseUrl,
  type ShareLinkPayload,
  type TarotShareLinkPayload,
} from '@/lib/tarot/shareLink'
import { COUPLE_WORDS, SHARED_WORDS } from './words'

export const runtime = 'nodejs'
export const size = PAPER_CARD_SIZE
export const contentType = 'image/png'
export const alt = 'DestinyPal'

type Locale = 'en' | 'ko'
type Card = Omit<PaperCardProps, 'address'>

/** Emoji of older links would be fetched from another company's server. The shared page has none either. */
const EMOJI = /(?![©®™])[\p{Extended_Pictographic}\u{fe0f}\u{200d}\u{1f1e6}-\u{1f1ff}]/gu
function clamp(text: string | undefined, max: number): string {
  const clean = (text ?? '').replace(EMOJI, '').replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max - 1).trim()}…` : clean
}

/** A big word or number with a line under it. */
function Big({ children, under, art }: { children?: string; under?: string; art?: ReactElement }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
      {art}
      {children && (
        <div
          style={{
            display: 'flex',
            fontFamily: `${FONT.serif}, HeavyKR`,
            fontWeight: 500,
            fontSize: children.length > 3 ? 54 : 150,
            lineHeight: 1,
          }}
        >
          {children}
        </div>
      )}
      {under && <div style={{ display: 'flex', fontSize: 28, color: INK_2 }}>{under}</div>}
    </div>
  )
}

const CURVE = { width: 452, height: 270 }
const { earth, water } = ELEMENT_INK

/** A line for the month or the life. Null when there is nothing to draw. */
function curve(scores: number[] | undefined, now = -1, top = -1): string | null {
  if (!scores || scores.length < 2) return null
  // A life has 91 years, too many for a dot each: the line, the place of today and the highest point.
  const many = scores.length > 40
  return curveSvgDataUri(
    buildCurveSvg({
      scores,
      markerIndex: now,
      peakIndex: top,
      ...CURVE,
      strokeWidth: 5,
      dots: many ? 'peak' : 'all',
      theme: {
        stroke: INK,
        fill: earth,
        dotGood: earth,
        dotMid: PAPER,
        dotLow: water,
        marker: SEAL,
        dotStroke: INK,
      },
    })
  )
}

function CurvePicture({ src, ends }: { src: string; ends?: string[] }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <img src={src} alt="" {...CURVE} />
      {ends && ends.length > 0 && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            padding: '0 8px',
            fontSize: 22,
            color: INK_3,
          }}
        >
          {ends.map((end, i) => (
            <div key={i} style={{ display: 'flex' }}>
              {end}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/** Up to three of the cards that were drawn, turned as they lay. */
async function drawnCards(cards: TarotShareLinkPayload['cards']): Promise<ReactElement | CardArt> {
  const known = cards
    .slice(0, 3)
    .map(({ name, isReversed }) => ({
      id: tarotDeck.find((each) => each.name === name)?.id,
      isReversed,
    }))
    .filter((face): face is { id: number; isReversed: boolean } => face.id !== undefined)
  if (known.length === 0) return oneDeckCard()
  const faces = await Promise.all(
    known.map(async ({ id, isReversed }) => ({ ...(await deckCard(id)), isReversed }))
  )
  const width = faces.length === 1 ? 290 : faces.length === 2 ? 212 : 146
  return (
    <div style={{ display: 'flex', gap: 10 }}>
      {faces.map(({ src, ratio, isReversed }, i) => (
        <img
          key={i}
          src={src}
          alt=""
          width={width}
          height={width * ratio}
          style={isReversed ? { transform: 'rotate(180deg)' } : {}}
        />
      ))}
    </div>
  )
}

const Art = ({ src, width, height }: { src: string; width: number; height: number }) => (
  <img src={src} alt="" width={width} height={height} />
)

async function cardOf(reading: ShareLinkPayload, locale: Locale): Promise<Card> {
  const words = SHARED_WORDS[locale]

  if (isDayShare(reading)) {
    const { mark, act, score, dateLabel, headline, subline, markerIndex } = reading
    const drawn = mark ? drawnState(mark) : 'none'
    const kind = mark && act ? await kindArt(act, drawn, 'half') : null
    const line = mark ? null : curve(reading.curve, markerIndex)
    return {
      over: clamp(dateLabel, 34),
      headline: clamp(act?.title ?? headline, 60),
      sub: clamp(act ? headline : subline, 90),
      price: words.kinds.day.own.button,
      picture: kind ? (
        kind
      ) : mark ? (
        <Big art={drawn === 'none' ? undefined : <MarkPicture mark={drawn} side={210} />}>
          {act ? undefined : drawnTitle(mark, locale)}
        </Big>
      ) : (
        <Big under={words.day.score(score)} art={line ? <CurvePicture src={line} /> : undefined}>
          {line ? undefined : `${score}`}
        </Big>
      ),
    }
  }

  if (isLifeShare(reading)) {
    const { typeName, headline, subline, rangeLabel, markerIndex, peakIndex, axisLabels } = reading
    const line = curve(reading.curve, markerIndex, peakIndex)
    return {
      over: typeName ? words.life.type : clamp(rangeLabel, 34),
      headline: clamp(typeName || headline, 60),
      sub: clamp(typeName ? headline : subline, 90),
      price: words.kinds.life.own.button,
      picture: line ? (
        <CurvePicture src={line} ends={(axisLabels ?? []).slice(0, 4).map((at) => clamp(at, 12))} />
      ) : (
        pillarsInWheel()
      ),
    }
  }

  if (isCalendarShare(reading)) {
    const { periodLabel, headline, highlights, marks, firstDow, markerIndex } = reading
    const kinds = firstDow === undefined ? null : decodeMarks(marks)
    const line = curve(reading.curve, markerIndex)
    return {
      over: clamp(periodLabel, 34),
      headline: clamp(headline, 60),
      sub: clamp(highlights?.[0], 90),
      price: words.kinds.calendar.own.button,
      picture: kinds ? (
        <MonthPicture locale={locale} kinds={kinds} firstDow={firstDow ?? 0} />
      ) : line ? (
        <CurvePicture src={line} />
      ) : (
        pillarsInWheel()
      ),
    }
  }

  if (isCompatShare(reading)) {
    const { nameA, nameB, verdict, headline, score, grade, verdictTone } = reading
    const couple = COUPLE_WORDS[locale]
    const rings = twoRings()
    return {
      over: couple.pair(clamp(nameA, 14), clamp(nameB, 14)),
      headline: clamp(verdict, 72),
      sub: clamp(headline, 90),
      price: couple.match.button,
      picture:
        typeof score === 'number' ? (
          <Big
            art={<Art {...rings} width={300} height={223} />}
            under={clamp(grade, 26) || couple.tones[verdictTone]}
          >
            {`${score}`}
          </Big>
        ) : (
          rings
        ),
    }
  }

  if (isReportShare(reading)) {
    const { typeName, oneLiner, clash } = reading
    return {
      headline: clamp(typeName, 60),
      sub: clamp(oneLiner, 90),
      more: clash ? `${words.type.differ}: ${clamp(clash.category, 40)}` : undefined,
      price: words.kinds.report.own.button,
      picture: pillarsInWheel(),
    }
  }

  const { keyMessage, question, spreadTitle, cards } = reading
  return {
    over: clamp(spreadTitle, 34),
    headline: clamp(keyMessage || question || words.tarot.title, 72),
    sub: keyMessage ? clamp(question, 90) : '',
    price: words.kinds.tarot.own.button,
    picture: await drawnCards(cards),
  }
}

/** Everything the ink fonts can write: Latin letters and the marks of our own sentences. */
const OURS = /^[\x20-\x7e\u00a0-\u00ff–—‘’“”•…]*$/

export default async function Image({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const reading = await getShareLink(token)
  // While the site is English only, older Korean links get English words around their own.
  const locale: Locale = KO_ENABLED && (reading?.isKo ?? true) ? 'ko' : 'en'
  const words = SHARED_WORDS[locale]
  const card: Card = reading
    ? await cardOf(reading, locale)
    : {
        headline: words.tarot.title,
        price: words.kinds.tarot.own.button,
        picture: await oneDeckCard(),
      }

  const written = [card.over, card.headline, card.sub, card.more, card.price].join(' ')
  const others =
    locale === 'ko'
      ? [written, ...monthPictureWords(locale), ...pictureWords(reading, locale)].join(' ')
      : written
  return new ImageResponse(
    <PaperCard {...card} address={siteBaseUrl().replace(/^https?:\/\/|\/$/g, '')} />,
    { ...size, fonts: [...inkFonts(), ...(OURS.test(others) ? [] : await loadOgFonts(others))] }
  )
}

function pictureWords(reading: ShareLinkPayload | null, locale: Locale): string[] {
  if (!reading) return []
  if (isDayShare(reading)) {
    const { mark, score } = reading
    return [mark ? drawnTitle(mark, locale) : SHARED_WORDS[locale].day.score(score)]
  }
  if (isCompatShare(reading))
    return [reading.grade ?? COUPLE_WORDS[locale].tones[reading.verdictTone]]
  return []
}
