/**
 * 로케일 스위치 — 제품이 어떤 언어를 서빙하는지 정하는 **단 하나의 지점**.
 *
 * Owner decision 20 (2026-11-29): 해외 타깃으로 당분간 영어 전용(EN-only)으로 서빙한다.
 * KO_ENABLED=false 인 동안 모든 방문자는 Accept-Language · locale 쿠키 · ?lang/?locale ·
 * /ko URL 과 무관하게 영어를 받는다. 한국어 문자열·컴포넌트(ko/en 쌍)는 지우지 않고
 * 그대로 둔다 — 이 상수 하나를 true 로 바꾸면 예전 동작(/ko 리라이트 · EN/KO 토글 ·
 * hreflang ko · sitemap /ko)이 그대로 돌아온다.
 * 그래서 영어 전용 중엔 locale 쿠키(·localStorage)를 쓰지도 덮어쓰지도 않는다(proxy · I18nProvider).
 * 여기서 locale=en 을 심어 두면 스위치를 켠 뒤에도 그 방문자는 쿠키 때문에 영어에 묶인다.
 * (public/manifest.json 의 "lang" 은 스위치 대상이 아니다 — 매니페스트 name/description 이
 * 영어라 'en' 으로 고정한 정적 값이다.)
 *
 * 로케일을 정하거나 클라이언트 입력을 믿는 곳(proxy · detectServerLocale · I18nProvider ·
 * API 의 locale/lang 입력 · 푸시 수신 로케일 · 공유 링크 isKo)은 전부 이 모듈을 거친다.
 * 결제(Stripe Price·청구 통화)는 로케일과 무관하다 — 팩당 Price 하나(lib/payments/prices.ts).
 * 화면의 가격 표기(₩/$)만 클라이언트 로케일을 따른다.
 * 순수 모듈 — server-only 임포트가 없어 edge(proxy) · 서버 · 클라이언트 어디서나 쓴다.
 *
 * 테스트에서 한국어 경로를 켜려면(재활성화 회귀 방지):
 *   vi.mock('@/i18n/localeSwitch', async (importOriginal) => {
 *     const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
 *     return { ...m, ...m.createLocalePolicy(true) }
 *   })
 */

export type AppLocale = 'en' | 'ko'

/** 기본 로케일 — 영어 시장 우선. */
export const DEFAULT_LOCALE: AppLocale = 'en'

/**
 * 한국어 서빙 스위치. false = 영어 전용(현재), true = 한국어 재활성화.
 * (리터럴 false 로 좁혀지지 않게 boolean 으로 둔다 — KO 경로가 타입상 죽은 코드가 되지 않도록.)
 */
const KO_SWITCH: boolean = false

export interface LocalePolicy {
  /** 한국어를 서빙하는가. */
  readonly KO_ENABLED: boolean
  /** 지금 서빙하는 로케일 목록. */
  readonly ENABLED_LOCALES: readonly AppLocale[]
  /** l 이 지금 서빙하는 로케일인가(정확히 'en' | 'ko' 만 — 접두사 파싱은 호출부 몫). */
  isLocaleEnabled(l: unknown): l is AppLocale
  /**
   * 임의 입력(쿠키 · 쿼리 · body · DB 컬럼)을 서빙 가능한 로케일로 정규화한다.
   * KO 비활성이면 무엇이 오든 'en'. 활성이면 'en'/'ko' 는 그대로, 그 외(빈 값 포함)는
   * fallback — 호출부의 기존 기본값(예: 예전 `x === 'en' ? 'en' : 'ko'` 는 fallback 'ko')을 넘긴다.
   */
  enabledLocale(raw: unknown, fallback?: AppLocale): AppLocale
}

/** 스위치 값에 대한 정책을 만든다 — 모듈 기본값과 테스트의 KO-on 목이 같은 구현을 쓴다. */
export function createLocalePolicy(koEnabled: boolean): LocalePolicy {
  const ENABLED_LOCALES: readonly AppLocale[] = koEnabled ? ['en', 'ko'] : ['en']
  const isLocaleEnabled = (l: unknown): l is AppLocale =>
    typeof l === 'string' && (ENABLED_LOCALES as readonly string[]).includes(l)
  const enabledLocale = (raw: unknown, fallback: AppLocale = DEFAULT_LOCALE): AppLocale => {
    if (!koEnabled) return 'en'
    return raw === 'en' || raw === 'ko' ? raw : fallback
  }
  return { KO_ENABLED: koEnabled, ENABLED_LOCALES, isLocaleEnabled, enabledLocale }
}

const policy = createLocalePolicy(KO_SWITCH)

export const KO_ENABLED: boolean = policy.KO_ENABLED
export const ENABLED_LOCALES: readonly AppLocale[] = policy.ENABLED_LOCALES
export const isLocaleEnabled: LocalePolicy['isLocaleEnabled'] = policy.isLocaleEnabled
export const enabledLocale: LocalePolicy['enabledLocale'] = policy.enabledLocale
