import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { saveBirthInfo } from '@/app/(main)/birthInfoStorage'
import { NOBODY } from '@/components/compatibility/couple/draft'
import { knownSex, loadMyBirth, loadSavedPeople } from '@/components/compatibility/couple/saved'

const answer = vi.fn()
const MAYA = {
  name: 'Maya Johnson',
  birthDate: '1993-03-14',
  birthTime: '22:34',
  gender: 'female',
  city: 'Chicago, US',
  latitude: 41.88,
  longitude: -87.63,
} as const
const ROW = {
  name: 'Ethan Miller',
  birthDate: '1991-11-02',
  birthTime: '07:15',
  birthCity: 'Chicago, US',
  latitude: 41.88,
  longitude: -87.63,
}

beforeEach(() => {
  localStorage.clear()
  answer.mockReset()
  vi.stubGlobal('fetch', async (url: string) => {
    const body = answer(url)
    return { ok: Boolean(body), json: async () => body }
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('the own birth', () => {
  it('fills the fields the way people type them, with the zone of the city', async () => {
    saveBirthInfo(MAYA)
    expect(await loadMyBirth(true, 'en')).toEqual({
      name: 'Maya',
      birthday: '03 / 14 / 1993',
      time: '22:34',
      city: 'Chicago, US',
      place: {
        label: 'Chicago, US',
        latitude: 41.88,
        longitude: -87.63,
        timeZone: 'America/Chicago',
      },
    })
    // It was in this browser, so nobody was asked.
    expect(answer).not.toHaveBeenCalled()
  })

  it('leaves out a time that is marked as unknown and a city without a place', async () => {
    answer.mockReturnValue({
      user: {
        ...ROW,
        name: null,
        birthTime: '12:00',
        birthTimeUnknown: true,
        latitude: null,
      },
    })
    expect(await loadMyBirth(true, 'en')).toEqual({ ...NOBODY, birthday: '11 / 02 / 1991' })
    expect(answer).toHaveBeenCalledWith('/api/me/profile')
  })

  it('is nothing for a guest, and nothing when the account does not answer', async () => {
    expect(await loadMyBirth(false, 'en')).toBeNull()
    expect(answer).not.toHaveBeenCalled()
    expect(await loadMyBirth(true, 'en')).toBeNull()
  })
})

describe('people saved before', () => {
  it('stand in the list with their whole name and in the form with the first one', async () => {
    const people = [
      ROW,
      { ...ROW, name: 'José Luis' },
      { ...ROW, name: 'Mary-Jane Watson' },
      { ...ROW, name: '김 민지' },
      { ...ROW, name: '' },
      { ...ROW, birthDate: null },
    ]
    answer.mockReturnValue({ data: { people } })
    const list = await loadSavedPeople('en')
    expect(list.map(({ name, draft }) => [name, draft.name])).toEqual([
      ['Ethan Miller', 'Ethan'],
      ['José Luis', 'José'],
      ['Mary-Jane Watson', 'Mary-Jane'],
      ['김 민지', '김 민지'],
    ])
    expect(list[0].draft).toMatchObject({ birthday: '11 / 02 / 1991', time: '07:15' })
  })
})

describe('woman or man', () => {
  it('is only known for the same birthday', () => {
    expect(knownSex('1993-03-14')).toBeNull()
    saveBirthInfo(MAYA)
    expect(knownSex('1993-03-14')).toBe('F')
    expect(knownSex('1991-11-02')).toBeNull()
  })
})
