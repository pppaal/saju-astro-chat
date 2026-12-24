/**
 * The switch of the new reports (one per year, later one per month).
 *
 * TWO_REPORTS is OFF unless it says 'on', '1' or 'true'. While it is off, every page, route, price
 * and text behaves exactly as before; nothing outside src/lib/destiny/twoReports reads the new parts.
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
