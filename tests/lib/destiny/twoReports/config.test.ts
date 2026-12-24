/** The switch of the new reports is off unless somebody turns it on. */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { TWO_REPORTS_FLAG, twoReportsEnabled } from '@/lib/destiny/twoReports/config'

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
