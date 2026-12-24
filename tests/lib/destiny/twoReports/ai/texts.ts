/**
 * Six made-up people and two texts for each: `free` is written from our facts, `general` by an AI that knew
 * the birthday only. Four are English (1 to 4, the fourth without a birth time), two Korean (5 and 6).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FactSheet } from '@/lib/destiny/twoReports/ai/types'

const FOLDER = join(process.cwd(), 'tests/fixtures/twoReports/ai')
const read = (name: string): string => readFileSync(join(FOLDER, name), 'utf8')

export const PEOPLE = [1, 2, 3, 4, 5, 6] as const
export type Person = (typeof PEOPLE)[number]

const sheets = JSON.parse(read('sheets.json')) as Record<string, Omit<FactSheet, 'text' | 'extra'>>

export const textOf = (person: Person, kind: 'free' | 'general' = 'free'): string =>
  read(`${person}.${kind}.txt`)
export const sheetOf = (person: Person, more: Partial<FactSheet> = {}): FactSheet => ({
  ...sheets[person],
  text: '',
  extra: [],
  ...more,
})
