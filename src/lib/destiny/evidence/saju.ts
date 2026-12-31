/**
 * 사주의 관계 줄 — 원본 표가 따로따로 싣는 글자들을 잇는다. 사실(links, times)과 이 서비스의 규칙으로 정한
 * 판정(rulings)은 표가 다르고, 전통의 뜻풀이는 어디에도 없다. 이름과 여는 글은 manifest 의 TITLES 에 있다.
 */
import { linksTable } from '@/lib/destiny/evidence/saju/links'
import { rulingsTable } from '@/lib/destiny/evidence/saju/rulings'
import { cyclesWithYears, yearsWithMonths } from '@/lib/destiny/evidence/saju/times'
import type { RawPerson } from '@/lib/destiny/rawTables/load'
import type { Rows } from '@/lib/destiny/rawTables/person'
import type { SheetLang } from '@/lib/destiny/sheetWords'

/** 태어난 순간에서 나오는 것. 성별을 모르면 대운이 없으므로 대운의 표도 없다. */
export const sajuBirthRelations = (raw: RawPerson, lang: SheetLang): Rows[] =>
  raw.view.saju
    ? [
        ['saju links', () => linksTable(raw, lang)],
        ['saju rulings', () => rulingsTable(raw, lang)],
        ...(raw.view.person.sex
          ? ([['saju cycles and years', () => cyclesWithYears(raw, lang)]] satisfies Rows[])
          : []),
      ]
    : []

/** 월운 표의 달마다 — 지난 여섯 달부터. */
export const sajuTodayRelations = (raw: RawPerson, lang: SheetLang): Rows[] =>
  raw.view.saju ? [['saju years and months', () => yearsWithMonths(raw, lang)]] : []
