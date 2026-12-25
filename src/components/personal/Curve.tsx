import type { CSSProperties } from 'react'
import styles from './curve.module.css'

/** A place on the curve: how far along it, 0 to 1, and the words beside it. */
export interface CurvePoint {
  at: number
  label: string
}

export interface CurveProps {
  /** 0 to 100, evenly spread from the left edge to the right one. */
  values: readonly number[]
  /** What the picture shows, in a sentence, for a screen reader. */
  alt: string
  /** The words under the line, evenly spread. */
  axis?: readonly string[]
  /** The highest place. Its words stand above it. */
  high?: CurvePoint
  /** Today. A thin line goes down from the curve to the word. */
  now?: CurvePoint
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

/** Where the words of a point start, so that they never leave the sheet. */
function anchor(at: number): 'start' | 'middle' | 'end' {
  if (at < 0.22) return 'start'
  return at > 0.78 ? 'end' : 'middle'
}

/** One calm pen line: a life, a month. No grid and no numbers, only the places that matter have words. */
export function Curve({ values, alt, axis, high, now }: CurveProps) {
  if (values.length < 2) return null
  const last = values.length - 1
  const heightAt = (at: number) => clamp(values[clamp(Math.round(at * last), 0, last)], 0, 100)
  const line = values
    .map(
      (value, i) =>
        `${i ? 'L' : 'M'}${((i / last) * 100).toFixed(2)} ${(100 - clamp(value, 0, 100)).toFixed(1)}`
    )
    .join('')
  const place = ({ at }: CurvePoint) =>
    ({
      '--x': `${(clamp(at, 0, 1) * 100).toFixed(2)}%`,
      '--y': 100 - heightAt(at),
    }) as CSSProperties

  return (
    <div role="img" aria-label={alt} className={styles.curve}>
      <div className={styles.plot}>
        {/* The looks stand here and not in the CSS: a saved picture keeps no style of a path. */}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path d={`${line}L100 100L0 100Z`} fill="currentColor" fillOpacity={0.08} />
          <path
            d={line}
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {now && (
          <span className={styles.now} style={place(now)} data-anchor={anchor(now.at)}>
            <span>{now.label}</span>
          </span>
        )}
        {high && (
          <span className={styles.high} style={place(high)} data-anchor={anchor(high.at)}>
            <span>{high.label}</span>
          </span>
        )}
      </div>
      {axis && axis.length > 1 && (
        <div className={styles.axis}>
          {axis.map((word) => (
            <span key={word}>{word}</span>
          ))}
        </div>
      )}
    </div>
  )
}
