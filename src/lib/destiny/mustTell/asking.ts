/**
 * 묻는 문장과 사정 — '지난달에 퇴사했어요. 언제 취직할까요?' 에서 묻는 것은 뒤의 문장이고 앞은 사정이다. 마침표나 쉼표,
 * 물음표를 빠뜨려도 같은 자리에서 나뉘게 문장부호뿐 아니라 말의 끝('~요', '~다', '~는데')과 영어의 물음 차례('will I …')로도
 * 나눈다. 긴 메모만 읽는다. 순수.
 */
import { KO_PAST_SYLLABLE } from '@/lib/destiny/lifeYearQuery'

export interface Asked {
  /** 묻는 마디. 묻는 말이 없으면 글 전체다. */
  asking: string
  /** 그 마디가 든 문장 — '친구가 시험을 봤는데 합격할까요?' 가 누구의 일인지는 앞 마디까지 봐야 안다. */
  sentence: string
  /** 나머지 — 묻게 된 사정. */
  story: string
}

const WH = '(?:when|why|how|what|where|who|which)'
/** 'when I was …', 'what my mom said' 은 묻는 말이 아니라 사정이다. */
const TOLD = '(?!(?:i|we|he|she|they|it|my|our|his|her|their|the|this|that|you|an?)\\b)'
const HELPS =
  "(?:should|will|would|can|could|do|does|did|is|are|am|was|were|has|have|(?:do|does|did|is|are|has|have|wo|ca)n['’]?t)"
/** 'when will I', 'should we', 'why does he' — 주어보다 앞에 선 말. */
const INVERTED = `(?:(?:and|but|so|then)\\s+)?(?:${WH}\\s+${TOLD}(?:[a-z]+\\s+){0,3}?${HELPS}\\s+[a-z]|${HELPS}\\s+(?:i|we|he|she|they|you|it)\\b)`
/** 문장이 끝나는 자리 — '필요 없어요', '중요 …' 의 '요'는 끝이 아니다. */
const SENTENCES = new RegExp(
  [
    '(?<=[.!?。？！\\n~…])\\s+|(?<=[!?？！])(?=[가-힣])',
    `(?<=(?:[가-힣](?<![필중수주개소동])요|죠|니다|[${KO_PAST_SYLLABLE}][어다])[ㅋㅎㅠㅜ;^]{0,6}),?\\s+`,
    // 'which months should I …' 은 which 부터가 물음이다.
    `(?<![\\s,])(?<!\\b${WH}(?:\\s[a-z]{1,12}){0,3})[,\\s]+(?=${INVERTED})`,
    // 'I want to marry him, good idea?'
    '(?<=,)\\s+(?=[^,.?!\\n]{1,30}[?？])',
  ].join('|'),
  'i'
)
/** 한 문장 안의 사정 — '싸웠는데 먼저 연락할까요?'. */
const CLAUSES = /(?<=[가-힣])(?<=(?<!가운|[한두세네몇]\s?군|\s)데),?\s+/

const ASKS_EN = new RegExp(
  [
    `^\\W*(?:${INVERTED}|${WH}\\W*$|(?:what|how)\\s+about\\b|why\\s+not\\b)`,
    '^\\W*(?:please\\s+)?(?:tell|show|read|give|explain|describe)\\s',
    '^\\W*(?:(?:is\\s+(?:it|this|that)\\s+)?an?\\s+|is\\s+(?:it|this|that)\\s+)?(?:good|bad|right|smart|wise)\\s+(?:idea|move|time|choice|call|plan)\\W*$',
    '^\\W*(?:any\\s+(?:advice|ideas?|thoughts|tips|chance)|thoughts|worth\\s+it)\\W*$',
  ].join('|'),
  'i'
)
const ASKS_KO = new RegExp(
  [
    '(?:까|려나|[는은인한던]가|(?<![만끝떠어화])나)(?:요|용|여)?[\\s?.!~…ㅋㅎㅠㅜ;^]*$',
    '도\\s*(?:돼|되|될|괜찮|좋)|(?:봐|알려|말해|설명해|풀어)\\s?(?:줘|주|줄)|궁금(?:해요|합니다|해$)',
    '언제(?!나)|왜|어때|어떨|어떻[게나]|무슨|뭐|뭘|무엇',
  ].join('|')
)
const asks = (part: string): boolean =>
  /[?？]/.test(part) || ASKS_EN.test(part) || ASKS_KO.test(part)
/** 이 가운데 묻는 것들 — 하나도 없으면 전부. */
const askingOf = (parts: string[]): string[] => {
  const asking = parts.filter(asks)
  return asking.length ? asking : parts
}

export function askedIn(text: string): Asked {
  const sentences = text.split(SENTENCES).filter((x) => x?.trim())
  const asking = askingOf(sentences)
  const clauses = asking.flatMap((x) => askingOf(x.split(CLAUSES)))
  const own = new Set(clauses)
  const story = sentences.flatMap((x) => (own.has(x) ? [] : x.split(CLAUSES)))
  return {
    asking: clauses.join(' '),
    sentence: asking.join(' '),
    story: story.filter((x) => !own.has(x)).join(' '),
  }
}
