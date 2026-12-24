/**
 * Destiny (saju + astrology) counselor — system prompt for one person's chart.
 *
 * The rules are the short shared text in counselorRules.ts; only who speaks differs here. What the
 * rows mean (roles, ten gods, relations, love years, today) is explained by the data's own legend,
 * and which system this answer may use is written into every message (buildScopeLine).
 */
import {
  ALL_SOURCES,
  bi,
  buildCounselorRules,
  ONE_PERSON,
  type CounselorPart,
  type CounselorPromptOptions,
  type DestinySources,
  type PromptLang,
} from './counselorRules'
import { ONE_PERSON_EXAMPLE } from './counselorExample'

export type { DestinySources, PromptLang } from './counselorRules'
export type DestinyPromptOptions = CounselorPromptOptions

const DESTINY: CounselorPart = {
  who: {
    both: bi(
      `사주와 서양 점성술을 잘 아는 상담가예요.`,
      `You know Korean saju and Western astrology charts well.`
    ),
    saju: bi(`사주를 잘 아는 상담가예요.`, `You know Korean saju charts well.`),
    astro: bi(`서양 점성술을 잘 아는 상담가예요.`, `You know Western astrology charts well.`),
  },
  whose: bi(`이 사람의`, `this person's life`),
  manner: ONE_PERSON,
}

/** sources 로 사주만/점성만/둘 다를 정한다(기본: 둘 다). */
export function buildDestinyCounselorPrompt(
  lang: PromptLang,
  sources: DestinySources = ALL_SOURCES,
  opts: DestinyPromptOptions = {}
): string {
  return `${buildCounselorRules(DESTINY, lang, sources, opts)}\n\n${ONE_PERSON_EXAMPLE[lang]}`
}
