// src/lib/share/dayMarks.ts
//
// 달력 공유(/r/{token})의 날 표시 — 쉬운 달력의 다섯 표시(최고 · 좋음 · 들쭉날쭉 · 보통 · 쉬어 가기)를
// 한 글자씩 적은 문자열로 저장하고(이달 몇째 날이 어떤 표시인지만 — 점수 · 근거 · 출생 정보 없음),
// 공개 페이지와 링크 미리보기(OG)가 다시 그린다. 그림은 markShapes.ts 와 monthPicture.tsx 에 있다.
// 순수 · 결정론, 서버/클라 공용.

import type { DayKind } from '@/lib/calendar-engine/plain/plainTypes'

export type MarkKind = DayKind

const CODE_OF: Record<MarkKind, string> = {
  best: 'b',
  good: 'g',
  mixed: 'm',
  ordinary: 'o',
  easy: 'e',
}
const KIND_OF: Record<string, MarkKind> = {
  b: 'best',
  g: 'good',
  m: 'mixed',
  o: 'ordinary',
  e: 'easy',
}

/** 저장 꼴 — 한 달 28..31 칸, 칸마다 b · g · m · o · e 한 글자. */
export const MARKS_RE = /^[bgmoe]{28,31}$/

/** 표시 목록 → 저장 문자열('gggmoe…'). */
export function encodeMarks(kinds: readonly MarkKind[]): string {
  return kinds.map((k) => CODE_OF[k]).join('')
}

/** 저장 문자열 → 표시 목록. 꼴이 틀리면 null(옛 링크 · 깨진 값은 그리지 않는다). */
export function decodeMarks(s: string | undefined | null): MarkKind[] | null {
  if (!s || !MARKS_RE.test(s)) return null
  return [...s].map((c) => KIND_OF[c])
}

/** 달력 칸 — 일요일부터 7칸씩. 앞 빈칸은 null. */
export function monthCells(
  kinds: readonly MarkKind[],
  firstDow: number
): Array<Array<{ d: number; k: MarkKind } | null>> {
  const lead = Math.max(0, Math.min(6, Math.trunc(firstDow) || 0))
  const flat: Array<{ d: number; k: MarkKind } | null> = [
    ...Array.from({ length: lead }, () => null),
    ...kinds.map((k, i) => ({ d: i + 1, k })),
  ]
  while (flat.length % 7) flat.push(null)
  const rows: Array<Array<{ d: number; k: MarkKind } | null>> = []
  for (let i = 0; i < flat.length; i += 7) rows.push(flat.slice(i, i + 7))
  return rows
}
