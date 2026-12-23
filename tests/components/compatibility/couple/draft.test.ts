import { describe, expect, it } from 'vitest'
import {
  EMPTY_DRAFT,
  firstName,
  fromKnown,
  NOBODY,
  readDraft,
  readMe,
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

describe('a birth we already know', () => {
  it('fills the fields the way people type them', () => {
    const known = {
      name: 'Maya Johnson',
      birthDate: '1993-03-14',
      birthTime: '22:34',
      birthTimeUnknown: false,
      city: 'Chicago, US',
      latitude: 41.88,
      longitude: -87.63,
    }
    expect(fromKnown(known, 'en', 'America/New_York')).toEqual({
      name: 'Maya',
      birthday: '03 / 14 / 1993',
      time: '22:34',
      city: 'Chicago, US',
      // The zone of the city, not the one the visitor is in now.
      place: CHICAGO,
    })
  })

  it('leaves out a time that is marked as unknown and a city without a place', () => {
    const known = {
      birthDate: '1993-03-14',
      birthTime: '12:00',
      birthTimeUnknown: true,
      city: 'X',
    }
    expect(fromKnown(known, 'en', 'America/New_York')).toEqual({
      ...NOBODY,
      birthday: '03 / 14 / 1993',
    })
  })

  it('keeps first names only, and leaves Korean names whole', () => {
    expect(firstName('Mary-Jane Watson')).toBe('Mary-Jane')
    expect(firstName('José Luis')).toBe('José')
    expect(firstName('김 민지')).toBe('김 민지')
    expect(firstName('  ')).toBe('')
  })
})
