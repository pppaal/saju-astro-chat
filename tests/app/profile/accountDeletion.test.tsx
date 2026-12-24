/**
 * What a member reads before deleting the account, what the page says when it does not work, and what
 * this browser still knows afterwards.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { readdirSync, readFileSync } from 'node:fs'

const signOut = vi.fn(async (_opts?: unknown) => undefined)
vi.mock('next-auth/react', () => ({
  signOut: (opts?: unknown) => signOut(opts),
  useSession: () => ({ data: { user: { id: 'cmade0up0anna0000000000aa' } } }),
}))
vi.mock('next/image', () => ({
  default: ({ unoptimized, src }: { unoptimized?: boolean; src: string }) => (
    <span data-testid="photo" data-direct={String(Boolean(unoptimized))} data-src={src} />
  ),
}))
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}))

import { AccountDangerZone } from '@/app/profile/components/AccountDangerZone'
import { ProfileHero } from '@/app/profile/components/ProfileHero'
import { ACCOUNT_DELETION_TEXT } from '@/lib/user/accountDeletionText'

const ANNA = 'anna@example.com'

const answer = (status: number, body: unknown) =>
  vi.fn(async () => ({ ok: status < 400, status, json: async () => body }))

function open(locale: 'en' | 'ko' = 'en') {
  render(<AccountDangerZone locale={locale} email={ANNA} />)
  fireEvent.click(
    screen.getByRole('button', { name: locale === 'ko' ? '계정 삭제' : 'Delete account' })
  )
  return screen.getByRole('dialog')
}

function press() {
  const dialog = open()
  fireEvent.change(screen.getByRole('textbox'), { target: { value: ANNA } })
  fireEvent.click(screen.getByRole('button', { name: 'Delete forever' }))
  return dialog
}

const unsubscribe = vi.fn(async () => true)

beforeEach(() => {
  signOut.mockReset().mockResolvedValue(undefined)
  unsubscribe.mockClear()
  localStorage.clear()
  sessionStorage.clear()
  Object.defineProperty(window, 'caches', {
    configurable: true,
    value: { keys: vi.fn(async () => ['old-pages']), delete: vi.fn(async () => true) },
  })
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      getRegistration: async () => ({
        pushManager: { getSubscription: async () => ({ unsubscribe }) },
      }),
    },
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('before pressing the button', () => {
  it('the window says what goes and, in one sentence, what stays', () => {
    const text = open().textContent ?? ''
    for (const word of ['photo', 'people you saved', 'chats', 'readings', 'reports', 'credits']) {
      expect(text).toContain(word)
    }
    expect(text).toContain(ACCOUNT_DELETION_TEXT.en.kept)
    expect(ACCOUNT_DELETION_TEXT.en.kept).toMatch(
      /purchase records.*without your name or email.*Stripe/
    )
    expect(ACCOUNT_DELETION_TEXT.en.kept.match(/\.(\s|$)/g)).toHaveLength(1)
    expect(text).toContain('90 days')
    expect(text).toContain(ACCOUNT_DELETION_TEXT.en.copies)
    expect(text).not.toMatch(/all (of )?your data/i)
  })

  it('the same in Korean', () => {
    const text = open('ko').textContent ?? ''
    for (const word of ['사진', '저장한 사람', '채팅', '리딩', '리포트', '크레딧', '90일']) {
      expect(text).toContain(word)
    }
    expect(text).toContain(ACCOUNT_DELETION_TEXT.ko.kept)
    expect(text).toContain(ACCOUNT_DELETION_TEXT.ko.copies)
    expect(text).not.toContain('모든 데이터')
  })

  it('the window lies on top of the page, not under the header and the footer', () => {
    const window = open()
    expect(window.parentElement).toBe(document.body)
    // The layer of windows in styles/z-index.css; the header lies on --z-sticky-header.
    expect(window.className).toContain('z-[var(--z-modal)]')
  })

  it('the box on the page does not promise more than that', () => {
    render(<AccountDangerZone locale="en" email={ANNA} />)
    expect(document.body.textContent).not.toMatch(/all (of )?your data/i)
    expect(document.body.textContent).toContain('Stripe')
  })
})

describe('after the account is gone', () => {
  it('this browser forgets the member, but keeps the language and the cookie choice', async () => {
    vi.stubGlobal('fetch', answer(200, { success: true, data: { deleted: true } }))
    localStorage.setItem('destinypal:birthInfo:v1', '{"birthDate":"1990-01-01"}')
    localStorage.setItem('destinypal_user_profile', '{"name":"Made Up"}')
    localStorage.setItem('some:later:key', 'a birthday')
    localStorage.setItem('destinypal-consent', 'denied')
    localStorage.setItem('locale', 'en')
    sessionStorage.setItem('tarotContext', 'a question')
    for (const cookie of ['dp_ref=FRIEND1', 'dp_tz=America%2FChicago', 'dp_basis=birth']) {
      document.cookie = `${cookie}; path=/`
    }
    document.cookie = 'locale=en; path=/'
    press()
    await waitFor(() => expect(signOut).toHaveBeenCalledWith({ callbackUrl: '/' }))
    expect(Object.keys(localStorage).sort()).toEqual(['destinypal-consent', 'locale'])
    expect(sessionStorage.length).toBe(0)
    expect(document.cookie).toBe('locale=en')
    expect(unsubscribe).toHaveBeenCalledTimes(1)
    expect(window.caches.delete).toHaveBeenCalledWith('old-pages')
  })

  it('a sign-out that fails does not turn into "not deleted"', async () => {
    vi.stubGlobal('fetch', answer(200, { success: true, data: { deleted: true } }))
    signOut.mockRejectedValue(new Error('offline'))
    press()
    await waitFor(() => expect(signOut).toHaveBeenCalled())
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByRole('alert')).toBeNull()
  })
})

describe('when it does not work', () => {
  it('says that the account is still there, and forgets nothing', async () => {
    vi.stubGlobal('fetch', answer(503, { error: { code: 'SERVICE_UNAVAILABLE' } }))
    localStorage.setItem('destinypal:birthInfo:v1', 'x')
    press()
    expect((await screen.findByRole('alert')).textContent).toBe(
      'We could not finish, so your account is still here, but some of your things may already be gone. Please try again in a few minutes.'
    )
    expect(signOut).not.toHaveBeenCalled()
    expect(localStorage.getItem('destinypal:birthInfo:v1')).toBe('x')
  })

  it('without an answer it does not claim to know', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline')
      })
    )
    press()
    expect((await screen.findByRole('alert')).textContent).toBe(
      'We could not finish deleting your account. Please try again in a few minutes.'
    )
  })
})

describe('the photo on the profile page', () => {
  const hero = (image: string) =>
    render(<ProfileHero profile={{ image } as never} locale="en" onProfileChange={() => {}} />)

  it('comes straight from our store, so no resized copy outlives it', () => {
    hero('https://made-up.public.blob.vercel-storage.com/profile-photos/x/1.jpg')
    expect(screen.getByTestId('photo').dataset.direct).toBe('true')
  })
  it('a Google picture is resized as before', () => {
    hero('https://lh3.googleusercontent.com/a/made-up')
    expect(screen.getByTestId('photo').dataset.direct).toBe('false')
  })
})

describe('the other places that speak about it', () => {
  const page = (file: string) => readFileSync(file, 'utf8')

  it('the deletion line of the privacy page names what stays, in both languages', () => {
    const source = page('src/app/policy/privacy/page.tsx')
    const en = /- Birth info, chat\/reading records[^\\]*/.exec(source)?.[0] ?? ''
    const ko = /- 출생 정보, 채팅·리딩 기록[^\\]*/.exec(source)?.[0] ?? ''
    expect(en).toMatch(/purchase records .*without your name or email/)
    expect(en).toMatch(/Stripe/)
    expect(en).toMatch(/90 days/)
    expect(ko).toMatch(/구매 기록.*이름과 이메일/)
    expect(ko).toMatch(/Stripe/)
    expect(ko).toMatch(/90일/)
    // Rows that keep the old number: bought packs, admin entries, the reward of a friend.
    expect(en).toMatch(/old account number.*purchase records.*admin.*friend/)
    expect(ko).toMatch(/이전 회원 번호.*구매 기록.*관리.*친구/)
  })

  it('stored calculations of a birthday are named with a time that is long enough', () => {
    const days = (file: string, name: string) =>
      Number(new RegExp(`${name}: (?:60 \\* 60 \\* 24 \\* )?(\\d+)`).exec(page(file))?.[1])
    const longest = Math.max(
      days('src/lib/db/dataRetention.ts', 'natalCacheDays'),
      days('src/lib/db/dataRetention.ts', 'calendarCacheDays'),
      days('src/lib/cache/redis-cache.ts', 'NATAL_CHART')
    )
    expect(longest).toBeGreaterThanOrEqual(30)
    const source = page('src/app/policy/privacy/page.tsx')
    const said = [
      /calculations for a birthday, with no name, email or account number.*?about (\d+) days/,
      /생일로 미리 계산해 둔 값은 이름, 이메일, 회원 번호 없이.*?약 (\d+)일/,
    ]
    for (const [text, sentence] of [
      [source, said[0]],
      [source, said[1]],
      [ACCOUNT_DELETION_TEXT.en.copies, said[0]],
      [ACCOUNT_DELETION_TEXT.ko.copies, said[1]],
    ] as const) {
      expect(Number(sentence.exec(text)?.[1])).toBeGreaterThanOrEqual(longest)
    }
  })

  it('the FAQ answer says the same as the window, in both languages', () => {
    const source = readdirSync('src/app/faq')
      .filter((file) => /\.tsx?$/.test(file))
      .map((file) => page(`src/app/faq/${file}`))
      .join('\n')
    const at = source.indexOf("'How do I delete my account?'")
    expect(at).toBeGreaterThan(0)
    expect(source.slice(at)).not.toMatch(/all your data|모든 데이터/)
    for (const locale of ['en', 'ko']) {
      for (const part of ['gone', 'kept', 'links', 'copies']) {
        expect(source).toContain(`ACCOUNT_DELETION_TEXT.${locale}.${part}`)
      }
    }
  })
})
