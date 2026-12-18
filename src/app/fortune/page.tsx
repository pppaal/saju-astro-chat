// 띠별 오늘의 운세 — 12띠 인덱스.
//
// 데일리 프로그램매틱 SEO 허브: "띠별 운세", "오늘의 운세" 의도를 받고
// 12띠 상세로 분기한다. 콘텐츠는 결정론 엔진(zodiacDaily.ts)이 오늘의
// 일진 × 띠 관계로 계산 — LLM 0, 매일 자동 갱신. 무로그인 · 서버 컴포넌트.

//
// '오늘'은 보는 사람의 달력일(dp_tz 쿠키 → IP 존 → 뉴욕) — 예전엔 한국 날짜라 미국 오전 10시부터
// 내일 운세가 나왔다(사이트 점검 FX-08). 맨 위 "내 띠 찾기"(FX-09)는 입춘 경계를 엔진과 같이 센다.

import type { Metadata } from 'next'
import Link from 'next/link'
import { JsonLd } from '@/components/seo/JsonLd'
import { generateJsonLd, generateLocalizedMetadata } from '@/components/seo/SEO'
import { computeAllZodiacDaily } from '@/lib/fortune/zodiacDaily'
import { plainDayName } from '@/lib/fortune/zodiacDayDetail'
import { buildIpchunTable } from '@/lib/fortune/ipchunTable'
import type { AnimalSlug } from '@/lib/fortune/findAnimal'
import FindYourAnimal, { type FindAnimalCard } from '@/components/fortune/FindYourAnimal'
import FortuneZoneSync from '@/components/fortune/FortuneZoneSync'
import FortuneZoneCity from '@/components/fortune/FortuneZoneCity'
import { fortuneToday } from './fortuneToday'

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

const GRADE_TINT: Record<number, string> = {
  5: '#2f7d4f',
  4: '#4f7d2f',
  3: '#8a8474',
  2: '#a9683b',
  1: '#a94b3b',
}

/** "내 띠 찾기" 연도 범위의 시작 — 그 앞은 거의 쓰지 않는다(엔진 절기표는 1899년부터). */
const FIND_MIN_YEAR = 1925

export default async function FortuneIndexPage() {
  const { now, locale, zone, ymd } = await fortuneToday()
  const isKo = locale === 'ko'
  const all = computeAllZodiacDaily(now, zone.timeZone)
  const today = all[0]
  const dayName = plainDayName(ymd).name
  const ipchunTable = buildIpchunTable(FIND_MIN_YEAR, ymd.y, zone.timeZone)
  const cards: FindAnimalCard[] = all.map((f) => ({
    slug: f.animal.slug as AnimalSlug,
    name: isKo ? f.animal.ko : f.animal.en,
    emoji: f.animal.emoji,
    todayLabel: f.gradeLabel[locale],
    tint: GRADE_TINT[f.grade],
  }))

  const breadcrumbJsonLd = generateJsonLd({
    type: 'BreadcrumbList',
    breadcrumbs: [
      { name: 'Home', url: '' },
      { name: isKo ? '띠별 오늘의 운세' : 'Daily Zodiac Fortune', url: '/fortune' },
    ],
  })

  return (
    <main
      style={{
        minHeight: '100vh',
        background:
          'radial-gradient(900px 620px at 25% 8%, rgba(99,124,200,0.07), transparent 60%),' +
          'radial-gradient(820px 700px at 85% 100%, rgba(212,181,114,0.16), transparent 60%),' +
          'linear-gradient(160deg, #fbf9f4 0%, #f4efe5 58%, #f8f5ee 100%)',
        color: '#2a2722',
      }}
    >
      <JsonLd data={breadcrumbJsonLd} />
      <FortuneZoneSync serverDate={today.date} />
      {/* 위 여백 = 떠 있는 글로벌 헤더(56px) 아래로 — 빵부스러기가 헤더 밑에 깔려 눌리지 않던 문제(FX-11). */}
      <div
        style={{
          maxWidth: 720,
          margin: '0 auto',
          padding: 'calc(64px + env(safe-area-inset-top)) 20px 96px',
        }}
      >
        <nav style={{ fontSize: 13, color: '#6c665b', marginBottom: 24 }}>
          <Link href="/" style={{ color: '#6c665b' }}>
            {isKo ? '홈' : 'Home'}
          </Link>
          {' · '}
          <span style={{ color: '#a9833b' }}>
            {isKo ? '띠별 오늘의 운세' : 'Daily Zodiac Fortune'}
          </span>
        </nav>

        <h1 style={{ fontSize: 30, lineHeight: 1.25, margin: '0 0 8px', fontWeight: 700 }}>
          {isKo ? '띠별 오늘의 운세' : 'Korean Zodiac Daily Fortune'}
        </h1>
        <p style={{ fontSize: 14, color: '#8a8474', margin: '0 0 6px' }}>
          {today.dateLabel[locale]} ·{' '}
          {isKo ? `오늘은 ${dayName.ko}의 날` : `Today is a ${dayName.en} day`}
          {/* 일진 한자(乙丑)는 KO 에서만 — EN 방문자에겐 숨긴다(오너 결정, [animal]/page.tsx 머리 주석). */}
          {isKo && (
            <>
              {' '}
              <span title="오늘의 일진(한자)">({today.dayGanzhi.hanja})</span>
            </>
          )}
        </p>
        <p style={{ fontSize: 12.5, color: '#8a8474', margin: '0 0 10px' }}>
          {/* 도시 이름은 마운트 뒤 기기 존으로(날짜가 같을 때) — FortuneZoneCity. */}
          {isKo ? (
            <>
              날짜는 <FortuneZoneCity serverZone={zone.timeZone} serverDate={today.date} /> 시간
              기준이에요.
            </>
          ) : (
            <>
              Dates follow <FortuneZoneCity serverZone={zone.timeZone} serverDate={today.date} />{' '}
              time.
            </>
          )}
        </p>
        <p style={{ fontSize: 14.5, lineHeight: 1.75, color: '#55503f', margin: '0 0 22px' }}>
          {isKo
            ? '한국 사주에서는 날마다 동물과 오행이 하나씩 붙어요. 오늘의 동물을 12띠 각각과 견주어 잘 맞는지, 부딪히는지를 옛 규칙대로 계산합니다 — AI가 지어내는 글이 아니라, 같은 날짜엔 언제나 같은 답이 나와요.'
            : 'In Korean astrology every day has its own animal and element. We compare today’s with each of the 12 animals using the classic rules of harmony and clash — the same date always gives the same answer, not AI guesswork.'}
        </p>

        <FindYourAnimal
          locale={locale}
          table={ipchunTable}
          minYear={FIND_MIN_YEAR}
          maxYear={ymd.y}
          animals={cards}
        />

        <h2 style={{ fontSize: 17, fontWeight: 700, margin: '0 0 12px', color: '#3c372c' }}>
          {isKo ? '12띠 오늘의 운세' : 'Today for all 12 animals'}
        </h2>
        <ul
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
            gap: 10,
          }}
        >
          {all.map((f) => (
            <li key={f.animal.slug}>
              <Link
                href={`/fortune/${f.animal.slug}`}
                style={{
                  display: 'block',
                  padding: '12px 14px',
                  borderRadius: 12,
                  background: 'rgba(255,255,255,0.7)',
                  border: '1px solid rgba(169,131,59,0.18)',
                  color: '#2a2722',
                  textDecoration: 'none',
                }}
              >
                <span style={{ fontSize: 15, fontWeight: 700 }}>
                  {f.animal.emoji} {isKo ? f.animal.ko : f.animal.en}
                </span>
                <span
                  style={{
                    float: 'right',
                    fontSize: 12,
                    fontWeight: 700,
                    color: GRADE_TINT[f.grade],
                  }}
                >
                  {f.gradeLabel[locale]}
                </span>
                <span
                  style={{
                    display: 'block',
                    marginTop: 6,
                    fontSize: 12.5,
                    lineHeight: 1.55,
                    color: '#6c665b',
                  }}
                >
                  {f.message[locale]}
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <p style={{ marginTop: 30, fontSize: 14, lineHeight: 1.7, color: '#55503f' }}>
          {isKo ? (
            <>
              띠는 사주 여덟 글자 중 한 글자(년지)만 본 대략적 흐름입니다. 생년월일시 전체로 보는
              나만의 하루는{' '}
              <Link href="/calendar" style={{ color: '#a9833b', fontWeight: 600 }}>
                운흐름 캘린더 →
              </Link>
            </>
          ) : (
            <>
              Your zodiac sign is one of eight characters in a full Saju chart. For a day reading
              from your complete birth chart, see the{' '}
              <Link href="/calendar" style={{ color: '#a9833b', fontWeight: 600 }}>
                Fortune Calendar →
              </Link>
            </>
          )}
        </p>
      </div>
    </main>
  )
}
