/* ============================================================
   /calendar/how — 'How the calendar decides' (쉬운 달력 접힘의 링크).
   ───────────────────────────────────────────────────────────
   정적 설명 페이지 — 출생 정보 · 세션을 읽지 않는다. 글은 plainWords.HOW_DECIDES(ko/en 쌍),
   로케일은 서버 로케일을 plainLocale(enabledLocale)로. 표시 규칙(상위 8 · 크기 띠 · 몫 ·
   4-in-10 기준율)은 엔진 · dayEvidence 와 같은 말이다.
   ============================================================ */

import { Fragment } from 'react'
import type { Metadata } from 'next'
import { detectServerLocale } from '@/i18n/server'
import { generateLocalizedMetadata } from '@/components/seo/SEO'
import { CALENDAR_OG_IMAGE } from '../birthPageMeta'
import styles from '../calendar.module.css'
import { FirstScreenReady } from '../firstScreen'
import { plainLocale } from '@/lib/calendar-engine/plain/plainCalendar'
import { HOW_DECIDES } from '@/lib/calendar-engine/plain/plainWords'
import { Prose } from '@/components/site/Prose'
import { SitePage } from '@/components/site/SitePage'

// 성장 계획 #5 — 예전엔 정적 metadata 에 canonical 이 없어 루트 canonical('/')을 물려받았고, 제목도
// '· DestinyPal' 을 손으로 붙여 루트 템플릿('%s | DestinyPal')과 모양이 달랐다. 이제 제 경로 canonical,
// 템플릿 제목('How the calendar decides | DestinyPal'), /calendar 의 예시 달 미리보기 그림.
export async function generateMetadata(): Promise<Metadata> {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'
  return generateLocalizedMetadata(
    {
      en: {
        title: HOW_DECIDES.title.en,
        description:
          'How the DestinyPal fortune calendar sets each mark, where its small suggestions come from, and how much is saju and how much is astrology.',
        keywords: ['fortune calendar', 'how it works', 'saju', 'astrology', 'DestinyPal'],
      },
      ko: {
        title: HOW_DECIDES.title.ko,
        description:
          'DestinyPal 운세 달력이 날마다 표시를 정하는 방식, 작은 제안이 나오는 곳, 사주와 점성의 몫.',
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
  const { title, intro, sections, back } = HOW_DECIDES
  return (
    <SitePage
      locale={L}
      title={title[L]}
      lead={intro[L]}
      art={['sun', 'star']}
      action={null}
      width="text"
    >
      <div className={styles.how}>
        <Prose>
          {sections.map((section) => (
            <Fragment key={section.title.en}>
              <h2>{section.title[L]}</h2>
              {section.items && (
                <ul>
                  {section.items.map(({ lead, text }) => (
                    <li key={lead.en}>
                      <strong>{lead[L]}</strong> {text[L]}
                    </li>
                  ))}
                </ul>
              )}
              {section.paras.map((para) => (
                <p key={para.en}>{para[L]}</p>
              ))}
            </Fragment>
          ))}
          <p>
            {/* 달력은 새로 연다 — 보던 사람의 출생 쿼리를 이 페이지가 모른다(기기에 남은 생일로 다시 열린다). */}
            <a href="/calendar" className={styles.back}>
              {back[L]}
            </a>
          </p>
        </Prose>
      </div>
      <FirstScreenReady />
    </SitePage>
  )
}
