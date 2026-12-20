/**
 * 공유 카드(1080×1920) 그리기 — 캔버스 2D 컨텍스트만 쓴다(테스트는 가짜 컨텍스트로 글자를 모은다).
 * 출생 정보는 없다: 그림 이름(엔진 일간 이미지 + 차트 원소) · 만나는 횟수 · 해 막대 · 공유 한 줄뿐.
 */
import type { ShareCardData, Year2027CardData } from '@/lib/destiny/yearReport/calendarViewTypes'

export const SHARE_W = 1080
export const SHARE_H = 1920

const SANS = '"Hanken Grotesk", system-ui, sans-serif'
const SERIF = '"Newsreader", Georgia, serif'
const CJK = '"Noto Serif KR", serif'

type Ctx = CanvasRenderingContext2D

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r)
  else ctx.rect(x, y, w, h)
}

function wrap(ctx: Ctx, text: string, x: number, y: number, maxW: number, lh: number): number {
  const words = text.split(' ')
  const lines: string[] = []
  let line = ''
  for (const w of words) {
    const t = line ? `${line} ${w}` : w
    if (line && ctx.measureText(t).width > maxW) {
      lines.push(line)
      line = w
    } else line = t
  }
  lines.push(line)
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh))
  return lines.length
}

/** 한 줄에 들어갈 때까지 글자를 줄여 쓴다(최소 60%). */
function fitText(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  maxW: number,
  px: number,
  font: (px: number) => string
) {
  let size = px
  ctx.font = font(size)
  while (size > px * 0.6 && ctx.measureText(text).width > maxW) {
    size -= 4
    ctx.font = font(size)
  }
  ctx.fillText(text, x, y)
}

/** 차트 원소 — 아래쪽 무늬. */
function drawChart(ctx: Ctx, kind: string | null, cx: number, cy: number) {
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 9
  if (kind === 'water') {
    ctx.strokeStyle = '#7FB2FF'
    for (let r = 0; r < 3; r++) {
      ctx.beginPath()
      const y = cy + 120 + r * 38
      const x0 = cx - 210
      ctx.moveTo(x0, y)
      for (let k = 0; k < 6; k++)
        ctx.quadraticCurveTo(x0 + k * 70 + 35, y + (k % 2 ? 16 : -16), x0 + (k + 1) * 70, y)
      ctx.globalAlpha = 1 - r * 0.25
      ctx.stroke()
    }
  } else if (kind === 'air') {
    ctx.strokeStyle = '#BFE6D8'
    const rows: Array<[number, number, number]> = [
      [-190, 120, 260],
      [-120, 165, 300],
      [-200, 210, 220],
    ]
    rows.forEach(([dx, dy, w], i) => {
      ctx.globalAlpha = 1 - i * 0.22
      ctx.beginPath()
      const x = cx + dx
      const y = cy + dy
      ctx.moveTo(x, y)
      ctx.lineTo(x + w, y)
      ctx.arc(x + w, y - 26, 26, Math.PI / 2, -Math.PI / 1.1, true)
      ctx.stroke()
    })
  } else if (kind === 'fire') {
    ctx.strokeStyle = '#FFB07A'
    for (let r = 0; r < 2; r++) {
      ctx.globalAlpha = 1 - r * 0.3
      ctx.beginPath()
      const y = cy + 150 + r * 50
      ctx.moveTo(cx - 220, y)
      for (let k = 0; k < 8; k++) ctx.lineTo(cx - 220 + (k + 0.5) * 55, y + (k % 2 ? 0 : -34))
      ctx.lineTo(cx + 220, y)
      ctx.stroke()
    }
  } else if (kind === 'earth') {
    ctx.strokeStyle = '#D9C39A'
    for (let r = 0; r < 3; r++) {
      ctx.globalAlpha = 1 - r * 0.25
      ctx.beginPath()
      const y = cy + 125 + r * 40
      ctx.moveTo(cx - 230 + r * 30, y)
      ctx.lineTo(cx + 230 - r * 30, y)
      ctx.stroke()
    }
  }
  ctx.restore()
}

/** 일간 이미지 — 위쪽 그림. */
function drawSaju(ctx: Ctx, kind: string | null, cx: number, cy: number) {
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  switch (kind) {
    case 'candle': {
      ctx.fillStyle = '#F4F1EA'
      rr(ctx, cx - 34, cy - 40, 68, 150, 8)
      ctx.fill()
      ctx.strokeStyle = '#2A2740'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(cx, cy - 40)
      ctx.lineTo(cx, cy - 62)
      ctx.stroke()
      const g = ctx.createRadialGradient(cx, cy - 110, 10, cx, cy - 110, 140)
      g.addColorStop(0, 'rgba(255,170,80,.35)')
      g.addColorStop(1, 'rgba(255,170,80,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(cx, cy - 110, 140, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#FF8A3D'
      ctx.beginPath()
      ctx.moveTo(cx, cy - 190)
      ctx.bezierCurveTo(cx + 40, cy - 130, cx + 36, cy - 72, cx, cy - 64)
      ctx.bezierCurveTo(cx - 36, cy - 72, cx - 40, cy - 130, cx, cy - 190)
      ctx.fill()
      ctx.fillStyle = '#FFD36B'
      ctx.beginPath()
      ctx.moveTo(cx, cy - 150)
      ctx.bezierCurveTo(cx + 18, cy - 112, cx + 16, cy - 80, cx, cy - 74)
      ctx.bezierCurveTo(cx - 16, cy - 80, cx - 18, cy - 112, cx, cy - 150)
      ctx.fill()
      break
    }
    case 'sun': {
      ctx.fillStyle = '#FFC15A'
      ctx.beginPath()
      ctx.arc(cx, cy - 60, 80, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = '#FFC15A'
      ctx.lineWidth = 10
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2
        ctx.beginPath()
        ctx.moveTo(cx + Math.cos(a) * 110, cy - 60 + Math.sin(a) * 110)
        ctx.lineTo(cx + Math.cos(a) * 145, cy - 60 + Math.sin(a) * 145)
        ctx.stroke()
      }
      break
    }
    case 'tree': {
      ctx.fillStyle = '#8A6A4A'
      rr(ctx, cx - 18, cy - 40, 36, 150, 6)
      ctx.fill()
      ctx.fillStyle = '#7BC47F'
      for (const [dx, dy, r] of [
        [0, -120, 95],
        [-70, -70, 70],
        [70, -70, 70],
      ] as const) {
        ctx.beginPath()
        ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2)
        ctx.fill()
      }
      break
    }
    case 'vine': {
      ctx.strokeStyle = '#7BC47F'
      ctx.lineWidth = 10
      ctx.beginPath()
      ctx.moveTo(cx, cy + 100)
      ctx.bezierCurveTo(cx - 90, cy + 20, cx + 90, cy - 60, cx, cy - 170)
      ctx.stroke()
      ctx.fillStyle = '#A8DDA0'
      for (const [dx, dy, a] of [
        [-40, 40, -0.6],
        [35, -30, 0.6],
        [-25, -110, -0.5],
      ] as const) {
        ctx.save()
        ctx.translate(cx + dx, cy + dy)
        ctx.rotate(a)
        ctx.beginPath()
        ctx.ellipse(0, 0, 44, 20, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
      break
    }
    case 'mountain': {
      ctx.fillStyle = '#C9B48A'
      ctx.beginPath()
      ctx.moveTo(cx - 200, cy + 90)
      ctx.lineTo(cx - 40, cy - 150)
      ctx.lineTo(cx + 120, cy + 90)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#A8916A'
      ctx.beginPath()
      ctx.moveTo(cx - 30, cy + 90)
      ctx.lineTo(cx + 90, cy - 70)
      ctx.lineTo(cx + 210, cy + 90)
      ctx.closePath()
      ctx.fill()
      break
    }
    case 'field': {
      ctx.fillStyle = '#C9B48A'
      ctx.beginPath()
      ctx.ellipse(cx, cy + 60, 220, 90, 0, Math.PI, 0)
      ctx.fill()
      ctx.strokeStyle = '#8E7A55'
      ctx.lineWidth = 6
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath()
        ctx.moveTo(cx + i * 40, cy - 20)
        ctx.lineTo(cx + i * 70, cy + 60)
        ctx.stroke()
      }
      break
    }
    case 'blade': {
      ctx.fillStyle = '#C9CED6'
      ctx.strokeStyle = '#8D95A3'
      ctx.lineWidth = 6
      ctx.beginPath()
      ctx.moveTo(cx, cy - 200)
      ctx.lineTo(cx + 28, cy - 150)
      ctx.lineTo(cx + 28, cy + 40)
      ctx.lineTo(cx - 28, cy + 40)
      ctx.lineTo(cx - 28, cy - 150)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#8D95A3'
      rr(ctx, cx - 80, cy + 40, 160, 20, 8)
      ctx.fill()
      rr(ctx, cx - 14, cy + 60, 28, 60, 6)
      ctx.fill()
      break
    }
    case 'gem': {
      ctx.fillStyle = '#DDE8FF'
      ctx.strokeStyle = '#8FA8E8'
      ctx.lineWidth = 6
      ctx.beginPath()
      ctx.moveTo(cx - 60, cy - 150)
      ctx.lineTo(cx + 60, cy - 150)
      ctx.lineTo(cx + 110, cy - 95)
      ctx.lineTo(cx, cy + 60)
      ctx.lineTo(cx - 110, cy - 95)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(cx - 110, cy - 95)
      ctx.lineTo(cx + 110, cy - 95)
      ctx.moveTo(cx - 60, cy - 150)
      ctx.lineTo(cx - 35, cy - 95)
      ctx.lineTo(cx, cy + 60)
      ctx.moveTo(cx + 60, cy - 150)
      ctx.lineTo(cx + 35, cy - 95)
      ctx.lineTo(cx, cy + 60)
      ctx.stroke()
      break
    }
    case 'river': {
      ctx.strokeStyle = '#7FB2FF'
      ctx.lineWidth = 34
      ctx.beginPath()
      ctx.moveTo(cx - 60, cy - 190)
      ctx.bezierCurveTo(cx + 120, cy - 120, cx - 140, cy - 20, cx + 40, cy + 80)
      ctx.stroke()
      break
    }
    case 'rain': {
      ctx.fillStyle = '#9CC3FF'
      for (const [dx, dy] of [
        [-80, -140],
        [20, -170],
        [100, -110],
        [-30, -60],
        [70, -20],
      ] as const) {
        const x = cx + dx
        const y = cy + dy
        ctx.beginPath()
        ctx.moveTo(x, y - 36)
        ctx.bezierCurveTo(x + 24, y - 4, x + 20, y + 22, x, y + 22)
        ctx.bezierCurveTo(x - 20, y + 22, x - 24, y - 4, x, y - 36)
        ctx.fill()
      }
      break
    }
    default: {
      ctx.fillStyle = '#B9B4C9'
      ctx.beginPath()
      ctx.arc(cx, cy - 60, 70, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}

export function drawShareCard(ctx: Ctx, S: ShareCardData): void {
  const W = SHARE_W
  const H = SHARE_H
  ctx.fillStyle = '#17152A'
  ctx.fillRect(0, 0, W, H)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#B9B4C9'
  ctx.font = `600 34px ${SANS}`
  ctx.fillText(S.header, 80, 120)
  ctx.fillStyle = '#C8352B'
  rr(ctx, W - 180, 66, 100, 100, 16)
  ctx.fill()
  ctx.fillStyle = '#fff'
  // 인장 — KO 는 간지 한자(세리프 한글 글꼴), EN 은 해 숫자 두 줄(sealFor)이라 산세리프로.
  ctx.font = `700 40px ${/[^ -~]/.test(S.seal.join('')) ? CJK : SANS}`
  ctx.textAlign = 'center'
  ctx.fillText(S.seal[0], W - 130, 112)
  ctx.fillText(S.seal[1], W - 130, 154)
  drawChart(ctx, S.icon.chart, W / 2, 560)
  drawSaju(ctx, S.icon.saju, W / 2, 560)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#F4F1EA'
  fitText(ctx, S.label, W / 2, 940, 960, 104, (px) => `italic 500 ${px}px ${SERIF}`)
  ctx.fillStyle = '#B9B4C9'
  fitText(ctx, S.sub, W / 2, 1010, 960, 42, (px) => `500 ${px}px ${SANS}`)
  ctx.fillStyle = '#F4F1EA'
  ctx.font = `600 46px ${SANS}`
  wrap(ctx, S.count, W / 2, 1160, 900, 60)
  // 해 막대 — 입춘에서 다음 입춘까지
  const x0 = 90
  const bw = W - 180
  const by = 1260
  ctx.fillStyle = 'rgba(255,255,255,.10)'
  rr(ctx, x0, by, bw, 46, 12)
  ctx.fill()
  for (const b of S.bars) {
    ctx.fillStyle = b.tone === 'clear' ? '#9C94F2' : '#5F589E'
    rr(ctx, x0 + b.a * bw, by, Math.max(14, (b.b - b.a) * bw), 46, 8)
    ctx.fill()
  }
  ctx.fillStyle = '#B9B4C9'
  ctx.font = `600 26px ${SANS}`
  for (const t of S.ticks) ctx.fillText(t.label, x0 + t.x * bw, by + 86)
  ctx.textAlign = 'left'
  ctx.font = `500 28px ${SANS}`
  ctx.fillStyle = '#9C94F2'
  ctx.fillRect(x0, by + 120, 26, 20)
  ctx.fillStyle = '#B9B4C9'
  ctx.fillText(S.legend.clear, x0 + 38, by + 140)
  ctx.fillStyle = '#5F589E'
  ctx.fillRect(x0 + 160, by + 120, 26, 20)
  ctx.fillStyle = '#B9B4C9'
  ctx.fillText(S.legend.mixed, x0 + 198, by + 140)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#F4F1EA'
  ctx.font = `700 70px ${SANS}`
  wrap(ctx, S.line, W / 2, 1580, 920, 84)
  ctx.fillStyle = '#8F89A6'
  ctx.font = `500 30px ${SANS}`
  ctx.fillText(S.footer, W / 2, H - 90)
  ctx.textAlign = 'left'
}

// ── 무료 'My 2027' 카드(성장 계획 #5) ───────────────────────────────────────────────
// 미리보기에 보이는 값만 그린다: 내 시간의 사주 새해 · 그 주 · 첫 중요한 몇 주 · 해 막대 자리 · 공유 한 줄 ·
// 'Find yours free · destinypal.com/2027'. 이름 · 출생 정보 · 가격 · 만나는 횟수는 없다.

export type Year2027CardFormat = 'story' | 'feed'

export const Y27_CARD_SIZE: Record<Year2027CardFormat, { w: number; h: number }> = {
  story: { w: 1080, h: 1920 },
  feed: { w: 1080, h: 1350 },
}

const Y27 = {
  bg: '#1E1C2B',
  ink: '#F4F1EA',
  sub: '#B9B4C9',
  soft: '#D9D4E6',
  violet: '#9C94F2',
  gray: '#6F6A80',
  red: '#C8352B',
  dark: '#17152A',
}

interface Y27Layout {
  pad: number
  seal: number
  headerY: number
  headerPx: number
  subY: number
  subPx: number
  kickerY: number
  kickerPx: number
  dateY: number
  timeY: number
  bigPx: number
  ipchunY: number
  ipchunPx: number
  ipchunLh: number
  weekY: number
  weekH: number
  lineY: number | null
  boxY: number
  boxH: number
  boxKickerPx: number
  rangePx: number
  chipPx: number
  boxLinePx: number
  boxLineLh: number
  footerY: number
  footerPx: number
}

const Y27_LAYOUT: Record<Year2027CardFormat, Y27Layout> = {
  story: {
    pad: 92,
    seal: 104,
    headerY: 150,
    headerPx: 38,
    subY: 198,
    subPx: 26,
    kickerY: 345,
    kickerPx: 40,
    dateY: 465,
    timeY: 585,
    bigPx: 118,
    ipchunY: 675,
    ipchunPx: 42,
    ipchunLh: 56,
    weekY: 795,
    weekH: 200,
    lineY: 1085,
    boxY: 1158,
    boxH: 575,
    boxKickerPx: 30,
    rangePx: 92,
    chipPx: 54,
    boxLinePx: 34,
    boxLineLh: 46,
    footerY: 1818,
    footerPx: 38,
  },
  feed: {
    pad: 80,
    seal: 88,
    headerY: 120,
    headerPx: 34,
    subY: 162,
    subPx: 23,
    kickerY: 262,
    kickerPx: 34,
    dateY: 352,
    timeY: 448,
    bigPx: 92,
    ipchunY: 516,
    ipchunPx: 34,
    ipchunLh: 44,
    weekY: 596,
    weekH: 150,
    lineY: null,
    boxY: 782,
    boxH: 470,
    boxKickerPx: 26,
    rangePx: 74,
    chipPx: 44,
    boxLinePx: 30,
    boxLineLh: 40,
    footerY: 1305,
    footerPx: 34,
  },
}

function spacing(ctx: Ctx, px: number) {
  try {
    ;(ctx as Ctx & { letterSpacing?: string }).letterSpacing = `${px}px`
  } catch {
    /* 오래된 브라우저 — 글자 사이 없이 */
  }
}

export function drawYear2027Card(
  ctx: Ctx,
  D: Year2027CardData,
  seal: [string, string],
  format: Year2027CardFormat
): void {
  const { w: W, h: H } = Y27_CARD_SIZE[format]
  const Lo = Y27_LAYOUT[format]
  const x0 = Lo.pad
  const inner = W - Lo.pad * 2

  // 바탕 — 짙은 보라 + 오른쪽 위 은은한 빛.
  ctx.fillStyle = Y27.bg
  ctx.fillRect(0, 0, W, H)
  const glow = ctx.createRadialGradient(W, 0, 40, W, 0, W * 0.9)
  glow.addColorStop(0, 'rgba(110,104,170,.32)')
  glow.addColorStop(1, 'rgba(110,104,170,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'

  // 머리 — 붉은 인장 + 'MY 2027 · FIRE GOAT YEAR' + 'KOREAN SAJU + MY WESTERN BIRTH CHART'.
  const sealTop = Lo.headerY - Lo.seal * 0.6
  ctx.fillStyle = Y27.red
  rr(ctx, x0, sealTop, Lo.seal, Lo.seal, 16)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.textAlign = 'center'
  ctx.font = `500 ${Math.round(Lo.seal * 0.42)}px ${/[^ -~]/.test(seal.join('')) ? CJK : SERIF}`
  ctx.fillText(seal[0], x0 + Lo.seal / 2, sealTop + Lo.seal * 0.45)
  ctx.fillText(seal[1], x0 + Lo.seal / 2, sealTop + Lo.seal * 0.85)
  ctx.textAlign = 'left'
  const hx = x0 + Lo.seal + 28
  ctx.fillStyle = Y27.ink
  spacing(ctx, 6)
  fitText(
    ctx,
    D.header,
    hx,
    Lo.headerY,
    W - hx - Lo.pad,
    Lo.headerPx,
    (px) => `700 ${px}px ${SANS}`
  )
  ctx.fillStyle = Y27.sub
  spacing(ctx, 3)
  fitText(ctx, D.sub, hx, Lo.subY, W - hx - Lo.pad, Lo.subPx, (px) => `600 ${px}px ${SANS}`)
  spacing(ctx, 0)

  // 사주 새해 — 'My Korean new year' / 'Wed Feb 3,' / '8:46 PM ET'.
  ctx.fillStyle = Y27.sub
  ctx.font = `500 ${Lo.kickerPx}px ${SANS}`
  ctx.fillText(D.kicker, x0, Lo.kickerY)
  ctx.fillStyle = Y27.ink
  fitText(ctx, D.date, x0, Lo.dateY, inner, Lo.bigPx, (px) => `700 ${px}px ${SANS}`)
  ctx.fillStyle = Y27.violet
  fitText(ctx, D.time, x0, Lo.timeY, inner, Lo.bigPx, (px) => `700 ${px}px ${SANS}`)
  ctx.fillStyle = '#E6E1EF'
  ctx.font = `400 ${Lo.ipchunPx}px ${SERIF}`
  wrap(ctx, D.ipchun, x0, Lo.ipchunY, inner, Lo.ipchunLh)

  // 그 주 — 일요일부터 7칸, 새해 칸은 붉게, 음력설은 동그라미.
  const gap = 11
  const cw = (inner - gap * 6) / 7
  const ch = Lo.weekH
  D.week.forEach((c, i) => {
    const cx = x0 + i * (cw + gap)
    ctx.fillStyle = c.kind === 'ny' ? 'rgba(200,53,43,.22)' : 'rgba(255,255,255,.06)'
    rr(ctx, cx, Lo.weekY, cw, ch, 18)
    ctx.fill()
    const mid = cx + cw / 2
    ctx.textAlign = 'center'
    ctx.fillStyle = Y27.sub
    ctx.font = `600 ${Math.round(ch * 0.12)}px ${SANS}`
    ctx.fillText(c.dow, mid, Lo.weekY + ch * 0.2)
    const ny = Lo.weekY + ch * 0.46
    const r = ch * 0.19
    if (c.kind === 'ny') {
      ctx.fillStyle = Y27.red
      ctx.beginPath()
      ctx.arc(mid, ny, r, 0, Math.PI * 2)
      ctx.fill()
    } else if (c.kind === 'lny') {
      ctx.strokeStyle = Y27.soft
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(mid, ny, r, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.fillStyle = c.kind === 'ny' ? '#fff' : Y27.ink
    ctx.font = `600 ${Math.round(ch * 0.22)}px ${SANS}`
    ctx.fillText(String(c.day), mid, ny + ch * 0.08)
    if (c.note) {
      ctx.fillStyle = c.kind === 'ny' ? '#fff' : Y27.soft
      ctx.font = `500 ${Math.round(ch * 0.105)}px ${SANS}`
      const words = c.note.split(' ')
      const half = Math.ceil(words.length / 2)
      const lines =
        c.note.length > 9 ? [words.slice(0, half).join(' '), words.slice(half).join(' ')] : [c.note]
      lines.forEach((l, k) => ctx.fillText(l, mid, Lo.weekY + ch * (0.76 + k * 0.125)))
    }
    ctx.textAlign = 'left'
  })

  // 공유 한 줄(템플릿) — 스토리만.
  if (Lo.lineY != null) {
    ctx.fillStyle = '#CFC9DF'
    ctx.font = `italic 400 ${Lo.ipchunPx}px ${SERIF}`
    wrap(ctx, D.line, x0, Lo.lineY, inner, Lo.ipchunLh)
  }

  // 첫 중요한 몇 주 상자 — 날짜 · 삶의 쪽 칩 · 한 줄 · 해 막대 · 달 글자 · 막대 설명.
  const bx = x0
  const by = Lo.boxY
  const bw = inner
  ctx.fillStyle = 'rgba(255,255,255,.05)'
  rr(ctx, bx, by, bw, Lo.boxH, 32)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,.12)'
  ctx.lineWidth = 2
  rr(ctx, bx, by, bw, Lo.boxH, 32)
  ctx.stroke()
  const px = bx + 56
  const pw = bw - 112
  let y = by + Lo.boxKickerPx + 52
  if (D.first) {
    ctx.fillStyle = Y27.sub
    spacing(ctx, 4)
    ctx.font = `600 ${Lo.boxKickerPx}px ${SANS}`
    ctx.fillText(D.first.kicker, px, y)
    spacing(ctx, 0)
    y += Lo.rangePx + 18
    ctx.font = `700 ${Lo.chipPx}px ${SANS}`
    const chipW = ctx.measureText(D.first.area).width + 48
    ctx.fillStyle = Y27.ink
    fitText(ctx, D.first.range, px, y, pw - chipW - 24, Lo.rangePx, (p) => `700 ${p}px ${SANS}`)
    const rangeW = Math.min(ctx.measureText(D.first.range).width, pw - chipW - 24)
    const chipX = px + rangeW + 24
    const chipH = Lo.chipPx * 1.42
    ctx.fillStyle = Y27.violet
    rr(ctx, chipX, y - chipH * 0.78, chipW, chipH, 12)
    ctx.fill()
    ctx.fillStyle = Y27.dark
    ctx.font = `700 ${Lo.chipPx}px ${SANS}`
    ctx.fillText(D.first.area, chipX + 24, y)
    y += Lo.boxLineLh + 26
    ctx.fillStyle = Y27.soft
    ctx.font = `500 ${Lo.boxLinePx}px ${SANS}`
    y += (wrap(ctx, D.first.line, px, y, pw, Lo.boxLineLh) - 1) * Lo.boxLineLh
    y += Lo.boxLineLh
  }
  const barH = Math.round(Lo.boxLinePx * 1.3)
  ctx.fillStyle = 'rgba(255,255,255,.10)'
  rr(ctx, px, y, pw, barH, barH / 2)
  ctx.fill()
  for (const b of D.bars) {
    ctx.fillStyle = b.lit ? Y27.violet : Y27.gray
    rr(ctx, px + b.a * pw, y, Math.max(barH, (b.b - b.a) * pw), barH, barH / 2)
    ctx.fill()
  }
  y += barH + Lo.boxLinePx + 8
  ctx.fillStyle = Y27.sub
  ctx.font = `600 ${Math.round(Lo.boxLinePx * 0.78)}px ${SANS}`
  ctx.textAlign = 'center'
  // 달 머리글은 그 달 시작 조금 뒤에 — 끝 칸(다음 해 2월 첫날, x≈1)은 붙어 보여 뺀다.
  for (const t of D.ticks) if (t.x <= 0.95) ctx.fillText(t.label, px + (t.x + 0.02) * pw, y)
  ctx.textAlign = 'left'
  y += Lo.boxLineLh
  ctx.font = `500 ${Math.round(Lo.boxLinePx * 0.82)}px ${SANS}`
  wrap(ctx, D.caption, px, y, pw, Math.round(Lo.boxLineLh * 0.85))

  // 바닥 — 'Find yours free' · 'destinypal.com/2027'.
  ctx.fillStyle = Y27.ink
  ctx.font = `700 ${Lo.footerPx}px ${SANS}`
  ctx.fillText(D.footer.left, x0, Lo.footerY)
  ctx.fillStyle = Y27.sub
  ctx.font = `500 ${Math.round(Lo.footerPx * 0.9)}px ${SANS}`
  ctx.textAlign = 'right'
  ctx.fillText(D.footer.right, W - Lo.pad, Lo.footerY)
  ctx.textAlign = 'left'
}
