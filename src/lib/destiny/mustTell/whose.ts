/**
 * 누구의 일을 묻나 — 딸의 결혼, 친구의 사주, 룸메이트의 성격은 묻는 사람의 것이 아니다. 묻는 사람의 배우자 자리나
 * 시험으로 메모를 적으면 남의 일에 이 사람의 사실로 답하게 된다. 순수.
 */
export type Whose = 'family' | 'spouse' | 'partner' | 'other'

const KO: Readonly<Record<Whose, string>> = {
  family:
    '딸(?:아이|내미)?(?!\\s*수)|아들|아이|애|[큰작]은?애|막내|첫째|둘째|자식|자녀|손[자녀]|조카|(?:[여남])?동생|언니|누나|오빠|형|엄마|아빠|어머니|아버지|부모님?|할머니|할아버지|시어머니|시아버지|시누이|며느리|사위|장[모인]|[이고]모|삼촌|사촌',
  spouse: '(?<!미래\\s*|미래의\\s*)(?:남편|아내|와이프)',
  partner: '남친|여친|(?:남자|여자)\\s?친구|애인|그\\s?(?:사람|남자|여자)|걔|상대방?',
  other:
    '친구|절친|베프|팀장|부장|과장|대리|사장|대표|상사|동료|직원|룸메(?:이트)?|이웃|선생님?|교수|후배|선배',
}
const EN: Readonly<Record<Whose, string>> = {
  family:
    'sons?|daughters?|kids?|child(?:ren)?|mom|mum|mother|dad|father|parents?|brothers?|sisters?|siblings?|niece|nephew|cousins?|aunt|uncle|grand\\w+|in-laws',
  spouse: '(?<!future\\s+)(?:husband|wife)',
  partner: '(?<!business\\s+)partner|boyfriend|girlfriend|fianc[eé]e?|ex|crush',
  other:
    'friends?|bff|boss|manager|cowork\\w*|colleagues?|room\\s?mates?|neighbou?rs?|teacher|professor|classmates?',
}

/** 그 사람 뒤에 오면 묻는 사람의 일이 되는 말 — '친구가 사업하자는데', '엄마가 결혼하래요', '딸이 있는데'. */
const KO_MINE =
  /(?<![가-힣])(?:나|저|내|제|난|전|우리|저희)(?=[는가를도만랑와의]|한테|에게|\s)|시[켜키]|[하가보]자(?:고|는|네|$|\s)|하[재래라]|말[래라]|반대|찬성|허락|소개|추천|권유|권하|강요|주선|때문|덕분|있는데|있어|없는데|없어|많은데|태어|싫|괴롭|힘들게|^[이가]\s*[되될돼됐]/
const EN_MINE = /\b(?:i|me|my|we|us|our)\b/i
/** 묻는 사람의 생각을 앞에 둔 말 — 'I wonder if my son …' 의 I 는 임자가 아니다. */
const EN_ASIDE =
  /\bi\s+(?:(?:really|just)\s+)?(?:think|wonder|hope|guess|worry|(?:want|need|['’]?d\s+like)\s+to\s+know)\b|\bi['’]?m\s+(?:worried|curious|wondering)(?:\s+(?:about|if))?\b/gi

/** 마디의 끝 — 이 뒤는 다른 이야기다('상사가 이상해요 이직할까요'). 아이의 일은 '고3인데' 뒤까지 잇는다. */
const KO_ENDS = { family: /[요죠]\s/, rest: /(?:[요죠고서데면다]|지만)\s/ }
const EN_ENDS = /\b(?:and|but|so|because|while)\b/i

const GROUPS = (['family', 'spouse', 'partner', 'other'] as const).map((who) => ({
  who,
  ko: new RegExp(`(?<![가-힣])(?:${KO[who]})들?님?(?:께서|[이가은는의도])?(?=\\s|$)`, 'g'),
  // 'with my sister', 'love my ex' 의 사람은 임자가 아니다.
  en: new RegExp(
    `(?<!\\b(?:with|to|from|near|by|at|than|love|meet|help|against|leave|marry|and|or|want|like|miss)\\s+)\\b(?:my|our|his|her)\\s+(?:[a-z-]+\\s+){0,2}?(?:${EN[who]})(?:['’]s)?\\b(?!-)`,
    'gi'
  ),
}))

type Asks = (clause: string, rest: string) => boolean
const split = (text: string, end: RegExp): [string, string] => {
  const at = text.search(end)
  return at < 0 ? [text, ''] : [text.slice(0, at + 1), text.slice(at + 1)]
}
/** 문장 하나에서 그 사람이 임자인가 — 앞뒤에 '나'가 없고, 묻는 것이 그 사람의 마디 안에 있다. */
const owns = (
  sentence: string,
  words: RegExp,
  mine: (before: string, after: string) => boolean,
  end: RegExp,
  asks: Asks
): boolean =>
  [...sentence.matchAll(words)].some((m) => {
    const before = sentence.slice(0, m.index)
    const after = sentence.slice(m.index + m[0].length)
    // '친구가' 의 조사까지 본다 — '선생님이 되고 싶어요'.
    if (mine(before, `${/[이가]$/.exec(m[0])?.[0] ?? ''}${after}`)) return false
    // 그 사람을 부르는 말('상사', 'my boss')은 주제로 치지 않는다.
    const [clause, rest] = split(after, end)
    return asks(`${before} · ${clause}`, rest)
  })

/**
 * 이 글이 남의 일을 묻나 — asks 는 그 사람의 마디(와 그 뒤의 말)가 이 메모들의 주제인지. null 이면 묻는 사람의 일이다.
 */
export function whose(
  text: string,
  asks: (clause: string, rest: string, who: Whose) => boolean
): Whose | null {
  const sentences = text.replace(EN_ASIDE, ' ').split(/[.?!,\n]+/)
  const found = GROUPS.find(({ who, ko, en }) =>
    sentences.some((s) => {
      const about: Asks = (clause, rest) => asks(clause, rest, who)
      return (
        owns(
          s,
          ko,
          (_, after) => KO_MINE.test(after),
          KO_ENDS[who === 'family' ? who : 'rest'],
          about
        ) || owns(s, en, (a, b) => EN_MINE.test(a) || EN_MINE.test(b), EN_ENDS, about)
      )
    })
  )
  return found?.who ?? null
}

/** 앞 문장의 아이 — '아들이 고3이에요. 대학 갈 수 있을까요?' 는 아들의 일이다. */
const CHILD = /(?<![가-힣])(?:딸|아들|큰애|작은애|막내|아이|애)[이가은는]\s([^.?!\n]*)/g
export const tellsOfChild = (text: string): boolean =>
  [...text.matchAll(CHILD)].some((m) => !KO_MINE.test(m[1]))
/** 앞에서 말한 사람 — 'Will he get the job?'. */
export const HE_OR_SHE =
  /\b(?:will|would|can|could|should|is|does|did|has|do)\s+(?:he|she|they)\b(?![^.?!\n]*\b(?:me|us|we|i|my)\b)/i
