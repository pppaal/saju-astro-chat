// What Meta writes back can repeat the token we just sent. It must not reach a log, an alarm or an answer of ours.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const TOKEN = 'THAAmadeupMADEUP0123456789|abcdefghijklmnopqrstuvwxyz'
const logged = vi.hoisted(() => [] as unknown[][])
const note = vi.hoisted(
  () =>
    (...args: unknown[]) =>
      void logged.push(args)
)

vi.mock('@/lib/logger', () => ({
  logger: { info: note, warn: note, error: note, debug: note },
}))
vi.mock('@/lib/social/threadsToken', () => ({ getThreadsAccessToken: async () => TOKEN }))
vi.mock('@/lib/social/igToken', () => ({ getIgAccessToken: async () => TOKEN }))

import { fetchIgInsights, fetchThreadsInsights } from '@/lib/social/insights'
import { withoutToken } from '@/lib/social/metaText'
import { instagramAdapter } from '@/lib/social/publish/instagram'
import { threadsAdapter } from '@/lib/social/publish/threads'
import { listIgComments, postIgReply } from '@/lib/social/replies/igComments'
import { listThreadsComments } from '@/lib/social/replies/threadsReplies'

describe('withoutToken', () => {
  it('takes it out as it is, as part of an address, and when it was cut', () => {
    for (const t of [TOKEN, encodeURIComponent(TOKEN), TOKEN.slice(0, 40)]) {
      const said = withoutToken(`Malformed access token ${t}`, TOKEN)
      expect(said).toBe('Malformed access token [token]')
    }
  })
  it('leaves every other word alone', () => {
    const said =
      '(#10) Application does not have permission for this action, fbtrace_id AbCdEfGhIjKlMnOp'
    expect(withoutToken(said, TOKEN)).toBe(said)
    expect(withoutToken('token', 'tok')).toBe('token')
    expect(withoutToken('words', null)).toBe('words')
  })
})

describe('a token that Meta repeats', () => {
  const answer = (status: number) =>
    new Response(
      JSON.stringify({ error: { message: `Malformed access token ${TOKEN}`, code: 190 } }),
      {
        status,
      }
    )
  beforeEach(() => {
    logged.length = 0
    vi.stubEnv('THREADS_USER_ID', '7')
    vi.stubEnv('THREADS_ACCESS_TOKEN', TOKEN)
    vi.stubEnv('IG_USER_ID', '8')
    vi.stubEnv('IG_ACCESS_TOKEN', TOKEN)
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
  })

  it.each([400, 500])('is in no log and in no answer (%i)', async (status) => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => answer(status))
    )
    const input = {
      caption: 'One plain sentence.',
      hashtags: ['tarot'],
      imageUrl: 'https://example.com/a.jpg',
      altTexts: ['A drawing.'],
    }
    const said = [
      await threadsAdapter.publish(input),
      await instagramAdapter.publish(input),
      await fetchThreadsInsights('1'),
      await fetchIgInsights('1'),
      await postIgReply({ commentId: '1', token: TOKEN, text: 'Hello' }),
      await listIgComments('1', TOKEN),
      await listThreadsComments('1', TOKEN),
    ]
    const text = JSON.stringify([said, logged])
    expect(text).toContain('[token]')
    expect(text).not.toContain(TOKEN.slice(0, 20))
  })

  it('also when the line breaks with the address in its text', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error(
          `fetch failed: https://graph.threads.net/v1.0/7?access_token=${encodeURIComponent(TOKEN)}`
        )
      })
    )
    const said = [await fetchThreadsInsights('1'), await fetchIgInsights('1')]
    expect(JSON.stringify(said)).not.toContain(TOKEN.slice(0, 20))
  })
})
