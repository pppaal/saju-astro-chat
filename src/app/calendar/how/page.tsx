/* ============================================================
   /calendar/how — 'How the calendar decides' (쉬운 달력 접힘의 링크).
   ───────────────────────────────────────────────────────────
   정적 설명 페이지 — 출생 정보 · 세션을 읽지 않는다. 글은 plainWords.HOW_DECIDES(ko/en 쌍),
   로케일은 서버 로케일을 plainLocale(enabledLocale)로. 표시 규칙(상위 8 · 크기 띠 · 몫 ·
   4-in-10 기준율)은 엔진 · dayEvidence 와 같은 말이다.
   ============================================================ */

import type { Metadata } from 'next'
import { detectServerLocale } from '@/i18n/server'
import { generateLocalizedMetadata } from '@/components/seo/SEO'
import { CALENDAR_OG_IMAGE } from '../birthPageMeta'
import { FirstScreenReady } from '../firstScreen'
import { plainLocale } from '@/lib/calendar-engine/plain/plainCalendar'
import { HOW_DECIDES } from '@/lib/calendar-engine/plain/plainWords'
import styles from '@/components/calendar/fortune/FortuneCalendar.module.css'

// 성장 계획 #5 — 예전엔 정적 metadata 에 canonical 이 없어 루트 canonical('/')을 물려받았고, 제목도
// '· DestinyPal' 을 손으로 붙여 루트 템플릿('%s | DestinyPal')과 모양이 달랐다. 이제 제 경로 canonical,
// 템플릿 제목('How the calendar decides | DestinyPal'), /calendar 의 예시 달 미리보기 그림.
export async function generateMetadata(): Promise<Metadata> {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'
  return generateLocalizedMetadata(
    {
      en: {
        title: 'How the Calendar Picks Your Good Days',
        description:
          'How we mark your good days: the 8 strongest signs of a day, from Korean saju and Western astrology, measured against the rest of your month.',
        keywords: ['destiny calendar', 'how it works', 'saju', 'astrology', 'DestinyPal'],
      },
      ko: {
        title: '달력이 좋은 날을 고르는 방식',
        description:
          '좋은 날은 이렇게 정해요. 하루마다 한국 사주와 서양 점성술에서 가장 강한 신호 8개를 보고, 그달의 다른 날과 견줘요.',
        keywords: ['운세 달력', '작동 방식', '사주', '점성', 'DestinyPal'],
      },
      canonicalUrl: `${baseUrl}/calendar/how`,
      ogImage: CALENDAR_OG_IMAGE,
    },
    await detectServerLocale()
  )
}

export default async function CalendarHowPage() {
  const L = plainLocale(await detectServerLocale())
  const H = HOW_DECIDES
  return (
    <div className={styles.root}>
      <div className={styles.how}>
        <article className={styles.card}>
          <h1>{H.title[L]}</h1>
          <p>{H.intro[L]}</p>
          {H.sections.map((s) => (
            <section key={s.title.en}>
              <h2>{s.title[L]}</h2>
              {s.items && (
                <ul>
                  {s.items.map((it) => (
                    <li key={it.lead.en}>
                      <b>{it.lead[L]}</b> {it.text[L]}
                    </li>
                  ))}
                </ul>
              )}
              {s.paras.map((p) => (
                <p key={p.en.slice(0, 24)}>{p[L]}</p>
              ))}
            </section>
          ))}
          <p className={styles.howBack}>
            <a href="/calendar">{H.back[L]}</a>
          </p>
        </article>
      </div>
      <FirstScreenReady />
    </div>
  )
}
