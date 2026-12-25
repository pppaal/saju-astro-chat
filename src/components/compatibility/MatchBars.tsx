import type { SiteLocale } from '@/components/site/links'
import { COMPAT_BAND_KEYS, type CompatBandScores } from '@/lib/compatibility/compatBandVerdict'
import styles from './matchBars.module.css'

/** The five measured parts. The two about friction count the other way round: a long bar is little of it. */
const PARTS: Record<SiteLocale, Record<keyof CompatBandScores, { label: string; none: string }>> = {
  en: {
    eastern_hap: { label: 'Bonds in saju', none: 'none' },
    eastern_chung: { label: 'Few clashes in saju', none: 'many clashes' },
    elements_match: { label: 'Elements that fill each other’s gaps', none: 'few' },
    synastry_harmonic: { label: 'Ease between the birth charts', none: 'little' },
    synastry_tension: { label: 'Little tension between the birth charts', none: 'much tension' },
  },
  ko: {
    eastern_hap: { label: '사주의 합', none: '없음' },
    eastern_chung: { label: '사주의 충이 적은 정도', none: '충이 많음' },
    elements_match: { label: '오행을 서로 채워 주는 정도', none: '적음' },
    synastry_harmonic: { label: '두 출생 차트의 조화', none: '적음' },
    synastry_tension: { label: '두 출생 차트의 긴장이 적은 정도', none: '긴장이 많음' },
  },
}

/** What the match is made of. The free page and the chart window of the counselor show the same bars. */
export function MatchBars({
  band,
  locale,
}: {
  band: CompatBandScores | null | undefined
  locale: SiteLocale
}) {
  const parts = COMPAT_BAND_KEYS.flatMap((key) => {
    const value = band?.[key]
    return value === undefined ? [] : [{ key, value, ...PARTS[locale][key] }]
  })
  if (parts.length === 0) return null
  return (
    <ul className={styles.parts}>
      {parts.map(({ key, value, label, none }) => (
        <li key={key}>
          <p className={styles.head}>
            <span>{label}</span>
            <span className={styles.value}>{value <= 5 ? none : Math.round(value)}</span>
          </p>
          <Bar value={value} />
        </li>
      ))}
    </ul>
  )
}

/** The number stands beside it in words, so a screen reader skips the drawing. */
export function Bar({ value }: { value: number }) {
  return (
    <div aria-hidden="true" className={styles.bar}>
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  )
}
