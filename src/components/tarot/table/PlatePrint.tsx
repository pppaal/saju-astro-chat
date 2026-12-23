'use client'

// "해 볼 일 하나" 위의 작은 목판 그림. 붉은 바탕에 종이색으로 찍는다. 뜻을 더하지 않는 장식이다.

import { useEffect, useRef } from 'react'
import { loadInkPrint } from '@/lib/tarot/inkDeck/load'
import { INK_REGISTER, pressInk } from '@/lib/tarot/inkDeck/press'
import { INK_CARD_WIDTH, type InkPrintId } from '@/lib/tarot/inkDeck/types'
import { sharpWidth } from './pressed'
import styles from './AnswerScreen.module.css'

const WIDTH = 440

export function PlatePrint({ id }: { readonly id: InkPrintId }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    let live = true
    void loadInkPrint(id).then((print) => {
      if (!live || !print) return
      const scale = sharpWidth(WIDTH) / INK_CARD_WIDTH
      const { ink, tint } = pressInk(print, { scale, inkColor: '#f6efe2', tintColor: '#c8694f' })
      canvas.width = ink.width
      canvas.height = ink.height
      ctx.drawImage(tint, INK_REGISTER[0] * scale, INK_REGISTER[1] * scale)
      ctx.drawImage(ink, 0, 0)
    })
    return () => {
      live = false
    }
  }, [id])
  return <canvas ref={ref} className={styles.print} width={600} height={296} aria-hidden="true" />
}
