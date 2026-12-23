// 타로 테이블 화면을 서버 없이 만들고 시험하기 위한 가짜 자료.
// 리딩 글은 승인된 시안의 문장이다. 스트림 조각은 진짜 응답과 같은 모양의 JSON 을 잘게 자른 것.

import type { TableApi } from '@/lib/tarot/table/api'
import { createReadingParser, parseTableReading } from '@/lib/tarot/table/stream'
import type { DrawnCard, TableReading } from '@/lib/tarot/table/types'
import { tarotDeck } from '@/lib/tarot/data'

export const QUESTION = 'Should I stay in this job or start looking?'

/** 완드 10 · 바보 · 은둔자(역방향) — 셋 다 잉크 그림이 있다. */
export const DRAWN: readonly DrawnCard[] = [
  ['Ten of Wands', false] as const,
  ['The Fool', false] as const,
  ['The Hermit', true] as const,
].map(([name, isReversed]) => {
  const card = tarotDeck.find((c) => c.name === name)
  if (!card) throw new Error(`no card named ${name}`)
  return { card, isReversed }
})

export const READING_JSON = {
  cards: [
    {
      position: 'If you stay',
      title: 'That’s a lot to carry.',
      looks: [{ spot: 'face', words: 'Look at his head.' }],
      interpretation:
        'Look at his head. It’s right down. He’s got the whole bundle and he’s getting it there, but all he can see is the next few feet.\n\nThat’s staying, if nothing about it changes. He’ll get there. He just won’t see much on the way.',
      notQuite:
        'All right, then I’ve got him wrong for you. Maybe the trouble is that you can’t put it down long enough to look at anything else. I’ll read the other cards with that in mind.',
    },
    {
      position: 'If you look',
      title: 'Head up, feet on the rock.',
      looks: [
        { spot: 'face', words: 'Now look where he’s looking.' },
        { spot: 'feet', words: 'His feet' },
      ],
      interpretation:
        'Now look where he’s looking. Straight up. The first man couldn’t lift his head, and this one can’t get his down.\n\nHis feet are still on solid rock, and the dog hasn’t moved. So looking around isn’t the jump. You can be curious and still have a job on Monday.',
    },
    {
      position: 'What tips it',
      title: 'One lantern, a few steps.',
      looks: [{ spot: 'light', words: 'See how far his lantern reaches.' }],
      interpretation:
        'See how far his lantern reaches. A few steps and no more. He’s upside down here, so the light has been pointed at you for a while.\n\nWhat tips this is pace. You don’t have to decide the whole mountain. You only have to see the next bit clearly.',
    },
  ],
  headline: 'They lean toward looking, slowly.',
  overall:
    'Ten of Wands can’t see past the load, and The Fool can’t see his feet. The Hermit is the one who can see where he’s going, and he only lights a few steps at a time.\n\nI’d look, and I’d do it before I was too tired to choose well.',
  ifYes: 'You knew that first card when you saw it. That’s worth trusting.',
  ifNot:
    'You said the first card wasn’t quite it, so lean on the other two. They don’t need you to be exhausted to be true.',
  advice: 'Write to one person whose work you’re curious about. This week, not someday.',
  ask: 'What would you miss if you left?',
  replies: ['The people', 'The money, honestly', 'Not much'],
  hook: 'A few steps is enough light',
} as const

export const READING_TEXT = JSON.stringify(READING_JSON)

/** 서버가 보내는 것처럼 자른 조각들. */
export const chunksOf = (text: string, size = 17): string[] =>
  text.match(new RegExp(`[\\s\\S]{1,${size}}`, 'g')) ?? []

export const READING = parseTableReading(READING_TEXT, 3) as TableReading

/** 새 필드가 없던 시절의 저장본 · 재생본. */
export const OLD_READING_TEXT = JSON.stringify({
  overall: 'Staying is heavy and looking is safe.',
  cards: [
    { position: 'Staying', interpretation: 'He carries all ten.' },
    { position: 'Looking', interpretation: 'He looks up.' },
    { position: 'Pace', interpretation: 'One lantern.' },
  ],
  advice: 'Write to one person.',
  hook: 'One lantern',
})

const pause = (ms: number) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve())

/** 화면을 만들 때 쓰는 가짜 서버. 바꾸고 싶은 답만 넘긴다: fakeApi({ read: async () => ({ kind: 'care' }) }) */
export function fakeApi(over: Partial<TableApi> = {}, stepMs = 0): TableApi {
  return {
    deal: async ({ count }) => ({
      ok: true,
      cards: Array.from(
        { length: count },
        (_, i) => DRAWN[i] ?? { card: tarotDeck[i + 30], isReversed: false }
      ),
      drawKey: 'draw-key',
    }),
    read: async ({ count }, on) => {
      const parser = createReadingParser(count)
      on.readingId('tr_fake')
      for (const chunk of chunksOf(READING_TEXT)) {
        for (const event of parser.push(chunk)) on.event(event)
        await pause(stepMs)
      }
      return { kind: 'done' }
    },
    recover: async () => null,
    reply: async () => ({
      kind: 'done',
      answer: 'Then start with the people. The Hermit walks alone, but he isn’t hiding.',
    }),
    save: async () => 'tr_fake',
    ...over,
  }
}
