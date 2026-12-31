/**
 * Redact contact details and ID-like numbers from user text before it is sent to the LLM (H9).
 *
 * The counselor used to refuse any question that merely contained a word like "address", "email",
 * "doctor" or "investment" (src/lib/textGuards.ts FORBIDDEN_PATTERNS), and the destiny route
 * refused any attached CV with an "Email:" line. Topic words no longer block a turn; instead the
 * actual personal data is masked here so it never reaches the model:
 *
 *   - email addresses, also "jane at example dot com"           → [email removed]
 *   - phone numbers (+intl, NANP, KR 0xx-)                        → [phone removed]
 *   - SSN (joined by '-', '.' or ' '), KR resident number,
 *     passport-like IDs, IBANs, 9+ digit runs, and grouped
 *     digit runs of 10+ digits in total (cards, accounts,
 *     licences, phones without '+')                              → [number removed]
 *   - the value after a keyword such as "ssn", "passport no",
 *     "driver's license", "account number", "phone number",
 *     여권번호, 계좌번호 … (when it holds 6+ digits)              → [number removed]
 *   - a street address ("12 Main St"), and the value after
 *     "my address is" / "address:" / 주소는 when it has a digit  → [address removed]
 *
 * Full-width forms (０１０-１２３４, ＠) are folded to ASCII first (NFKC on the U+FF01–FF5E block
 * and the ideographic space only, so Hangul compatibility jamo such as ㅋㅋ stay as typed).
 *
 * Dates, times, years and year lists ("1995-03-10 09:15", "2026-2027", "2025 2026 2027",
 * "1990 05 15 14 30") are deliberately left alone — the counselor needs them.
 *
 * With `now`, a day that is still to come also stays where a keyword, a run of digits or an address
 * line would have taken it along ("passport 2027-03-15") — see upcomingDates. Without it, no change.
 */
import { aheadOf, isUpcomingDays, upcomingDaysIn } from './upcomingDates'

const EMAIL_TOKEN = '[email removed]'
const PHONE_TOKEN = '[phone removed]'
const NUMBER_TOKEN = '[number removed]'
const ADDRESS_TOKEN = '[address removed]'

const FULL_WIDTH = /[\uFF01-\uFF5E\u3000]/g

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g
// jane at example dot com · jane (at) example (dot) co (dot) kr · jane [at] mail [dot] com
const SPELLED_EMAIL =
  /\b[A-Za-z0-9._%+-]+\s*(?:\(at\)|\[at\]|\sat\s)\s*[A-Za-z0-9-]+(?:\s*(?:\(dot\)|\[dot\]|\sdot\s)\s*[A-Za-z0-9-]+)+/gi
// +1 (415) 555-1234 · +82 10-1234-5678 · +44 20 7946 0958 (digit count checked below)
const INTL_PHONE = /(?<![\w+])\+\d{1,3}(?:[ .-]?\(?\d{1,4}\)?){2,5}(?!\d)/g
// (415) 555-1234 · 415-555-1234 · 415.555.1234
const NANP_PHONE = /(?<![\d(])\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}(?!\d)/g
// 010-1234-5678 · 02-123-4567 · 031 123 4567
const KR_PHONE = /(?<!\d)0\d{1,2}[ .-]\d{3,4}[ .-]\d{4}(?!\d)/g
// 123-45-6789 · 123 45 6789 · 123.45.6789 (US SSN; 9 bare digits are LONG_DIGITS)
const SSN = /(?<![\d.-])\d{3}[ .-]\d{2}[ .-]\d{4}(?!\d)/g
// 950310-1234567 · 950310 1234567 · 9503101234567 (KR resident registration number)
const KR_RRN = /(?<!\d)\d{6}[ -]?\d{7}(?!\d)/g
// GB29 NWBK 6016 1331 9268 19 · DE89370400440532013000
const IBAN = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g
// M12345678 / ab1234567 — passport-like
const PASSPORT_LIKE = /\b[A-Za-z]{1,2}\d{7,8}\b/g
// Digit groups joined by single ' ', '-' or '.' — cards, accounts, licences, phones without '+'.
// Not inside a time (':'), a slash date or a word; masked when 10+ digits and not dates/years.
const GROUPED_DIGITS = /(?<![\w+.:/-])\d+(?:[ .-]\d+)+(?![\w:/]|[.-]\d)/g
// 9+ consecutive digits — phone without separators, account / passport / ID numbers
const LONG_DIGITS = /(?<!\d)\d{9,}(?!\d)/g

// A street address: 12 Main St · 1600 Pennsylvania Avenue · 221B Baker Street
const STREET_ADDRESS =
  /\b\d{1,6}[A-Za-z]?\s+(?:[A-Z][A-Za-z]+\.?\s+){1,4}(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Dr|Drive|Ln|Lane|Way|Ct|Court|Pl|Place|Ter|Terrace|Pkwy|Parkway|Hwy|Highway)\b\.?/g

// An ID-like value after a keyword: optional letter prefix, digits with single separators.
const ID_VALUE = String.raw`(?:[A-Za-z]{1,3}[ -]?)?\d(?:\d|[ .\-/](?=\d))*[A-Za-z]{0,2}`
const NO = String.raw`(?:\s+(?:number|no\.?|num|#))?`
const ID_KEYWORD_EN = new RegExp(
  String.raw`\b((?:ssn|social\s+security${NO}|passport${NO}|(?:driver[’']?s?|driving)\s+licen[cs]e${NO}|licen[cs]e\s+(?:number|no\.?|#)|(?:bank\s+)?account\s+(?:number|no\.?|#)|acct${NO}|iban|routing\s+(?:number|no\.?)|(?:credit|debit)\s+card${NO}|card\s+(?:number|no\.?|#)|(?:phone|contact|mobile|cell(?:phone)?|telephone|tel)\s+(?:number|no\.?|#)|national\s+id${NO}|id\s+(?:number|no\.?)|tax\s+id${NO}|resident\s+registration\s+number))(\s*(?:is|was|=|:|-)?\s*)(${ID_VALUE})`,
  'gi'
)
const ID_KEYWORD_KO = new RegExp(
  String.raw`((?:주민(?:등록)?\s*번호|여권(?:\s*번호)?|운전\s*면허(?:증)?(?:\s*번호)?|면허\s*번호|계좌(?:\s*번호)?|카드\s*번호|전화\s*번호|휴대폰(?:\s*번호)?|핸드폰(?:\s*번호)?|연락처|사업자\s*(?:등록\s*)?번호))(\s*(?:은|는|이|가|:|=)?\s*)(${ID_VALUE})`,
  'g'
)
// "my address is …" / "home address: …" / "address: …" / 주소는 … — up to the end of the
// sentence or line; masked only when the value holds a digit (a street number or postcode).
const ADDRESS_VALUE = String.raw`([^\n?!]{3,120}?)(?=\s*(?:[\n?!]|\.(?:\s|$)|$))`
const ADDRESS_KEYWORD_EN = new RegExp(
  String.raw`\b((?:(?:my|our|his|her|their|home|mailing|street|postal|billing|shipping|current|new|old|full)\s+address\s*(?:is|was|:|=))|address\s*:)(\s*)${ADDRESS_VALUE}`,
  'gi'
)
const ADDRESS_KEYWORD_KO = new RegExp(
  String.raw`((?:집\s*)?주소\s*(?:는|은|:|=))(\s*)${ADDRESS_VALUE}`,
  'g'
)

const isYear = (g: string) => /^(?:19|20)\d\d$/.test(g)
const inRange = (g: string, lo: number, hi: number) =>
  g.length <= 2 && Number(g) >= lo && Number(g) <= hi
const isMonth = (g: string) => inRange(g, 1, 12)
const isDay = (g: string) => inRange(g, 1, 31)
const isMinute = (g: string) => /^\d\d$/.test(g) && Number(g) <= 59

/**
 * True when digit groups read as years, dates (Y M D / D M Y / M D Y) and an optional time after a
 * full date — "2025 2026 2027", "1990-05-15 2026-12-07", "1990 05 15 14 30". Those stay.
 */
function isDatesOrYears(groups: string[]): boolean {
  let i = 0
  const time = () => {
    if (i + 1 < groups.length && inRange(groups[i], 0, 23) && isMinute(groups[i + 1])) {
      i += 2
      if (i < groups.length && isMinute(groups[i])) i += 1
    }
  }
  while (i < groups.length) {
    const g = groups[i]
    if (isYear(g)) {
      if (i + 2 < groups.length && isMonth(groups[i + 1]) && isDay(groups[i + 2])) {
        i += 3
        time()
      } else if (i + 1 < groups.length && isMonth(groups[i + 1])) i += 2
      else i += 1
    } else if (
      i + 2 < groups.length &&
      isDay(g) &&
      isDay(groups[i + 1]) &&
      (isMonth(g) || isMonth(groups[i + 1])) &&
      isYear(groups[i + 2])
    ) {
      i += 3
      time()
    } else return false
  }
  return true
}

const digitCount = (s: string) => s.replace(/\D/g, '').length

export function redactPersonalData(text: string, now?: Date): string {
  if (!text) return text
  const ahead = now && aheadOf(text, now)
  const number = (value: string) =>
    ahead && isUpcomingDays(value.trim(), ahead) ? value : NUMBER_TOKEN
  const address = (value: string) =>
    [ADDRESS_TOKEN, ahead ? upcomingDaysIn(value, ahead).join(', ') : ''].filter(Boolean).join(' ')
  return (
    text
      .replace(FULL_WIDTH, (c) => c.normalize('NFKC'))
      .replace(EMAIL, EMAIL_TOKEN)
      .replace(SPELLED_EMAIL, EMAIL_TOKEN)
      .replace(INTL_PHONE, (m) => {
        const digits = digitCount(m)
        return digits >= 8 && digits <= 15 ? PHONE_TOKEN : m
      })
      .replace(NANP_PHONE, PHONE_TOKEN)
      .replace(KR_PHONE, PHONE_TOKEN)
      .replace(SSN, NUMBER_TOKEN)
      .replace(KR_RRN, NUMBER_TOKEN)
      .replace(IBAN, (m) => (digitCount(m) >= 10 ? NUMBER_TOKEN : m))
      .replace(PASSPORT_LIKE, NUMBER_TOKEN)
      .replace(GROUPED_DIGITS, (m) =>
        digitCount(m) >= 10 && !isDatesOrYears(m.split(/[ .-]/)) ? number(m) : m
      )
      .replace(LONG_DIGITS, NUMBER_TOKEN)
      // Whatever a keyword still points at (short groups, letters mixed in): mask the value.
      .replace(ID_KEYWORD_EN, (m, kw: string, sep: string, value: string) =>
        digitCount(value) >= 6 ? `${kw}${sep}${number(value)}` : m
      )
      .replace(ID_KEYWORD_KO, (m, kw: string, sep: string, value: string) =>
        digitCount(value) >= 6 ? `${kw}${sep}${number(value)}` : m
      )
      .replace(STREET_ADDRESS, ADDRESS_TOKEN)
      .replace(ADDRESS_KEYWORD_EN, (m, kw: string, sep: string, value: string) =>
        /\d/.test(value) ? `${kw}${sep}${address(value)}` : m
      )
      .replace(ADDRESS_KEYWORD_KO, (m, kw: string, sep: string, value: string) =>
        /\d/.test(value) ? `${kw}${sep}${address(value)}` : m
      )
  )
}

/** Same redaction over replayed chat turns (both roles); returns a new array. */
export function redactPersonalDataInTurns<T extends { content: string }>(
  turns: T[],
  now?: Date
): T[] {
  return turns.map((t) => ({ ...t, content: redactPersonalData(t.content, now) }))
}
