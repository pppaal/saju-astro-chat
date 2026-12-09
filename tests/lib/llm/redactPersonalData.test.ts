/**
 * H9 (live hotfix) — topic words no longer refuse a counselor turn; instead the actual personal
 * data (emails, phone numbers, ID-like numbers) is masked before the question, the attached file
 * and the replayed history are sent to the model. Dates, times and years must survive untouched.
 */
import { describe, it, expect } from 'vitest'
import { redactPersonalData, redactPersonalDataInTurns } from '@/lib/llm/redactPersonalData'

describe('redactPersonalData (H9)', () => {
  it.each([
    ['Email: jane@example.invalid', 'Email: [email removed]'],
    ['reach me at jane.doe+cv@mail.example.co.uk today', 'reach me at [email removed] today'],
  ])('masks email addresses: %s', (input, expected) => {
    expect(redactPersonalData(input)).toBe(expected)
  })

  it.each([
    '+1 (415) 555-1234',
    '+82 10-1234-5678',
    '+82 10 1234 5678',
    '+44 20 7946 0958',
    '(415) 555-1234',
    '415-555-1234',
    '415.555.1234',
    '010-1234-5678',
    '02-123-4567',
  ])('masks phone number %s', (phone) => {
    expect(redactPersonalData(`call ${phone} tonight`)).toBe('call [phone removed] tonight')
  })

  it.each([
    ['SSN 123-45-6789', 'SSN [number removed]'],
    ['RRN 950310-1234567', 'RRN [number removed]'],
    ['passport M12345678', 'passport [number removed]'],
    ['account 123456789012', 'account [number removed]'],
    ['mobile 01012345678', 'mobile [number removed]'],
  ])('masks ID-like numbers: %s', (input, expected) => {
    expect(redactPersonalData(input)).toBe(expected)
  })

  // Review follow-up: each of these was refused on main through its keyword (ssn, passport, phone
  // number, contact number, driver's license, address, email) or was never covered (cards, accounts,
  // IBAN, spaced RRN, full-width digits) — and the first redactor sent it to the model unchanged.
  it.each([
    ['my ssn is 123 45 6789', 'my ssn is [number removed]'],
    ['my social security number is 123.45.6789', 'my social security number is [number removed]'],
    ['my passport number is m12345678', 'my passport number is [number removed]'],
    ['my phone number is 10-1234-5678', 'my phone number is [number removed]'],
    ['my contact number is 82 10 1234 5678', 'my contact number is [number removed]'],
    ["my driver's license is 11-12-345678-90", "my driver's license is [number removed]"],
    ['my address is 12 Main St, Springfield IL 62701', 'my address is [address removed]'],
    ['email me: jane at example dot com', 'email me: [email removed]'],
    ['RRN 950310 1234567', 'RRN [number removed]'],
    ['call ０１０-１２３４-５６７８', 'call [phone removed]'],
    ['card 4111 1111 1111 1111', 'card [number removed]'],
    ['card 4111-1111-1111-1111', 'card [number removed]'],
    ['KR account 110-123-456789', 'KR account [number removed]'],
    ['IBAN GB29 NWBK 6016 1331 9268 19', 'IBAN [number removed]'],
    ['IBAN DE89370400440532013000', 'IBAN [number removed]'],
    ['계좌번호: 110 123 456 이에요', '계좌번호: [number removed] 이에요'],
    ['여권번호는 M1234567', '여권번호는 [number removed]'],
    [
      '제 주소는 서울시 강남구 테헤란로 123이에요. 이사 운은?',
      '제 주소는 [address removed]. 이사 운은?',
    ],
  ])('masks %s', (input, expected) => {
    expect(redactPersonalData(input)).toBe(expected)
  })

  it.each([
    'born 1995-03-10 09:15 in LA',
    'compare 2025 2026 2027 2028',
    'born 1990 05 15 14 30 in Seoul',
    'between 1990-05-15 2026-12-07 what changed?',
    'ㅋㅋㅋ 오늘 운세 어때?',
    'my address changed in 2024, will I move again?',
    'tarot card 2026 reading',
    'taking into account 2027 transits',
    'Is tonight lucky for the casino or sports betting?',
    'compare 2025 2026 2027',
    'is 2026-2027 better?',
    '05/15/1990 and 1990.05.15 and 19950310',
    'UTC+9, Sun 15° Leo, 3:30pm, age 31',
    'How should I address the tension with my boss this month?',
    'Is 2027 a good year for investment?',
    '내 생일은 1990년 5월 15일 오후 2시 30분이야',
  ])('leaves dates, times, years and ordinary text alone: %s', (text) => {
    expect(redactPersonalData(text)).toBe(text)
  })

  it('redacts every turn of a replayed history (both roles) without mutating the input', () => {
    const turns = [
      { role: 'user' as const, content: 'my email is a@b.co' },
      { role: 'assistant' as const, content: 'Noted — I will not use 010-1234-5678.' },
    ]
    const out = redactPersonalDataInTurns(turns)
    expect(out).toEqual([
      { role: 'user', content: 'my email is [email removed]' },
      { role: 'assistant', content: 'Noted — I will not use [phone removed].' },
    ])
    expect(turns[0].content).toBe('my email is a@b.co')
  })
})
