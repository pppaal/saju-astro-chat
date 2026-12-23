/** Who somebody is in one picture: the type, its sentences, and what the two systems make of it. */

import { getGeokgukRich, getHanjaRich, getIljuArchetype } from '@/lib/chart-dictionary'
import {
  buildViralSummary,
  pickHeadlineSibsin,
  type ViralSummary,
} from '@/components/report/integrated/viral/viralArchetype'
import type { CrossRowOut } from '@/components/report/integrated/adapter'
import type { ReportData } from '@/components/report/integrated/reportTypes'
import { signTrait, typeset, type Lang } from './labels'
import { areaName } from './themeFacts'

/** What the adapter adds to the plain report data. */
export type FullReportData = ReportData & {
  geokgukMeta?: { confidence?: 'high' | 'medium' | 'low'; fallback?: boolean }
  sibsinCategoryCount?: Record<string, number>
  sibsinCount?: Record<string, number>
  isMinor?: boolean
}

export interface Cross {
  synthesis?: string
  rows: CrossRowOut[]
}

/** The chart structure, when the engine is sure enough to name one. */
export const structureOf = (data: FullReportData, lang: Lang) =>
  data.saju.geokguk && data.saju.geokguk !== '미정' ? getGeokgukRich(data.saju.geokguk, lang) : null

/**
 * Which of the places where saju and the stars differ stands on the card. Identity comes last: nearly
 * everybody differs there, so friends would all get the same line.
 */
const DIFFER_ORDER = ['needs', 'temperament', 'identity']

function differing(rows: readonly CrossRowOut[]): CrossRowOut | null {
  const place = ({ key }: CrossRowOut) => {
    const at = DIFFER_ORDER.indexOf(key)
    return at < 0 ? DIFFER_ORDER.length : at
  }
  return (
    rows
      .filter((row) => row.tone === 'tension' && row.left && row.right && row.key !== 'karma')
      .sort((a, b) => place(a) - place(b))[0] ?? null
  )
}

const unique = (words: readonly (string | undefined)[], max: number): string[] =>
  Array.from(new Set(words.filter((word): word is string => !!word))).slice(0, max)

export interface TypeFacts {
  /** The day stem, for the drawing. */
  stem: string
  /** What the card and the shared link say. Null only when the day stem is missing. */
  summary: ViralSummary | null
  /** What both systems say, at most three, in the plain names of the page. */
  agree: string[]
  /** Where they differ, with both views. */
  differ: { name: string; saju: string; stars: string } | null
  /** What to watch for, at most four. */
  watch: string[]
}

/**
 * The verdict of the engine in one or two sentences. Its numbers are left out: how often the two agree
 * and how many of each element there are stands beside it. So is its English label, which the next
 * sentence says again in plain words.
 */
export const verdictOf = (synthesis = ''): string =>
  synthesis
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => sentence && !/\d/.test(sentence) && !/^An? .* identity\.$/.test(sentence))
    .join(' ')

export function typeFacts(data: FullReportData, cross: Cross, lang: Lang): TypeFacts {
  const { saju, astro, sibsinCount } = data
  const day = getHanjaRich(saju.dayMaster, lang) as {
    strength?: string[]
    weakness?: string[]
  } | null
  const structure = structureOf(data, lang)
  // The part "what fills your life by hand" is a lifelong task, never a strength or a contradiction.
  const rows = cross.rows.filter((row) => !row.karmaAxis)
  const agree = rows.filter((row) => row.tone === 'resonant')
  const differ = differing(cross.rows)
  return {
    stem: saju.dayMaster,
    summary: buildViralSummary({
      dayMaster: saju.dayMaster,
      ascTrait: signTrait(astro.ascendant.sign, lang),
      strengths: unique([...(day?.strength ?? []), ...(structure?.strength ?? [])], 3),
      resonant: agree.map((row) => row.category),
      yongsinElement: saju.yongsin.primary,
      strength: saju.strength,
      dominantSibsin: pickHeadlineSibsin(
        sibsinCount,
        saju.pillars.month.sibsinStem,
        saju.pillars.day.sibsinBranch
      ),
      hasTension: rows.some((row) => row.tone === 'tension'),
      iljuCharacter:
        getIljuArchetype(`${saju.pillars.day.stem}${saju.pillars.day.branch}`, lang)?.character ??
        null,
      topTension: differ,
      lang,
    }),
    agree: agree.slice(0, 3).map((row) => areaName(row, lang)),
    differ: differ && {
      name: areaName(differ, lang),
      saju: differ.left ?? '',
      stars: differ.right ?? '',
    },
    watch: typeset(unique([...(day?.weakness ?? []), ...(structure?.weakness ?? [])], 4), lang),
  }
}
