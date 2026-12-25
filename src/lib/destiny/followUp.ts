/**
 * 앞 질문의 때를 이어 묻는 말인가 — '왜?', '그날 왜 피해야 해?', '둘 중에 언제가 더 나아?', 'pick one', 'the day
 * before?'. 앞에서 짚은 날의 줄은 그 질문에만 붙었으므로, 이런 말에는 다시 붙여야 상담사가 그날을 보고 답한다.
 *
 * 새 이야기가 하나라도 들면 이어 묻는 말이 아니다: 말마다 아래의 낱말인지 보고, 남는 말이 없을 때만 받는다. 순수.
 */

/** 때를 가리키거나, 까닭을 묻거나, 고르라고 하는 낱말 — 이것만으로 된 짧은 말이 이어 묻는 말이다. */
const EN_KNOWN = new Set(
  (
    'why not how come what whats makes make made it its that thats this those these them they day days date dates week weeks ' +
    'weekend weekends weekday weekdays time times hour hours morning afternoon evening night is are was be would will could can ' +
    'should do does did i we you u me us the a an one ones of which better best worse worst good bad ok okay so but and or then ' +
    'please pls plz pick choose give tell show say explain another other others any some more option options only just instead ' +
    'avoid skip around near before after next following previous same else to for in on at with between two three first second ' +
    'third last earlier later either both really still safe lucky unlucky works work free suggest recommend reason reasons exactly ' +
    'right wrong hard there if not no than sure about monday tuesday wednesday thursday friday saturday sunday mondays tuesdays ' +
    'wednesdays thursdays fridays saturdays sundays backup alternative alternatives any problem problems issue issues when'
  ).split(' ')
)
/** 까닭, 날, 고르기 — 낱말 가운데 하나는 이것이어야 한다('so what then?' 만으로는 아니다). */
const EN_POINTS =
  /\b(?:why|how\s+come|reasons?|which|one|ones|others?|options?|days?|dates?|weeks?|weekends?|weekdays?|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|time|those|pick|avoid|instead|backup|alternatives?|makes?|when|sure|really)\b/i

const KO_KNOWN = [
  // 까닭과 물음
  '왜\\S*|이유\\S*|까닭\\S*|근거\\S*|뭐\\S*|뭔\\S*|뭘\\S*|무엇\\S*|무슨|어떤|어느|어디\\S*|언제\\S*|어때\\S*|몇|시(?:가|에|는|쯤|부터|까지)?|시간\\S*|확실\\S*',
  // 앞의 것
  '그|이|저|그(?=날|주|달|해|때|중|거|게|건|렇|래|럼|런|쪽)\\S*|둘\\S*|셋\\S*|두|세|네|하나\\S*|한|중(?:에|에서|엔|에는|의)?|가운데\\S*|첫\\S*|번째\\S*|마지막\\S*|개(?:만|는)?|곳\\S*',
  // 날
  '날(?:은|이|을|엔|에|로|도|들\\S*|짜\\S*)?|일자\\S*|요일\\S*|주말\\S*|평일\\S*|[월화수목금토일]요일\\S*|오전\\S*|오후\\S*|아침\\S*|점심\\S*|저녁\\S*|밤\\S*|낮\\S*|주(?:에|는|엔|의)?|다음\\S*|전날\\S*|앞(?:에|엔|의)?|뒤(?:에|엔|로|는)?|전에\\S*|후(?:에|엔)?|해(?:야|가|는|에|요|도|서|줘\\S*|주세요)?',
  // 고르기
  '다른\\S*|또\\S*|더\\S*|딱|만|제일|가장|덜|말고|빼고|대신|순위|후보\\S*|옵션\\S*|추천\\S*|골라\\S*|고르\\S*|고른\\S*|정해\\S*|찍어\\S*|알려\\S*|말해\\S*|설명\\S*|얘기\\S*',
  // 좋고 나쁨
  '좋\\S*|나쁘\\S*|나쁜\\S*|나빠\\S*|나은\\S*|나아\\S*|나을\\S*|낫\\S*|안|못|별로\\S*|괜찮\\S*|피(?:해|하|할)\\S*|조심\\S*|없\\S*|있\\S*|되\\S*|돼\\S*|될\\S*|하는|하지\\S*|할(?:까|까요|게|게요|지)?',
  // 군말
  '좀|진짜|정말|근데|그런데|혹시|아니|네|응|음|아|헐|엥|요|죠|이야|인데|인가요?|이에요|예요|줘\\S*|주세요|주라|봐|수|거(?:야|예요|죠|지|는|가)?|건(?:데|가|가요|지)?|게(?:요)?',
].map((x) => `(?:${x})`)
const KO_WORD = new RegExp(`^(?:${KO_KNOWN.join('|')})$`)
const KO_POINTS =
  /왜|이유|까닭|근거|그\s*날|그\s*주|그\s*때|그\s*달|그\s*해|둘|셋|하나|다른|더\s*없|날|요일|주말|평일|고[르른]|골라|추천|몇\s*시|후보|옵션|언제|확실|정말|진짜|그\s*다음(?!\s*(?:해|달|월|년))/

/** 이보다 길면 새 이야기가 든 말이다. */
const LONG = { ko: 30, en: 60 }

/** 때를 새로 말하지 않고 앞에서 짚은 때를 가리키는 짧은 말인가. */
export function pointsBack(said: string): boolean {
  const text = said.trim()
  const words = text
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^a-z가-힣]+/)
    .filter(Boolean)
  if (!words.length) return false
  const korean = /[가-힣]/.test(text)
  if (text.length > (korean ? LONG.ko : LONG.en)) return false
  if (!(korean ? KO_POINTS : EN_POINTS).test(text)) return false
  return words.every((w) => (/[가-힣]/.test(w) ? KO_WORD.test(w) : EN_KNOWN.has(w)))
}
/** 까닭만 묻나 — 날을 새로 고를 말이 아니면 그 달의 하루하루까지는 필요 없다. */
export const asksOfDays = (said: string): boolean =>
  /\b(?:days?|dates?|weeks?|weekends?|weekdays?|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|which|one|ones|options?|others?|pick)\b|날|요일|주말|평일|그\s*주|골라|고[르른]|둘|하나|다른|더\s*없|언제/i.test(
    said
  )
/** '다른 날은 없어?', 'what day then', '그럼 언제가 좋아?' — 앞에서 짚은 하루 말고 그달의 다른 날. */
export const asksOtherDays = (said: string): boolean =>
  !/그\s*주|\b(?:that|same)\s+week\b/i.test(said) &&
  /다른\s*날|언제|\bwhen\b|\b(?:another|(?:an)?other)\s+(?:day|date)s?\b|\b(?:what|which)\s+(?:day|date)s?\s+(?:then|instead|is\s+better)\b/i.test(
    said
  )
/** 앞에서 짚은 날의 한 주 뒤 — 'and a week later?', '그 다음 주는?'. */
export const asksWeekLater = (said: string): boolean =>
  /\b(?:a|one|the)\s+week\s+(?:later|after)\b|\bthe\s+(?:next|following)\s+week\b|그\s*다음\s*주/i.test(
    said
  )
/** 앞의 앞 질문까지 거슬러 갈 만큼 그날을 또렷이 가리키나. */
export const pointsToDay = (said: string): boolean =>
  /그\s*날(?!씨)|그\s*주(?!식)|\bthat\s+(?:day|date|week|weekend)\b|\bthose\s+(?:days|dates)\b/i.test(
    said
  )
