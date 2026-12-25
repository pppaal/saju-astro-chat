import report from '@/components/report/paper/report.module.css'
import type { SiteLocale } from '@/components/site/links'
import { capital, character, elementName, roleOf } from '@/lib/report/facts/labels'
import { PILLAR_KEYS, PILLAR_NAMES, type PillarKey } from '@/lib/report/facts/sajuFacts'
import { COUPLE_CHART_WORDS } from './coupleChartWords'

interface Cell {
  name?: string
  /** The part this character plays for the person. */
  sibsin?: string
}

interface Pillar {
  heavenlyStem?: Cell
  earthlyBranch?: Cell
}

/** The saju answer has the pillars side by side ('yearPillar') or in one object ('pillars.year'). */
function pillarOf(saju: Record<string, unknown>, key: PillarKey): Pillar | undefined {
  const inside = (saju.pillars ?? {}) as Record<string, Pillar | null | undefined>
  const beside = (name: string) => saju[name] as Pillar | null | undefined
  return (
    (key === 'hour'
      ? (beside('timePillar') ?? beside('hourPillar') ?? inside.time)
      : (beside(`${key}Pillar`) ?? inside[key])) ?? undefined
  )
}

/** The eight characters of one person: six when the birth time is missing. */
export function CouplePillars({
  saju,
  locale,
}: {
  saju: Record<string, unknown> | undefined
  locale: SiteLocale
}) {
  const words = COUPLE_CHART_WORDS[locale]
  const pillars = PILLAR_KEYS.flatMap((key) => {
    const pillar = saju && pillarOf(saju, key)
    const cells = [pillar?.heavenlyStem, pillar?.earthlyBranch].filter(
      (cell): cell is Cell & { name: string } => !!cell?.name
    )
    return cells.length ? [{ key, cells }] : []
  })
  if (!['day', 'month', 'year'].every((key) => pillars.some((pillar) => pillar.key === key))) {
    return <p>{words.noPillars}</p>
  }
  return (
    <ul className={report.pillars}>
      {pillars.map(({ key, cells }) => {
        const signs = cells.map(({ name }) => character(name, locale))
        const roles = [
          ...new Set(
            cells.flatMap(({ sibsin }) => {
              const role = sibsin ? roleOf(sibsin, locale)?.name : undefined
              return role ? [role] : []
            })
          ),
        ]
        return (
          <li key={key} data-you={key === 'day' || undefined}>
            <h4>
              {PILLAR_NAMES[key][locale]} <span>{words.places[key]}</span>
            </h4>
            <div className={report.pair}>
              {signs.map(({ char }, i) => (
                <span key={i} className={report.sign} lang="zh-Hant">
                  {char}
                </span>
              ))}
            </div>
            <div>
              {signs.map(({ sound, animal, elementKey, nature }, i) => (
                <p key={i}>
                  <span className={report.names}>
                    {[sound, animal, elementKey && elementName(elementKey, locale)]
                      .filter(Boolean)
                      .join(', ')}
                    .
                  </span>{' '}
                  {nature && `${capital(nature)}.`}
                </p>
              ))}
              {roles.length > 0 && (
                <p>
                  {words.roles}: {roles.join(', ')}
                </p>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
