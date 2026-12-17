'use client'

/* "나, 한 장의 그림" + 공유 카드 — 캔버스(1080×1920)에 그려 이미지로 저장. 출생 정보 없음. */

import { useEffect, useRef, useState } from 'react'
import type { ViewLang, YearCalendarView } from '@/lib/destiny/yearReport/calendarViewTypes'
import { SHARE_H, SHARE_W, drawShareCard } from './shareCardDraw'
import { WhyFold, cx, pick, sealFor } from './ui'
import styles from './yearCalendar.module.css'

export function ShareCanvas({ share, lang }: { share: YearCalendarView['share']; lang: ViewLang }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [ready, setReady] = useState(false)
  const L = (ko: string, en: string) => pick(lang, ko, en)

  useEffect(() => {
    let live = true
    const draw = () => {
      const cv = ref.current
      const ctx = cv?.getContext?.('2d')
      if (!cv || !ctx || !live) return
      cv.width = SHARE_W
      cv.height = SHARE_H
      drawShareCard(ctx, share)
      setReady(true)
    }
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined
    if (fonts?.ready) fonts.ready.then(draw, draw)
    else draw()
    return () => {
      live = false
    }
  }, [share])

  const save = () => {
    const cv = ref.current
    if (!cv) return
    cv.toBlob((blob) => {
      if (!blob) return
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `my-${share.header.match(/\d{4}/)?.[0] ?? 'year'}-card.png`
      document.body.appendChild(a)
      a.click()
      window.setTimeout(() => {
        URL.revokeObjectURL(url)
        a.remove()
      }, 500)
    }, 'image/png')
  }

  return (
    <div className={styles.share}>
      <canvas
        ref={ref}
        width={SHARE_W}
        height={SHARE_H}
        role="img"
        aria-label={`${L('공유 카드', 'Share card')}: ${share.label}. ${share.count}. ${share.line}`}
      />
      <button
        type="button"
        className={cx(styles.btn, styles.primary)}
        onClick={save}
        disabled={!ready}
      >
        {L('카드 저장하기', 'Save the card')}
      </button>
      <p className={styles.fine}>
        {L('이 카드엔 생년월일이 없어요.', 'No birth date on this card.')}
      </p>
    </div>
  )
}

export default function ShareCard({ view }: { view: YearCalendarView }) {
  const { lang, signature: sg } = view
  const L = (ko: string, en: string) => pick(lang, ko, en)
  return (
    <section className={styles.you} id="yr-you" aria-labelledby="yr-you-h">
      <div>
        <p className={styles.kicker}>{L('한 장의 그림으로 보는 나', 'You, in one picture')}</p>
        <p id="yr-you-h" className={styles.sigLabel}>
          {sg.label}
        </p>
        <p className={styles.sigLine}>{sg.line}</p>
        {sg.extra ? <p className={styles.sigExtra}>{sg.extra}</p> : null}
        <WhyFold
          summary={L('어디서 왔나요', 'Where this comes from')}
          rows={[{ label: L('두 쪽', 'Both sides'), text: sg.why, tags: sg.tags }]}
          lang={lang}
        />
      </div>
      <ShareCanvas
        share={{ ...view.share, seal: sealFor(lang, view.share.seal, view.year) }}
        lang={lang}
      />
    </section>
  )
}
