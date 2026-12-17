'use client'

/**
 * 비로그인 방문자용 상담사 첫 화면 안내 — 빈 채팅 자리에 "무엇을 해 주는지 · 진행 순서 ·
 * 예시 질문"을 보여 준다. 예전엔 진입하자마자 로그인 모달 + 생년 모달이 겹쳐 떠 무엇을 하는
 * 곳인지 보기도 전에 막혔다(FX-02). 이제 질문을 먼저 쓰고, 보낼 때 정보 → 가입을 묻는다.
 * 문구는 lib/counselor/guestIntro.ts(ko/en 짝).
 */

import { guestIntroCopy, type GuestIntroKind } from '@/lib/counselor/guestIntro'
import styles from './CounselorGuestIntro.module.css'

interface CounselorGuestIntroProps {
  kind: GuestIntroKind
  lang: 'ko' | 'en'
  /** 예시 질문을 누르면 입력창에 채운다(자동 전송 없음). */
  onPickExample?: (text: string) => void
  /** 궁합 — '두 사람 정보 넣기' 버튼. 없으면 버튼을 숨긴다. */
  onAction?: () => void
}

export default function CounselorGuestIntro({
  kind,
  lang,
  onPickExample,
  onAction,
}: CounselorGuestIntroProps) {
  const copy = guestIntroCopy(kind, lang)
  return (
    <section
      className={styles.intro}
      data-testid="counselor-guest-intro"
      aria-label={copy.headline}
    >
      <h2 className={styles.headline}>{copy.headline}</h2>
      <p className={styles.how}>{copy.how}</p>
      <ol className={styles.steps}>
        {copy.steps.map((s, i) => (
          <li key={i} className={styles.step}>
            <span className={styles.stepNum} aria-hidden="true">
              {i + 1}
            </span>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      {copy.action && onAction && (
        <button type="button" className={styles.action} onClick={onAction}>
          {copy.action}
        </button>
      )}
      {onPickExample && (
        <div className={styles.examples}>
          <p className={styles.examplesLabel}>{copy.examplesLabel}</p>
          <ul className={styles.exampleList}>
            {copy.examples.map((q) => (
              <li key={q}>
                <button type="button" className={styles.example} onClick={() => onPickExample(q)}>
                  {q}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className={styles.note}>{copy.note}</p>
    </section>
  )
}
