/* ============================================================
   /calendar/how — 'How the calendar decides' (쉬운 달력 접힘의 링크).
   ───────────────────────────────────────────────────────────
   정적 설명 페이지 — 출생 정보 · 세션을 읽지 않는다. 글은 plainWords.HOW_DECIDES(ko/en 쌍),
   로케일은 서버 로케일을 plainLocale(enabledLocale)로. 표시 규칙(상위 8 · 크기 띠 · 몫 ·
   4-in-10 기준율)은 엔진 · dayEvidence 와 같은 말이다.
   ============================================================ */

import type { Metadata } from 'next'
import { detectServerLocale } from '@/i18n/server'
import { plainLocale } from '@/lib/calendar-engine/plain/plainCalendar'
import { HOW_DECIDES } from '@/lib/calendar-engine/plain/plainWords'
import styles from '@/components/calendar/fortune/FortuneCalendar.module.css'

export const metadata: Metadata = {
  title: 'How the calendar decides · DestinyPal',
  description:
    'How the DestinyPal fortune calendar sets each mark: the 8 strongest signals, fixed size bands, and the saju and astrology share.',
}

export default async function CalendarHowPage() {
  const L = plainLocale(await detectServerLocale())
  const H = HOW_DECIDES
  return (
    <div className={styles.root}>
      <main className={styles.how}>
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
      </main>
    </div>
  )
}
