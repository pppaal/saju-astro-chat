/**
 * The three couple routes with the real engine, the real checks and a store in memory.
 * What must never happen: a birthday in an answer, a link for somebody under 18, a text of a browser
 * in the store, a link that lives on after it was deleted.
 *
 * @vitest-environment node
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')
const store = vi.hoisted(() => new Map<string, string>())
vi.mock('@/lib/cache/redis-cache', async (original) => {
  const read = (key: string) => {
    const kept = store.get(key)
    return kept === undefined ? null : JSON.parse(kept)
  }
  return {
    ...(await original<typeof import('@/lib/cache/redis-cache')>()),
    cacheGet: async (key: string) => read(key),
    cacheGetManyResult: async (keys: string[]) => ({ hit: true, data: keys.map(read) }),
    cacheSet: async (key: string, value: unknown) => !!store.set(key, JSON.stringify(value)),
    cacheDel: async (key: string) => (store.delete(key), true),
    cacheIncr: async () => 1,
  }
})
const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }))
vi.mock('@/lib/logger', () => ({ logger: log }))

import { POST as reportRoute } from '@/app/api/compatibility/couple/route'
import { POST as datesRoute } from '@/app/api/compatibility/couple/dates/route'
import {
  DELETE as undoRoute,
  GET as inviteRoute,
  POST as shareRoute,
} from '@/app/api/compatibility/couple/share/route'
import { COUPLE_NOTICES } from '@/lib/compatibility/coupleReport/notices'
import type {
  CoupleDatesResponse,
  CoupleReportRequest,
  CoupleReportResponse,
  CoupleShareResponse,
  CoupleSharePayload,
} from '@/lib/compatibility/coupleReport/types'
import { getShareLink } from '@/lib/tarot/shareLink'
import { describeRealEphemeris } from '../../../../helpers/realEphemeris'
import { ETHAN, MAYA, NOW } from '../../../../lib/compatibility/coupleReport/people'

type Route = (req: NextRequest) => Promise<Response>

const BASE = 'https://destinypal.com/api/compatibility/couple'
const ZONE = 'America/New_York'
const asks = (more: Partial<CoupleReportRequest> = {}): CoupleReportRequest => ({
  kind: 'dating',
  first: MAYA,
  second: ETHAN,
  timeZone: ZONE,
  ...more,
})
/** Fifteen on the day of the test. */
const LEO = { name: 'Leo', birthDate: '2011-03-08' }
const NINA = { name: 'Nina', birthDate: '2010-08-19' }

let visitor = 0
async function call<Data>(route: Route, path: string, method: string, body?: unknown) {
  const res = await route(
    new NextRequest(`${BASE}${path}`, {
      method,
      headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${visitor}` },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    })
  )
  const json = (await res.json()) as { data?: Data }
  return { status: res.status, data: json.data as Data, text: JSON.stringify(json) }
}
const report = (body: unknown) => call<CoupleReportResponse>(reportRoute, '', 'POST', body)
const dates = (body: unknown) => call<CoupleDatesResponse>(datesRoute, '/dates', 'POST', body)
const share = (body: unknown) => call<CoupleShareResponse>(shareRoute, '/share', 'POST', body)
const undo = (body: unknown) => call<unknown>(undoRoute, '/share', 'DELETE', body)
const invite = (token: string) =>
  call<{ invite: unknown }>(inviteRoute, `/share?token=${encodeURIComponent(token)}`, 'GET')

const kept = (token: string) => JSON.parse(store.get(`tarot:share:${token}`) ?? 'null')

/** Any trace of a birth: the date in a few spellings, the time, the city. */
const BIRTH = /1993-04-17|1991-10-02|April 17|October 2,|07:40|21:15|7:40|9:15|Chicago|Denver/

beforeEach(() => {
  store.clear()
  visitor += 1
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  vi.stubEnv('NEXTAUTH_SECRET', 'a secret that is only good for this test')
  vi.stubEnv('PUBLIC_API_TOKEN', '')
  vi.stubEnv('NEXT_PUBLIC_API_TOKEN', '')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describeRealEphemeris('POST /api/compatibility/couple', () => {
  it('writes the report and no birth is in the answer or in a log', async () => {
    const { status, data, text } = await report(asks())
    expect(status).toBe(200)
    expect(data.report?.lead.text.en).toBe('Ethan has a type, and it’s Maya.')
    expect(data.report?.dates).toBeNull()
    expect(text).not.toMatch(BIRTH)
    expect(store.size).toBe(0)
    expect(JSON.stringify(Object.values(log).flatMap((fn) => fn.mock.calls))).not.toMatch(BIRTH)
  })

  it.each([
    ['no JSON object', 'x'],
    ['a day that does not exist', asks({ first: { birthDate: '1993-02-30' } })],
    ['a day before 1900', asks({ first: { birthDate: '1899-12-31' } })],
    ['a day that has not come yet', asks({ second: { birthDate: '2026-12-30' } })],
    ['a time that does not exist', asks({ first: { ...MAYA, birthTime: '25:10' } })],
    ['no time zone', { ...asks(), timeZone: 'Mars/Base' }],
    ['a kind we do not know', { ...asks(), kind: 'enemies' }],
  ])('refuses %s', async (_what, body) => {
    expect((await report(body)).status).toBe(422)
  })

  it('takes letters of every script as a name and drops the rest', async () => {
    const first = { ...MAYA, name: '  Zoë\n<b>Ōno</b>  \u{1F496} ' }
    const { data } = await report(asks({ first }))
    const labels = data.report?.people.map(({ label }) => label.en)
    expect(labels).toContain('Zoë b Ōno b')
  })

  it.each([
    ['maya', 'Maya'],
    ['mary-ann lee', 'Mary-Ann Lee'],
    ['o’neil', 'O’Neil'],
    ["d'angelo", "D'Angelo"],
    ['JJ', 'JJ'],
    ['지우', '지우'],
    ['j.', 'J.'],
    ['...', null],
    ['{&}', null],
  ])('reads the typed name %s as %s', async (typed, name) => {
    const { data } = await report(asks({ first: { ...MAYA, name: typed } }))
    expect(data.report?.people.map((person) => person.name)).toContain(name)
    expect(JSON.stringify(data.report)).not.toContain('..')
  })

  it.each(['dating', 'married', 'crush'] as const)(
    'gives an adult no "%s" report about somebody under 18',
    async (kind) => {
      const { status, data } = await report(asks({ kind, second: LEO }))
      expect(status).toBe(200)
      expect(data).toEqual({
        refused: { why: 'under18', text: COUPLE_NOTICES.refusedUnder18 },
      })
      expect((await dates(asks({ kind, second: LEO }))).status).toBe(403)
    }
  )

  it('gives two under 18 the friends version, whatever they tapped', async () => {
    const { data } = await report(asks({ kind: 'dating', first: NINA, second: LEO }))
    expect(data.report).toMatchObject({ form: 'friends', under18: true })
    expect(data.report?.basis.ageNote).toEqual(COUPLE_NOTICES.under18)
  })
})

describeRealEphemeris('a link to the report', () => {
  it('keeps the text and first names, written by us, and opens for everybody', async () => {
    const made = await share({ what: 'result', ...asks(), report: { lead: 'my own text' } })
    expect(made.status).toBe(200)
    const { token, url, undo: secret } = made.data
    expect(url).toMatch(new RegExp(`/r/${token}$`))

    const link = kept(token) as CoupleSharePayload
    expect(link).toMatchObject({ v: 1, kind: 'couple', from: 1 })
    expect(link.report).toMatchObject({ you: null, under18: false, dates: null })
    expect(link.report.lead.text.en).toBe('Ethan has a type, and it’s Maya.')
    const text = JSON.stringify(link)
    expect(text).not.toMatch(BIRTH)
    expect(text).not.toContain('my own text')
    expect(text).not.toContain(secret)
    expect(text).not.toMatch(/"(dayNote|ageNote|together)"/)
    expect(await getShareLink(token)).toMatchObject({ kind: 'couple' })
  })

  it('is taken back at once, but not with a wrong secret', async () => {
    const { token, undo: secret } = (await share({ what: 'result', ...asks() })).data
    store.set(`share:views:${token}`, '3')
    expect((await undo({ token, undo: 'x'.repeat(24) })).status).toBe(404)
    expect(await getShareLink(token)).not.toBeNull()
    expect((await undo({ token, undo: secret })).data).toEqual({ deleted: true })
    expect(await getShareLink(token)).toBeNull()
    expect(store.size).toBe(0)
    // Pressing the button twice is no mistake.
    expect((await undo({ token, undo: secret })).status).toBe(200)
  })

  it('gets its dates later behind the same address, only from the one who made it', async () => {
    const { data } = await dates(asks())
    const made = (await share({ what: 'result', ...asks() })).data
    const { report: undated, undoHash } = kept(made.token)
    expect(undated.dates).toBeNull()
    const again = { token: made.token, undo: made.undo }
    const renew = (one: object) =>
      share({ what: 'result', ...asks(), sealedDates: data.sealed, again: one })

    expect((await renew({ ...again, undo: 'x'.repeat(24) })).status).toBe(404)
    expect(kept(made.token).report.dates).toBeNull()

    expect((await renew(again)).data).toEqual(made)
    expect(kept(made.token)).toMatchObject({ undoHash, report: { ...undated, dates: {} } })
    expect(store.size).toBe(1)

    // Deleted is deleted: nothing brings it back.
    await undo(again)
    expect((await renew(again)).status).toBe(404)
    expect(store.size).toBe(0)
    // And an invite is no report.
    const invited = await share({ what: 'invite', kind: 'friends', person: MAYA, agreed: true })
    const { token, undo: secret } = invited.data
    expect((await renew({ token, undo: secret })).status).toBe(404)
    expect(kept(token).kind).not.toBe('couple')
  }, 120_000)

  it('leaves links of other kinds alone', async () => {
    const old = { v: 1, kind: 'calendar', isKo: false, periodLabel: 'May', headline: 'x' }
    store.set('tarot:share:calendar1', JSON.stringify(old))
    expect((await undo({ token: 'calendar1', undo: 'x'.repeat(24) })).status).toBe(404)
    expect(store.size).toBe(1)
  })

  it('never says who a crush is', async () => {
    const { data } = await share({
      what: 'result',
      ...asks({ kind: 'crush', first: ETHAN, second: MAYA }),
    })
    const text = JSON.stringify(kept(data.token))
    expect(text).toContain('Ethan')
    expect(text).not.toContain('Maya')
    expect(text).toContain('the Mountain')
  })

  it.each([
    ['friends', MAYA, LEO],
    ['dating', NINA, LEO],
    ['dating', MAYA, LEO],
  ] as const)('is refused when somebody is under 18 (%s)', async (kind, first, second) => {
    expect((await share({ what: 'result', ...asks({ kind, first, second }) })).status).toBe(403)
    expect(store.size).toBe(0)
  })
})

describeRealEphemeris('"I add mine, they add theirs"', () => {
  const invites = (person: object, more = {}) =>
    share({ what: 'invite', kind: 'friends', person, agreed: true, ...more })

  it('needs the yes, an adult, and no crush', async () => {
    expect((await invites(MAYA, { agreed: false })).status).toBe(422)
    expect((await invites(MAYA, { kind: 'crush' })).status).toBe(422)
    expect((await invites(LEO)).status).toBe(403)
    expect(store.size).toBe(0)
  })

  it('shows a friend the name and nothing of the birthday, not even in the report', async () => {
    const made = (await invites({ ...MAYA, birthTime: null }, { kind: 'dating' })).data
    expect(made.url).toMatch(new RegExp(`/compatibility/free\\?invite=${made.token}$`))
    expect(kept(made.token).person.birthDate).toBe(MAYA.birthDate)

    const seen = await invite(made.token)
    expect(seen.data).toEqual({ invite: { name: 'Maya', kind: 'dating' } })
    expect(seen.text).not.toMatch(BIRTH)
    // The page behind /r/ never opens an invite.
    expect(await getShareLink(made.token)).toBeNull()

    const asked = asks({ first: ETHAN, second: { invite: made.token } })
    const typed = await report(asks({ first: ETHAN, second: { ...MAYA, birthTime: null } }))
    const answer = await report(asked)
    expect(typed.data.report?.basis.dayNote).toBeDefined()
    expect(answer.data.report?.basis).not.toHaveProperty('dayNote')
    expect(answer.data.report?.lead).toEqual(typed.data.report?.lead)
    expect(answer.text).not.toMatch(BIRTH)

    // Sent back by the friend: the link stands for the friend.
    const back = await share({ what: 'result', ...asked })
    expect(kept(back.data.token)).toMatchObject({ kind: 'couple', from: 0 })

    await undo({ token: made.token, undo: made.undo })
    expect((await invite(made.token)).data).toEqual({ invite: null })
    expect((await report(asked)).status).toBe(404)
  })

  it.each([
    ['dating', 'married', 'dating'],
    ['dating', 'crush', 'dating'],
    ['dating', 'friends', 'friends'],
    ['friends', 'dating', 'friends'],
  ] as const)('sent as %s and asked for as %s is read as %s', async (sent, asked, read) => {
    const { token } = (await invites(MAYA, { kind: sent })).data
    const { data } = await report(asks({ kind: asked, first: ETHAN, second: { invite: token } }))
    expect(data.report).toMatchObject({ kind: read })
  })

  it('opens an invite of the old report, without handing out the birthday', async () => {
    const inviter = {
      name: 'Maya',
      birthDate: MAYA.birthDate,
      birthTime: '07:40',
      gender: 'female',
      city: 'Chicago',
      lat: 41.88,
      lon: -87.63,
      tz: 'America/Chicago',
    }
    const old = { v: 1, kind: 'compatibility', isKo: false, nameA: 'Maya', nameB: 'Ethan', inviter }
    store.set('tarot:share:old_link_1', JSON.stringify(old))
    const seen = await invite('old_link_1')
    expect(seen.data).toEqual({ invite: { name: 'Maya', kind: null } })
    expect(seen.text).not.toMatch(BIRTH)
    const { data } = await report(asks({ first: ETHAN, second: { invite: 'old_link_1' } }))
    expect(data.report?.lead.text.en).toBe('Ethan has a type, and it’s Maya.')
    // It does not say what the two are, so the friend does. Only a crush it never was.
    const crush = asks({ kind: 'crush', first: ETHAN, second: { invite: 'old_link_1' } })
    expect((await report(crush)).data.report).toMatchObject({ kind: 'friends' })

    // "A" stood for a missing name, and a birthday of somebody under 18 is not used any more.
    const nameless = { ...old, inviter: { birthDate: MAYA.birthDate, name: 'A' } }
    store.set('tarot:share:old_link_2', JSON.stringify(nameless))
    expect((await invite('old_link_2')).data).toEqual({ invite: { name: null, kind: null } })
    const young = { ...old, inviter: { ...inviter, birthDate: LEO.birthDate } }
    store.set('tarot:share:old_link_3', JSON.stringify(young))
    expect((await invite('old_link_3')).data).toEqual({ invite: null })
  })

  it.each(['', 'nope', '../../etc', 'a'.repeat(500)])(
    'answers "no invite" to %j',
    async (token) => {
      expect((await invite(token)).data).toEqual({ invite: null })
    }
  )
})

describeRealEphemeris('the dates', () => {
  it('come sealed, go into the link, and only for the same two people', async () => {
    const { status, data, text } = await dates(asks())
    expect(status).toBe(200)
    expect(data.dates.good?.items.length ?? data.dates.none).toBeTruthy()
    expect(text).not.toMatch(BIRTH)

    const made = await share({ what: 'result', ...asks(), sealedDates: data.sealed })
    const { together: _onlyForTheVisitor, ...rest } = data.dates
    expect(kept(made.data.token).report.dates).toEqual(rest)

    const others = asks({ first: { ...MAYA, birthDate: '1993-04-18' } })
    const wrong = await share({ what: 'result', ...others, sealedDates: data.sealed })
    expect(kept(wrong.data.token).report.dates).toBeNull()

    const [body, signature] = (data.sealed ?? '').split('.')
    const changed = Buffer.from(
      Buffer.from(body, 'base64url').toString().replace('2027', '2028')
    ).toString('base64url')
    for (const sealed of [`${changed}.${signature}`, `${body}.`, 'nonsense', '']) {
      const link = await share({ what: 'result', ...asks(), sealedDates: sealed })
      expect(kept(link.data.token).report.dates).toBeNull()
    }
  }, 120_000)

  it('keep the name of a crush out of the sealed copy', async () => {
    const { data } = await dates(asks({ kind: 'crush', first: ETHAN, second: MAYA }))
    const sealed = Buffer.from((data.sealed ?? '').split('.')[0], 'base64url').toString()
    expect(sealed).not.toContain('Maya')
    expect(JSON.parse(sealed).good).toEqual(
      expect.objectContaining({ items: expect.any(Array), why: expect.any(Object) })
    )
  }, 120_000)

  it('are not sealed for anybody under 18', async () => {
    const { data } = await dates(asks({ kind: 'friends', second: LEO }))
    expect(data.sealed).toBeNull()
    expect(data.dates.from).toBe('2026-12-24')
  }, 120_000)
})
