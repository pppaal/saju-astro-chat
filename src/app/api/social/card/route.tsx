// src/app/api/social/card/route.tsx
//
// 소셜 발행용 동적 카드 이미지(1080×1350 세로 — IG/Threads 최적). 드래프트의 후크를
// 크게 박은 브랜디드 카드를 서버사이드(satori/next-og, 브라우저 불필요)로 렌더한다.
// generateDrafts 가 cardImage 로 이 URL 을 싣고, publish 어댑터가 image_url 로 발행한다.
// 파라미터로만 렌더 → 같은 입력=같은 이미지(CDN 캐시 가능). 한글은 loadOgFonts 서브셋.
//
// 변형(s=…): 기본(없음) = 위 단일 카드(fmt=jpg 면 JPEG — 발행이 붙인다). s=slide = IG 캐러셀 한 장
// (1080×1350, i/n 페이지 표시, fmt=jpg 면 JPEG — IG 캐러셀은 JPEG 만 받음),
// s=beat = 키네틱 릴스 프레임(1080×1920 PNG, 큰 가운데 문구 — video.ts 의 pngSize·kineticInputOk 계약),
// s=story = IG 스토리 한 장(1080×1920 JPEG), s=cover = 릴스 커버(1080×1920 JPEG, publishReel cover_url).
// 사람·얼굴·로고·브랜드 마크는 어떤 변형에도 없다.
//
// 디자인 스위치: 기본은 "ink"(종이와 먹 — cardDesign/ink: 번들 OFL 폰트, 코드로 그린 선화, 원격 fetch 0).
// d=legacy 면 그 URL 만 예전 카드, env SOCIAL_CARD_DESIGN=legacy 면 모든 URL 이 예전 카드(즉시 롤백 —
// 이미 저장된 초안 URL 도 같이 돌아간다). ink 렌더가 실패하면 로그를 남기고 같은 요청을 예전 카드로 그린다.
// ink 전용 파라미터(a 그림 키 · tone 종이 · p 일주 · days 주간 띠 · l 레이아웃 · dl 날짜 · li 목록)는
// 화이트리스트로만 읽는다(cardDesign/ink/params.ts). 레거시는 그 파라미터를 무시한다.

import { ImageResponse } from 'next/og'
import { enabledLocale } from '@/i18n/localeSwitch'
import { HEAVY_HAN_FONT, loadOgFonts, loadOgFontsWithHeavyHan } from '@/lib/share/ogFont'
import { isAllowedCardBg } from '@/lib/social/aiImage'
import { SOCIAL_CATEGORIES, type SocialCategory } from '@/lib/social/types'
import { siteBaseUrl } from '@/lib/tarot/shareLink'
import { rateLimit } from '@/lib/rateLimit'
import { getClientIp } from '@/lib/request-ip'
import { logger } from '@/lib/logger'
import { inkFonts } from '@/lib/social/cardDesign/ink/fonts'
import { cardDesign, parseLists } from '@/lib/social/cardDesign/ink/params'
import { drawnTextHits } from '@/lib/social/cardDesign/ink/drawnCopy'
import { inkCardFromQuery, logInkFallback } from '@/lib/social/cardDesign/ink/request'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const SIZE = { width: 1080, height: 1350 }

function clamp(s: string, max: number): string {
  const t = (s || '').trim()
  return t.length > max ? `${t.slice(0, max - 1).trim()}…` : t
}

// 후크용 — 단어 중간에서 자르지 않는다(공백/구두점 경계에서만). 영어는 한글보다
// 덜 촘촘해 같은 폭에 더 많은 글자가 들어가므로 max 를 언어별로 다르게 준다.
function clampWords(s: string, max: number): string {
  const t = (s || '').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max)
  const lastBreak = Math.max(cut.lastIndexOf(' '), cut.lastIndexOf('—'), cut.lastIndexOf(','))
  const base = lastBreak > max * 0.5 ? cut.slice(0, lastBreak) : cut
  return `${base.trim().replace(/[,—-]$/, '')}…`
}

// 부제(제목) 줄 — 37px 로 두 줄까지 들어가는 64자. 단어 중간에서 절대 자르지 않고(마지막
// 공백에서), 그래도 넘칠 때만 말줄임표. (예전 42자 글자 단위 컷은 "is the match b…" 를 냈다.)
const SUBTITLE_MAX = 64
function clampSubtitle(s: string, max: number = SUBTITLE_MAX): string {
  const t = (s || '').trim().replace(/\s+/g, ' ')
  if (t.length <= max) return t
  const cut = t.slice(0, max)
  const lastSpace = cut.lastIndexOf(' ')
  // 공백이 하나도 없으면(한 단어가 64자 초과) 어쩔 수 없이 글자 단위.
  const base = lastSpace > 0 ? cut.slice(0, lastSpace) : cut.slice(0, max - 1)
  return `${base.replace(/[\s,;:—–·-]+$/, '')}…`
}

// 아이브로(상단 라벨) — 버티컬별로 무엇의 카드인지 바로 읽히게. 예전 단일 문구
// 'KOREAN ASTROLOGY × ZODIAC' 는 타로·점성 카드에서 틀린 말이었다. ko/en 짝 유지.
const EYEBROW: Record<SocialCategory, { en: string; ko: string }> = {
  tarot: { en: 'TAROT · CARD OF THE DAY', ko: '타로 · 오늘의 카드' },
  saju: { en: 'KOREAN ASTROLOGY (SAJU)', ko: '사주 · 오늘의 일진' },
  astrology: { en: 'ASTROLOGY × KOREAN SAJU', ko: '별자리 × 사주' },
  compatibility: { en: 'KOREAN ASTROLOGY · COMPATIBILITY', ko: '사주 · 궁합' },
  calendar: { en: 'KOREAN ASTROLOGY (SAJU)', ko: '사주 · 운세 캘린더' },
  zodiac: { en: 'KOREAN ZODIAC · 12 ANIMALS', ko: '띠별 운세 · 12간지' },
}

function cardEyebrow(v: SocialCategory, isKo: boolean): string {
  return isKo ? EYEBROW[v].ko : EYEBROW[v].en
}

/** 사이트 도메인(스킴·끝 슬래시 없이). */
function siteDomain(): string {
  return siteBaseUrl()
    .replace(/^https?:\/\//, '')
    .replace(/\/$/, '')
}

/** 하단 CTA 줄 — 무료 진입점(/free)까지 적는다. */
function footerCta(isKo: boolean): string {
  const target = `${siteDomain()}/free`
  return isKo ? `생일만 넣으면 무료로 · ${target}` : `Free — just your birthday · ${target}`
}

// 글리프 워터마크를 모서리에 크게 걸쳐 자르면 한 획짜리 한자(土)가 십자가처럼 읽힌다 —
// 캘린더(오행 한 글자)는 잘리지 않게 프레임 안에 통째로 그린다.
const GLYPH_UNCROPPED: ReadonlySet<SocialCategory> = new Set<SocialCategory>(['calendar'])

/**
 * 글리프 위치·크기 — sizes 는 기존 모서리 배치의 (한 글자, 두 글자 이상) 크기. keepMultiWhole =
 * 두 글자 이상이면 버티컬과 무관하게 잘리지 않게(키네틱 비트 — 모서리에서 잘린 未 가 夫 처럼 읽혔다).
 */
function glyphPlacement(
  v: SocialCategory,
  glyph: string,
  sizes: { single: number; multi: number },
  keepMultiWhole = false
): { right: number; bottom: number; fontSize: number } {
  const multi = Array.from(glyph).length >= 2
  if (GLYPH_UNCROPPED.has(v) || (keepMultiWhole && multi)) {
    // 하단 CTA 줄 위, 오른쪽 여백 안 — 글자 전체가 보인다.
    return { right: 88, bottom: 170, fontSize: multi ? 200 : 300 }
  }
  return { right: -30, bottom: -140, fontSize: multi ? sizes.multi : sizes.single }
}

// 버티컬별 강조색 — 카드 결을 가른다(사주=골드, 점성=별빛, 궁합=로즈…).
const ACCENT: Record<SocialCategory, string> = {
  tarot: '#c9a0ff',
  saju: '#e8cc8a',
  astrology: '#8ab4ff',
  compatibility: '#ff8fb0',
  calendar: '#e8a24d',
  zodiac: '#ff9d6b',
}
// 강조색의 반투명 버전 — 오라 글로우/글리프 워터마크용(rgba, satori 안전).
const SOFT: Record<SocialCategory, string> = {
  tarot: 'rgba(201,160,255,',
  saju: 'rgba(232,204,138,',
  astrology: 'rgba(138,180,255,',
  compatibility: 'rgba(255,143,176,',
  calendar: 'rgba(232,162,77,',
  zodiac: 'rgba(255,157,107,',
}
// next.config.ts leaves this route out of the /api no-store rule (a rendered card caches for a day), so
// every non-image answer says no-store itself — a CDN must not keep a 429 or a 500 for a day.
const NO_STORE = { 'cache-control': 'no-store, max-age=0' }

export async function GET(req: Request): Promise<Response> {
  // 비인증·미들웨어 미적용 라우트 — 요청마다 1080×1350 satori 렌더 + (텍스트별)
  // Google Fonts 서브셋 외부 fetch 가 돈다. 무제한이면 파라미터만 바꿔 반복 호출해
  // CPU·아웃바운드를 증폭시킬 수 있으므로 IP 레이트리밋을 직접 건다. 정상 발행
  // 흐름은 카드당 한두 번이라 60/min 은 체감 영향 없음.
  const ip = getClientIp(req.headers)
  const rl = await rateLimit(`social:card:${ip}`, { limit: 60, windowSeconds: 60 })
  if (!rl.allowed) {
    return new Response('Too Many Requests', { status: 429, headers: NO_STORE })
  }

  const url = new URL(req.url)
  // 한국어 카드는 레거시만 — ink 폰트엔 한글이 없다(KO_ENABLED=false 동안엔 lang=ko 도 영어).
  const ko = enabledLocale(url.searchParams.get('lang'), 'en') === 'ko'
  if (!ko && cardDesign(url.searchParams.get('d'), process.env.SOCIAL_CARD_DESIGN) === 'ink') {
    const ink = await renderInk(url)
    if (ink) return ink
  }
  return renderLegacy(url)
}

/* ===================== ink (기본 디자인) ===================== */

// 같은 URL 이 킬 스위치 뒤엔 레거시로 그려지므로 브라우저 캐시는 하루까지만(배포마다 CDN 캐시는 비워진다).
const INK_CACHE = 'public, max-age=86400, s-maxage=86400'

// 공개 라우트라 로그에 원본 s 를 그대로 쓰지 않는다 — 아는 변형 이름만, 모르는 값은 앞 32자(제어 문자 빼고).
const INK_VARIANTS: ReadonlySet<string> = new Set(['slide', 'story', 'cover', 'beat'])
function variantForLog(raw: string | null): string {
  if (raw === null) return 'card'
  if (INK_VARIANTS.has(raw)) return raw
  return Array.from(raw.slice(0, 256).replace(/[\u0000-\u001f\u007f]/g, ''))
    .slice(0, 32)
    .join('')
}

/** ink 카드 — 실패(렌더 예외·빈 출력)면 null(호출부가 레거시로 그린다). JPEG 변환 실패는 PNG 그대로. */
async function renderInk(url: URL): Promise<Response | null> {
  let png: Buffer
  let card: ReturnType<typeof inkCardFromQuery>
  try {
    card = inkCardFromQuery(url.searchParams)
    logInkFallback(card, url.searchParams)
    const res = new ImageResponse(card.element, {
      width: card.width,
      height: card.height,
      fonts: inkFonts(),
    })
    png = Buffer.from(await res.arrayBuffer())
    // satori 오류는 ImageResponse 가 삼키고 빈 본문을 준다 — 빈 이미지를 내보내지 않는다.
    if (png.length === 0) throw new Error('empty render')
  } catch (error) {
    logger.warn('[social/card] ink render failed — serving the legacy card', {
      variant: variantForLog(url.searchParams.get('s')),
      error: error instanceof Error ? error.message : String(error),
    })
    return null
  }
  if (card.format === 'png') {
    return new Response(new Uint8Array(png), {
      headers: { 'content-type': 'image/png', 'cache-control': INK_CACHE },
    })
  }
  try {
    const sharp = (await import('sharp')).default
    const jpg = await sharp(png)
      .flatten({ background: card.background })
      .jpeg({ quality: 90 })
      .toBuffer()
    return new Response(new Uint8Array(jpg), {
      headers: { 'content-type': 'image/jpeg', 'cache-control': INK_CACHE },
    })
  } catch (error) {
    logger.warn('[social/card] ink jpeg conversion failed — serving png', {
      error: error instanceof Error ? error.message : String(error),
    })
    return new Response(new Uint8Array(png), {
      headers: { 'content-type': 'image/png', 'cache-control': INK_CACHE },
    })
  }
}

/* ===================== 레거시 (SOCIAL_CARD_DESIGN=legacy · d=legacy · ko) ===================== */

async function renderLegacy(url: URL): Promise<Response> {
  // 캐러셀 슬라이드·키네틱 릴스 프레임 변형 — 기본 카드(아래) 경로는 그대로.
  const variant = url.searchParams.get('s')
  if (variant === 'slide') return renderSlide(url)
  if (variant === 'beat') return renderBeat(url)
  if (variant === 'story' || variant === 'cover') return renderLegacyTall(url)
  return renderCard(url)
}

/**
 * s=story · s=cover 의 레거시 폴백 — 같은 1080×1920 에 비트 프레임 모양(후크를 가운데 문구로), JPEG
 * (IG 스토리·릴스 커버는 JPEG). ink 가 꺼져도 스토리·커버 URL 이 404·빈 이미지가 되지 않게.
 */
function renderLegacyTall(url: URL): Promise<Response> {
  const u = new URL(url.toString())
  u.searchParams.set('t', url.searchParams.get('h') || url.searchParams.get('t') || '')
  u.searchParams.set('fmt', 'jpg')
  // 입춘 카운트다운 스토리는 시각(ET·PT, 라벨 붙임)이 내용이다 — 레거시에서도 가운데 문구 아래 작은 줄로.
  // 목록은 ink 와 같은 파서(라벨 ≤ 16자·항목 ≤ 24자·최대 2묶음)로 거르고, 공개 쿼리(k=countdown&li=…)로
  // 들어오므로 ink 와 같은 그림 문구 규칙(drawnTextHits — 금지 목록 + copySafetyHits, 공휴일 규칙까지)에
  // 걸리는 줄은 그리지 않는다. 다른 스토리·비트는 그대로.
  const sub =
    url.searchParams.get('k') === 'countdown'
      ? parseLists(url.searchParams.get('li'))
          .map((l) => `${l.label}: ${l.items.join(', ')}`)
          .filter((line) => drawnTextHits(line).length === 0)
      : []
  return renderBeat(u, sub)
}

/** 레거시 기본 카드(1080×1350). */
async function renderCard(url: URL): Promise<Response> {
  const vRaw = url.searchParams.get('v') || 'saju'
  const v: SocialCategory = (SOCIAL_CATEGORIES as readonly string[]).includes(vRaw)
    ? (vRaw as SocialCategory)
    : 'saju'
  // 소셜은 영어 전용(미국 독자) — lang 이 없으면 영어. 한국어 카드는 lang=ko 를 명시할 때만,
  // 그리고 로케일 스위치가 KO 를 켤 때만(KO_ENABLED=false 동안엔 lang=ko 여도 영어 카드).
  const isKo = enabledLocale(url.searchParams.get('lang'), 'en') === 'ko'
  const title = clampSubtitle(url.searchParams.get('t') || '')
  // 후크가 비면 제목을 헤드라인으로 승격(빈 카드 방지). 영어는 덜 촘촘해 max 를 넉넉히.
  const hook = clampWords(url.searchParams.get('h') || title, isKo ? 54 : 66)
  const glyph = clamp(url.searchParams.get('g') || '', 4)
  // AI 배경(aiImage.ts 가 Blob 에 저장) — 우리 스토어 URL 만 허용(SSRF/악용 차단).
  const bgRaw = url.searchParams.get('bg') || ''
  const bg = bgRaw && isAllowedCardBg(bgRaw) ? bgRaw : null
  const accent = ACCENT[v]
  const soft = SOFT[v]
  // 브랜드 라인 — 버티컬별 아이브로(EYEBROW). EN 은 K-웨이브 후광을 탄 'KOREAN ASTROLOGY'
  // (발견 훅)를 사주 계열에 앞세우고, 타로·점성은 그 카드가 무엇인지 그대로 적는다.
  const eyebrow = cardEyebrow(v, isKo)
  const cta = footerCta(isKo)
  const glyphAt = glyphPlacement(v, glyph, { single: 560, multi: 400 })
  // 후크가 짧으면 더 크게(임팩트), 길면 줄여 넘침 방지.
  const hookSize = hook.length <= 22 ? 96 : hook.length <= 40 ? 80 : hook.length <= 54 ? 70 : 62

  const fonts = await loadOgFonts(eyebrow, hook, title, cta, glyph)
  const res = new ImageResponse(
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        display: 'flex',
        background: 'linear-gradient(158deg, #16111f 0%, #0b0812 54%, #180a16 100%)',
        color: '#f3eee6',
        fontFamily: 'NotoKR, sans-serif',
      }}
    >
      {/* AI 배경 — 전면 깔고 어두운 오버레이로 텍스트 대비 확보 */}
      {bg ? (
        // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- satori(ImageResponse) 렌더러는 원시 <img> 만 지원하고 alt 는 무의미(출력물이 이미지)
        <img
          src={bg}
          width={SIZE.width}
          height={SIZE.height}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
          }}
        />
      ) : null}
      {bg ? (
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            display: 'flex',
            background:
              'linear-gradient(180deg, rgba(11,8,18,0.55) 0%, rgba(11,8,18,0.35) 42%, rgba(11,8,18,0.82) 100%)',
          }}
        />
      ) : null}
      {/* 오라 글로우 — 상단 강조색 빛무리로 깊이감 (AI 배경 위엔 과해서 생략) */}
      {!bg ? (
        <div
          style={{
            position: 'absolute',
            top: -320,
            right: -220,
            width: 1000,
            height: 1000,
            display: 'flex',
            background: `radial-gradient(closest-side, ${soft}0.22) 0%, ${soft}0) 72%)`,
          }}
        />
      ) : null}
      {/* 글리프 워터마크 — 간지/오행 한자로 버티컬 정체성 시각화 */}
      {glyph ? (
        <div
          style={{
            position: 'absolute',
            right: glyphAt.right,
            bottom: glyphAt.bottom,
            display: 'flex',
            fontSize: glyphAt.fontSize,
            lineHeight: 1,
            fontFamily: 'HeavyKR, sans-serif',
            color: `${soft}0.16)`,
          }}
        >
          {glyph}
        </div>
      ) : null}

      {/* 콘텐츠 — 오라·글리프 위에 */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 88,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: 33, letterSpacing: 1, color: accent, fontWeight: 700 }}>
            {eyebrow}
          </div>
          <div style={{ fontSize: 29, color: '#8a8398', letterSpacing: 2 }}>DestinyPal</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
          <div
            style={{
              fontSize: hookSize,
              fontWeight: 800,
              lineHeight: 1.14,
              fontFamily: 'HeavyKR, sans-serif',
              color: '#fbf7ef',
            }}
          >
            {hook}
          </div>
          {title && title !== hook ? (
            // 64자까지 두 줄로 감싼다(폭 904px · 37px). 줄바꿈은 satori 가 단어 경계에서.
            <div style={{ fontSize: 37, color: '#c3bccc', lineHeight: 1.35, maxWidth: 904 }}>
              {title}
            </div>
          ) : null}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <div
            style={{ width: 48, height: 5, background: accent, borderRadius: 3, display: 'flex' }}
          />
          <div style={{ fontSize: 30, color: '#a7afc0' }}>{cta}</div>
        </div>
      </div>
    </div>,
    { ...SIZE, fonts: fonts.length ? fonts : undefined }
  )
  // fmt=jpg — 발행용(IG 는 JPEG 를 문서화). 그 밖의 호출(미리보기 등)은 PNG 그대로.
  return url.searchParams.get('fmt') === 'jpg' ? toJpeg(res) : res
}

/* ===================== 변형: 캐러셀 슬라이드 · 릴스 비트 ===================== */

const SLIDE_SIZE = { width: 1080, height: 1350 }
const BEAT_SIZE = { width: 1080, height: 1920 }
// 캐러셀 상한(IG API 10장) — 페이지 표시 파라미터 클램프용.
const MAX_SLIDES = 10

function intParam(raw: string | null, min: number, max: number, fallback: number): number {
  const n = parseInt(raw || '', 10)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

interface VariantLook {
  v: SocialCategory
  isKo: boolean
  glyph: string
  bg: string | null
  accent: string
  soft: string
  eyebrow: string
}

// 소셜(EN 전용) 용이라 lang 미지정 = en — 기본 카드와 같다.
function variantLook(url: URL): VariantLook {
  const vRaw = url.searchParams.get('v') || 'saju'
  const v: SocialCategory = (SOCIAL_CATEGORIES as readonly string[]).includes(vRaw)
    ? (vRaw as SocialCategory)
    : 'saju'
  const isKo = enabledLocale(url.searchParams.get('lang'), 'en') === 'ko'
  const bgRaw = url.searchParams.get('bg') || ''
  return {
    v,
    isKo,
    glyph: clamp(url.searchParams.get('g') || '', 4),
    // 기본 카드와 같은 허용목록 — 우리 Blob 스토어 URL 만(SSRF/악용 차단).
    bg: bgRaw && isAllowedCardBg(bgRaw) ? bgRaw : null,
    accent: ACCENT[v],
    soft: SOFT[v],
    eyebrow: cardEyebrow(v, isKo),
  }
}

/** 배경 레이어(그라데이션 위: AI 배경+어두운 막 / 오라 글로우 / 글리프 워터마크). */
function backdrop(
  look: VariantLook,
  size: { width: number; height: number },
  overlay: string,
  glyphPx: number,
  keepMultiWhole = false
) {
  const glyphAt = glyphPlacement(
    look.v,
    look.glyph,
    { single: glyphPx, multi: Math.round(glyphPx * 0.72) },
    keepMultiWhole
  )
  return [
    look.bg ? (
      // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- satori(ImageResponse) 렌더러는 원시 <img> 만 지원하고 alt 는 무의미(출력물이 이미지)
      <img
        key="bg"
        src={look.bg}
        width={size.width}
        height={size.height}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
        }}
      />
    ) : null,
    look.bg ? (
      <div
        key="shade"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          display: 'flex',
          background: overlay,
        }}
      />
    ) : null,
    !look.bg ? (
      <div
        key="aura"
        style={{
          position: 'absolute',
          top: -320,
          right: -220,
          width: 1000,
          height: 1000,
          display: 'flex',
          background: `radial-gradient(closest-side, ${look.soft}0.22) 0%, ${look.soft}0) 72%)`,
        }}
      />
    ) : null,
    look.glyph ? (
      <div
        key="glyph"
        style={{
          position: 'absolute',
          right: glyphAt.right,
          bottom: glyphAt.bottom,
          display: 'flex',
          fontSize: glyphAt.fontSize,
          lineHeight: 1,
          fontFamily: 'HeavyKR, sans-serif',
          color: `${look.soft}0.13)`,
        }}
      >
        {look.glyph}
      </div>
    ) : null,
  ]
}

const ROOT_STYLE = {
  position: 'relative' as const,
  width: '100%',
  height: '100%',
  display: 'flex',
  background: 'linear-gradient(158deg, #16111f 0%, #0b0812 54%, #180a16 100%)',
  color: '#f3eee6',
  fontFamily: 'NotoKR, sans-serif',
}

/**
 * fmt=jpg — PNG 렌더를 sharp 로 JPEG(품질 90) 변환. IG 캐러셀 image_url 은 JPEG 만
 * 받는다(문서 기준). sharp 는 렌더할 때만 로드한다(기본 카드 경로 무영향). 변환이
 * 실패하면 PNG 그대로 — 발행 측은 캐러셀 실패 시 단일 이미지로 폴백한다.
 */
async function toJpeg(res: Response): Promise<Response> {
  const cacheControl = res.headers.get('cache-control') || 'public, max-age=86400'
  let png: Buffer
  try {
    png = Buffer.from(await res.arrayBuffer())
  } catch (error) {
    logger.warn('[social/card] render failed', {
      error: error instanceof Error ? error.message : String(error),
    })
    return new Response('render failed', { status: 500, headers: NO_STORE })
  }
  try {
    const sharp = (await import('sharp')).default
    const jpg = await sharp(png).flatten({ background: '#0b0812' }).jpeg({ quality: 90 }).toBuffer()
    return new Response(new Uint8Array(jpg), {
      headers: { 'content-type': 'image/jpeg', 'cache-control': cacheControl },
    })
  } catch (error) {
    logger.warn('[social/card] jpeg conversion failed — serving png', {
      error: error instanceof Error ? error.message : String(error),
    })
    return new Response(new Uint8Array(png), {
      headers: { 'content-type': 'image/png', 'cache-control': cacheControl },
    })
  }
}

/** s=slide — IG 캐러셀 한 장(1080×1350). k=cover|detail|cta, t=제목, b=본문, i/n=페이지. */
async function renderSlide(url: URL): Promise<Response> {
  const look = variantLook(url)
  const total = intParam(url.searchParams.get('n'), 1, MAX_SLIDES, 1)
  const index = intParam(url.searchParams.get('i'), 1, total, 1)
  const kRaw = url.searchParams.get('k')
  const kind: 'cover' | 'detail' | 'cta' = kRaw === 'cover' || kRaw === 'cta' ? kRaw : 'detail'
  const heading = clampWords(url.searchParams.get('t') || '', 70)
  const body = kind === 'cta' ? '' : clampWords(url.searchParams.get('b') || '', 180)
  const pager = `${index}/${total}`
  const swipe = look.isKo ? '넘겨 보기' : 'Swipe'
  const ctaLine = footerCta(look.isKo)
  const label = kind === 'detail' ? String(Math.max(1, index - 1)).padStart(2, '0') : ''
  const len = heading.length
  const headingSize =
    kind === 'cover'
      ? len <= 22
        ? 96
        : len <= 40
          ? 82
          : 70
      : kind === 'cta'
        ? 84
        : len <= 30
          ? 66
          : len <= 50
            ? 58
            : 52
  const footer = kind === 'cover' ? swipe : kind === 'cta' ? ctaLine : ''

  const fonts = await loadOgFonts(look.eyebrow, heading, body, footer, label, pager, look.glyph)
  const res = new ImageResponse(
    <div style={ROOT_STYLE}>
      {backdrop(
        look,
        SLIDE_SIZE,
        kind === 'cover'
          ? 'linear-gradient(180deg, rgba(11,8,18,0.55) 0%, rgba(11,8,18,0.35) 42%, rgba(11,8,18,0.82) 100%)'
          : 'linear-gradient(180deg, rgba(11,8,18,0.80) 0%, rgba(11,8,18,0.86) 100%)',
        560
      )}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 88,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: 33, letterSpacing: 1, color: look.accent, fontWeight: 700 }}>
            {look.eyebrow}
          </div>
          <div style={{ fontSize: 29, color: '#8a8398', letterSpacing: 2 }}>DestinyPal</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 30 }}>
          {kind === 'cta' ? (
            <div
              style={{
                width: 120,
                height: 8,
                background: look.accent,
                borderRadius: 4,
                display: 'flex',
              }}
            />
          ) : null}
          {label ? (
            <div
              style={{
                display: 'flex',
                fontSize: 46,
                fontFamily: 'HeavyKR, sans-serif',
                color: look.accent,
                letterSpacing: 2,
              }}
            >
              {label}
            </div>
          ) : null}
          <div
            style={{
              display: 'flex',
              fontSize: headingSize,
              fontWeight: 800,
              lineHeight: 1.14,
              fontFamily: 'HeavyKR, sans-serif',
              color: '#fbf7ef',
            }}
          >
            {heading}
          </div>
          {body ? (
            <div
              style={{
                display: 'flex',
                fontSize: kind === 'cover' ? 37 : 40,
                color: kind === 'cover' ? '#c3bccc' : '#ddd6e4',
                lineHeight: 1.42,
              }}
            >
              {body}
            </div>
          ) : null}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <div
              style={{
                width: 48,
                height: 5,
                background: look.accent,
                borderRadius: 3,
                display: 'flex',
              }}
            />
            {footer ? <div style={{ fontSize: 30, color: '#a7afc0' }}>{footer}</div> : null}
          </div>
          <div style={{ fontSize: 29, color: '#8a8398', letterSpacing: 2 }}>{pager}</div>
        </div>
      </div>
    </div>,
    { ...SLIDE_SIZE, fonts: fonts.length ? fonts : undefined }
  )
  return url.searchParams.get('fmt') === 'jpg' ? toJpeg(res) : res
}

/** s=beat — 키네틱 릴스 프레임(1080×1920 PNG). 큰 가운데 문구, 릴스 UI 안전 여백. */
/**
 * sub = 가운데 문구 아래 작은 줄(레거시 카운트다운 스토리만 — renderLegacyTall 이 li 를 파싱해 그림 문구
 * 규칙을 지난 줄만 넘긴다). s=beat 요청 자체로는 sub 를 넣을 수 없다.
 */
async function renderBeat(url: URL, sub: readonly string[] = []): Promise<Response> {
  const look = variantLook(url)
  const text = clampWords(url.searchParams.get('t') || '', 60)
  const len = text.length
  const textSize = len <= 16 ? 122 : len <= 28 ? 106 : len <= 44 ? 90 : 78
  const subLines = sub
    .map((x) => clampSubtitle(x))
    .filter(Boolean)
    .slice(0, 2)

  // 헤드라인의 한자·콜론은 굵은 보조 폰트로(Black Han Sans 엔 한자가 없고 콜론이 기울어 있다).
  const fonts = await loadOgFontsWithHeavyHan(text, look.eyebrow, look.glyph, ...subLines)
  const res = new ImageResponse(
    <div style={ROOT_STYLE}>
      {backdrop(
        look,
        BEAT_SIZE,
        'linear-gradient(180deg, rgba(11,8,18,0.72) 0%, rgba(11,8,18,0.62) 50%, rgba(11,8,18,0.86) 100%)',
        720,
        true
      )}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          alignItems: 'center',
          // 릴스 UI(상단 탭·하단 캡션/버튼)에 가리지 않는 안전 여백.
          padding: '210px 96px 380px 96px',
        }}
      >
        <div style={{ fontSize: 34, letterSpacing: 1, color: look.accent, fontWeight: 700 }}>
          {look.eyebrow}
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 44,
            width: '100%',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              textAlign: 'center',
              width: '100%',
              fontSize: textSize,
              fontWeight: 800,
              lineHeight: 1.12,
              fontFamily: `HeavyKR, ${HEAVY_HAN_FONT}, sans-serif`,
              color: '#fbf7ef',
            }}
          >
            {text}
          </div>
          <div
            style={{
              width: 96,
              height: 8,
              background: look.accent,
              borderRadius: 4,
              display: 'flex',
            }}
          />
          {subLines.length > 0 ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 14,
                width: '100%',
              }}
            >
              {subLines.map((line, i) => (
                <div
                  key={i}
                  style={{
                    display: 'flex',
                    justifyContent: 'center',
                    textAlign: 'center',
                    fontSize: 44,
                    fontWeight: 700,
                    color: '#e8e2f2',
                  }}
                >
                  {line}
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div style={{ fontSize: 32, color: '#8a8398', letterSpacing: 2 }}>DestinyPal</div>
      </div>
    </div>,
    { ...BEAT_SIZE, fonts: fonts.length ? fonts : undefined }
  )
  return url.searchParams.get('fmt') === 'jpg' ? toJpeg(res) : res
}
