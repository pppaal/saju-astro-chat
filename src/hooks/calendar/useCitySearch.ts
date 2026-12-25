// src/hooks/calendar/useCitySearch.ts
import { useState, useCallback, useEffect, useRef } from 'react'
import { searchCities } from '@/lib/cities'
import { timezoneFromCoordinates } from '@/lib/datetime/resolveTimezone'
import { logger } from '@/lib/logger'

interface CityHit {
  name: string
  country: string
  lat: number
  lon: number
  timezone?: string
  // /api/cities 가 dr5hn states 데이터 매칭으로 부여하는 admin1 영문명.
  // Springfield(IL)/Springfield(MO) 같은 동명 도시 구분에 사용.
  region?: string
  nameKr?: string
  countryKr?: string
  displayKr?: string
  displayEn?: string
}

interface UseCitySearchReturn {
  suggestions: CityHit[]
  selectedCity: CityHit | null
  openSug: boolean
  isUserTyping: boolean
  cityErr: string | null
  setOpenSug: (open: boolean) => void
  setSelectedCity: (city: CityHit | null) => void
  handleCityInputChange: (value: string) => void
  handleCitySelect: (city: CityHit) => CityHit
}

const MIN_QUERY_LENGTH = 2
const SEARCH_LIMIT = 20
const DEBOUNCE_MS = 80

// 도시 인덱스 prewarm 플래그 — 페이지 세션 1 회만 실행. /api/cities 의
// 16 MB JSON 첫 파싱이 500~800ms 걸려, 사용자가 도시 이름 첫 글자를 입력하면
// 그 spike 가 응답을 막아 "내정보 입력 시 로딩" 으로 보였다. 어느 화면이든
// 도시 입력 컴포넌트가 mount 되는 순간 fire-and-forget 으로 캐시 워밍 →
// 사용자가 타이핑 시작할 즈음엔 캐시 따뜻함.
let prewarmInFlight: Promise<unknown> | null = null
function prewarmCitiesIndex(): void {
  if (typeof window === 'undefined') return
  if (prewarmInFlight) return
  // q=a&limit=1: 라우트의 짧은 경로(인덱스 로드 + 단일 행 매칭)를 트리거
  // 하면서 응답은 작음. 실패해도 사용자 실제 검색 때 정상 fallback.
  prewarmInFlight = fetch('/api/cities?q=a&limit=1').catch(() => null)
}

/**
 * Hook for city search with suggestions and timezone lookup
 */
export function useCitySearch(locale = 'ko'): UseCitySearchReturn {
  const [suggestions, setSuggestions] = useState<CityHit[]>([])
  const [selectedCity, setSelectedCity] = useState<CityHit | null>(null)
  const [openSug, setOpenSug] = useState(false)
  const [isUserTyping, setIsUserTyping] = useState(false)
  const [cityErr, setCityErr] = useState<string | null>(null)

  const debounceTimer = useRef<NodeJS.Timeout | null>(null)
  const requestIdRef = useRef(0)
  const localCacheRef = useRef<Map<string, CityHit[]>>(new Map())

  const handleCityInputChange = useCallback(
    (value: string) => {
      setIsUserTyping(true)
      setOpenSug(false)
      setCityErr(null)

      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current)
      }

      const trimmed = value.trim()
      if (trimmed.length < MIN_QUERY_LENGTH) {
        setSuggestions([])
        setIsUserTyping(false)
        return
      }

      const cached = localCacheRef.current.get(trimmed)
      if (cached) {
        setSuggestions(cached)
        setOpenSug(cached.length > 0)
        setIsUserTyping(false)
        return
      }

      debounceTimer.current = setTimeout(async () => {
        const requestId = ++requestIdRef.current
        try {
          const results = await searchCities(trimmed, { limit: SEARCH_LIMIT })
          if (requestId !== requestIdRef.current) {
            return
          }

          localCacheRef.current.set(trimmed, results)

          if (results.length === 0) {
            setCityErr(locale === 'ko' ? '도시를 찾을 수 없습니다' : 'City not found')
            setSuggestions([])
          } else {
            setSuggestions(results)
            setOpenSug(true)
          }
        } catch (err) {
          logger.error('[useCitySearch] Search failed', {
            error: err instanceof Error ? err.message : 'Unknown',
          })
          setCityErr(locale === 'ko' ? '검색 실패' : 'Search failed')
          setSuggestions([])
        } finally {
          if (requestId === requestIdRef.current) {
            setIsUserTyping(false)
          }
        }
      }, DEBOUNCE_MS)
    },
    [locale]
  )

  const handleCitySelect = useCallback(
    (city: CityHit): CityHit => {
      try {
        const tz = city.timezone || timezoneFromCoordinates(city.lat, city.lon)
        if (!tz) throw new Error('no time zone for the coordinates')
        const enrichedCity = { ...city, timezone: tz }

        setSelectedCity(enrichedCity)
        setOpenSug(false)
        setSuggestions([])
        setCityErr(null)

        logger.info('[useCitySearch] City selected', {
          city: city.name,
          timezone: tz,
        })

        return enrichedCity
      } catch (err) {
        logger.error('[useCitySearch] Timezone lookup failed', {
          error: err instanceof Error ? err.message : 'Unknown',
        })
        setCityErr(locale === 'ko' ? '타임존 조회 실패' : 'Timezone lookup failed')
        return city
      }
    },
    [locale]
  )

  // Mount 시 도시 인덱스 prewarm 1회 fire-and-forget. 페이지 세션 내 중복
  // 호출은 prewarmCitiesIndex 안의 in-flight guard 가 차단.
  useEffect(() => {
    prewarmCitiesIndex()
  }, [])

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current)
      }
    }
  }, [])

  return {
    suggestions,
    selectedCity,
    openSug,
    isUserTyping,
    cityErr,
    setOpenSug,
    setSelectedCity,
    handleCityInputChange,
    handleCitySelect,
  }
}
