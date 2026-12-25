// One switch (TAROT_TABLE), one deck: with it on, every card on the site is a card of the tarot table. With
// it off nothing changes.

import { execSync } from 'node:child_process'
import { render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TarotView } from '@/app/r/[token]/TarotView'
import { Question } from '@/components/counselor/chat/Thread'
import { CardBack } from '@/components/tarot/cards/CardBack'
import { CardFace } from '@/components/tarot/cards/CardFace'
import { CardLookProvider } from '@/components/tarot/cards/CardLook'
import { TarotShareCard } from '@/components/tarot/TarotShareCard'
import { INK_BACK, INK_FOLDER, type CardLook } from '@/lib/tarot/cardPicture'
import { buildClarifierUserMessage } from '@/lib/tarot/clarifierMessage'
import { cardLookNow } from '@/lib/tarot/table/flag'

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}))

const DEATH = '/images/tarot/13-death.webp'
const POSTER = '/images/tarot/posters/13-death.webp'
const SMALL_INK = `${INK_FOLDER}/small/13-death.webp`

const drawn = (page: ReactElement, look?: CardLook) => {
  const { container } = render(
    look ? <CardLookProvider look={look}>{page}</CardLookProvider> : page
  )
  return [...container.querySelectorAll('img')].map((img) => decodeURIComponent(img.src))
}

afterEach(() => vi.unstubAllEnvs())

describe('the switch', () => {
  it('is on without a word, and the server says which deck that is', () => {
    vi.stubEnv('TAROT_TABLE', '')
    expect(cardLookNow()).toBe('ink')
    vi.stubEnv('TAROT_TABLE', 'off')
    expect(cardLookNow()).toBe('painted')
  })
})

describe.each([undefined, 'painted', 'ink'] satisfies (CardLook | undefined)[])(
  'told %s by the root layout',
  (look) => {
    const ink = look === 'ink'

    it('a card face', () => {
      expect(drawn(<CardFace cardId={13} alt="" />, look)[0]).toMatch(ink ? SMALL_INK : POSTER)
    })

    it('a card back', () => {
      const [back] = drawn(<CardBack src="/images/tarot/backs/x.webp" width={96} />, look)
      expect(back).toContain(ink ? INK_BACK : '/images/tarot/backs/x.webp')
    })

    it('the picture for a post', () => {
      const cards = [{ image: DEATH, name: 'Death', isReversed: false }]
      const data = { question: '', spreadTitle: 'One card', cards, keyMessage: 'Go', isKo: false }
      expect(drawn(<TarotShareCard data={data} />, look)[0]).toContain(
        ink ? `${INK_FOLDER}/13-death.webp` : DEATH
      )
    })

    it('a card drawn in a chat', () => {
      const text = buildClarifierUserMessage(
        { name: 'Death', nameKo: '죽음', image: DEATH, isReversed: true },
        'en'
      )
      expect(drawn(<Question text={text} label="You" />, look)[0]).toContain(
        ink ? SMALL_INK : DEATH
      )
      expect(screen.getByRole('img', { name: /Death/ })).toBeInTheDocument()
    })
  }
)

it.each(['off', 'on'])('a shared reading with the switch %s', (position) => {
  vi.stubEnv('TAROT_TABLE', position)
  const reading = {
    question: '',
    spreadTitle: 'One card',
    cards: [{ name: 'Death', image: DEATH, isReversed: false }],
    keyMessage: 'Let it end.',
    isKo: false,
  }
  const page = <TarotView reading={reading as never} locale="en" />
  expect(drawn(page).some((src) => src.endsWith(position === 'on' ? SMALL_INK : POSTER))).toBe(true)
})

it('no page or window finds a picture on its own', () => {
  const found = execSync(
    "grep -rlE 'getCardPosterPath|getCardImagePath|images/tarot' src/app src/components --include=*.ts --include=*.tsx || true",
    { encoding: 'utf8' }
  )
  expect(found.trim().split('\n').sort()).toEqual([
    // Checks the address of a picture in a link somebody makes.
    'src/app/api/tarot/share/route.ts',
  ])
})
