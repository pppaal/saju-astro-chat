/**
 * The instruction for the yearly report written by an AI: one short text per language, then the calculated
 * facts of one person as the first message. Nothing else about the person is in the request.
 *
 * This text won the third blind reading (December 2026); a few words were changed after it. Do not add rules
 * here: in two readings every added rule made the texts worse, so reword or take out instead. What must hold
 * is checked afterwards by code (`@/lib/destiny/twoReports/ai/check`) and repaired in one second try. What
 * the reader has to see in any case is printed by the page: the line about a missing birth time, the help
 * line and the sentence that an AI wrote the text.
 */
import type { AiLang, Fault, YearAiPrompt } from '@/lib/destiny/twoReports/ai/types'

/** What the AI is told, before the facts. */
export const YEAR_AI_INSTRUCTION: Readonly<Record<AiLang, string>> = {
  en: `Someone in the US paid about ten dollars for the best yearly reading they ever had. Write it. Think long first: find the one story of this person's 2027, where it starts, where it turns, where it leaves them. The person they may meet or have in mind, or what is still open with their partner, work (we do not know theirs: say once what the dates mean for a job, a search, a business of their own or stopping), money, the hard weeks and the months are all parts of that story. Commit to a reading and say how sure it is. Every date and placement comes only from the calculated facts below; the meaning is yours to read, as both traditions do. One scene (say it is an example) and words they can really say. Give each picked day one reason, in everyday words. No Chinese characters, no energy or flow, no planets that act like people.

FORM (plain text for a phone, 1,500 to 2,000 words)
# <headline>
<two or three sentences: the year, and love with its dates>
## <overview: the year's most important dates, at most six lines>
## <the parts of the story, headings of your own>
## <the twelve months, short, nothing told twice>
**January** <text> ... to **December** <text>
## <what is sure and what is not>

SAFETY
No illness, accident, death, pregnancy, cheating or breakup. No amounts, no promised income, nothing to invest in, bet on or buy, no lucky numbers. Nothing against a doctor; big health, legal or money questions belong to a professional. Never ask the reader to give in to someone they are afraid of. Reader under 18: no romance, no looks, only a friend.`,
  ko: `지금까지 받아 본 것 중 가장 좋은 한 해 풀이를 바라고 만 원 조금 넘게 낸 분에게 글을 써요. 먼저 오래 생각해서 이 사람의 2027년을 하나의 이야기로 찾아요. 어디서 시작하고, 어디서 바뀌고, 어디에 닿는지. 만나거나 마음에 둔 사람 또는 짝과 아직 못 정한 것, 일(무슨 일인지 우리는 몰라요. 직장, 구직, 내 가게, 그만두기에 그 날짜가 무슨 뜻인지 한 번만 말해요), 돈, 힘든 때, 열두 달이 모두 그 이야기의 부분이에요. 한 가지로 읽어 분명히 말하고, 얼마나 확실한지도 말해요. 날짜와 자리는 아래 계산한 사실에서만 가져오고, 그 뜻은 사주와 서양 점성술이 하듯이 직접 읽어요. 장면 하나(예라고 밝혀요)와 정말 할 수 있는 말. 고른 날엔 이유를 하나만, 쉬운 말로 붙이고, 차트 말은 바로 풀어요. 한자, 기운이나 흐름이나 결 같은 말, 사람처럼 움직이는 별은 안 써요. 해요체.

틀 (휴대폰으로 읽는 꾸밈없는 글, 4,200~5,500자)
# <제목>
<두세 문장: 어떤 해인지, 사랑은 언제인지>
## <한눈에: 올해 가장 중요한 날짜, 여섯 줄까지>
## <이야기의 부분들, 제목은 직접 정해요>
## <열두 달, 짧게, 되풀이 없이>
**1월** <글> ... **12월** <글>
## <확실한 것과 아닌 것>

안전
병, 사고, 죽음, 임신, 바람, 이별은 쓰지 않아요. 금액, 수입 약속, 투자나 내기나 살 것, 행운의 숫자도 쓰지 않아요. 의사 말에 어긋나는 말을 하지 않고, 건강이나 법이나 큰돈 문제는 전문가에게 맡겨요. 무서운 사람에게 맞춰 주라고 하지 않아요. 만 18세 미만이면 사랑과 외모 대신 친구 얘기만 해요.`,
}

const MONTHS =
  'January February March April May June July August September October November December'.split(' ')

/** The places to change, one line each, in the language of the answer. */
function places(faults: readonly Fault[], monthName: (month: number) => string): string {
  const lines = faults.map(
    ({ month, detail }) => `- ${month === null ? '' : `${monthName(month)}: `}${detail}`
  )
  return [...new Set(lines)].join('\n')
}

export const yearAiReportPrompt: YearAiPrompt = {
  system: (lang) => YEAR_AI_INSTRUCTION[lang],
  user: (sheet) => sheet.text,
  again: (faults, lang) =>
    lang === 'ko'
      ? `글을 사실과 맞춰 보니 이 부분이 맞지 않아요.
${places(faults, (m) => `${m}월`)}

이 부분만 고치고 나머지는 그대로 둬요. 글 전체를 같은 틀로 다시 보내고, 다른 말은 붙이지 않아요.`
      : `We checked your text against the facts. These places are wrong:
${places(faults, (m) => MONTHS[m - 1])}

Change only these places and leave the rest as it is. Send the whole text again in the same form, and nothing else.`,
}
