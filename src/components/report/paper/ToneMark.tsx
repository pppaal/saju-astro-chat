import type { Tone } from '@/lib/report/facts/themeFacts'

/** Two rings, one for saju and one for the stars: on top of each other, linked, apart, or strangers. */
const RINGS: Record<Tone, { left: number; right: number; dashed?: boolean }> = {
  resonant: { left: 16, right: 20 },
  complement: { left: 13, right: 23 },
  tension: { left: 9, right: 27 },
  neutral: { left: 9, right: 27, dashed: true },
}

/** Always next to the words that say the same. */
export function ToneMark({ tone }: { tone: Tone }) {
  const { left, right, dashed } = RINGS[tone]
  return (
    <svg width="36" height="20" viewBox="0 0 36 20" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1.6">
        <circle cx={left} cy="10" r="7.5" />
        <circle cx={right} cy="10" r="7.5" strokeDasharray={dashed ? '2.5 2.5' : undefined} />
      </g>
      {tone === 'tension' && (
        <path d="M18 5v10" stroke="var(--site-seal)" strokeWidth="1.8" strokeLinecap="round" />
      )}
    </svg>
  )
}
