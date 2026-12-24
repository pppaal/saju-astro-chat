/** Six made-up people for the fact sheet: four in English, two in Korean, one without a birth time. */
import easyDays from '../../../../fixtures/twoReports/sheet/easy-days.json'
import type { AiLang } from '@/lib/destiny/twoReports/ai/types'
import type { Answer } from '@/lib/destiny/twoReports/types'
import type { YearReportInput } from '@/lib/destiny/yearReport/facts'

export const SHEET_NOW = new Date('2026-12-26T18:00:00Z')

export interface SheetPerson {
  id: string
  answer: Answer
  lang: AiLang
  input: YearReportInput
  /** The days our calendar calls easy, as it gave them on one day in December. */
  easyDays: ReadonlySet<string>
}

const one = (
  id: keyof typeof easyDays,
  lang: AiLang,
  answer: Answer,
  [birthDate, birthTime]: [string, string | null],
  gender: 'female' | 'male',
  [latitude, longitude, timezone]: [number, number, string]
): SheetPerson => ({
  id,
  answer,
  lang,
  easyDays: new Set(easyDays[id]),
  input: {
    birthDate,
    birthTime,
    birthTimeUnknown: birthTime === null,
    gender,
    latitude,
    longitude,
    timezone,
    userTimezone: timezone,
  } as YearReportInput,
})

const NEW_YORK = 'America/New_York'
const SEOUL = 'Asia/Seoul'

export const SHEET_PEOPLE: readonly SheetPerson[] = [
  one('1', 'en', 'single', ['1999-08-19', '15:20'], 'male', [39.9612, -82.9988, NEW_YORK]),
  one('2', 'en', 'with', ['1988-02-09', '06:15'], 'female', [35.0844, -106.6504, 'America/Denver']),
  one('3', 'en', 'single', ['1960-12-14', '11:50'], 'male', [42.8864, -78.8784, NEW_YORK]),
  one('4', 'en', 'single', ['1977-06-02', null], 'female', [32.0809, -81.0912, NEW_YORK]),
  one('5', 'ko', 'single', ['1993-11-04', '20:20'], 'female', [35.8242, 127.148, SEOUL]),
  one('6', 'ko', 'with', ['1982-08-17', '10:10'], 'male', [35.1595, 126.8526, SEOUL]),
]
