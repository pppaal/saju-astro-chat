/**
 * The evidence versions keep a date that is still to come when an ID keyword, a run of digits or an address line
 * would have swallowed it: nobody is born on it. Everything else is masked exactly as before.
 */
import { describe, expect, it } from 'vitest'
import { redactPersonalData, redactPersonalDataInTurns } from '@/lib/llm/redactPersonalData'

const NOW = new Date('2026-12-30T03:00:00Z')
const keep = (text: string) => redactPersonalData(text, NOW)

describe('a date that is still to come', () => {
  it.each([
    '여권이 2027-03-15에 만료돼요. 그 전에 나갈까요?',
    '계좌 2027.3.15 개설 어때요?',
    '연락처는 2027-03-15에 받기로 했어요',
    '운전면허 2027-03-15 시험이에요',
    'My passport is 2027-03-15 expiring',
    "driver's license 03/15/2027 test, will I pass?",
    'license number 15.03.2027 renewal',
    '20270315-20270420 중에 언제가 나아요?',
    '2027.3.15 4.20 5.30 중에 골라 주세요',
    '2027 3.15 4.20 5.30 중에 골라 주세요',
    '3.15 4.20 5.30 6.12 중에 언제요?',
    '10-20 11-05 12-24 12-31, which is best for the party?',
  ])('stays where it was: %s', (text) => {
    expect(redactPersonalData(text)).toMatch(/\[number removed\]/)
    expect(keep(text)).toBe(text)
  })

  it.each([
    [
      '새집 주소는 테헤란로 123이고 2027년 3월 2일에 이사해요. 괜찮아요?',
      '새집 주소는 [address removed] 2027년 3월 2일. 괜찮아요?',
    ],
    ['주소는 아직 안 정했고 3월 2일에 이사해요', '주소는 [address removed] 3월 2일'],
    [
      'Our new address is 12 Main St, Springfield 62701 from March 15, 2027. Good time?',
      'Our new address is [address removed] March 15, 2027. Good time?',
    ],
    [
      'my new address is downtown and we move on 15 March 2027, closing 2027-02-20',
      'my new address is [address removed] 15 March 2027, 2027-02-20',
    ],
    ['my address is not fixed, we move March 15', 'my address is [address removed] March 15'],
  ])('is all that comes back from an address line: %s', (text, expected) => {
    expect(redactPersonalData(text)).not.toMatch(/2027|3월|March/)
    expect(keep(text)).toBe(expected)
  })

  it('works for every turn of the talk', () => {
    expect(redactPersonalDataInTurns([{ content: '여권 2027-03-15 만료' }], NOW)).toEqual([
      { content: '여권 2027-03-15 만료' },
    ])
  })
})

describe('what is masked exactly as before', () => {
  it.each([
    // It may be a day of birth.
    ...['passport 1990-05-15', '여권 2019.3.15 발급', 'passport 2026-12-30', '연락처 05/15/1990'],
    ...['19900515-19920704', '2019.3.15 4.20 5.30 중에', '95.3.15 97.4.20', '27.3.15 14.6.18'],
    ...['900515 920704', '270315 270420 중에'],
    '가족 생일이 3.15 4.20 5.30 6.12이에요',
    'birthdays: 3-15 4-20 5-30 6-12',
    '제 주소는 테헤란로 123이고 1990년 5월 15일에 태어났어요',
    'my address is 12 Main St and I was born May 15',
    'my address is 12 Main St, his day is May 15, 1990',
    '집 주소: 테헤란로 123, 95년 8월 12일, 8월 12일',
    'address: 12 Main St, kids May 15 of 2019',
    '저희 가족은 3.15 4.20 5.30 11.02 이에요. 궁합 봐 주세요',
    '친구들 3.15 4.20 5.30 11.02 중에 누구랑 맞아요?',
    'Our twins are 6-3 6-10 6-17 6-24. Lucky?',
    '집 주소: 테헤란로 123, 우리 딸 8월 12일',
    // A number that looks like one.
    ...['내 번호 10-11 12-10 11-09 08-07', 'debit card 12.10 11.09 10.08 09.07'],
    // Not a date.
    ...['12 13 14 15 16 중에', '5월 12 13 14 15 16', '06 12 14 08 21', '3.15 4.20 5.30 13.12'],
    ...[
      '2027-13-45 2027-02-30',
      '여권 2027-02-30',
      '계좌 2027-03-15-345678',
      '계좌 2027-03-15 345678',
    ],
    ...[
      'card 2027 0315 2027 0420',
      '2027031520270420',
      'account number 20270315',
      '02-12 10-11 1234',
    ],
    ...['14 May Court, Springfield', 'my address is 12 March Street', 'address: 5 April Ln 62701'],
    '보증금 300000000원',
  ])('%s', (text) => {
    expect(keep(text)).toBe(redactPersonalData(text))
  })
})

describe('over 20,000 made-up texts', () => {
  let seed = 20261230
  const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n
  const pick = <T>(xs: readonly T[]): T => xs[random(xs.length)]
  const digits = (n: number) => Array.from({ length: n }, () => random(10)).join('')
  const two = (n: number) => String(n).padStart(2, '0')
  const EN = 'January February March April May June July August September October November December'
  const day = (year: number) => {
    const [m, d] = [1 + random(12), 1 + random(28)]
    const name = EN.split(' ')[m - 1]
    return pick([
      ...[`${year}-${two(m)}-${two(d)}`, `${year}.${m}.${d}`, `${year}/${m}/${d}`],
      ...[`${year}년 ${m}월 ${d}일`, `${name} ${d}, ${year}`, `${d} ${name} ${year}`],
      ...[`${two(m)}/${two(d)}/${year}`, `${year}${two(m)}${two(d)}`],
    ])
  }
  const SECRETS = [
    ...[() => `010-${digits(4)}-${digits(4)}`, () => `+1 (415) ${digits(3)}-${digits(4)}`],
    ...[() => `ann${digits(3)}@example.com`, () => `${digits(6)}-${digits(7)}`],
    ...[() => `M${digits(8)}`, () => `4${digits(3)} ${digits(4)} ${digits(4)} ${digits(4)}`],
    ...[() => `110-${digits(3)}-${digits(6)}`, () => `${1 + random(900)} Baker Street`],
    ...[() => `${digits(3)}-${digits(2)}-${digits(4)}`, () => digits(11)],
  ]
  const FRAMES = [
    ...[
      '여권 {} 만료',
      '계좌 {} 개설',
      '연락처는 {}',
      '제 주소는 테헤란로 {}',
      '{} {} 중에',
      '{}~{}',
    ],
    ...['passport {}', 'my phone number is {}', 'my address is Oak Hill {}', '{} or {}?', '{}-{}'],
    ...["driver's license: {}", 'account number {}', '집 주소: 서울 {} {}', '{}, {} and {}', '{}'],
  ]

  it('only days still to come are more than before, and nothing personal is', () => {
    let kept = 0
    for (let i = 0; i < 20_000; i++) {
      const [coming, past, secrets] = [[], [], []] as [string[], string[], string[]]
      const put = (list: string[], text: string) => (list.push(text), text)
      const text = [pick(FRAMES), pick(FRAMES)]
        .join(pick(['. ', '\n', ', ', ' ']))
        .replace(/\{\}/g, () =>
          pick([
            () => put(coming, day(2027 + random(8))),
            () => put(past, day(1930 + random(96))),
            () => put(secrets, pick(SECRETS)()),
          ])()
        )
      const [before, after] = [redactPersonalData(text), keep(text)]
      const bare = (s: string) =>
        coming
          // A number before it can swallow the year of a day still to come; the month and day may stay.
          .concat(coming.map((d) => d.replace(/^\d{4}년 |,? \d{4}$/, '')))
          .reduce((t, d) => t.split(d).join(''), s)
          .replace(/\[(?:number|address|phone|email) removed\]/g, '')
          .replace(/[\s,~-]+/g, '')
      if (before !== after) kept += 1
      // A day that stays can make an address line count as one, so less than before may be left, never more.
      const old = bare(before)
      let at = 0
      for (const c of bare(after)) {
        at = old.indexOf(c, at) + 1
        if (!at) break
      }
      expect(!bare(after) || at > 0, `${text} => ${after}`).toBe(true)
      for (const s of [...past, ...secrets])
        if (!before.includes(s)) expect(after.includes(s), `${text} => ${after}`).toBe(false)
    }
    expect(kept).toBeGreaterThan(1_000)
  })
})
