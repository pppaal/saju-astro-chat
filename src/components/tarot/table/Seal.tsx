'use client'

// "간직함" 도장. 찍을 때마다 같은 모양이라(고정된 난수) 다시 그려도 바뀌지 않는다.

import { useEffect, useRef } from 'react'
import { INK_COLORS, makeCanvas } from '@/lib/tarot/inkDeck/press'
import { seededRandom } from '@/lib/tarot/inkDeck/path'
import { inkSerif } from './fonts'
import { waitForPrintFont } from './pressed'

const SIZE = 112
const SHARP = 3

/** 네 변이 조금씩 흔들리는 네모 → 안쪽 테 → 글자 → 잉크가 덜 묻은 구멍들. */
function stamp(top: string, bottom: string): HTMLCanvasElement {
  const canvas = makeCanvas(SIZE * SHARP, SIZE * SHARP)
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  const random = seededRandom(8)
  const off = () => 4 + random() * 2.4
  ctx.scale(SHARP, SHARP)
  ctx.fillStyle = INK_COLORS.seal
  ctx.beginPath()
  for (let i = 0; i < 44; i++) {
    const side = Math.floor(i / 11)
    const along = (i / 11 - side) * 104
    if (side === 0) ctx.lineTo(4 + along, off())
    else if (side === 1) ctx.lineTo(SIZE - off(), 4 + along)
    else if (side === 2) ctx.lineTo(108 - along, SIZE - off())
    else ctx.lineTo(off(), 108 - along)
  }
  ctx.fill()
  ctx.strokeStyle = ctx.fillStyle = INK_COLORS.stock
  ctx.lineWidth = 2
  ctx.strokeRect(12, 12, 88, 88)
  ctx.textAlign = 'center'
  const family = `${inkSerif.style.fontFamily}, 'Apple SD Gothic Neo', 'Noto Serif KR', serif`
  ctx.font = `500 27px ${family}`
  ctx.fillText(top, SIZE / 2, 50)
  ctx.font = `500 23px ${family}`
  ctx.fillText(bottom, SIZE / 2, 82)
  ctx.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 210; i++) {
    const [x, y] = [random() * SIZE, random() * SIZE]
    const nearEdge = Math.min(x, y, SIZE - x, SIZE - y) < 15
    if (!nearEdge && random() < 0.6) continue
    ctx.globalAlpha = 0.5 + random() * 0.5
    ctx.beginPath()
    ctx.arc(x, y, 0.3 + random() * (nearEdge ? 1.7 : 0.9), 0, 7)
    ctx.fill()
  }
  return canvas
}

export interface SealProps {
  readonly top: string
  readonly bottom: string
  readonly className?: string
}

export function Seal({ top, bottom, className }: SealProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    let live = true
    void waitForPrintFont().then(() => {
      if (live) ctx.drawImage(stamp(top, bottom), 0, 0)
    })
    return () => {
      live = false
    }
  }, [top, bottom])
  return (
    <canvas
      ref={ref}
      className={className}
      width={SIZE * SHARP}
      height={SIZE * SHARP}
      role="img"
      aria-label={`${top}. ${bottom}`}
    />
  )
}
