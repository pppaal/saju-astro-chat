/** The month and the day marks for link previews (next/og). Everything that changes sits in data: pictures, because the
 * program draws no inline SVG, and every box with more than one child needs display: flex. */
import type { DayKind } from '@/lib/calendar-engine/plain/plainTypes'
import { KIND_WORDS, dowHeads, drawnState } from '@/lib/calendar-engine/plain/plainWords'
import { svgUri } from '@/lib/social/cardDesign/ink/art/svg'
import { ELEMENT_INK, INK, INK_3, SEAL } from '@/lib/social/cardDesign/ink/tokens'
import { monthCells } from './dayMarks'
import { DAY_MARK_SHAPES } from './markShapes'

const { earth, water } = ELEMENT_INK
export type Mark = keyof typeof DAY_MARK_SHAPES
/** The inks of the calendar page (components/calendar/fortune/markInk.ts): the mark, and the day behind it. */
const MARKS: Record<Mark, { fill: string; day: string }> = {
  good: { fill: earth, day: `${earth}47` },
  best: { fill: SEAL, day: `${earth}c2` },
  easy: { fill: `${water}80`, day: `${water}42` },
}
const KINDS = ['good', 'best', 'easy'] as const
const CELL = 58

export function MarkPicture({ mark, side }: { mark: Mark; side: number }) {
  const lines = DAY_MARK_SHAPES[mark].map((d) => `<path d="${d}"/>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${side}" height="${side}"><g fill="${MARKS[mark].fill}" stroke="${INK}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${lines}</g></svg>`
  // eslint-disable-next-line @next/next/no-img-element -- the program that draws the picture knows only plain <img>
  return <img src={svgUri(svg)} alt="" width={side} height={side} />
}

const heads = (locale: 'en' | 'ko') =>
  dowHeads(locale).map((h) => (locale === 'ko' ? h : h.slice(0, 1)))

/** What stands in it, for the program that fetches the Korean letters. */
export const monthPictureWords = (locale: 'en' | 'ko'): string[] => [
  ...heads(locale),
  ...KINDS.map((mark) => KIND_WORDS[mark].word[locale]),
]

interface MonthPictureProps {
  locale: 'en' | 'ko'
  title?: string
  kinds: readonly DayKind[]
  /** The weekday of the first, 0 is Sunday. */
  firstDow: number
}

/** A month as the calendar page draws it: three marks, and the best day clearly deeper than a good one. */
export function MonthPicture({ locale, title, kinds, firstDow }: MonthPictureProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {title && <div style={{ display: 'flex', fontSize: 24, color: INK_3 }}>{title}</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        <div style={{ display: 'flex', gap: 5 }}>
          {heads(locale).map((h, i) => (
            <div
              key={i}
              style={{
                display: 'flex',
                width: CELL,
                justifyContent: 'center',
                fontSize: 20,
                color: INK_3,
              }}
            >
              {h}
            </div>
          ))}
        </div>
        {monthCells(kinds, firstDow).map((week, w) => (
          <div key={w} style={{ display: 'flex', gap: 5 }}>
            {week.map((day, i) => {
              const drawn = day ? drawnState(day.k) : 'none'
              const mark = drawn === 'none' ? null : drawn
              return (
                <div
                  key={i}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 1,
                    width: CELL,
                    height: CELL,
                    paddingTop: 5,
                    borderRadius: 5,
                    ...(mark ? { background: MARKS[mark].day } : {}),
                  }}
                >
                  <div style={{ display: 'flex', fontSize: 18 }}>{day ? String(day.d) : ''}</div>
                  {mark && <MarkPicture mark={mark} side={24} />}
                </div>
              )
            })}
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 18 }}>
        {KINDS.map((mark) => (
          <div key={mark} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 22 }}>
            <MarkPicture mark={mark} side={26} />
            <div style={{ display: 'flex' }}>{KIND_WORDS[mark].word[locale]}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
