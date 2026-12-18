// 띠별 오늘의 운세 — 띠 1개 상세.
//
// 데일리 프로그램매틱 SEO 페이지(12띠): "말띠 오늘의 운세" 류 검색을 받는다.
// 본문은 결정론 엔진(zodiacDaily.ts)이 오늘의 일진 × 띠 관계로 계산 — 매일
// 새 콘텐츠가 자동으로 생기고, 같은 날짜엔 언제나 같은 판정(결정론 컨벤션).
// 하단에서 개인화 제품(운흐름 캘린더)으로 흘려보낸다. 무로그인.

//
// '오늘'은 보는 사람의 달력일(dp_tz 쿠키 → IP 존 → 뉴욕, 사이트 점검 FX-08). 본문은 두 문장에서
// 엔진 사실을 쉬운 말로 푼 몇 줄로 늘렸다 — 오늘의 동물 · 왜 이런 판정인지 · 오행 · 이번 주 흐름 ·
// 오늘 잘 맞는 띠(FX-09, zodiacDayDetail.ts). 용어(yukhap 등)는 풀어 쓴다.
// 일진 한자(乙丑): 예전엔 EN 에도 날짜 줄 끝에 괄호 주석으로 두었으나(FX-09), 오너가 EN 에선 숨기기로
// 바꿨다 — EN 방문자는 /fortune · /fortune/<띠> 어디서도 한글 · 한자를 보지 않는다(보이는 글 · title ·
// aria 모두). KO 는 그대로 '(乙丑)' + title '오늘의 일진(한자)'.

import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { JsonLd } from '@/components/seo/JsonLd'
import { generateJsonLd, generateLocalizedMetadata } from '@/components/seo/SEO'
import { computeZodiacDaily, getAnimalBySlug, ZODIAC_ANIMALS } from '@/lib/fortune/zodiacDaily'
import { computeZodiacDayDetail } from '@/lib/fortune/zodiacDayDetail'
import { articleFor } from '@/lib/fortune/findAnimal'
import FortuneZoneSync from '@/components/fortune/FortuneZoneSync'
import FortuneZoneCity from '@/components/fortune/FortuneZoneCity'
import { fortuneToday } from '../fortuneToday'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

type Props = {
  params: Promise<{ animal: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { animal: slug } = await params
  const animal = getAnimalBySlug(slug)
  if (!animal) {
    return { title: 'Not Found', robots: { index: false, follow: false } }
  }
  const { now, locale, zone } = await fortuneToday()
  const f = computeZodiacDaily(animal, now, zone.timeZone)
  return generateLocalizedMetadata(
    {
      en: {
        title: `${animal.en} Daily Fortune — ${f.dateLabel.en}`,
        description: `Today's fortune for the ${animal.en} (${f.gradeLabel.en}): ${f.message.en.slice(0, 110)}`,
        keywords: [
          `${animal.en.toLowerCase()} zodiac today`,
          `${animal.en.toLowerCase()} daily fortune`,
          'korean zodiac fortune',
          'chinese zodiac daily',
        ],
      },
      ko: {
        title: `${animal.ko} 오늘의 운세 — ${f.dateLabel.ko}`,
        description: `오늘 ${animal.ko} 운세(${f.gradeLabel.ko}): ${f.message.ko.slice(0, 90)}`,
        keywords: [
          `${animal.ko} 운세`,
          `${animal.ko} 오늘의 운세`,
          '띠별 운세',
          '오늘의 운세',
          '일진 운세',
        ],
      },
      canonicalUrl: `${baseUrl}/fortune/${slug}`,
      ogImage: '/og-card-v2.png',
    },
    locale
  )
}

const GRADE_TINT: Record<number, { fg: string; bg: string }> = {
  5: { fg: '#2f7d4f', bg: 'rgba(47,125,79,0.10)' },
  4: { fg: '#4f7d2f', bg: 'rgba(79,125,47,0.10)' },
  3: { fg: '#6c665b', bg: 'rgba(108,102,91,0.10)' },
  2: { fg: '#a9683b', bg: 'rgba(169,104,59,0.10)' },
  1: { fg: '#a94b3b', bg: 'rgba(169,75,59,0.10)' },
}

export default async function ZodiacFortunePage({ params }: Props) {
  const { animal: slug } = await params
  const animal = getAnimalBySlug(slug)
  if (!animal) {
    notFound()
  }
  const { now, locale, zone, ymd } = await fortuneToday()
  const isKo = locale === 'ko'
  const f = computeZodiacDaily(animal, now, zone.timeZone)
  const detail = computeZodiacDayDetail(animal, ymd)
  const tint = GRADE_TINT[f.grade]
  const nameOf = (a: { ko: string; en: string }) => (isKo ? a.ko : a.en)

  const pageJsonLd = generateJsonLd({
    type: 'WebPage',
    name: isKo ? `${animal.ko} 오늘의 운세` : `${animal.en} Daily Fortune`,
    description: f.message[locale],
    url: `${baseUrl}/fortune/${slug}`,
  })
  const breadcrumbJsonLd = generateJsonLd({
    type: 'BreadcrumbList',
    breadcrumbs: [
      { name: 'Home', url: '' },
      { name: isKo ? '띠별 오늘의 운세' : 'Daily Zodiac Fortune', url: '/fortune' },
      { name: isKo ? animal.ko : animal.en, url: `/fortune/${slug}` },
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
      <JsonLd data={pageJsonLd} />
      <JsonLd data={breadcrumbJsonLd} />
      <FortuneZoneSync serverDate={f.date} />
      {/* 위 여백 = 떠 있는 글로벌 헤더(56px) 아래로 — 빵부스러기가 헤더 밑에 깔려 눌리지 않던 문제(FX-11). */}
      <div
        style={{
          maxWidth: 680,
          margin: '0 auto',
          padding: 'calc(64px + env(safe-area-inset-top)) 20px 96px',
        }}
      >
        <nav style={{ fontSize: 13, color: '#6c665b', marginBottom: 24 }}>
          <Link href="/" style={{ color: '#6c665b' }}>
            {isKo ? '홈' : 'Home'}
          </Link>
          {' · '}
          <Link href="/fortune" style={{ color: '#6c665b' }}>
            {isKo ? '띠별 오늘의 운세' : 'Daily Zodiac Fortune'}
          </Link>
          {' · '}
          <span style={{ color: '#a9833b' }}>{isKo ? animal.ko : animal.en}</span>
        </nav>

        <h1 style={{ fontSize: 30, lineHeight: 1.25, margin: '0 0 6px', fontWeight: 700 }}>
          {animal.emoji} {isKo ? `${animal.ko} 오늘의 운세` : `${animal.en} Daily Fortune`}
        </h1>
        <p style={{ fontSize: 14, color: '#8a8474', margin: '0 0 4px' }}>
          {f.dateLabel[locale]} ·{' '}
          {isKo ? `오늘은 ${detail.dayName.ko}의 날` : `Today is a ${detail.dayName.en} day`}
          {/* 일진 한자는 KO 에서만(머리 주석). */}
          {isKo && (
            <>
              {' '}
              <span title="오늘의 일진(한자)">({f.dayGanzhi.hanja})</span>
            </>
          )}
        </p>
        <p style={{ fontSize: 12.5, color: '#8a8474', margin: '0 0 22px' }}>
          {/* 도시 이름은 마운트 뒤 기기 존으로(날짜가 같을 때) — FortuneZoneCity. */}
          {isKo ? (
            <>
              날짜는 <FortuneZoneCity serverZone={zone.timeZone} serverDate={f.date} /> 시간 기준
              ·{' '}
            </>
          ) : (
            <>
              Dates follow <FortuneZoneCity serverZone={zone.timeZone} serverDate={f.date} /> time
              ·{' '}
            </>
          )}
          <Link href="/fortune#find" style={{ color: '#7a6127' }}>
            {isKo ? '내 띠가 맞는지 확인하기' : 'Not sure this is your animal?'}
          </Link>
        </p>

        <p
          style={{
            display: 'inline-block',
            padding: '6px 14px',
            borderRadius: 999,
            fontSize: 14,
            fontWeight: 700,
            color: tint.fg,
            background: tint.bg,
            border: `1px solid ${tint.fg}33`,
            margin: '0 0 20px',
          }}
        >
          {isKo ? '오늘의 흐름 · ' : 'Today · '}
          {f.gradeLabel[locale]}
        </p>

        <p style={{ fontSize: 16.5, lineHeight: 1.85, margin: '0 0 18px', color: '#3c372c' }}>
          {f.message[locale]}
        </p>

        <p
          style={{
            margin: '0 0 30px',
            padding: '12px 16px',
            borderRadius: 10,
            background: 'rgba(169,131,59,0.08)',
            borderLeft: '3px solid #a9833b',
            fontSize: 14.5,
            lineHeight: 1.7,
            color: '#55503f',
          }}
        >
          <strong style={{ color: '#7a6127' }}>
            {isKo ? '오늘의 조언 · ' : 'Today’s advice · '}
          </strong>
          {f.advice[locale]}
        </p>

        {/* 엔진 사실을 쉬운 말로 — 왜 이런 날인지 · 오행 · 이번 주 · 잘 맞는 띠 */}
        <section style={{ margin: '0 0 30px' }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 8px', color: '#3c372c' }}>
            {isKo ? '왜 이런 날일까요' : 'Why today looks like this'}
          </h2>
          <p style={{ fontSize: 15, lineHeight: 1.8, margin: '0 0 10px', color: '#3c372c' }}>
            {detail.why[locale]}
          </p>
          <p style={{ fontSize: 15, lineHeight: 1.8, margin: '0 0 10px', color: '#3c372c' }}>
            {detail.elements[locale]}
          </p>
          {detail.layersNote && (
            <p
              data-day-layers-note=""
              style={{ fontSize: 13.5, lineHeight: 1.7, margin: '0 0 10px', color: '#6c665b' }}
            >
              {detail.layersNote[locale]}
            </p>
          )}
          {detail.inSync.length > 0 && (
            <p style={{ fontSize: 15, lineHeight: 1.8, margin: 0, color: '#3c372c' }}>
              {isKo
                ? `오늘 기운과 가장 잘 맞는 띠: ${detail.inSync.map(nameOf).join(', ')} — 부탁이나 함께할 일을 꺼내기 좋은 상대예요.`
                : `In step with today: ${detail.inSync.map(nameOf).join(', ')}. People born under these signs are having an easy day — good partners for asks and plans.`}
            </p>
          )}
        </section>

        <section style={{ margin: '0 0 30px' }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 8px', color: '#3c372c' }}>
            {isKo ? `${animal.ko}의 이번 주` : `Your week as ${articleFor(animal.en)} ${animal.en}`}
          </h2>
          <p style={{ fontSize: 15, lineHeight: 1.8, margin: '0 0 10px', color: '#3c372c' }}>
            {detail.nextStrong
              ? isKo
                ? `다음으로 좋은 날: ${detail.nextStrong.label.ko} (${detail.nextStrong.gradeLabel.ko}). 중요한 부탁이나 시작은 그날로 미뤄도 좋아요.`
                : `Your next strong day: ${detail.nextStrong.label.en} (${detail.nextStrong.gradeLabel.en}). If something big can wait, that’s a good day for it.`
              : isKo
                ? '이번 주엔 특별히 튀는 좋은 날이 없어요 — 꾸준함이 이기는 한 주입니다.'
                : 'No standout day this week — steady effort wins.'}
          </p>
          <ul
            aria-label={isKo ? '이번 주 7일' : 'The next 7 days'}
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
              gap: 6,
            }}
          >
            {detail.week.map((w, i) => (
              <li
                key={w.date}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '7px 10px',
                  borderRadius: 9,
                  fontSize: 13.5,
                  background: i === 0 ? 'rgba(169,131,59,0.12)' : 'rgba(255,255,255,0.65)',
                  border: '1px solid rgba(169,131,59,0.16)',
                  color: '#3c372c',
                }}
              >
                <span>{i === 0 ? (isKo ? '오늘' : 'Today') : w.label[locale]}</span>
                <strong style={{ color: GRADE_TINT[w.grade].fg }}>{w.gradeLabel[locale]}</strong>
              </li>
            ))}
          </ul>
        </section>

        {/* 해자 한 줄 + 개인화 전환 훅 */}
        <section
          style={{
            padding: '18px 20px',
            borderRadius: 14,
            background: 'rgba(255,255,255,0.7)',
            border: '1px solid rgba(169,131,59,0.22)',
            marginBottom: 34,
          }}
        >
          <p style={{ fontSize: 13.5, color: '#6c665b', margin: '0 0 10px', lineHeight: 1.65 }}>
            {isKo
              ? `이 운세는 오늘의 동물과 ${animal.ko}의 옛 궁합 규칙으로만 계산한 것입니다. 띠는 사주 여덟 글자 중 한 글자 — 생년월일시 전체로 보면 오늘의 답이 달라질 수 있어요.`
              : `This reading uses only today’s animal and your sign, with the classic rules of harmony and clash. Your birth-year animal is one of eight parts of a full Korean birth chart, so your whole chart may read today differently.`}
          </p>
          <p style={{ margin: 0, display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 14 }}>
            <Link href="/calendar" style={{ color: '#a9833b', fontWeight: 600 }}>
              {isKo ? '📅 내 사주로 정확하게 보기 →' : '📅 My full-chart day reading →'}
            </Link>
            <Link href="/free" style={{ color: '#a9833b', fontWeight: 600 }}>
              {isKo ? '✨ 무료 도구 전체 →' : '✨ All free tools →'}
            </Link>
          </p>
        </section>

        <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 12px', color: '#3c372c' }}>
          {isKo ? '다른 띠 보기' : 'Other signs'}
        </h2>
        <ul
          style={{
            listStyle: 'none',
            margin: 0,
            padding: 0,
            display: 'flex',
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          {ZODIAC_ANIMALS.filter((a) => a.slug !== animal.slug).map((a) => (
            <li key={a.slug}>
              <Link
                href={`/fortune/${a.slug}`}
                style={{
                  display: 'inline-block',
                  padding: '6px 12px',
                  borderRadius: 999,
                  fontSize: 13,
                  background: 'rgba(255,255,255,0.65)',
                  border: '1px solid rgba(169,131,59,0.18)',
                  color: '#55503f',
                  textDecoration: 'none',
                }}
              >
                {a.emoji} {isKo ? a.ko : a.en}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  )
}
