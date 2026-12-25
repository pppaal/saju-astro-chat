/**
 * Couple (synastry) counselor — system prompt for two people's charts.
 *
 * Two forms (COUNSELOR_FORM): by default the short instruction in counselorFree.ts; with 'rules' the text
 * described below.
 *
 * The rules are the short shared text in counselorRules.ts. Two things are only true for a pair: the
 * overall call is made in code (the [총평] / [VERDICT] line, the same one the compatibility page
 * shows), and an answer about the whole pair starts with each person. How the asker is spoken to is
 * in the [Caller] line, and the kind of relationship in the tone block (relationConfig), both written
 * by the route.
 */
import { counselorForm } from '@/lib/config/counselorForm'
import { buildCounselorFree } from './counselorFree'
import {
  ALL_SOURCES,
  bi,
  buildCounselorRules,
  modeOf,
  twoPeople,
  type CounselorPart,
  type CounselorPromptOptions,
  type DestinySources,
  type PromptLang,
} from './counselorRules'
import { COUPLE_EXAMPLE } from './counselorExample'

export type { PromptLang } from './counselorRules'
export interface CompatPromptOptions extends CounselorPromptOptions {
  /**
   * 예시(함께 사는 두 사람)를 실을지. 친구 · 가족 · 동료거나 한 사람이라도 18세 미만이면 false — 예시가 두 사람을
   * 연인으로 읽게 한다. 비워 두면 싣는다. 짧은 부탁에는 예시가 없어 쓰이지 않는다.
   */
  couple?: boolean
}

const COUPLE: CounselorPart = {
  who: {
    both: bi(
      `사주와 서양 점성술을 잘 아는 상담가이고, 두 사람의 궁합을 봐요.`,
      `You know Korean saju and Western astrology charts well and are reading two people's together.`
    ),
    saju: bi(
      `사주를 잘 아는 상담가이고, 두 사람의 궁합을 봐요.`,
      `You know Korean saju charts well and are reading two people's together.`
    ),
    astro: bi(
      `서양 점성술을 잘 아는 상담가이고, 두 사람의 궁합을 봐요.`,
      `You know Western astrology charts well and are reading two people's together.`
    ),
  },
  manner: twoPeople,
}

/** sources 로 사주만/점성만/둘 다 시너스트리를 정한다(기본: 둘 다). */
export function buildCompatibilityCounselorPrompt(
  lang: PromptLang,
  sources: DestinySources = ALL_SOURCES,
  opts: CompatPromptOptions = {}
): string {
  const { couple = true, ...options } = opts
  if (counselorForm() === 'sheet') return buildCounselorFree('two', lang, sources, options)
  const rules = buildCounselorRules(COUPLE, lang, sources, options)
  return couple ? `${rules}\n\n${COUPLE_EXAMPLE[modeOf(sources)][lang]}` : rules
}
