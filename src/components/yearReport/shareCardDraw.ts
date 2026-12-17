/**
 * 공유 카드(1080×1920) 그리기 — 캔버스 2D 컨텍스트만 쓴다(테스트는 가짜 컨텍스트로 글자를 모은다).
 * 출생 정보는 없다: 그림 이름(엔진 일간 이미지 + 차트 원소) · 만나는 횟수 · 해 막대 · 공유 한 줄뿐.
 */
import type { ShareCardData } from '@/lib/destiny/yearReport/calendarViewTypes'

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
