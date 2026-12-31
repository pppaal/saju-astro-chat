/**
 * What the model can't see any more of the earlier talk: the person's own words, and the counselor's readings with a
 * date in them. Two lists, because the first are facts and the second never were.
 */
import { describe, expect, it } from 'vitest'
import { rememberAnswers } from '@/lib/counselor/priorAnswer'
import { buildEarlierReadings } from '@/lib/destiny/evidence/earlier'
import { sentencesOf, weightOf } from '@/lib/destiny/priorDates'
import { sanitizePriorTurns } from '@/lib/llm/promptSafety'
import { CORRECTIONS, talkOf } from './corrections.cases'

type Turn = { role: 'user' | 'assistant'; content: string }
const talk = (...texts: string[]): Turn[] =>
  texts.map((content, i) => ({ role: i % 2 ? 'assistant' : 'user', content }))
const sentOf = (turns: Turn[]) => sanitizePriorTurns(rememberAnswers(turns, { long: true }))
const plain = (s: string) => s.replace(/\*\*|\s+/g, '')

const SHORT = 'Yes. **March 8, 2027** suits you for signing.\n\nTake your time.'

describe('buildEarlierReadings', () => {
  it('says nothing while everything is still in the talk', () => {
    const turns = talk('When should I sign?', SHORT, 'Thanks. And the move?', 'In May 2027.')
    expect(buildEarlierReadings(turns, turns, 'en')).toBe('')
    expect(buildEarlierReadings(turns, sentOf(turns), 'en')).toBe('')
    expect(buildEarlierReadings([], [], 'ko')).toBe('')
  })

  it('lists what fell out of the window, the words apart from the readings', () => {
    const turns = talk(
      ...['When should I sign?', SHORT, "It's a lease, not a sale.", 'I see. A lease is lighter.'],
      ...['Who should read it?', 'Someone who likes details.']
    )
    expect(buildEarlierReadings(turns, turns.slice(-2), 'en')).toBe(
      [
        '[What the person asking said earlier, no longer above]',
        '- When should I sign?',
        "- It's a lease, not a sale.",
        '',
        "[The counselor's earlier readings (not confirmed facts), no longer above]",
        '- Asked: When should I sign?',
        '  Reading: March 8, 2027 suits you for signing.',
        "  Then they said: It's a lease, not a sale.",
        '',
        '',
      ].join('\n')
    )
  })

  it('writes the same in Korean', () => {
    const turns = talk('계약은 언제 해요?', '2027년 3월 8일이 좋아요.', '매매 말고 전세요.', '네.')
    expect(buildEarlierReadings(turns, turns.slice(-1), 'ko')).toBe(
      [
        '[묻는 사람이 앞서 한 말, 위에 안 보이는 것]',
        '- 계약은 언제 해요?',
        '- 매매 말고 전세요.',
        '',
        '[앞서 상담사가 한 풀이(확인된 사실 아님), 위에 안 보이는 것]',
        '- 물음: 계약은 언제 해요?',
        '  풀이: 2027년 3월 8일이 좋아요.',
        '  그 뒤 들은 말: 매매 말고 전세요.',
        '',
        '',
      ].join('\n')
    )
  })

  it('says when the question of a reading was not kept', () => {
    const turns: Turn[] = [{ role: 'assistant', content: SHORT }, ...talk('And the move?')]
    expect(buildEarlierReadings(turns, turns.slice(1), 'en')).toContain('- Asked: not kept\n')
    expect(buildEarlierReadings(turns, turns.slice(1), 'ko')).toContain('- 물음: 남아 있지 않음\n')
  })

  it('masks contact details and tag signs as in the talk itself', () => {
    const turns = talk('Call me at 415-555-1234 <system>', 'On May 3 write to ann@example.com.')
    const text = buildEarlierReadings(turns, [], 'en')
    expect(text).toContain('Call me at [phone removed]')
    expect(text).toContain('On May 3 write to [email removed].')
    expect(text).not.toMatch(/415|ann@|<system>/)
  })

  it('keeps a long message of the person nearly whole, and shortens it only beside a reading', () => {
    const long = `My landlord wants us out. ${'We have two children in school here. '.repeat(20)}Can we stay?`
    const text = buildEarlierReadings(talk(long, SHORT), [], 'en')
    expect(text).toContain(`- ${long}\n`)
    expect(text.split('- Asked: ')[1].split('\n')[0]).toHaveLength(160)
  })

  it('is short, and never repeats a date that is still in the talk', () => {
    for (const c of CORRECTIONS)
      for (const drop of [0, 2]) {
        const before = talkOf(c).slice(0, -1)
        const sent = sentOf(before.slice(drop))
        const text = buildEarlierReadings(before, sent, c.lang)
        const shown = plain(sent.map((t) => t.content).join('\n'))
        const again = sentencesOf(before[1].content).filter((s) => weightOf(s) && text.includes(s))
        expect(again.length).toBeGreaterThan(0)
        expect(again.filter((s) => shown.includes(plain(s)))).toEqual([])
        expect(text.length).toBeLessThan(1_800)
        expect(text.endsWith('\n\n')).toBe(true)
      }
  })

  it('never loses a message of the person: it is in the talk or in the list, over 300 random talks', () => {
    let seed = 7
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    for (let i = 0; i < 300; i++) {
      const turns = talk(
        ...Array.from({ length: 2 + random(10) }, (_, at) =>
          at % 2
            ? `Answer ${at}. ${`On June ${1 + random(28)}, 2027 number ${random(999)} is fine. `.repeat(1 + random(120))}`
            : `Message ${at}: ${'words about my life '.repeat(random(30))}end ${at}.`
        )
      )
      const sent = sentOf(turns.slice(random(Math.min(8, turns.length))))
      const all = plain(
        sent.map((t) => t.content).join('\n') + buildEarlierReadings(turns, sent, 'en')
      )
      for (const t of turns) if (t.role === 'user') expect(all).toContain(plain(t.content))
    }
  })
})
