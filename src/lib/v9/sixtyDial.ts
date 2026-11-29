/**
 * 60갑자 다이얼(v9 홈 "How a reading is made" 띠) — 순수 기하 모델.
 *
 * 디자인 원본 gen9.py dial() 을 그대로 옮겼다: 300 × 300 viewBox, 반지름 104, 눈금 60개
 * (1눈금 = 1년), 甲년(10년마다)만 긴 눈금. 12시 방향 = 지금의 세운. 개인 표시 셋:
 * 지금(바늘 + 빨간 LED), 태어난 해(빈 원), 인생 전환(사각). 가운데는 '丙午' 와
 * '2026 · 43 / 60'.
 *
 * 시계를 읽지 않는다 — 호출자가 now 를 넘긴다(CLAUDE.md 결정성 규칙). 지금의 세운은
 * 보는 사람 시간대의 *민용 날짜*로 정한다: periodPillars.pillarsForLocalDate(오너 결정 17,
 * 立春 이 든 그날부터 새 세운). 같은 입력이면 같은 모델(좌표는 소수 한 자리 문자열).
 *
 * 글자 크기만 원본(9–11)보다 키웠다(12–13): 220px 로 그리면 viewBox 1단위 ≈ 0.73px 라 원본
 * 크기로는 라벨이 7px 아래로 내려간다.
 *
 * 라벨 자리는 gen9 자리가 먼저고, 그 자리가 눈금 · 테두리 · 다른 표시 · 다른 라벨에 닿거나
 * viewBox 를 넘으면 고리 둘레의 가까운 빈자리(필요하면 낱말을 줄로 나눈 좁은 꼴)로 옮긴다
 * (placeLabelGroups — QA VH-4, D23). 어느 해에 태어나 어느 해에 전환이 와도 겹치지 않는다.
 *
 * 이 모듈은 절입 표(periodPillars → saju/constants)를 끌고 온다 — 다이얼을 그리는 화면만
 * 쓴다. 라벨 문구(DIAL_LABELS)·카드 뒷면 고리는 의존성 없는 잎 모듈 ./ring 에 있어
 * 카드·문구(components/v9/v9Copy)가 표 없이 읽는다.
 */

import { pillarsForLocalDate, pillarsForLocalDateString } from '@/lib/calendar-engine/periodPillars'
import { yearPillarOfSajuYear } from '@/lib/saju/datePillars'
import { STEM_NAMES, BRANCH_NAMES } from '@/lib/saju/constants'
import { getDateComponentsInTimezone, normalizeTimeZone } from '@/lib/datetime/timezone'
import type { Lang } from '@/lib/i18n/bi'
import { DIAL_LABELS, type DialLine } from './ring'

// ─── 60갑자 색인 ───

/** 천간·지지 → 60갑자 색인(甲子 = 0 … 癸亥 = 59). 짝이 안 맞으면(예: 甲丑) -1. */
export function ganjiIndexOf(stem: string, branch: string): number {
  const s = STEM_NAMES.indexOf(stem)
  const b = BRANCH_NAMES.indexOf(branch)
  if (s < 0 || b < 0 || s % 2 !== b % 2) return -1
  // n ≡ s (mod 10), n ≡ b (mod 12) 인 0 ≤ n < 60 — 짝수 차이라 해가 하나 있다.
  for (let n = s; n < 60; n += 10) if (n % 12 === b) return n
  return -1
}

/**
 * 사주년(입춘 기준 연도 번호) → 그 해 세운의 60갑자 색인. 간지는 엔진
 * yearPillarOfSajuYear 에서 받는다(getYearPillarForDate · periodPillars 와 같은 산술).
 */
export function ganjiIndex60(sajuYear: number): number {
  const p = yearPillarOfSajuYear(sajuYear)
  return ganjiIndexOf(p.stem, p.branch)
}

// ─── 문구(ko/en) — 잎 모듈 ring.ts 가 SSOT ───

export { DIAL_LABELS }

// ─── 기하 상수 (gen9.py dial) ───

const DIAL_VIEWBOX = { width: 300, height: 300 } as const
const CX = 150
const CY = 150
const R = 104

/** 두 줄 라벨의 줄 간격(viewBox 단위). */
const LINE_STEP = 14

/** 라벨을 viewBox 가장자리에서 띄우는 여백. */
const EDGE_PAD = 2

const fx = (x: number) => x.toFixed(1)

/** 12시 = topIdx 일 때 색인 n 의 반지름 r 점. 시계 방향으로 1칸 = 6°. */
function pt(n: number, r: number, topIdx: number): { x: number; y: number } {
  const a = ((-90 + (n - topIdx) * 6) * Math.PI) / 180
  return { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a) }
}

/** 라벨 폭 어림 — mono 글리프 0.6em, 한자·한글 1em, 자간 포함. 화면 밖 잘림만 막는다. */
function estimateWidth(text: string, fontSize: number, letterSpacing: number): number {
  let w = 0
  for (const ch of text) w += /[　-鿿가-힯]/.test(ch) ? fontSize : fontSize * 0.6
  return w + letterSpacing * Math.max(0, [...text].length - 1)
}

// ─── 모델 ───

type DialAnchor = 'start' | 'middle' | 'end'

interface DialTick extends DialLine {
  /** 60갑자 색인. */
  n: number
  /** 甲년(10년마다) — 긴 눈금. */
  major: boolean
}

export interface DialText {
  x: string
  y: string
  anchor: DialAnchor
  text: string
  fontSize: number
  /** 흐림(0~1) — 1 이면 생략해도 된다. */
  opacity: number
  /** 자간(viewBox 단위) — 그리는 쪽(SixtyDial)이 그대로 쓴다. 폭 어림(labelBox)과 같은 값. */
  letterSpacing: number
  /** 어느 표시의 라벨인가 — 지금 · 인생 전환 · 태어난 해. */
  role: DialLabelRole
}

export type DialLabelRole = 'now' | 'turn' | 'born'

/** 자리를 고르는 중인 라벨 한 줄 — 역할은 자리가 정해진 뒤 붙인다. */
type PlacedText = Omit<DialText, 'role'>

export interface DialModel {
  viewBox: string
  /** 바깥 테두리 원. */
  ring: { cx: number; cy: number; r: number }
  /** 지금·인생 전환 자리는 빠진 눈금들. */
  ticks: DialTick[]
  /** 지금 — 바늘과 LED. */
  needle: { line: DialLine; led: { cx: string; cy: string; r: number } }
  /** 태어난 해 — 빈 원. bornYear 가 없으면 null. */
  born: { n: number; cx: string; cy: string; r: number } | null
  /** 인생 전환 — 짧은 바늘 + 사각. turn 이 없으면 null. */
  turn: { n: number; line: DialLine; rect: { x: string; y: string; size: number } } | null
  /** 라벨들(NOW · 인생 전환 연도/문구 · 태어난 해). */
  labels: DialText[]
  /** 가운데 — 간지('丙午')와 '2026 · 43 / 60'. */
  centre: { ganji: string; sub: string }
  /** 지금 세운. */
  now: { stem: string; branch: string; sajuYear: number; index: number }
  /** 스크린 리더용 한 줄. */
  ariaLabel: string
}

export interface DialInput {
  /**
   * 지금 — 호출자가 넘긴다. Date 면 timeZone 의 민용 날짜로 읽고, 'YYYY-MM-DD' 문자열이면
   * 이미 그 사람의 현지 날짜로 보고 그대로 쓴다.
   */
  nowDate: Date | string
  /**
   * 보는 사람의 IANA 시간대 — Date 를 그 민용 날짜로 읽고, 節/立春 순간이 어느 현지 날짜에
   * 드는지 정한다. 없거나 깨졌으면 UTC(서울 아님 — 글로벌 제품, greetingTemplates ·
   * useCounselorData 와 같은 규칙, G13).
   */
  timeZone?: string | null
  /** 태어난 해의 사주년(원국 연주의 해, 입춘 기준). 없으면 표시 안 함. */
  bornYear?: number | null
  /** 인생 전환(인생의 큰 전환 목록의 다음 항목) — 그 해. 없으면 표시 안 함. */
  turn?: { year: number } | null
  locale?: Lang
}

function localPillars(nowDate: Date | string, timeZone?: string | null) {
  const tz = normalizeTimeZone(timeZone, 'UTC')
  if (typeof nowDate === 'string') return pillarsForLocalDateString(nowDate.slice(0, 10), tz)
  const c = getDateComponentsInTimezone(nowDate, tz)
  return pillarsForLocalDate(c.year, c.month, c.day, tz)
}

/** 표시(사각 · 원)의 상자 — viewBox 단위. */
export interface DialBox {
  x: number
  y: number
  w: number
  h: number
}

/** 라벨과 표시 사이에 남길 최소 틈(viewBox 단위) — '상자 주석은 부딪히지 않는다'(SPEC9 규칙 5). */
export const LABEL_GAP = 5

/** 라벨끼리(NOW 포함) 남길 최소 틈(viewBox 단위). */
export const LABEL_SPACING = 3

/**
 * 고리 금지 원의 반지름 — 라벨 상자는 이 원 밖에 둔다. 눈금(반지름 R) · 바늘과 인생 전환 바늘
 * 끝(R + 4) · 바깥 테두리 원(R + 7) 위로 글자가 올라가지 않게 테두리에서 2 더 띄운다.
 */
export const RING_KEEP_OUT = R + 7 + 2

type LabelLine = { text: string; fontSize: number; opacity: number; letterSpacing: number }

/**
 * 라벨 한 줄의 어림 상자 — 글자 폭은 estimateWidth, 높이는 기준선 위 0.75em · 아래 0.25em.
 * 테스트가 표시와의 겹침을 같은 셈으로 확인한다.
 */
export function labelBox(l: PlacedText): DialBox {
  return boxAt(l, estimateWidth(l.text, l.fontSize, l.letterSpacing))
}

/** 폭 w 를 아는 줄의 상자 — labelBox 와 같은 셈(후보마다 폭을 다시 어림하지 않게). */
function boxAt(l: PlacedText, w: number): DialBox {
  const x0 = Number(l.x) - (l.anchor === 'start' ? 0 : l.anchor === 'middle' ? w / 2 : w)
  return { x: x0, y: Number(l.y) - l.fontSize * 0.75, w, h: l.fontSize }
}

function boxesTouch(a: DialBox, b: DialBox, gap: number): boolean {
  return (
    a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap
  )
}

/** 다이얼 가운데에서 상자까지의 최단 거리. */
function centreDistance(b: DialBox): number {
  const dx = Math.max(b.x - CX, 0, CX - (b.x + b.w))
  const dy = Math.max(b.y - CY, 0, CY - (b.y + b.h))
  return Math.hypot(dx, dy)
}

/** 점에서 상자까지의 최단 거리. */
function pointDistance(p: { x: number; y: number }, b: DialBox): number {
  const dx = Math.max(b.x - p.x, 0, p.x - (b.x + b.w))
  const dy = Math.max(b.y - p.y, 0, p.y - (b.y + b.h))
  return Math.hypot(dx, dy)
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

function textLines(lines: LabelLine[], x: number, ys: number[], anchor: DialAnchor): PlacedText[] {
  return lines.map((l, i) => ({
    x: fx(x),
    y: fx(ys[i]),
    anchor,
    text: l.text,
    fontSize: l.fontSize,
    opacity: l.opacity,
    letterSpacing: l.letterSpacing,
  }))
}

/** 위·아래 배치 — 가운데 정렬. 아래면 표시 밑으로, 위면 표시 위로. */
function placeVertical(
  m: { x: number; y: number },
  lines: LabelLine[],
  w: number,
  below: boolean
): PlacedText[] {
  const x = clamp(m.x, EDGE_PAD + w / 2, DIAL_VIEWBOX.width - EDGE_PAD - w / 2)
  const ys = lines.map((_, i) =>
    below ? m.y + 20 + i * LINE_STEP : m.y - 12 - (lines.length - 1 - i) * LINE_STEP
  )
  return textLines(lines, x, ys, 'middle')
}

/**
 * gen9 배치 규칙을 일반화한 자리 셋(표시 m = 반지름 R+14): 1) 옆(gen9 원래 자리 — 오른쪽은
 * start, 왼쪽은 end, viewBox 끝에 닿으면 끝 고정), 2) 같은 정렬로 표시 위(위 반쪽) · 아래(아래
 * 반쪽)에 쌓기, 3) 가운데 정렬 위·아래. 12·6시 언저리는 3) 하나뿐.
 */
function gen9Candidates(
  m: { x: number; y: number },
  lines: LabelLine[],
  w: number
): PlacedText[][] {
  const sinFromTop = (m.x - CX) / (R + 14) // 12시 기준 시계방향 각의 sin
  const below = m.y > CY
  if (Math.abs(sinFromTop) < 0.3) return [placeVertical(m, lines, w, below)]
  const right = m.x > CX
  let x = right ? m.x + 9 : m.x - 9
  if (right && x + w > DIAL_VIEWBOX.width - EDGE_PAD) x = DIAL_VIEWBOX.width - EDGE_PAD - w
  if (!right && x - w < EDGE_PAD) x = EDGE_PAD + w
  const anchor: DialAnchor = right ? 'start' : 'end'
  const y0 = lines.length === 1 ? m.y + 3.5 : m.y - 8
  return [
    textLines(
      lines,
      x,
      lines.map((_, i) => y0 + i * LINE_STEP),
      anchor
    ),
    textLines(
      lines,
      x,
      lines.map((_, i) =>
        below ? m.y + 20 + i * LINE_STEP : m.y - 12 - (lines.length - 1 - i) * LINE_STEP
      ),
      anchor
    ),
    placeVertical(m, lines, w, below),
  ]
}

/**
 * 가운데에서 단위 방향 (au, av)(절댓값) 로 t 만큼 간 점에 가운데를 둔 반폭 A · 반높이 B 상자가
 * 다이얼 가운데에서 K 만큼 떨어지는 가장 작은 t. 상자까지의 거리는
 * hypot(max(t·au − A, 0), max(t·av − B, 0)) 이고 t 에 대해 줄지 않으므로 = K 의 해가 하나다 —
 * 한 축만 걸리는 경우(x 만 · y 만)를 먼저 보고, 아니면 두 축 모두 걸리는 이차식의 큰 근.
 */
function clearDistance(au: number, av: number, A: number, B: number, K: number): number {
  if (au > 0) {
    const t = (K + A) / au
    if (t * av <= B) return t
  }
  if (av > 0) {
    const t = (K + B) / av
    if (t * au <= A) return t
  }
  const p = A * au + B * av
  return p + Math.sqrt(p * p - (A * A + B * B - K * K))
}

/** 라벨 묶음의 후보 자리 하나 — 점수로 줄 세운 뒤, 살펴볼 때에야 줄(문자열)과 상자를 만든다. */
interface Candidate {
  score: number
  /** 줄마다 어림 폭 — 상자 셈(boxAt)에 쓴다. */
  widths: number[]
  build: () => PlacedText[]
  texts?: PlacedText[]
  boxes?: DialBox[]
  /** 고정 장애물(viewBox · 금지 원 · 표시 · NOW)을 피하는가 — 처음 살펴볼 때 정한다. */
  clear?: boolean
}

/**
 * 고리 둘레 자리 — 표시 각에서 6°씩 양쪽으로 한 바퀴 돌며, 그 방향 반직선 위에 라벨 묶음 상자의
 * 가운데를 두고 금지 원(RING_KEEP_OUT)에 닿지 않는 가장 가까운 거리까지 민다(viewBox 안으로
 * 끝 고정). 오른쪽 반은 start, 왼쪽 반은 end, 12·6시 언저리는 middle 정렬. 점수는 표시에서 묶음
 * 상자까지의 거리 + penalty.
 */
function ringCandidates(
  m: { x: number; y: number },
  lines: LabelLine[],
  widths: number[],
  penalty: number
): Candidate[] {
  const w = Math.max(...widths)
  const first = lines[0].fontSize
  const last = lines[lines.length - 1].fontSize
  const h = (lines.length - 1) * LINE_STEP + first * 0.75 + last * 0.25
  const base = Math.atan2(m.y - CY, m.x - CX)
  const out: Candidate[] = []
  for (let k = 0; k < 60; k++) {
    const step = (k % 2 === 1 ? 1 : -1) * Math.ceil(k / 2) // 0, +1, -1, +2, … , +30
    const a = base + (step * Math.PI) / 30
    const ux = Math.cos(a)
    const uy = Math.sin(a)
    const t = clearDistance(Math.abs(ux), Math.abs(uy), w / 2, h / 2, RING_KEEP_OUT + 0.5)
    const x0 = clamp(CX + t * ux - w / 2, EDGE_PAD, DIAL_VIEWBOX.width - EDGE_PAD - w)
    const y0 = clamp(CY + t * uy - h / 2, EDGE_PAD, DIAL_VIEWBOX.height - EDGE_PAD - h)
    const anchor: DialAnchor = ux > 0.25 ? 'start' : ux < -0.25 ? 'end' : 'middle'
    const x = anchor === 'start' ? x0 : anchor === 'end' ? x0 + w : x0 + w / 2
    const b0 = y0 + first * 0.75
    out.push({
      score: pointDistance(m, { x: x0, y: y0, w, h }) + penalty,
      widths,
      build: () =>
        textLines(
          lines,
          x,
          lines.map((_, i) => b0 + i * LINE_STEP),
          anchor
        ),
    })
  }
  return out
}

/**
 * 표시 하나의 라벨 묶음 — 역할, 색인 n, 줄 배열 꼴들. forms[0] 이 디자인 꼴(gen9), 뒤는 좁은 꼴
 * (낱말을 줄로 나눔) — 3·9시처럼 고리 옆이 좁아 디자인 꼴이 멀리 밀릴 때 표시 곁에 들어간다.
 */
interface LabelGroup {
  role: DialLabelRole
  n: number
  forms: LabelLine[][]
}

/** 좁은 꼴 한 단계마다 더하는 벌점(viewBox 단위) — 디자인 꼴이 이만큼 더 멀 때까지는 디자인 꼴. */
const FORM_PENALTY = 12

/** 상자 여럿을 감싸는 상자. */
function unionBox(boxes: DialBox[]): DialBox {
  let x = Infinity
  let y = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const b of boxes) {
    x = Math.min(x, b.x)
    y = Math.min(y, b.y)
    x1 = Math.max(x1, b.x + b.w)
    y1 = Math.max(y1, b.y + b.h)
  }
  return { x, y, w: x1 - x, h: y1 - y }
}

/**
 * 라벨 묶음들(인생 전환 · 태어난 해)의 자리를 함께 정한다.
 *
 * 후보와 점수 — 디자인 꼴의 gen9 자리 셋은 점수 −1(디자인 원본 자리, 그 순서대로 먼저), 나머지
 * (디자인 꼴의 고리 둘레 자리, 좁은 꼴의 gen9 · 고리 둘레 자리)는 표시에서 묶음 상자까지의 거리 +
 * 꼴 벌점. 받아들이는 자리 — 모든 줄이 viewBox 안, 금지 원(눈금 · 바늘 · 테두리) 밖, 모든
 * 표시(LED · 사각 · 빈 원)와 LABEL_GAP 이상, NOW 와 다른 묶음의 줄과 LABEL_SPACING 이상.
 * 고른 조합 — 점수 합이 가장 작은 것(가지치기 깊이 우선, 같으면 앞 묶음의 앞 후보). 그래서 한
 * 묶음의 좋은 자리가 다른 묶음을 멀리 쫓아내지 않는다. 고리 둘레 후보가 한 바퀴를 다 돌므로 모든
 * 상대 배치(지금 · 태어난 해 · 인생 전환의 60 × 60)에 자리가 있다 — 테스트가 전수로 확인(D23).
 * 그래도 없으면 gen9 첫 자리를 쓴다.
 */
function placeLabelGroups(
  groups: LabelGroup[],
  topIdx: number,
  markers: DialBox[],
  fixed: DialBox[]
): DialText[] {
  const fitsStatic = (b: DialBox) =>
    b.x >= 0 &&
    b.y >= 0 &&
    b.x + b.w <= DIAL_VIEWBOX.width &&
    b.y + b.h <= DIAL_VIEWBOX.height &&
    centreDistance(b) >= RING_KEEP_OUT &&
    markers.every((mk) => !boxesTouch(b, mk, LABEL_GAP)) &&
    fixed.every((f) => !boxesTouch(b, f, LABEL_SPACING))

  const cands = groups.map((g) => {
    const m = pt(g.n, R + 14, topIdx)
    const list = g.forms.flatMap((lines, fi) => {
      const widths = lines.map((l) => estimateWidth(l.text, l.fontSize, l.letterSpacing))
      const w = Math.max(...widths)
      const gen9: Candidate[] = gen9Candidates(m, lines, w).map((texts) => {
        const boxes = texts.map((t, i) => boxAt(t, widths[i]))
        return {
          score: fi === 0 ? -1 : pointDistance(m, unionBox(boxes)) + FORM_PENALTY * fi,
          widths,
          build: () => texts,
          texts,
          boxes,
        }
      })
      return [...gen9, ...ringCandidates(m, lines, widths, FORM_PENALTY * fi)]
    })
    // 안정 정렬 — 점수가 같으면 만든 순서(디자인 꼴 먼저, 표시 각에 가까운 방향 먼저).
    return list.sort((p, q) => p.score - q.score)
  })

  /** 후보를 처음 살펴볼 때 줄과 상자를 만들고 고정 장애물 검사를 한 번만 한다. */
  const isClear = (c: Candidate): boolean => {
    if (c.clear === undefined) {
      c.texts ??= c.build()
      const widths = c.widths
      c.boxes ??= c.texts.map((t, i) => boxAt(t, widths[i]))
      c.clear = c.boxes.every(fitsStatic)
    }
    return c.clear
  }
  // 남은 묶음들이 낼 수 있는 가장 작은 점수 합 — 가지치기 하한(후보는 점수순이라 첫 통과 후보).
  const minScore = cands.map((list) => list.find(isClear)?.score ?? 0)
  const minRest = cands.map((_, gi) => minScore.slice(gi + 1).reduce((a, b) => a + b, 0))

  const best: { score: number; picks: Candidate[] | null } = { score: Infinity, picks: null }
  const picks: Candidate[] = []
  const search = (gi: number, placed: DialBox[], score: number) => {
    if (gi === cands.length) {
      if (score < best.score) Object.assign(best, { score, picks: [...picks] })
      return
    }
    for (const c of cands[gi]) {
      if (score + c.score + minRest[gi] >= best.score) break
      if (!isClear(c)) continue
      const boxes = c.boxes as DialBox[]
      if (boxes.some((b) => placed.some((p) => boxesTouch(b, p, LABEL_SPACING)))) continue
      picks[gi] = c
      search(gi + 1, [...placed, ...boxes], score + c.score)
    }
  }
  search(0, [], 0)
  const chosen = best.picks ?? cands.map((list) => list[0])
  return chosen.flatMap((c, gi) =>
    (c.texts ?? c.build()).map((t) => ({ ...t, role: groups[gi].role }))
  )
}

/** 60갑자 다이얼 모델. 순수 함수 — 시계를 읽지 않는다. */
export function dialModel(input: DialInput): DialModel {
  const lang: Lang = input.locale === 'ko' ? 'ko' : 'en'
  const L = (k: keyof typeof DIAL_LABELS) => DIAL_LABELS[k][lang]

  const p = localPillars(input.nowDate, input.timeZone)
  const top = ganjiIndexOf(p.year.stem, p.year.branch)
  const bornIdx = input.bornYear != null ? ganjiIndex60(input.bornYear) : -1
  const turnIdx = input.turn ? ganjiIndex60(input.turn.year) : -1

  const ticks: DialTick[] = []
  for (let n = 0; n < 60; n++) {
    if (n === top || n === turnIdx) continue
    const major = n % 10 === 0
    const a = pt(n, R - (major ? 16 : 9), top)
    const b = pt(n, R, top)
    ticks.push({ n, major, x1: fx(a.x), y1: fx(a.y), x2: fx(b.x), y2: fx(b.y) })
  }

  const n1 = pt(top, R - 36, top)
  const n2 = pt(top, R + 4, top)
  const led = pt(top, R + 15, top)

  let turn: DialModel['turn'] = null
  if (turnIdx >= 0) {
    const a = pt(turnIdx, R - 22, top)
    const b = pt(turnIdx, R + 4, top)
    const r = pt(turnIdx, R + 14, top)
    turn = {
      n: turnIdx,
      line: { x1: fx(a.x), y1: fx(a.y), x2: fx(b.x), y2: fx(b.y) },
      rect: { x: fx(r.x - 3), y: fx(r.y - 3), size: 6 },
    }
  }

  let born: DialModel['born'] = null
  if (bornIdx >= 0) {
    const b = pt(bornIdx, R + 14, top)
    born = { n: bornIdx, cx: fx(b.x), cy: fx(b.y), r: 3.6 }
  }

  const nowLabel: DialText = {
    x: fx(CX),
    y: '16.0',
    anchor: 'middle',
    text: L('now'),
    fontSize: 13,
    opacity: 1,
    letterSpacing: 1.2,
    role: 'now',
  }
  const labels: DialText[] = [nowLabel]

  // 표시 상자 — 라벨은 어느 표시와도 LABEL_GAP 이상 떨어진다(자기 표시만이 아니라).
  const markers: DialBox[] = [{ x: led.x - 3.6, y: led.y - 3.6, w: 7.2, h: 7.2 }]
  if (turn) {
    markers.push({
      x: Number(turn.rect.x),
      y: Number(turn.rect.y),
      w: turn.rect.size,
      h: turn.rect.size,
    })
  }
  if (born) {
    markers.push({
      x: Number(born.cx) - born.r,
      y: Number(born.cy) - born.r,
      w: born.r * 2,
      h: born.r * 2,
    })
  }

  const groups: LabelGroup[] = []
  if (turn && input.turn) {
    const year = {
      text: String(input.turn.year),
      fontSize: 12.5,
      opacity: 0.86,
      letterSpacing: 0.4,
    }
    const word = (text: string) => ({ text, fontSize: 12, opacity: 0.72, letterSpacing: 0.4 })
    const words = L('lifeTurn').split(' ')
    groups.push({
      role: 'turn',
      n: turnIdx,
      // 디자인 꼴 '2033' / 'LIFE TURN', 좁은 꼴 '2033' / 'LIFE' / 'TURN'.
      forms: [
        [year, word(L('lifeTurn'))],
        ...(words.length > 1 ? [[year, ...words.map(word)]] : []),
      ],
    })
  }
  let bornText = ''
  if (born && input.bornYear != null) {
    const bp = yearPillarOfSajuYear(input.bornYear)
    bornText = `${L('born')} · ${bp.stem}${bp.branch} ${input.bornYear}`
    const line = (text: string) => ({ text, fontSize: 12.5, opacity: 0.86, letterSpacing: 0.6 })
    const ganjiText = `${bp.stem}${bp.branch}`
    groups.push({
      role: 'born',
      n: bornIdx,
      // 디자인 꼴 'BORN · 丁丑 1997', 좁은 꼴 'BORN' / '丁丑 1997', 'BORN' / '丁丑' / '1997'.
      forms: [
        [line(bornText)],
        [line(L('born')), line(`${ganjiText} ${input.bornYear}`)],
        [line(L('born')), line(ganjiText), line(String(input.bornYear))],
      ],
    })
  }
  labels.push(...placeLabelGroups(groups, top, markers, [labelBox(nowLabel)]))

  const ganji = `${p.year.stem}${p.year.branch}`
  const sub = `${p.year.sajuYear} · ${top + 1} / 60`
  const aria = [
    `${L('cycle')}: ${L('now')} ${ganji} ${p.year.sajuYear} (${L('position').replace('{n}', String(top + 1))})`,
    bornText,
    input.turn ? `${L('lifeTurn')} ${input.turn.year}` : '',
  ]
    .filter(Boolean)
    .join(' · ')

  return {
    viewBox: `0 0 ${DIAL_VIEWBOX.width} ${DIAL_VIEWBOX.height}`,
    ring: { cx: CX, cy: CY, r: R + 7 },
    ticks,
    needle: {
      line: { x1: fx(n1.x), y1: fx(n1.y), x2: fx(n2.x), y2: fx(n2.y) },
      led: { cx: fx(led.x), cy: fx(led.y), r: 3.6 },
    },
    born,
    turn,
    labels,
    centre: { ganji, sub },
    now: { stem: p.year.stem, branch: p.year.branch, sajuYear: p.year.sajuYear, index: top },
    ariaLabel: aria,
  }
}
