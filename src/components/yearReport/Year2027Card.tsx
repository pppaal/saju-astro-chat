'use client'

/*
 * 무료 'My 2027' 카드(성장 계획 #5 · 주인 결정: 무료 미리보기에서 무료) — 버튼을 누르면 화면 밖 캔버스에
 * 스토리(1080×1920) 또는 피드(1080×1350)로 그려 PNG 로 넘긴다. 휴대폰은 공유 시트(파일 + 맨 /2027 링크,
 * utm_source=share&utm_medium=y27_card), 아니면 내려받기. 글은 엔진 값 + 템플릿뿐(모델 호출 없음).
 * 카드엔 이름 · 생년월일 · 출생 시각 · 출생지 · 가격이 없다. 퍼널 year.card_saved 는 저장 · 공유가 끝났을 때 한 번.
 */

import { useRef, useState } from 'react'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import {
  Y27_CARD_PATH,
  type ViewLang,
  type Year2027CardData,
} from '@/lib/destiny/yearReport/calendarViewTypes'
import { Y27_CARD_SIZE, drawYear2027Card, type Year2027CardFormat } from './shareCardDraw'
import { cx, pick } from './ui'
import styles from './yearCalendar.module.css'

export type CardSaveOutcome = 'shared' | 'downloaded' | 'aborted' | 'failed'

/** 카드 공유 링크(절대) — 맨 /2027 + 공유 꼬리표. 출생 쿼리는 붙지 않는다. */
export function y27CardUrl(origin: string): string {
  return `${origin.replace(/\/$/, '')}${Y27_CARD_PATH}`
}

function toBlob(cv: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      cv.toBlob((b) => resolve(b), 'image/png')
    } catch {
      resolve(null)
    }
  })
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  window.setTimeout(() => {
    URL.revokeObjectURL(url)
    a.remove()
  }, 500)
}

/** 그리고 넘기기 — 휴대폰 공유 시트(파일)가 되면 시트, 아니면 내려받기. */
export async function saveYear2027Card(
  card: Year2027CardData,
  seal: [string, string],
  format: Year2027CardFormat
): Promise<CardSaveOutcome> {
  const fonts = typeof document !== 'undefined' ? document.fonts : undefined
  if (fonts?.ready) await fonts.ready.catch(() => undefined)
  const { w, h } = Y27_CARD_SIZE[format]
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const ctx = cv.getContext('2d')
  if (!ctx) return 'failed'
  drawYear2027Card(ctx, card, seal, format)
  const blob = await toBlob(cv)
  if (!blob) return 'failed'
  const name = `${card.fileBase}-${format}.png`
  const file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null
  const nav = typeof navigator !== 'undefined' ? navigator : undefined
  if (file && nav?.canShare?.({ files: [file] }) && typeof nav.share === 'function') {
    try {
      await nav.share({ files: [file], text: card.line, url: y27CardUrl(window.location.origin) })
      return 'shared'
    } catch (err) {
      if ((err as { name?: string } | null)?.name === 'AbortError') return 'aborted'
    }
  }
  download(blob, name)
  return 'downloaded'
}

export default function Year2027Card({
  card,
  seal,
  lang,
}: {
  card: Year2027CardData
  seal: [string, string]
  lang: ViewLang
}) {
  const L = (ko: string, en: string) => pick(lang, ko, en)
  const [format, setFormat] = useState<Year2027CardFormat>('story')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const busyRef = useRef(false)

  const save = async () => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setMsg(null)
    try {
      const out = await saveYear2027Card(card, seal, format)
      if (out === 'shared' || out === 'downloaded') {
        trackFunnel('year.card_saved')
        if (out === 'downloaded') setMsg(L('카드를 저장했어요.', 'Card saved.'))
      } else if (out === 'failed') {
        setMsg(
          L('카드를 만들지 못했어요. 다시 시도해 주세요.', "Couldn't make the card. Try again.")
        )
      }
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const sizes: Array<{ id: Year2027CardFormat; label: string }> = [
    { id: 'story', label: L('스토리', 'Story') },
    { id: 'feed', label: L('게시물', 'Post') },
  ]

  return (
    <section className={styles.cardSave} aria-label={L('나의 2027 카드', 'My 2027 card')}>
      <button
        type="button"
        className={cx(styles.btn, styles.primary, styles.big)}
        data-testid="y27-card-save"
        onClick={() => void save()}
        disabled={busy}
        aria-busy={busy || undefined}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path
            d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5zM4 15l4.5-4.5 4 4 2.5-2.5L20 17"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {busy
          ? L('카드를 만드는 중…', 'Making your card…')
          : L('내 2027 카드 저장', 'Save my 2027 card')}
      </button>
      <div className={styles.cardSizes} role="group" aria-label={L('카드 크기', 'Card size')}>
        {sizes.map((s) => (
          <button
            key={s.id}
            type="button"
            className={cx(styles.sizeBtn, format === s.id && styles.sizeOn)}
            aria-pressed={format === s.id}
            onClick={() => setFormat(s.id)}
          >
            {s.label}
          </button>
        ))}
      </div>
      <p className={styles.fine} data-testid="y27-card-note">
        {L(
          '무료예요. 카드에는 이름도 생년월일도 없어요.',
          'Free. No name or birth date on the card.'
        )}
      </p>
      {msg ? (
        <p className={styles.fine} role="status">
          {msg}
        </p>
      ) : null}
    </section>
  )
}
