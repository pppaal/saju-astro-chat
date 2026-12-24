/**
 * Couple (synastry) counselor — system prompt for two people's charts.
 *
 * The rules are the short shared text in counselorRules.ts. Two things are only true for a pair: the
 * overall call is made in code (the [총평] / [VERDICT] line, the same one the compatibility page
 * shows), and an answer about the whole pair starts with each person. How the asker is spoken to is
 * in the [Caller] line, and the kind of relationship in the tone block (relationConfig), both written
 * by the route.
 */
import {
  ALL_SOURCES,
  bi,
  buildCounselorRules,
  type CounselorPart,
  type CounselorPromptOptions,
  type DestinySources,
  type PromptLang,
} from './counselorRules'

export type { PromptLang } from './counselorRules'
export type CompatPromptOptions = CounselorPromptOptions

const PAIR = bi(
  `두 사람 전체를 물으면 먼저 각자 어떤 사람인지, 그다음 둘 사이를 말해요. [총평]이 있으면 답이 그것과 어긋나지 않아요.`,
  `For the pair as a whole, say first who each person is, then how they get along. Never contradict a [VERDICT] line.`
)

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
  whose: bi(`두 사람의`, `their daily life`),
  own: {
    both: [
      PAIR,
      bi(
        `사주와 점성술은 나누지 않고 한 이야기로 말해요.`,
        `Tell saju and astrology as one story, not two halves.`
      ),
    ],
    saju: [
      PAIR,
      bi(
        `앞에 무엇이 나왔든 이번에는 사주만 써요.`,
        `Use saju alone this time, whatever came up earlier.`
      ),
    ],
    astro: [
      PAIR,
      bi(
        `앞에 무엇이 나왔든 이번에는 점성술만 써요.`,
        `Use astrology alone this time, whatever came up earlier.`
      ),
    ],
  },
}

/** sources 로 사주만/점성만/둘 다 시너스트리를 정한다(기본: 둘 다). */
export function buildCompatibilityCounselorPrompt(
  lang: PromptLang,
  sources: DestinySources = ALL_SOURCES,
  opts: CompatPromptOptions = {}
): string {
  return buildCounselorRules(COUPLE, lang, sources, opts)
}
