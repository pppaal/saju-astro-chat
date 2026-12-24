/** The switch of the new reports is off unless somebody turns it on. */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  TWO_REPORTS_FLAG,
  twoReportsEnabled,
  YEAR_AI_FLAG,
  yearAiMayWrite,
  yearAiMode,
} from '@/lib/destiny/twoReports/config'

describe('the switch TWO_REPORTS', () => {
  it.each([undefined, '', ' ', '0', 'off', 'false', 'no', 'maybe', 'onn'])(
    'is off for %j',
    (value) => {
      expect(twoReportsEnabled({ [TWO_REPORTS_FLAG]: value })).toBe(false)
    }
  )

  it.each(['on', 'ON', ' true ', '1'])('is on for %j', (value) => {
    expect(twoReportsEnabled({ [TWO_REPORTS_FLAG]: value })).toBe(true)
  })

  it('is off in an empty environment', () => {
    expect(twoReportsEnabled({})).toBe(false)
  })
})

describe('the switch YEAR_AI', () => {
  const mode = (value: string | undefined, reports: string | undefined = 'on') =>
    yearAiMode({ [TWO_REPORTS_FLAG]: reports, [YEAR_AI_FLAG]: value })

  it.each([undefined, '', ' ', '0', 'off', 'false', 'no', 'owners', 'onn'])(
    'is off for %j',
    (value) => {
      expect(mode(value)).toBe('off')
    }
  )

  it('knows the owner and everybody', () => {
    expect([' Owner ', 'on', 'TRUE', '1'].map((value) => mode(value))).toEqual([
      'owner',
      'on',
      'on',
      'on',
    ])
  })

  it('is off while the new reports are off', () => {
    expect(yearAiMode({ [YEAR_AI_FLAG]: 'on' })).toBe('off')
    expect(['', 'off'].flatMap((x) => [mode('on', x), mode('owner', x)])).toEqual(
      Array(4).fill('off')
    )
  })
})

describe('whose report an AI may write', () => {
  const may = (birthDate: string, today: string, minor = false) =>
    yearAiMayWrite({ birthDate, today, minor })

  it('from the 19th birthday on, and only when January 1 agrees', () => {
    expect(may('2007-12-25', '2026-12-24')).toBe(false)
    expect(may('2007-12-25', '2026-12-25')).toBe(true)
    expect(may('1960-02-29', '2027-02-28')).toBe(true)
    // 19 today, but 18 on January 1 of the report year.
    expect(may('2008-03-01', '2027-06-01', true)).toBe(false)
  })

  it('never when the age is not clear', () => {
    const unclear = ['', '2007', '07-12-25', '2007-12-25T00:00', 'unknown']
    expect(unclear.filter((birth) => may(birth, '2027-01-02'))).toEqual([])
    expect(may('1990-01-01', '')).toBe(false)
    expect(may('2030-01-01', '2027-01-02')).toBe(false)
  })
})

describe('the folder of the new reports', () => {
  const root = join(process.cwd(), 'src/lib/destiny/twoReports')
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name)
      return statSync(path).isDirectory() ? files(path) : [path]
    })

  it('never reads the clock and never throws dice', () => {
    const bad = files(root).filter((path) =>
      /Date\.now\(|new Date\(\)|Math\.random\(/.test(readFileSync(path, 'utf8'))
    )
    expect(bad.map((path) => relative(root, path))).toEqual([])
  })
})
