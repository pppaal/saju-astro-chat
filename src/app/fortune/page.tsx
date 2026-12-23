// 띠별 오늘의 운세 — 12띠 인덱스.
//
// 데일리 프로그램매틱 SEO 허브: "띠별 운세", "오늘의 운세" 의도를 받고
// 12띠 상세로 분기한다. 콘텐츠는 결정론 엔진(zodiacDaily.ts)이 오늘의
// 일진 × 띠 관계로 계산 — LLM 0, 매일 자동 갱신. 무로그인 · 서버 컴포넌트.

//
// '오늘'은 보는 사람의 달력일(dp_tz 쿠키 → IP 존 → 뉴욕) — 예전엔 한국 날짜라 미국 오전 10시부터
// 내일 운세가 나왔다(사이트 점검 FX-08). 맨 위 "내 띠 찾기"(FX-09)는 입춘 경계를 엔진과 같이 센다.

import type { Metadata } from 'next'
import FindYourAnimal, { type FindAnimalCard } from '@/components/fortune/FindYourAnimal'
import FortuneZoneSync from '@/components/fortune/FortuneZoneSync'
import { JsonLd } from '@/components/seo/JsonLd'
import { generateJsonLd, generateLocalizedMetadata } from '@/components/seo/SEO'
import { animalArt } from '@/components/site/animalArt'
import { Meter } from '@/components/site/Article'
import { NextStep } from '@/components/site/NextStep'
import { ReadList } from '@/components/site/ReadList'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { YearLinks } from '@/components/zodiacYear/YearLinks'
import type { AnimalSlug } from '@/lib/fortune/findAnimal'
import { buildIpchunTable } from '@/lib/fortune/ipchunTable'
import { computeAllZodiacDaily } from '@/lib/fortune/zodiacDaily'
import { plainDayName } from '@/lib/fortune/zodiacDayDetail'
import { DayFacts } from './DayFacts'
import { fortuneToday } from './fortuneToday'
import { FORTUNE_WORDS } from './words'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

export async function generateMetadata(): Promise<Metadata> {
  const { now, locale, zone, ymd } = await fortuneToday()
  const today = computeAllZodiacDaily(now, zone.timeZone)[0]
  const dayName = plainDayName(ymd).name
  return generateLocalizedMetadata(
    {
      en: {
        title: `Korean Zodiac Daily Fortune — ${today.dateLabel.en}`,
        description: `Today's fortune for all 12 Korean zodiac animals. Today is a ${dayName.en} day in Korean astrology — find your animal by birth year and see how your day looks. Rule-based, not AI guesswork.`,
        keywords: [
          'korean zodiac daily fortune',
          'chinese zodiac today',
          'daily horoscope zodiac animal',
          'saju daily fortune',
          'korean fortune today',
        ],
      },
      ko: {
        title: `띠별 오늘의 운세 — ${today.dateLabel.ko}`,
        description: `오늘(${today.dayGanzhi.ko}) 일진과 12띠의 합·충 관계를 결정론 엔진이 계산한 띠별 운세. 쥐띠부터 돼지띠까지 오늘의 흐름과 조언을 확인하세요.`,
        keywords: [
          '띠별 운세',
          '오늘의 운세',
          '띠별 오늘의 운세',
          '쥐띠 운세',
          '말띠 운세',
          '일진 운세',
        ],
      },
      canonicalUrl: `${baseUrl}/fortune`,
      ogImage: '/og-card-v2.png',
    },
    locale
  )
}

/** "내 띠 찾기" 연도 범위의 시작 — 그 앞은 거의 쓰지 않는다(엔진 절기표는 1899년부터). */
const FIND_MIN_YEAR = 1925

export default async function FortuneIndexPage() {
  const { now, locale, zone, ymd } = await fortuneToday()
  const w = FORTUNE_WORDS[locale]
  const all = computeAllZodiacDaily(now, zone.timeZone)
  const today = all[0]
  const { name: dayName, dayAnimal } = plainDayName(ymd)
  const cards: FindAnimalCard[] = all.map((f) => ({
    slug: f.animal.slug as AnimalSlug,
    name: f.animal[locale],
    todayLabel: f.gradeLabel[locale],
  }))

  const breadcrumbJsonLd = generateJsonLd({
    type: 'BreadcrumbList',
    breadcrumbs: [
      { name: 'Home', url: '' },
      { name: w.all, url: '/fortune' },
    ],
  })

  return (
    <SitePage
      locale={locale}
      title={w.index.title}
      art={animalArt(dayAnimal.slug)}
      intro={
        <>
          <DayFacts
            locale={locale}
            date={today.date}
            timeZone={zone.timeZone}
            dateLabel={today.dateLabel[locale]}
            dayName={dayName[locale]}
            hanja={today.dayGanzhi.hanja}
          />
          <p>{w.index.about}</p>
        </>
      }
    >
      <JsonLd data={breadcrumbJsonLd} />
      <FortuneZoneSync serverDate={today.date} />
      <Section id="find" title={w.index.find.title} lead={w.index.find.lead}>
        <FindYourAnimal
          locale={locale}
          table={buildIpchunTable(FIND_MIN_YEAR, ymd.y, zone.timeZone)}
          minYear={FIND_MIN_YEAR}
          maxYear={ymd.y}
          animals={cards}
        />
        <p>{w.index.find.ipchun}</p>
      </Section>
      <Section title={w.index.list}>
        <ReadList
          items={all.map((f) => ({
            href: `/fortune/${f.animal.slug}`,
            title: f.animal[locale],
            facts: (
              <>
                <Meter value={f.grade} /> {f.gradeLabel[locale]}
              </>
            ),
            text: f.message[locale],
            art: animalArt(f.animal.slug),
          }))}
        />
        <YearLinks locale={locale} now={now} />
      </Section>
      <NextStep topic="calendar" locale={locale} text={w.index.next} wide />
    </SitePage>
  )
}
