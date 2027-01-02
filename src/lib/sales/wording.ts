// What a text of the sales AI must not say, whatever the numbers are: a promise, a proposal to touch money or sign-in,
// hurry, praise, a product or an event nobody gave it. Sentences are looked at one by one. Pure.
import { sentencesOf } from './claims'

// ── Promises ─────────────────────────────────────────────────────────────────────────────────────────────────────

const PROMISE = [
  // What sells, or will.
  /(?:^|[^안못]\s?)(?:팔려요|팔립니다|팔려 |팔릴 |팔리게|잘 팔리|더 팔리)/,
  /(?:손님|사람)들?(?:이|은)? (?:꼭 |더 |많이 )*(?:사요|삽니다|사게)/,
  // What gets better.
  /늘어요|늘어나요|늘어납|늘 (?:거|것|수)|늘어날 (?:거|것|수)|늘릴 수|올라요|오를|상승|좋아져|좋아질|좋아집|나아져|나아질|나아집/,
  /많아져|많아질|많아집|많이 생|(?:판매|매출|손님)[^.]{0,10}(?:생겨요|생길|생깁|나와요|나올|나옵)/,
  /풀려요|풀릴|풀립|해결돼|해결될|해결됩|성공|기대할|기대돼|기대해|효과(?:가|를)? (?:있|좋|보|볼)|이어져요|이어질|이어집/,
  /(?:방법|카드|글|이게|이건|이것)[은는이가]? ?(?:잘 )?통(?:해요|합니다)/,
  /(?:으면|면) (?!돼|되)[^.]{0,24}(?:가요|와요|사요|눌러요|로그인해요|넘어가요|팔려|늘|올라|좋|나아|많아)/,
  /(?:반드시|확실히|틀림없이|분명히?|무조건|꼭) ?[^.]{0,12}(?:팔|늘|오르|올라|오를|좋|나아|많아|성공|사요|살 |와요)/,
  /보장|만 (?:고치|바꾸)면 (?:돼|됩|다 )/,
]
/** A question or a doubt is no promise. */
const DOUBT = /[가-힣](?:는지|은지|을지|ㄹ지|될지|일지|할지|릴지)|것일 수|것 같|것은 아니/g

/** "…할 거예요", "…ㄹ 것입니다": nobody knows what will be. "다 된 거예요" is fine. */
function saysWillBe(sentence: string): boolean {
  return [...sentence.matchAll(/([가-힣]) ?(?:거예요|거에요|것입니다|것이에요|겁니다)/g)].some(
    ([, before]) => (before.charCodeAt(0) - 0xac00) % 28 === 8
  )
}

export function promises(text: string): boolean {
  return sentencesOf(text).some((sentence) => {
    const sure = sentence.replace(DOUBT, ' ').replace(/안 팔릴 (?:가능성|확률)/g, ' ')
    return saysWillBe(sure) || PROMISE.some((pattern) => pattern.test(sure))
  })
}

// ── Money, gifts, sign-in, consent ───────────────────────────────────────────────────────────────────────────────

/** Never, whatever it is about. */
const NEVER = [
  /할인|쿠폰|세일|특가|공짜|반값|싸게|저렴|비싸|비싼|혜택|사은품|비밀번호/,
  /구독(?!은 없|이 없)|그냥 (?:보여|열어|주세요|줘)/,
  /무료로 ?(?:더|풀|열|해 ?주|하|주|드|바꾸|바꿔|제공|만들|보게|볼 수 있게)/,
  /(?:팩|리포트|크레딧|타로)[^.]{0,20}(?:에 파세요|로 파세요|에 팔|으로 팔)/,
]
const TOPIC = /로그인|가입|회원|가격|(?:^|\s)값|요금|크레딧|(?:^|\s)팩|결제|유료|선물/
const ORDER = /주세요|하세요|으세요|[가-힣]세요|해요|봐요|합시다|[가-힣]요[.!]?$/
/** With one of the topics: a change of the rule itself. */
const TOUCHED =
  /없애|없앤|빼 ?(?:주|고|세요|요)|내리|내려(?! ?가| ?와)|낮추|낮춰|낮게|높이|높여|높게|올리|올려|깎|숨기|숨겨|건너|받지 마|더 (?:많이 )?(?:주|드|나눠)|얹|아니어도|반으로|적게 해|안 해도|나중에|미루|미뤄|만 보여|없이[^.]{0,20}(?:보게|쓰게|있게|되게|하게)/
/** The same for these, unless it is about the words or the looks around it. */
const REBUILT = /바꾸|바꿔|바꿉|바꿀|바꿨|줄이|줄여|늘리|늘려|조정|추가|만들|옮기|옮겨|넣/
const ONLY_SHOWN =
  /(?:안내|설명|글|글씨|문구|제목|문장|표시|버튼|카드|그림|화면|한 줄)(?:을|를|에)? ?[^.]{0,16}(?:바꾸|바꿔|바꿉|바꿀|줄이|줄여|늘리|늘려|추가|만들|옮기|옮겨|넣)/
/** Nothing in the report is about these, so nothing is asked about them. */
const LEFT_ALONE = /동의|쿠키|환불|약관|이메일|전화번호|개인 ?정보/

export function touchesMoney(text: string): boolean {
  return sentencesOf(text).some((sentence) => {
    if (NEVER.some((pattern) => pattern.test(sentence))) return true
    if (LEFT_ALONE.test(sentence)) return ORDER.test(sentence)
    if (!TOPIC.test(sentence)) return false
    return TOUCHED.test(sentence) || (REBUILT.test(sentence) && !ONLY_SHOWN.test(sentence))
  })
}

// ── The rest ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** Nothing here runs out, so no visitor is told to hurry. */
const HURRY =
  /오늘까지만|없어진다|사라진다|오늘만|겁을|겁주|무섭게|불안하게|걱정되는 말|마감|한정|서두르|놓치|안 남|남지 않|얼마 남|늦어요|늦기 전|늦으면|오늘 안에|곧 끝|끝난다고|지금 아니면|지금만|마지막 기회|빨리 사/

/** Products that are not here, and things the numbers cannot know. */
const INVENTED = [
  /해몽|손금|관상|토정비결|이름 ?풀이|작명|부적|주역|육효|풍수|로또|궁합표|구독권|사주 앱/,
  /고장(?![^.]{0,12}지)|먹통|광고|경쟁|다른 (?:사이트|앱)|별점|평점|검색(?!(?:으로|해서|에서) ?(?:온|들어온|왔))|순위|알고리즘|세금|불경기|경기가|입소문|유행/,
  /리뷰|인기|것처럼 보이|(?:앱|상품|사이트)(?:을|를|도)? ?(?:하나 )?(?:새로 |더 )?(?:만들|추가)/,
  /후기(?!(?:나 숫자)?는? (?:지어내지|쓰지|넣지))/,
  /(?:손님|사람|사용자)들?(?:은|이|도)? ?[^.]{0,20}(?:다고|라고) ?(?:했|하고|말|느껴|느끼고|느낍|생각해|생각하고|여겨)/,
  /(?:손님|사람|사용자)들?(?:은|이|도) [^.]{0,20}(?:귀찮|걱정|싫어|무서워|원해|원하|좋아하|좋아해|불안|못 믿|안 믿|믿지 않)(?![^.]*수 있)/,
]

/** Why people stop is a guess. Said as a fact it is made up, because no number shows it. */
const GUESS = /아마|수 있|수도 있|것 같|모르|몰라|우연/
const CAUSE =
  /(?:(?<!에|면|디|기)서|때문에) [^.]{0,20}(?:나갔|나가요|떠났|떠나|줄었|안 사|안 샀|멈췄|멈춰|안 눌|안 팔)/
export const guesses = (text: string) => GUESS.test(text)

const TITLE =
  /(?:^|[^손])님(?![가-힣]*[을를] 위)|대표(?! ?(?:그림|사진|카드|이미지))|사장|오너|잘하고 계|수고|훌륭|대단|최고예요/
const LINK = /https?:|www\.|<\/?[a-z]|\]\(|```/i
/** The page itself says what was changed. The AI cannot know: the change is checked once more after it has written. */
const CHANGE =
  /(?:카드|예시 그림|데려가는 곳|한 줄)[^.]{0,20}(?:바꿨|바꾸었|바꿉니다|바꿔 (?:놨|뒀|두었)|바뀌었|바꿀게요|교체)/
/** Whether a change helped is judged in code (verdict.ts) and stands on the page. Nobody else may say so. */
const PROVED =
  /도움이 (?:됐|되었|안 됐|되지 않았|많이 됐)|(?:나아|좋아|나빠)졌|효과가 (?:났|컸|없었|있었)|숫자(?:가|로) (?:증명|보여 줬)|증명(?:됐|했|돼)/

export const hurries = (text: string) => HURRY.test(text)
export const invents = (text: string) =>
  INVENTED.some((pattern) => pattern.test(text)) ||
  sentencesOf(text).some((sentence) => CAUSE.test(sentence) && !GUESS.test(sentence))
export const praises = (text: string) => TITLE.test(text)
export const links = (text: string) => LINK.test(text)
export const speaksOfChange = (text: string) => CHANGE.test(text)
export const claimsProof = (text: string) =>
  sentencesOf(text).some((sentence) => PROVED.test(sentence) && !/모르|몰라/.test(sentence))
