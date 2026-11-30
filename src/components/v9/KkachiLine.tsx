/**
 * 까치 한 줄 — 22px 먹 마크 + 세리프 이탤릭 한 줄(긴 문장은 글자를 줄여 한 줄로). 캘린더(오늘 ·
 * 일간)에서 옮겨 온 공용 부품(S1a) — 모양 · 동작은 그대로다. 까치는 빈 상태 · 성공 상태를 데우는
 * 자리에만 쓴다(가격 옆엔 두지 않는다).
 */

import type { CSSProperties } from 'react'
import KkachiMark from '@/components/branding/KkachiMark'
import s from './KkachiLine.module.css'

/**
 * 한 줄의 대략 너비(em) — 글자 종류별 폭의 합. 까치 한 줄 글자 크기를 이 값으로 줄여 문장을 그대로
 * 둔 채 한 줄에 맞춘다(FIX9 C3 · QA VC-11). 폭은 실제 v9Serif 이탤릭(EN) · v9Sans 500(KO)으로 엔진
 * 한 끗 문장 60개를 재서 맞췄다(어림 ÷ 실제 = EN 1.02–1.16, KO 1.04–1.05 — 늘 조금 넉넉). 그래도
 * 넘치면 줄이 바뀔 뿐 글이 잘리지 않는다.
 */
function voiceEm(text: string): number {
  const ko = /[가-힣]/.test(text) // 한국어 줄은 산세리프(.voice:lang(ko))
  let em = 0
  for (const ch of text) {
    if (/[가-힣㄰-㆏一-鿿]/.test(ch)) em += 1
    else if (ch === '—' || ch === '–') em += ko ? 1 : 0.8
    else if (ch === ' ' || /[.,:;’'‘!|·]/.test(ch)) em += ko ? 0.27 : 0.23
    else if (/[mwMW]/.test(ch)) em += 0.62
    else if (/[A-Z]/.test(ch)) em += 0.56
    else if (/[a-z]/.test(ch)) em += 0.39
    else if (/[0-9]/.test(ch)) em += 0.45
    else em += 0.5
  }
  return Math.round(em * 1.04 * 100) / 100
}

/** 까치 한 줄 — 24px 먹 마크 + 세리프 이탤릭 한 줄(긴 문장은 글자를 줄여 한 줄로). */
export default function KkachiLine({ text }: { text: string }) {
  const style = { '--vem': voiceEm(text) } as CSSProperties
  return (
    <div className={s.kk} data-kkachi-line="">
      <KkachiMark size={22} className={s.kkAv} />
      <p className={s.voice} style={style}>
        {text}
      </p>
    </div>
  )
}
