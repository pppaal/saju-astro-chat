import { MetadataRoute } from 'next'
import { blogPosts } from '@/data/blog-posts'
import { isBlockedBlogPost } from '@/data/blog/publicFilters'
import { ENABLED_SERVICES } from '@/config/enabledServices'
import { ALL_CARD_SLUGS } from '@/lib/tarot/cardPages'
import { ZODIAC_ANIMALS } from '@/lib/fortune/zodiacDaily'
import { allPairSlugs } from '@/lib/compatibility/zodiacCompat'
import { allIljuSlugs } from '@/lib/saju/iljuProfile'
import { allSibsinSlugs } from '@/lib/saju/sibsinProfile'
import { KO_ENABLED } from '@/i18n/localeSwitch'

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

// 정적 lastModified 상수 — 매 요청마다 new Date()로 갱신하면 크롤러가 매번
// "방금 수정됨"으로 보고 lastModified 신호를 평가절하 + 크롤 예산을 낭비함.
// 콘텐츠가 실제로 크게 바뀔 때(랜딩 카피, 가격, FAQ 대규모 개편 등) 이 상수만
// 수동으로 올려준다. 블로그 글은 각 post.date 사용 — 아래 blogPages 참조.
const SITE_LAST_MODIFIED = '2026-05-29T00:00:00.000Z'

type PageOpts = {
  lastModified: string
  changeFrequency: NonNullable<MetadataRoute.Sitemap[number]['changeFrequency']>
  priority: number
}

// /ko 경로 프리픽스(proxy.ts 리라이트) 규약: 베어 경로 = en, /ko/... = ko.
// 두 URL 을 모두 sitemap 에 올리고 서로를 hreflang alternates 로 가리켜야
// 구글이 언어별 버전을 각각 색인한다 — 이전엔 en/ko 가 같은 URL 이라 무력했음.
// 영어 전용(KO_ENABLED=false, i18n/localeSwitch) 중엔 /ko 가 영어 URL 로 308 이라
// 영어 URL 만 싣고 ko alternates 도 내지 않는다.
function localizedEntries(path: string, opts: PageOpts): MetadataRoute.Sitemap {
  const enUrl = path === '/' ? BASE_URL : `${BASE_URL}${path}`
  if (!KO_ENABLED) return [{ url: enUrl, ...opts }]
  const koUrl = path === '/' ? `${BASE_URL}/ko` : `${BASE_URL}/ko${path}`
  const alternates = { languages: { en: enUrl, ko: koUrl } }
  return [
    { url: enUrl, ...opts, alternates },
    { url: koUrl, ...opts, alternates },
  ]
}

export default function sitemap(): MetadataRoute.Sitemap {
  const currentDate = SITE_LAST_MODIFIED

  // Main public pages
  const mainPages: MetadataRoute.Sitemap = [
    ...localizedEntries('/', {
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 1,
    }),
    ...localizedEntries('/about', {
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.8,
    }),
    ...localizedEntries('/faq', {
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.7,
    }),
    ...localizedEntries('/contact', {
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.7,
    }),
    ...localizedEntries('/pricing', {
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.8,
    }),
    ...localizedEntries('/blog', {
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.9,
    }),
    // /destiny-counselor 는 ENABLED_SERVICES(servicePages)에서 이미 내보냄
    // /free 는 홈으로 308 통합됐으므로 싣지 않는다(next.config.ts redirects).
    ...localizedEntries('/compatibility/free', {
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.8,
    }),
  ]

  const servicePages: MetadataRoute.Sitemap = ENABLED_SERVICES.flatMap((service) =>
    localizedEntries(service.href, {
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.9,
    })
  )

  // Policy pages
  const policyPages: MetadataRoute.Sitemap = ['terms', 'privacy', 'refund'].flatMap((policy) =>
    localizedEntries(`/policy/${policy}`, {
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.5,
    })
  )

  // 타로 카드 의미 사전 — 프로그램매틱 SEO 표면(인덱스 + 78장 상세).
  // 콘텐츠는 덱 SSOT 에서 렌더되는 상시(evergreen) 페이지.
  const tarotCardPages: MetadataRoute.Sitemap = [
    ...localizedEntries('/tarot/cards', {
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.8,
    }),
    ...ALL_CARD_SLUGS.flatMap((slug) =>
      localizedEntries(`/tarot/cards/${slug}`, {
        lastModified: currentDate,
        changeFrequency: 'monthly',
        priority: 0.7,
      })
    ),
  ]

  // 띠별 오늘의 운세 — 매일 갱신되는 데일리 SEO 표면(인덱스 + 12띠).
  const fortunePages: MetadataRoute.Sitemap = [
    ...localizedEntries('/fortune', {
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 0.9,
    }),
    ...ZODIAC_ANIMALS.flatMap((a) =>
      localizedEntries(`/fortune/${a.slug}`, {
        lastModified: currentDate,
        changeFrequency: 'daily',
        priority: 0.8,
      })
    ),
  ]

  // 띠 궁합 — 프로그램매틱 SEO 표면(허브 + 78개 정규 조합). 상시(evergreen)
  // 콘텐츠라 changeFrequency monthly. 역순 슬러그는 canonical 로 정규를 가리키므로
  // 사이트맵엔 정규 슬러그(allPairSlugs)만 올린다.
  const zodiacCompatPages: MetadataRoute.Sitemap = [
    ...localizedEntries('/compatibility/zodiac', {
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.8,
    }),
    ...allPairSlugs().flatMap((slug) =>
      localizedEntries(`/compatibility/zodiac/${slug}`, {
        lastModified: currentDate,
        changeFrequency: 'monthly',
        priority: 0.7,
      })
    ),
  ]

  // 60갑자 일주 — 프로그램매틱 SEO 표면(허브 + 60개). 일주 2글자에서 전부
  // 계산되는 상시 콘텐츠라 changeFrequency monthly. 영어 타로 카드 의미(포화
  // 키워드)와 달리 이 표면은 사주 엔진 없이는 만들 수 없어 경쟁이 거의 없다.
  const iljuPages: MetadataRoute.Sitemap = [
    ...localizedEntries('/saju/ilju', {
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.8,
    }),
    ...allIljuSlugs().flatMap((slug) =>
      localizedEntries(`/saju/ilju/${slug}`, {
        lastModified: currentDate,
        changeFrequency: 'monthly',
        priority: 0.7,
      })
    ),
  ]

  // 일간 궁합 — **허브 1개만** 올린다.
  //
  // 상세 55쌍은 의도적으로 제외했다. 실측에서 55쌍 중 서로 다른 사실집합이
  // 15개뿐이었다(십성이 오행관계 × 음양으로 결정돼 조합이 수렴). 40쌍이 사실상
  // 중복인 상태로 색인에 올리면 thin content 가 되므로, 상세는 noindex 로 두고
  // 허브 매트릭스에서 눌러 들어오는 사용자 깊이로만 남긴다.
  // 허브 자체는 55쌍의 핵심 사실을 한 표에 담고 있어 단독으로 가치가 있다.
  const ilganPages: MetadataRoute.Sitemap = localizedEntries('/compatibility/ilgan', {
    lastModified: currentDate,
    changeFrequency: 'monthly',
    priority: 0.8,
  })

  // 십성 사전 — 허브 + 10개. 일주 60페이지가 쓰는 "배우자궁 ○○" 용어의
  // 목적지라, 색인뿐 아니라 내부 링크 그래프의 빠진 노드를 메우는 표면이다.
  // 일간 쌍(55개)과 달리 10개가 서로 완전히 다른 개념이라 수렴하지 않는다
  // (실측: 사실집합 10/10 고유).
  const sibsinPages: MetadataRoute.Sitemap = [
    ...localizedEntries('/saju/sibsin', {
      lastModified: currentDate,
      changeFrequency: 'monthly',
      priority: 0.8,
    }),
    ...allSibsinSlugs().flatMap((slug) =>
      localizedEntries(`/saju/sibsin/${slug}`, {
        lastModified: currentDate,
        changeFrequency: 'monthly',
        priority: 0.7,
      })
    ),
  ]

  // Blog posts (ko/en 본문이 같은 slug 에 공존 — KO_ENABLED 면 언어별 URL 로 각각 색인)
  const blogPages: MetadataRoute.Sitemap = blogPosts
    .filter((post) => !isBlockedBlogPost(post))
    .flatMap((post) =>
      localizedEntries(`/blog/${post.slug}`, {
        lastModified: post.date || currentDate,
        changeFrequency: 'monthly',
        priority: 0.7,
      })
    )

  return [
    ...mainPages,
    ...servicePages,
    ...policyPages,
    ...fortunePages,
    ...tarotCardPages,
    ...zodiacCompatPages,
    ...iljuPages,
    ...ilganPages,
    ...sibsinPages,
    ...blogPages,
  ]
}
