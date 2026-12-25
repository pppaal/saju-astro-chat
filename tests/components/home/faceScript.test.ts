import { afterEach, describe, expect, it } from 'vitest'
import { getStoredBirthInfo } from '@/app/(main)/birthInfoStorage'
import { FACE_SCRIPT } from '@/components/home/faceScript'

const BIRTH = 'destinypal:birthInfo:v1'
const PROFILE = 'destinypal_user_profile'
const FULL = { birthDate: '1990-05-15', birthTime: '14:30', gender: 'female' }

/** Runs the script the way the page does: inside the element that carries the face. */
function faceOf(before: 'new' | 'back' = 'new'): string | null {
  const home = document.createElement('div')
  home.setAttribute('data-face', before)
  new Function('document', 'localStorage', FACE_SCRIPT)(
    { currentScript: { parentNode: home } },
    localStorage
  )
  return home.getAttribute('data-face')
}

afterEach(() => localStorage.clear())

describe('the small script that runs before the first paint', () => {
  it.each<[string, Record<string, unknown>]>([
    ['nothing on this device', {}],
    ['a birthday', { [BIRTH]: FULL }],
    [
      'a birthday with "I don\'t know my time"',
      { [BIRTH]: { ...FULL, birthTime: '00:00', birthTimeUnknown: true } },
    ],
    ['no time', { [BIRTH]: { ...FULL, birthTime: '' } }],
    ['no sex', { [BIRTH]: { ...FULL, gender: undefined } }],
    ['only a date', { [BIRTH]: { birthDate: '1990-05-15' } }],
    ['only the older profile', { [PROFILE]: { ...FULL, gender: 'Female' } }],
    [
      'the older profile without a time',
      { [PROFILE]: { birthDate: '1990-05-15', gender: 'Male' } },
    ],
    ['the older profile with another word', { [PROFILE]: { ...FULL, gender: 'Other' } }],
    ['both', { [BIRTH]: FULL, [PROFILE]: { ...FULL, gender: 'Male' } }],
    ['an empty object', { [BIRTH]: {} }],
    ['a list', { [BIRTH]: [] }],
    ['null', { [BIRTH]: null }],
    ['a bare number', { [BIRTH]: 5 }],
  ])('%s: decides what the page decides a moment later', (_label, stored) => {
    for (const [key, value] of Object.entries(stored))
      localStorage.setItem(key, JSON.stringify(value))
    expect(faceOf()).toBe(getStoredBirthInfo() ? 'back' : 'new')
  })

  it('a broken record is no birthday, for both', () => {
    localStorage.setItem(BIRTH, '{"birthDate":')
    expect(faceOf()).toBe('new')
    expect(getStoredBirthInfo()).toBeNull()
  })

  it('never takes the second face away from somebody the server knows', () => {
    expect(faceOf('back')).toBe('back')
  })

  it('cannot end the script it stands in', () => {
    expect(FACE_SCRIPT).not.toMatch(/<|\n/)
  })
})
