// src/lib/share/dayMarks.ts
//
// 달력 공유(/r/{token})의 날 표시 — 쉬운 달력의 다섯 표시(최고 · 좋음 · 들쭉날쭉 · 보통 · 쉬어 가기)를
// 한 글자씩 적은 문자열로 저장하고(이달 몇째 날이 어떤 표시인지만 — 점수 · 근거 · 출생 정보 없음),
// 공개 페이지와 링크 미리보기(OG)가 같은 아이콘으로 다시 그린다.
//
// 아이콘은 달력 화면의 SVG 심볼(components/calendar/fortune/icons.tsx)과 같은 모양을 색만 박아
// SVG 문자열 → data-URI <img> 로 쓴다(satori 의 inline <svg> 한계 우회 · curveSvg 와 같은 방식).
// 글자가 없는 도형뿐이라 폰트 걱정이 없다. 순수 · 결정론, 서버/클라 공용.

import type { DayKind } from '@/lib/calendar-engine/plain/plainTypes'

export type MarkKind = DayKind

export const MARK_KINDS: readonly MarkKind[] = ['best', 'good', 'mixed', 'ordinary', 'easy']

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

export interface MarkPalette {
  /** 해(좋음 · 최고). */
  sun: string
  /** 구름(쉬어 가기 · 들쭉날쭉). */
  cloud: string
  /** 줄(보통). */
  plain: string
  /** 겹친 모양의 오려낸 테두리 — 바탕색. */
  cutout: string
}

/** 달력 화면 라이트 토큰(FortuneCalendar.module.css 의 --sun · --cloud · --plain · --cutout). */
export const LIGHT_MARKS: MarkPalette = {
  sun: '#c26a00',
  cloud: '#557089',
  plain: '#8a857c',
  cutout: '#ffffff',
}

/** 달력 화면 다크 토큰 — 어두운 링크 미리보기용. */
export const DARK_MARKS: MarkPalette = {
  sun: '#f2ae45',
  cloud: '#97aec6',
  plain: '#8e897f',
  cutout: '#1b1a18',
}

const CLOUD_D = 'M7 19h10.5a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7.4 10.2 4.4 4.4 0 0 0 7 19z'

/** 표시 하나의 SVG(24×24 viewBox) — icons.tsx 의 심볼과 같은 모양. */
export function markSvg(kind: MarkKind, p: MarkPalette, size = 24): string {
  const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}">`
  let body = ''
  switch (kind) {
    case 'good':
      body =
        `<circle cx="12" cy="12" r="4.6" fill="${p.sun}"/>` +
        `<g stroke="${p.sun}" stroke-width="1.9" stroke-linecap="round" fill="none">` +
        '<path d="M12 2.6v2.3M12 19.1v2.3M2.6 12h2.3M19.1 12h2.3M5.35 5.35l1.6 1.6M17.05 17.05l1.6 1.6M5.35 18.65l1.6-1.6M17.05 6.95l1.6-1.6"/></g>'
      break
    case 'best':
      body =
        `<circle cx="11" cy="13" r="4.4" fill="${p.sun}"/>` +
        `<g stroke="${p.sun}" stroke-width="1.9" stroke-linecap="round" fill="none">` +
        '<path d="M11 4.1v2.2M11 19.7v2.2M2.1 13h2.2M17.7 13h2.2M4.7 6.7l1.55 1.55M15.75 17.75l1.55 1.55M4.7 19.3l1.55-1.55"/></g>' +
        `<path d="M19 .9l1.45 3.15L23.6 5.5l-3.15 1.45L19 10.1l-1.45-3.15L14.4 5.5l3.15-1.45z" fill="${p.sun}" stroke="${p.cutout}" stroke-width="1.4" paint-order="stroke" stroke-linejoin="round"/>`
      break
    case 'mixed':
      body =
        `<circle cx="8.6" cy="8.6" r="3.5" fill="${p.sun}"/>` +
        `<g stroke="${p.sun}" stroke-width="1.7" stroke-linecap="round" fill="none">` +
        '<path d="M8.6 1.6v1.7M1.6 8.6h1.7M3.65 3.65l1.2 1.2M13.55 3.65l-1.2 1.2M3.65 13.55l1.2-1.2"/></g>' +
        `<path d="${CLOUD_D}" transform="translate(3.6 3.2) scale(.86)" fill="${p.cloud}" stroke="${p.cutout}" stroke-width="2.6" paint-order="stroke"/>`
      break
    case 'ordinary':
      body = `<path d="M6.5 12h11" stroke="${p.plain}" stroke-width="3" stroke-linecap="round"/>`
      break
    case 'easy':
      body = `<path d="${CLOUD_D}" transform="translate(-.4 -.6)" fill="${p.cloud}"/>`
      break
  }
  return `${open}${body}</svg>`
}

/** <img src> 로 바로 쓰는 data-URI. */
export function markDataUri(kind: MarkKind, p: MarkPalette, size = 24): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markSvg(kind, p, size))}`
}

/** 표시 이름 — 달력 화면과 같은 말(plainWords KIND_WORDS: word 범례 · title 큰 글). */
export { KIND_WORDS as MARK_WORDS } from '@/lib/calendar-engine/plain/plainWords'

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
