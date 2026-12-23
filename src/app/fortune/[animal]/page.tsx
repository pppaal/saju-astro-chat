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
import { notFound } from 'next/navigation'
import FortuneZoneSync from '@/components/fortune/FortuneZoneSync'
import { JsonLd } from '@/components/seo/JsonLd'
import { generateJsonLd, generateLocalizedMetadata } from '@/components/seo/SEO'
import { animalArt } from '@/components/site/animalArt'
import { Article, Facts, Meter, Verdict } from '@/components/site/Article'
import { NameList } from '@/components/site/NameList'
import { NextStep } from '@/components/site/NextStep'
import { Prose } from '@/components/site/Prose'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { TextLink } from '@/components/site/TextLink'
import { computeZodiacDaily, getAnimalBySlug, ZODIAC_ANIMALS } from '@/lib/fortune/zodiacDaily'
import { computeZodiacDayDetail } from '@/lib/fortune/zodiacDayDetail'
import { firstSentences } from '@/lib/seo/firstSentences'
import { DayFacts } from '../DayFacts'
import { fortuneToday } from '../fortuneToday'
import { FORTUNE_WORDS } from '../words'
import styles from './animal.module.css'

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
  const head = {
    en: `${animal.en} zodiac fortune for today: ${f.gradeLabel.en.toLowerCase()}. `,
    ko: `오늘 ${animal.ko} 운세(${f.gradeLabel.ko}): `,
  }
  return generateLocalizedMetadata(
    {
      en: {
        title: `${animal.en} Zodiac Today — ${f.dateLabel.en}`,
        description: head.en + firstSentences(f.message.en, 155 - head.en.length),
        keywords: [
          `${animal.en.toLowerCase()} zodiac today`,
          `${animal.en.toLowerCase()} daily fortune`,
          'korean zodiac fortune',
          'chinese zodiac daily',
        ],
      },
      ko: {
        title: `${animal.ko} 오늘의 운세 — ${f.dateLabel.ko}`,
        description: head.ko + firstSentences(f.message.ko, 120 - head.ko.length),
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

export default async function ZodiacFortunePage({ params }: Props) {
  const { animal: slug } = await params
  const animal = getAnimalBySlug(slug)
  if (!animal) {
    notFound()
  }
  const { now, locale, zone, ymd } = await fortuneToday()
  const { all, animal: w } = FORTUNE_WORDS[locale]
  const f = computeZodiacDaily(animal, now, zone.timeZone)
  const detail = computeZodiacDayDetail(animal, ymd)
  const name = animal[locale]

  const pageJsonLd = generateJsonLd({
    type: 'WebPage',
    name: w.title(name),
    description: f.message[locale],
    url: `${baseUrl}/fortune/${slug}`,
  })
  const breadcrumbJsonLd = generateJsonLd({
    type: 'BreadcrumbList',
    breadcrumbs: [
      { name: 'Home', url: '' },
      { name: all, url: '/fortune' },
      { name, url: `/fortune/${slug}` },
    ],
  })

  return (
    <SitePage
      locale={locale}
      title={w.title(name)}
      lead={w.alsoCalled[slug]}
      art={animalArt(slug)}
      intro={
        <DayFacts
          locale={locale}
          date={f.date}
          timeZone={zone.timeZone}
          dateLabel={f.dateLabel[locale]}
          dayName={detail.dayName[locale]}
          hanja={f.dayGanzhi.hanja}
        >
          <TextLink key="find" href="/fortune#find">
            {w.notSure}
          </TextLink>
        </DayFacts>
      }
    >
      <JsonLd data={pageJsonLd} />
      <JsonLd data={breadcrumbJsonLd} />
      <FortuneZoneSync serverDate={f.date} />
      <Article
        next={
          <NextStep
            topic="calendar"
            locale={locale}
            text={w.next(name)}
            also={{ href: '/free', label: w.free }}
          />
        }
        more={
          <Section title={w.others}>
            <NameList
              items={ZODIAC_ANIMALS.filter((a) => a.slug !== animal.slug).map((a) => ({
                href: `/fortune/${a.slug}`,
                label: a[locale],
              }))}
            />
            <Facts
              items={[
                <TextLink key="all" href="/fortune">
                  {all}
                </TextLink>,
              ]}
            />
          </Section>
        }
      >
        <Prose>
          <Verdict value={f.grade}>
            {w.today}: {f.gradeLabel[locale]}
          </Verdict>
          <p>{f.message[locale]}</p>
          <p>
            <strong>{w.advice}: </strong>
            {f.advice[locale]}
          </p>
          <h2>{w.why}</h2>
          <p>{detail.why[locale]}</p>
          <p>{detail.elements[locale]}</p>
          {detail.layersNote && <p data-day-layers-note="">{detail.layersNote[locale]}</p>}
          {detail.inSync.length > 0 && (
            <p>{w.inStep(detail.inSync.map((a) => a[locale]).join(', '))}</p>
          )}
          <h2>{w.week(name)}</h2>
          <p>
            {detail.nextStrong
              ? w.nextStrong(detail.nextStrong.label[locale], detail.nextStrong.gradeLabel[locale])
              : w.noStrong}
          </p>
        </Prose>
        <ul aria-label={w.sevenDays} className={styles.week}>
          {detail.week.map((day, i) => (
            <li key={day.date}>
              <span>{i === 0 ? (locale === 'ko' ? '오늘' : 'Today') : day.label[locale]}</span>
              <span>
                <Meter value={day.grade} /> {day.gradeLabel[locale]}
              </span>
            </li>
          ))}
        </ul>
      </Article>
    </SitePage>
  )
}
