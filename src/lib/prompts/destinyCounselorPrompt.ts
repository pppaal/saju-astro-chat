/**
 * Destiny (saju + astrology) counselor — system prompt for one person's chart.
 *
 * Three forms (COUNSELOR_FORM): by default the long reading in counselorLong.ts, with 'sheet' the short
 * instruction in counselorFree.ts, with 'rules' the text described below. Callers do not choose, they only
 * pass the language, the sources and the options.
 *
 * The rules are the short shared text in counselorRules.ts; only who speaks differs here. What the
 * rows mean (roles, ten gods, relations, love years, today) is explained by the data's own legend,
 * and which system this answer may use is written into every message (buildScopeLine).
 */
import { isLong, usesSheet } from '@/lib/config/counselorForm'
import { counselorPlan } from '@/lib/config/counselorVariant'
import { buildCounselorEvidence } from './counselorEvidence'
import { buildCounselorFree } from './counselorFree'
import { buildCounselorLong, type CounselorLongOptions } from './counselorLong'
import {
  ALL_SOURCES,
  bi,
  buildCounselorRules,
  modeOf,
  onePerson,
  type CounselorPart,
  type DestinySources,
  type PromptLang,
} from './counselorRules'
import { ONE_PERSON_EXAMPLE } from './counselorExample'

export type { DestinySources, PromptLang } from './counselorRules'
export type DestinyPromptOptions = CounselorLongOptions

const DESTINY: CounselorPart = {
  who: {
    both: bi(
      `사주와 서양 점성술을 잘 아는 상담가예요.`,
      `You know Korean saju and Western astrology charts well.`
    ),
    saju: bi(`사주를 잘 아는 상담가예요.`, `You know Korean saju charts well.`),
    astro: bi(`서양 점성술을 잘 아는 상담가예요.`, `You know Western astrology charts well.`),
  },
  manner: onePerson,
}

/** sources 로 사주만/점성만/둘 다를 정한다(기본: 둘 다). */
export function buildDestinyCounselorPrompt(
  lang: PromptLang,
  sources: DestinySources = ALL_SOURCES,
  opts: DestinyPromptOptions = {}
): string {
  if (counselorPlan().judgement) return buildCounselorEvidence('one', lang, sources, opts)
  if (isLong()) return buildCounselorLong('one', lang, sources, opts)
  if (usesSheet()) return buildCounselorFree('one', lang, sources, opts)
  return `${buildCounselorRules(DESTINY, lang, sources, opts)}\n\n${ONE_PERSON_EXAMPLE[modeOf(sources)][lang]}`
}
