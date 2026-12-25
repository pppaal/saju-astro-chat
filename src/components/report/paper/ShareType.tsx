'use client'

import { birthDay } from '@/components/personal/birthWords'
import { SharePicture } from '@/components/personal/SharePicture'
import { ShareResult } from '@/components/personal/ShareResult'
import { artOfEmoji } from '@/components/personal/typeArt'
import type { SiteLocale } from '@/components/site/links'
import type { TypeFacts } from '@/lib/report/facts/typeFacts'

const WORDS = {
  en: {
    text: 'What’s your friend’s type? Behind the link they see yours and can add their own birth date.',
    label: 'My type, by saju and the stars',
    agree: 'Both say',
    invite: 'What’s your type?',
    link: (name: string) => `My DestinyPal type — ${name}`,
    picture: 'My DestinyPal type',
  },
  ko: {
    text: '친구는 무슨 유형일까요? 링크를 열면 내 유형이 보이고, 친구도 생년월일을 넣어 볼 수 있어요.',
    label: '나의 사주 × 별자리 유형',
    agree: '둘 다 같게 보는 것',
    invite: '너는 무슨 유형이야?',
    link: (name: string) => `DestinyPal — ${name}`,
    picture: 'DestinyPal 내 사주 유형',
  },
} as const

interface ShareTypeProps {
  locale: SiteLocale
  /** In the engine's own words, which the page behind the link takes. */
  summary: NonNullable<TypeFacts['summary']>
  /** The same as it stands on this page, for the picture. */
  shown: Pick<NonNullable<TypeFacts['summary']>, 'name' | 'oneLiner' | 'iljuLine'>
  agree: readonly string[]
  name: string
  date: string
}

/** Shares the type at the top of the report. The page behind the link is /r/<token>. */
export function ShareType({ locale, summary, shown, agree, name, date }: ShareTypeProps) {
  const w = WORDS[locale]
  const { emoji, name: type, subtype, oneLiner, edgeLine, resonant, iljuLine, clash } = summary
  return (
    <ShareResult
      locale={locale}
      kind="report"
      text={w.text}
      link={{
        path: '/api/report/share',
        body: {
          isKo: locale === 'ko',
          emoji,
          typeName: subtype ? `${subtype} · ${type}` : type,
          oneLiner: edgeLine ? `${oneLiner} \u{1F52A} ${edgeLine}` : oneLiner,
          resonant: resonant.slice(0, 3),
          iljuLine: iljuLine ?? undefined,
          clash: clash ?? undefined,
        },
        title: w.link(type),
        text: oneLiner,
      }}
      picture={{
        file: `destinypal-type-${date || 'card'}.png`,
        title: w.picture,
        text: oneLiner,
        event: 'integrated_report.share_clicked',
        draw: (form) => (
          <SharePicture
            tall={form === 'tall'}
            label={w.label}
            title={shown.name}
            art={artOfEmoji(emoji)}
            who={
              form === 'square'
                ? [name, birthDay(date, locale)].filter(Boolean).join(', ')
                : undefined
            }
            invite={w.invite}
          >
            {shown.iljuLine && <p>{shown.iljuLine}.</p>}
            <p>{shown.oneLiner}</p>
            {agree.length > 0 && (
              <p>
                {w.agree}: {agree.join(', ')}
              </p>
            )}
          </SharePicture>
        ),
      }}
    />
  )
}
