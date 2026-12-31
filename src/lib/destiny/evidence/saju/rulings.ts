/**
 * 사주 판정 — 원국 표에는 이름만 있는 신강약 · 격국 · 용신을 무엇으로 정했고 얼마나 확실한지. 모두 엔진이 이미 내린
 * 판정을 읽어 적는다: 새 규칙은 없다. 학파마다 다를 수 있는 값이라 글자에서 센 사실(links)과 표를 나눈다.
 */
import { helpfulLines } from '@/lib/destiny/evidence/saju/helpful'
import { groupName, structureLine, transformLine } from '@/lib/destiny/evidence/saju/structure'
import type { RawPerson } from '@/lib/destiny/rawTables/load'
import { L, strengthName } from '@/lib/destiny/rawTables/words'
import { sheetLine } from '@/lib/destiny/sheetRows'
import { wordOf, type SheetLang } from '@/lib/destiny/sheetWords'
import {
  computeStrengthScore,
  STRENGTH_CENTER_OFFSET,
  toStrengthCoreInput,
  type StrengthBand,
  type StrengthScore,
} from '@/lib/saju/strengthScore'

/** 단계의 아래 끝(CONVENTIONS §10). */
const BANDS: ReadonlyArray<readonly [StrengthBand, number]> = [
  ['극신약', 0],
  ['신약', 20],
  ['중화', 40],
  ['신강', 60],
  ['극신강', 80],
]
/** 항목을 더하기 전의 점수 — 적지 않으면 읽는 이가 더한 값이 합계와 맞지 않는다. */
const BASE = 50 + STRENGTH_CENTER_OFFSET
/** 옆 단계까지 이만큼이면 경계라고 적는다. */
const BORDERLINE = 5

/** 가장 가까운 옆 단계와 거기까지의 점수. */
export function nearestBand({ total, level }: Pick<StrengthScore, 'total' | 'level'>) {
  const i = BANDS.findIndex(([band]) => band === level)
  const [below, above] = [BANDS[i - 1], BANDS[i + 1]]
  return [
    ...(above ? [{ band: above[0], away: above[1] - total }] : []),
    ...(below ? [{ band: below[0], away: total - BANDS[i][1] }] : []),
  ].sort((a, b) => a.away - b.away)[0]
}

const SEASON: Readonly<Record<string, readonly [en: string, ko: string]>> = {
  득령: ['season with it', '득령'],
  평령: ['season neutral', '평령'],
  실령: ['season against it', '실령'],
}
/** 더하고 뺀 항목 — 0 은 적지 않되 월령은 늘 적는다. */
function partText(
  { category, description, score }: StrengthScore['items'][number],
  lang: SheetLang
) {
  const [en, ko] = category === '득령' ? wordOf(SEASON, description, 'season') : ['roots', '통근']
  const name = ['득령', '통근'].includes(category) ? L(lang, en, ko) : groupName(category, lang)
  return category === '득령' || score ? [`${name} ${score > 0 ? '+' : ''}${score}`] : []
}
function strengthLine(s: StrengthScore, lang: SheetLang): string {
  const { band, away } = nearestBand(s)
  const next = strengthName(band, lang)
  const edge = away <= BORDERLINE ? L(lang, ' (borderline)', '(경계)') : ''
  return [
    `${L(lang, 'Strength', '신강약')}: ${strengthName(s.level, lang)} ${s.total}/100`,
    `${L(lang, `${away} from ${next}`, `${next}까지 ${away}`)}${edge}`,
    [L(lang, `base ${BASE}`, `바탕 ${BASE}`), ...s.items.flatMap((x) => partText(x, lang))].join(
      ', '
    ),
  ].join(' | ')
}

export function rulingsTable(raw: RawPerson, lang: SheetLang): string[] {
  const { facts, natal } = raw.view.saju!
  const { pillars } = facts
  const rows = [
    ...sheetLine('strength', () =>
      strengthLine(computeStrengthScore(toStrengthCoreInput(pillars)), lang)
    ),
    ...sheetLine('structure', () => structureLine(pillars, lang)),
    ...sheetLine('transformation', () => transformLine(pillars, lang)),
    // 시간에 따라 다섯 오행이 모두 될 수 있으면 원국 표가 '모름'이라 적는다 — 여기서도 이름을 대지 않는다.
    ...(natal.roles ? sheetLine('helpful element', () => helpfulLines(facts, lang)) : []),
  ]
  const three = pillars.time ? '' : L(lang, ' on three pillars', ', 시주 없이 세 기둥으로')
  const head = L(
    lang,
    `[SAJU RULINGS, by this service's rules${three}] other schools can differ`,
    `[사주 판정, 이 서비스의 규칙으로 정함${three}] 학파마다 다를 수 있음`
  )
  return rows.length ? [head, ...rows] : []
}
