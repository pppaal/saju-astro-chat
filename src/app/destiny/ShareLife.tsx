'use client'

import { Curve } from '@/components/personal/Curve'
import { SharePicture } from '@/components/personal/SharePicture'
import { ShareResult } from '@/components/personal/ShareResult'
import type { SiteLocale } from '@/components/site/links'
import type { SharedLife } from '@/lib/report/facts/lifeFacts'
import styles from './life.module.css'

// Not in words.ts: the rest of the page is written on the server, and its words stay there.
const WORDS = {
  en: {
    text: 'How does your friend’s life run? Behind the link they see your curve, without your birthday, and can draw their own.',
    linkTitle: 'My life on one curve',
    linkText: (type: string) =>
      `My life pattern: ${type.charAt(0).toLowerCase() + type.slice(1)}. What’s yours?`,
    pictureTitle: 'My life on one curve',
    label: 'My life pattern, by saju and the stars',
    invite: 'What’s your pattern?',
    curve: 'The highs and lows of a life, as a line',
    now: 'Now',
  },
  ko: {
    text: '친구의 인생은 어떻게 흐를까요? 링크를 열면 내 곡선이 보이고(생일은 보이지 않아요), 친구도 자기 곡선을 그려 볼 수 있어요.',
    linkTitle: 'DestinyPal 인생유형',
    linkText: (type: string) => `나 ‘${type}’이래. 너는 무슨 인생유형이야?`,
    pictureTitle: 'DestinyPal 인생유형',
    label: '사주 × 별자리로 본 나의 인생 유형',
    invite: '너는 무슨 인생유형이야?',
    curve: '한 사람의 높고 낮은 때를 그린 선',
    now: '지금',
  },
} as const

interface ShareLifeProps {
  locale: SiteLocale
  life: SharedLife
  tagline: string
}

/** Shares the curve and the name of the pattern. The page behind the link is /r/<token>. */
export function ShareLife({ locale, life, tagline }: ShareLifeProps) {
  const w = WORDS[locale]
  const { typeName = '', headline, curve: values, markerIndex } = life
  const last = values.length - 1
  return (
    <ShareResult
      locale={locale}
      kind="life"
      text={w.text}
      link={{
        path: '/api/life/share',
        body: life,
        title: w.linkTitle,
        text: w.linkText(typeName),
        withText: true,
        event: 'destiny.share_link',
      }}
      picture={{
        file: 'destinypal-life-type.png',
        title: w.pictureTitle,
        text: headline,
        event: 'destiny.share_image',
        draw: (form) => (
          <SharePicture tall={form === 'tall'} label={w.label} title={typeName} invite={w.invite}>
            {tagline && <p>{tagline}</p>}
            <div className={styles.picture}>
              <Curve
                values={values}
                alt={w.curve}
                now={
                  markerIndex === undefined ? undefined : { at: markerIndex / last, label: w.now }
                }
              />
            </div>
          </SharePicture>
        ),
      }}
    />
  )
}
