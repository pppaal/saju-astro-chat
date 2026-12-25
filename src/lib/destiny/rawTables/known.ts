/**
 * 긴 부탁(prompts/counselorLong)이 알아야 하는 것 — 이 사람들에게 무엇이 있고 무엇이 없나. 표를 만드는 것과 같은
 * 사람(SheetPerson)에서 읽어, 글이 말하는 것과 실린 표가 어긋나지 않는다.
 */
import type { CounselorLongOptions } from '@/lib/prompts/counselorLong'
import { sheetYoung, type SheetPerson } from '../sheetRows'
import { ziweiOff } from './ziwei'

export const knownOf = (
  people: readonly SheetPerson[],
  opts: { now: Date; viewerTimeZone?: string }
): Pick<CounselorLongOptions, 'ziwei' | 'sexKnown' | 'young'> => ({
  // 두 사람이면 한 사람의 명반만 있어도 자미두수를 함께 푼다. 없는 사람은 글이 따로 말한다.
  ziwei: people.some((p) => ziweiOff(p) === null),
  sexKnown: people.every((p) => p.sex !== null),
  young: people.some((p) => sheetYoung(p, opts)),
})
