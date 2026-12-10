'use client'

/**
 * 리포트 → 운명 상담사 연결 CTA. 사주·점성 리포트 / 운흐름 캘린더 / 인생 흐름
 * 하단에 붙어, 저장된 생일(localStorage)을 그대로 실어 상담 채팅으로 이어준다
 * (없으면 그냥 /destiny-counselor 로). 페이지 테마와 무관하게 읽히도록 골드
 * 그라데이션 버튼 + 색 상속 캡션으로 테마 중립 디자인.
 */
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { Sparkles } from 'lucide-react'
import {
  getStoredBirthInfo,
  buildCounselorHref,
  type StoredBirthInfo,
} from '@/app/(main)/birthInfoStorage'
import { trackFunnel, type FunnelEvent } from '@/lib/metrics/trackFunnel'
import { COUNSELOR_DRAFT_PARAM } from '@/lib/counselor/draftParam'
import { firstQuestionsFreeLine, type CounselorSuggestion } from '@/lib/funnel/counselorSuggestions'

interface CounselorCTAProps {
  lang: 'ko' | 'en'
  /** 상담 채팅에 미리 채울 첫 질문(ko/en). */
  question?: { ko: string; en: string }
  /** 퍼널 집계용 이벤트 — 지정 시 CTA 클릭을 비콘으로 보낸다(서버 컴포넌트도 문자열로 전달 가능). */
  funnelEvent?: FunnelEvent
  /**
   * 화면이 *실제로 그린* 사람의 본명. 주면 localStorage 대신 이것을 싣는다 — 캘린더는
   * ?date= override 나 세션 프로필로 그려지는데, CTA 가 localStorage 의 다른 사람을 실어
   * 상담사가 엉뚱한 명식으로 열렸다(캘린더 감사 consistency-10). savedAt 은 무시된다.
   */
  birth?: Omit<StoredBirthInfo, 'savedAt'>
  /**
   * 화면의 엔진 결과에서 뽑은 '추천 첫 질문'(lib/funnel/counselorSuggestions). 누르면 상담사
   * 입력창에 미리 채워질 뿐 자동 전송하지 않는다(?draft=) — 사용자가 직접 보낸다.
   */
  suggestions?: CounselorSuggestion[]
  /** 추천 질문 클릭 퍼널 이벤트(trackFunnel — 다른 상담사 버튼과 같은 비콘). */
  suggestionEvent?: FunnelEvent
}

/** 상담사 링크 — 'send' 는 기존 ?q=(도착 즉시 전송), 'prefill' 은 ?draft=(입력창만 채움). */
export function counselorCtaHref(
  info: StoredBirthInfo | null,
  question: string,
  lang: 'ko' | 'en',
  mode: 'send' | 'prefill' = 'send'
): string {
  if (info) return buildCounselorHref(info, question, lang, undefined, mode)
  const q = question.trim()
  const key = mode === 'prefill' ? COUNSELOR_DRAFT_PARAM : 'q'
  return `/destiny-counselor?lang=${lang}${q ? `&${key}=${encodeURIComponent(q)}` : ''}`
}

export default function CounselorCTA({
  lang,
  question,
  funnelEvent,
  birth,
  suggestions,
  suggestionEvent,
}: CounselorCTAProps) {
  const [stored, setStored] = useState<StoredBirthInfo | null>(null)
  const { status } = useSession()
  useEffect(() => {
    if (!birth) setStored(getStoredBirthInfo())
  }, [birth])
  const info: StoredBirthInfo | null = birth ? { ...birth, savedAt: '' } : stored

  const q = question ? question[lang] : ''
  const href = counselorCtaHref(info, q, lang)
  const chips = (suggestions ?? []).filter((s) => s.text[lang]?.trim()).slice(0, 3)
  // 가입 보너스로 실제 그만큼 질문할 수 있을 때만(firstQuestionsFreeLine) — 보너스는 새
  // 계정에만 주므로 로그인한 사람에겐 말하지 않는다.
  const freeLine = status === 'unauthenticated' ? firstQuestionsFreeLine(lang) : null

  const label = lang === 'ko' ? '운명 상담사에게 물어보기 →' : 'Ask the destiny counselor →'
  const sub =
    lang === 'ko'
      ? '내 사주·별자리를 기억한 채로 바로 대화가 이어져요 · 크레딧으로 이용해요'
      : 'Picks up with your chart already in context · uses credits'

  return (
    <div
      style={{ maxWidth: 660, margin: '12px auto 44px', padding: '0 20px', textAlign: 'center' }}
    >
      <Link
        href={href}
        prefetch={false}
        onClick={funnelEvent ? () => trackFunnel(funnelEvent) : undefined}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '13px 26px',
          borderRadius: 999,
          background: 'linear-gradient(180deg, #b88f43, #a9833b)',
          color: '#fff',
          textDecoration: 'none',
          fontSize: 15,
          fontWeight: 700,
          boxShadow: '0 12px 32px -14px rgba(120, 90, 30, 0.65)',
        }}
      >
        <Sparkles className="w-4 h-4" />
        {label}
      </Link>
      <p style={{ marginTop: 10, fontSize: 12.5, lineHeight: 1.6, opacity: 0.7 }}>{sub}</p>
      {chips.length > 0 && (
        <div style={{ marginTop: 18 }} data-testid="counselor-suggestions">
          <p style={{ fontSize: 12.5, lineHeight: 1.5, opacity: 0.75, margin: '0 0 8px' }}>
            {lang === 'ko' ? '이런 질문으로 시작해 보세요' : 'Or start with one of these'}
          </p>
          <ul
            style={{
              listStyle: 'none',
              padding: 0,
              margin: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 8,
            }}
          >
            {chips.map((s) => (
              <li key={s.id} style={{ maxWidth: '100%' }}>
                <Link
                  href={counselorCtaHref(info, s.text[lang], lang, 'prefill')}
                  prefetch={false}
                  onClick={suggestionEvent ? () => trackFunnel(suggestionEvent) : undefined}
                  data-suggestion-id={s.id}
                  style={{
                    display: 'inline-block',
                    maxWidth: '100%',
                    padding: '8px 14px',
                    borderRadius: 14,
                    border: '1px solid rgba(169, 131, 59, 0.35)',
                    color: 'inherit',
                    textDecoration: 'none',
                    fontSize: 13.5,
                    lineHeight: 1.45,
                    textAlign: 'left',
                  }}
                >
                  {s.text[lang]}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {freeLine && (
        <p
          style={{ marginTop: 12, fontSize: 12.5, lineHeight: 1.6, opacity: 0.75 }}
          data-testid="counselor-free-line"
        >
          {freeLine}
        </p>
      )}
    </div>
  )
}
