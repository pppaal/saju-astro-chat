/**
 * '3주 뒤', '10년 전'을 어디서 세나 — 오늘에서 센 말만 날짜로 바꿀 수 있다. '생일 지나고 일주일 뒤', '결혼하고 10년 뒤',
 * '이사 2주 전' 은 그 일에서 센 말이고, "haven't seen her in 2 months" 는 지난 동안이다. 앞말로 가리고, 모르면 읽지 않는다:
 * 틀린 날을 적느니 비워 둔다. 적힌 때를 읽을 때만 쓴다(근거 구성). 순수: 시계 없음.
 */

/** 세는 말에 붙은 말 — '딱 2주 뒤', '거의 3년 전'. 그 앞의 낱말이 어디서 세는지 말한다. */
const MEASURE = '딱|약|한|정확히|대략|거의|겨우|불과|바로|벌써'
const wordBefore = (before: string): string | undefined =>
  /([가-힣]+)$/.exec(before.replace(new RegExp(`(?:(?:^|\\s)(?:${MEASURE}))*\\s*$`), ''))?.[1]

/** 앞의 일을 잇는 말 — '수술하고', '졸업하면', '헤어지고 나서', '계약일로부터', '이사한 뒤', '헤어진 지'. */
const AFTER_EVENT = /(?:고|[^에께]서|면|부터|뒤|후)$|^지$|[은난한된온간진]지$/
const NO_EVENT =
  /^(?:그리고|그러면|그래서|빠르면|이르면|늦으면|가능하면|(?:오늘|지금|이제)부터)$|(?:친구|남친|여친|애인|남편|아내|엄마|아빠|부모님?|오빠|언니|누나|동생|형|님|씨)하고$/
const isAfterEvent = (word: string) => AFTER_EVENT.test(word) && !NO_EVENT.test(word)

/** 오늘에서 세는 말 앞에 오는 낱말 — 토씨가 붙은 말과 사람도 그렇다('남자친구랑 2주 전에', '엄마 2주 전에'). */
const FREE = new Set(
  '저 나 우리 저희 지금 오늘 앞으로 이제 혹시 그럼 그리고 그런데 근데 사실 아마 또 게 건 거'.split(
    ' '
  )
)
const PARTICLE = /[은는이가을를에와과랑도서고데만면요터지로]$/
const NOT_PARTICLE = /^(?:휴가|평가|회의|나이|진로|지도|피로)$/
const PERSON = /(?:사람|친구|남친|여친|남편|아내|엄마|아빠|부모님|오빠|언니|누나|동생|님|씨)$/

/** 세는 말 앞의 글(before)로 보아 오늘에서 센 때인가. later 는 '뒤'로 센 말. */
export function isFromToday(before: string, later: boolean): boolean {
  const word = wordBefore(before)
  if (!word || FREE.has(word) || PERSON.test(word)) return true
  if (later && isAfterEvent(word)) return false
  return PARTICLE.test(word) && !NOT_PARTICLE.test(word)
}

const LATER = new RegExp(
  '([가-힣]+)((?:\\s+(?:' +
    MEASURE +
    '))*\\s+(?:(?:\\d{1,3}|[일이삼사오육칠팔구십한두세네])\\s*(?:일|주일?|개월|달)|이틀|사흘|나흘|닷새|엿새|이레|여드레|아흐레|열흘|보름)' +
    '\\s*(?:반\\s*)?(?:쯤|정도)?\\s*(?:뒤|후|있다가))',
  'g'
)
const NOT_SINCE =
  /\b(?:have|has|had)(?:n['’]?t|\s+(?:not|never|barely|hardly))\b(?:(?!\b(?:i|we|he|she|they|it|that|if|when|will)\b)[^.?!,;\n]){1,50}?\sin\s+(?:about\s+|over\s+|like\s+)?(?:\d{1,3}|an?|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:days?|weeks?|months?|years?)\b/gi

/** 그 일에서 센 날과 지난 동안을 지운 글 — 오늘에서 센 날로 읽히지 않게. 햇수는 어림이라 writtenYears 가 가린다. */
export const withoutOtherCounts = (text: string): string =>
  text
    .replace(LATER, (all, word: string, count: string) =>
      isAfterEvent(word) ? word + ' '.repeat(count.length) : all
    )
    .replace(NOT_SINCE, (all) => all.replace(/\sin\s+[^.]*$/i, ''))
