/**
 * The switch of the new reports (one per year, later one per month).
 *
 * TWO_REPORTS is OFF unless it says 'on', '1' or 'true'. While it is off, every page, route, price
 * and text behaves exactly as before. Reports already bought stay readable in both positions.
 * Price and order of the money steps do not belong here: they stay in yearReport/config.ts.
 */
const ON_VALUES = new Set(['on', '1', 'true'])

/** Name of the switch, spelled as in .env.example. */
export const TWO_REPORTS_FLAG = 'TWO_REPORTS'

export function twoReportsEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return ON_VALUES.has((env[TWO_REPORTS_FLAG] ?? '').trim().toLowerCase())
}

/** Younger than this on January 1 of the report year: no partner part anywhere. */
export const ADULT_AGE = 19

/**
 * Who writes the text of a bought yearly report. OFF unless the switch says otherwise: the report is made
 * from tables. 'owner' tries it on the accounts of the owner alone, 'on' is for every buyer. It works only
 * while TWO_REPORTS is on. Reports already written stay readable in every position.
 */
export const YEAR_AI_FLAG = 'YEAR_AI'
export type YearAiMode = 'off' | 'owner' | 'on'

export function yearAiMode(env: Record<string, string | undefined> = process.env): YearAiMode {
  if (!twoReportsEnabled(env)) return 'off'
  const value = (env[YEAR_AI_FLAG] ?? '').trim().toLowerCase()
  return ON_VALUES.has(value) ? 'on' : value === 'owner' ? 'owner' : 'off'
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/

/**
 * Nothing about somebody under 19 is sent to the AI, neither on January 1 of the report year (`minor`)
 * nor today, and nothing when the age cannot be counted. Days as 'YYYY-MM-DD'.
 */
export function yearAiMayWrite(who: { birthDate: string; today: string; minor: boolean }): boolean {
  const born = DAY.exec(who.birthDate)
  const now = DAY.exec(who.today)
  if (who.minor || !born || !now) return false
  const years = Number(now[1]) - Number(born[1])
  const birthdayIsOver = who.today.slice(5) >= who.birthDate.slice(5)
  return years - (birthdayIsOver ? 0 : 1) >= ADULT_AGE
}
