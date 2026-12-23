/**
 * How the two people of the free report reach the couple counselor: in the memory of the tab, never
 * in an address. Links from before, with both births in them, still open.
 */
import { readFileSync } from 'fs'
import path from 'path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PersonData } from '@/app/compatibility/counselor/types'
import {
  COMPAT_COUNSELOR_PATH,
  counselorHref,
  handOverPair,
  parseCompatCounselorPersons,
} from '@/app/compatibility/lib/counselorHandoff'

const MINA: PersonData = {
  name: '100% Mina & "Jo" 민아',
  date: '1994-03-21',
  time: '08:30',
  timeUnknown: false,
  city: 'São Paulo, BR',
  latitude: -23.55,
  longitude: -46.63,
  timeZone: 'America/Sao_Paulo',
  gender: 'F',
}
const LEE: PersonData = {
  name: 'Ana+Lee',
  date: '1992-11-02',
  time: '',
  timeUnknown: true,
  city: '',
  gender: 'M',
  relation: 'friend',
}

/** What the counselor's page does with an address. */
function openIn(href: string): PersonData[] {
  const url = new URL(href, 'https://destinypal.example')
  expect(url.pathname).toBe(COMPAT_COUNSELOR_PATH)
  return parseCompatCounselorPersons(url.searchParams.get('persons') ?? '')
}

beforeEach(() => sessionStorage.clear())

describe('from the free report to the counselor', () => {
  it('both people arrive, and the address holds nothing but the question', () => {
    handOverPair([MINA, LEE])
    const href = counselorHref('We keep arguing about Sundays. What helps?')
    expect(openIn(href)).toEqual([MINA, LEE])
    const { searchParams } = new URL(href, 'https://destinypal.example')
    expect([...searchParams.keys()]).toEqual(['persons', 'draft'])
    expect(searchParams.get('persons')).toBe('tab')
    expect(searchParams.get('draft')).toBe('We keep arguing about Sundays. What helps?')
  })

  it('they are still there after a reload or after signing in', () => {
    handOverPair([MINA, LEE])
    openIn(counselorHref('?'))
    expect(openIn(counselorHref('?'))).toEqual([MINA, LEE])
  })

  it('the same address in another tab finds nobody, and nothing breaks', () => {
    expect(openIn(counselorHref('?'))).toEqual([])
  })

  it('a browser without room for it is no error either', () => {
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full')
    })
    expect(() => handOverPair([MINA, LEE])).not.toThrow()
    full.mockRestore()
  })
})

describe('addresses that hold the pair themselves', () => {
  const written = encodeURIComponent(JSON.stringify([MINA, LEE]))

  it('links from the old free page, encoded twice', () => {
    const href = `${COMPAT_COUNSELOR_PATH}?persons=${encodeURIComponent(written)}`
    expect(openIn(href)).toEqual([MINA, LEE])
  })

  it('links the counselor writes itself, encoded once', () => {
    const plain = [{ ...MINA, name: 'Mina' }, LEE]
    const href = `${COMPAT_COUNSELOR_PATH}?persons=${encodeURIComponent(JSON.stringify(plain))}`
    expect(openIn(href)).toEqual(plain)
  })
})

it('the counselor reads its pair with the same helper', () => {
  const page = readFileSync(
    path.join(process.cwd(), 'src/app/compatibility/counselor/page.tsx'),
    'utf8'
  )
  expect(page).toContain("searchParams.get('persons')")
  expect(page).toContain('parseCompatCounselorPersons(personsParam)')
})
