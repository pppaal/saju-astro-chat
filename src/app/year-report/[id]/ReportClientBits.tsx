'use client'

/* /year-report/[id] 의 작은 클라 조각들 — 로그인 유도, 생성 중 자동 새로고침, 인쇄·공유. */

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetch } from '@/lib/api/ApiClient'
import { useLoginModal } from '@/contexts/LoginModalContext'
import styles from './report.module.css'

type Lang = 'ko' | 'en'
const pick = (lang: Lang, ko: string, en: string) => (lang === 'ko' ? ko : en)

/** 비로그인 — 기존 로그인 모달을 띄우고, 로그인하면 이 페이지(리포트 또는 목록)로 돌아온다. */
export function SignInPrompt({
  lang,
  id,
  back: backPath,
}: {
  lang: Lang
  id?: string
  back?: string
}) {
  const { showLogin } = useLoginModal()
  const back = backPath ?? (id ? `/year-report/${id}` : '/year-report')
  useEffect(() => {
    showLogin(back)
  }, [showLogin, back])
  return (
    <button type="button" className={styles.button} onClick={() => showLogin(back)}>
      {pick(lang, '로그인하고 리포트 보기', 'Sign in to see your report')}
    </button>
  )
}

/**
 * 생성 중 — 서버 상태를 다시 읽는다. 처음 3분은 6초마다(보통 1~2분이면 끝난다), 그 뒤로는 30초마다,
 * 멈춘 시도 정리 시각(staleAt) + 1분까지. 그 시각이 지나 새로고침되면 보기 로더가 정리(실패 + 환불)를
 * 하고 이 페이지가 '돌려드렸어요' 상태로 바뀐다 — 사람이 손으로 새로고침하지 않아도.
 */
export function GeneratingRefresher({ staleAt }: { staleAt: string }) {
  const router = useRouter()
  useEffect(() => {
    const started = Date.now()
    const until = (Date.parse(staleAt) || started + 15 * 60_000) + 60_000
    let t: number | undefined
    const tick = () => {
      router.refresh()
      schedule()
    }
    const schedule = () => {
      const now = Date.now()
      if (now > until) return
      const gap = now - started < 3 * 60_000 ? 6_000 : 30_000
      t = window.setTimeout(tick, Math.min(gap, Math.max(1_000, until - now)))
    }
    schedule()
    return () => window.clearTimeout(t)
  }, [router, staleAt])
  return null
}

/** 인쇄 + 공유(제목 + 엔진 사실 요약 — 입춘 시각·세운·일간 한 줄·눈여겨볼 달. 출생 정보·본문 없음). */
export function ReportActions({ lang, id }: { lang: Lang; id: string }) {
  const [share, setShare] = useState<
    { k: 'idle' } | { k: 'busy' } | { k: 'done'; url: string; copied: boolean } | { k: 'fail' }
  >({ k: 'idle' })

  async function makeShare() {
    if (share.k === 'busy') return
    setShare({ k: 'busy' })
    try {
      const res = await apiFetch(`/api/year-report/${id}/share`, { method: 'POST' })
      const data = (await res.json().catch(() => ({}))) as { url?: string }
      if (!res.ok || !data.url) {
        setShare({ k: 'fail' })
        return
      }
      const url = new URL(data.url, window.location.origin).toString()
      let copied = false
      try {
        await navigator.clipboard.writeText(url)
        copied = true
      } catch {
        /* 복사 권한이 없으면 링크만 보여 준다 */
      }
      setShare({ k: 'done', url, copied })
    } catch {
      setShare({ k: 'fail' })
    }
  }

  return (
    <div className={styles.actions} data-print-hide>
      <button type="button" className={styles.button} onClick={() => window.print()}>
        {pick(lang, '인쇄 / PDF 저장', 'Print / save as PDF')}
      </button>
      <button
        type="button"
        className={styles.buttonGhost}
        onClick={makeShare}
        disabled={share.k === 'busy'}
      >
        {pick(lang, '공유 링크 만들기', 'Create a share link')}
      </button>
      <p className={styles.small}>
        {pick(
          lang,
          '공유 링크에는 제목과 짧은 요약(사주 2027년이 언제 시작하는지, 일간과 올해 기운의 한 줄, 눈여겨볼 달)만 들어가요. 리포트 본문, 생년월일, 출생 시간, 사는 곳은 들어가지 않아요.',
          'A share link shows only the title and a short summary (when the 2027 Saju year starts, one line on the year and your day master, and months to watch) — never the report text, your birth date, your birth time or where you live.'
        )}
      </p>
      {share.k === 'done' && (
        <p className={styles.small}>
          {share.copied ? pick(lang, '링크를 복사했어요: ', 'Link copied: ') : ''}
          <a href={share.url} className={styles.link}>
            {share.url}
          </a>
        </p>
      )}
      {share.k === 'fail' && (
        <p className={styles.small}>
          {pick(lang, '공유 링크를 만들지 못했어요.', 'Couldn’t create a share link.')}
        </p>
      )}
    </div>
  )
}
