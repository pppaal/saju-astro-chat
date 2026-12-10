'use client'

/* /year-report/[id] 의 작은 클라 조각들 — 로그인 유도, 생성 중 자동 새로고침, 인쇄·공유. */

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetch } from '@/lib/api/ApiClient'
import { useLoginModal } from '@/contexts/LoginModalContext'
import styles from './report.module.css'

type Lang = 'ko' | 'en'
const pick = (lang: Lang, ko: string, en: string) => (lang === 'ko' ? ko : en)

/** 비로그인 — 기존 로그인 모달을 띄우고, 로그인하면 이 리포트로 돌아온다. */
export function SignInPrompt({ lang, id }: { lang: Lang; id: string }) {
  const { showLogin } = useLoginModal()
  const back = `/year-report/${id}`
  useEffect(() => {
    showLogin(back)
  }, [showLogin, back])
  return (
    <button type="button" className={styles.button} onClick={() => showLogin(back)}>
      {pick(lang, '로그인하고 리포트 보기', 'Sign in to see your report')}
    </button>
  )
}

/** 생성 중 — 몇 초마다 서버 상태를 다시 읽는다(최대 약 10분). */
export function GeneratingRefresher() {
  const router = useRouter()
  useEffect(() => {
    let n = 0
    const t = window.setInterval(() => {
      n += 1
      if (n > 100) {
        window.clearInterval(t)
        return
      }
      router.refresh()
    }, 6000)
    return () => window.clearInterval(t)
  }, [router])
  return null
}

/** 인쇄 + 공유(제목과 "한눈에" 부분만, 출생 정보 없음). */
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
          '공유 링크에는 제목과 “한눈에 보는 2027” 부분만 들어가요. 생년월일·출생 시간은 들어가지 않아요.',
          'A share link shows only the title and the “at a glance” section — never your birth date or time.'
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
