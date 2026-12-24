import { describe, expect, it } from 'vitest'
import {
  changeDraft,
  EMPTY_DRAFT,
  NOBODY,
  readDraft,
  readMe,
  underTyped,
  type CoupleDraft,
} from '@/components/compatibility/couple/draft'

const TODAY = { y: 2026, m: 12, d: 23 }
const CONTEXT = { locale: 'en', today: TODAY, timeZone: 'America/Chicago' } as const
const CHICAGO = {
  label: 'Chicago, US',
  latitude: 41.88,
  longitude: -87.63,
  timeZone: 'America/Chicago',
}

const FILLED: CoupleDraft = {
  me: { ...NOBODY, name: ' Maya ', birthday: '03 / 14 / 1993' },
  them: { ...NOBODY, birthday: '11 / 02 / 1991', time: '07:15', city: 'Chicago', place: CHICAGO },
  kind: 'dating',
}

describe('the form becomes a request', () => {
  it('sends only what was typed, and says "unknown" for the rest', () => {
    expect(readDraft(FILLED, CONTEXT)).toEqual({
      request: {
        kind: 'dating',
        first: { name: 'Maya', birthDate: '1993-03-14', birthTime: null, place: null },
        second: { name: null, birthDate: '1991-11-02', birthTime: '07:15', place: CHICAGO },
        timeZone: 'America/Chicago',
      },
    })
  })

  it('names everything that is missing at once, in plain words', () => {
    expect(readDraft(EMPTY_DRAFT, CONTEXT)).toEqual({
      errors: {
        me: 'Type your birthday first: month, day, year.',
        them: 'Type their birthday: month, day, year.',
        kind: 'Tap one, so we know how to write it.',
      },
    })
  })

  it('does not pretend to know a city that was typed but not picked', () => {
    const draft = { ...FILLED, me: { ...FILLED.me, city: 'Chicag' } }
    expect(readDraft(draft, CONTEXT)).toEqual({
      errors: { myCity: 'Pick the city from the list, or leave the field empty.' },
    })
  })

  it('needs only the own birthday from somebody who comes by link', () => {
    const draft = { ...FILLED, them: NOBODY, kind: null }
    const invite = { token: 'tok', kind: 'friends' as const }
    expect(readDraft(draft, { ...CONTEXT, invite })).toMatchObject({
      request: { kind: 'friends', second: { invite: 'tok' } },
    })
    // An old link does not say what the two are: then the form asks.
    expect(readDraft(draft, { ...CONTEXT, invite: { token: 'tok', kind: null } })).toEqual({
      errors: { kind: 'Tap one, so we know how to write it.' },
    })
  })

  it('reads the visitor alone for a link that waits for the other one', () => {
    expect(readMe(FILLED.me, CONTEXT)).toMatchObject({ person: { birthDate: '1993-03-14' } })
    expect(readMe(NOBODY, CONTEXT)).toHaveProperty('errors.me')
  })
})

describe('what this tab still knows', () => {
  const typed = (them: Partial<CoupleDraft['them']>) => changeDraft(EMPTY_DRAFT, { them })

  it('fills what nobody has typed since', () => {
    expect(underTyped(FILLED, EMPTY_DRAFT)).toEqual(FILLED)
    const { them } = underTyped(FILLED, typed({ birthday: FILLED.them.birthday, name: 'Ethan' }))
    expect(them).toEqual({ ...FILLED.them, name: 'Ethan' })
  })

  it('never gives the birth time of one person to another', () => {
    const { me, them } = underTyped(FILLED, typed({ birthday: '07 / 04 / 1990' }))
    expect(them).toEqual({ ...NOBODY, birthday: '07 / 04 / 1990' })
    expect(me).toEqual(FILLED.me)
  })
})
