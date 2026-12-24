'use client'

// src/app/compatibility/free/page.tsx
//
// 무료 궁합 — 로그인 없이 두 사람 생년월일만 넣으면 바로 결과. 바이럴 미끼:
// 친구·연인과 함께 해보고(소셜성), 결과를 공유(/r 링크)해 다시 사람을 끌어온다.
//
// UI 는 통합 리포트(IntegratedReport)와 같은 밝은 페이퍼 결 — 번호 섹션 + ✦ +
// 골드 헤어라인 + 넉넉한 여백으로 "깔끔하게" 읽힌다(freeCompat.module.css).
// 깊은 관계 상담(처방·시기·1:1)은 유료 궁합 상담사의 몫이라 맨 아래 CTA 로 전환.
//
// 계산 파이프라인은 검증된 상담사 경로를 그대로 재사용한다:
//   /api/saju ×2 + /api/astrology ×2 → /api/compatibility/report
// (모두 requireToken 만이라 무로그인 가능. unwrap/pillars 헬퍼는 상담사
//  CompatChartModal 과 동일 — 셰이프가 갈리지 않게 같은 변환을 쓴다.)

import { useState, useCallback, useEffect, useRef } from 'react'
import { useSession } from 'next-auth/react'
import Link from 'next/link'
import { Heart, Loader2, Sparkles, Download, ChevronDown } from 'lucide-react'
import { useI18n } from '@/i18n/I18nProvider'
import {
  BirthInfoFields,
  type BirthFieldsClasses,
  type BirthFieldsPatch,
} from '@/components/birth/BirthInfoFields'
import {
  getStoredBirthInfo,
  normGender,
  timeToState,
  type StoredBirthInfo,
} from '@/app/(main)/birthInfoStorage'
import { resolveBirthTimeAnchor } from '@/lib/saju/birthTimeAnchor'
import { ScoreBreakdown } from '@/components/report/atoms/ScoreBreakdown'
import { ShareCompatibilityButton } from '@/components/compatibility/ShareCompatibilityButton'
import { ReferralInviteButton } from '@/components/referral/ReferralInviteButton'
import { spouseFeeling } from '@/lib/compatibility/compatChartLabels'
import type { SajuPillarInput } from '@/lib/compatibility/sajuSynastryFormatter'
import type { CompatReport } from '@/lib/compatibility/compatReport'
import {
  buildFreeCompatNarrative,
  freeCompatShareCopy,
  josa,
} from '@/lib/compatibility/freeReport/buildNarrative'
import type { FreeReportTheme } from '@/lib/compatibility/freeReport/types'
import type { CompatInviter } from '@/lib/tarot/shareLink'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import {
  buildCompatCounselorHref,
  toCounselorPerson,
} from '@/app/compatibility/lib/counselorHandoff'
import { logger } from '@/lib/logger'
import { defaultLatitudeFor, defaultLongitudeFor, getUserTimezone } from '@/lib/saju/timezone'
import { resolveBirthTimezoneOnDevice } from '@/lib/datetime/resolveTimezone'
import { hasBirthPlace, missingDetailLines } from './missingDetails'
import s from './freeCompat.module.css'

/**
 * 출생 타임존 — 저장 tz → 출생 도시 좌표의 tz → 보는 사람 기기 tz(F5-2 순서). 서울을
 * 하드코딩하지 않는다(글로벌 제품, G13).
 */
const birthTzOf = (p: {
  timeZone: string | null
  latitude: number | null
  longitude: number | null
}) =>
  resolveBirthTimezoneOnDevice(
    { timezone: p.timeZone, latitude: p.latitude, longitude: p.longitude },
    getUserTimezone()
  )

// BirthInfoFields 에 넘기는 라이트(종이) 테마 클래스 — 흰 입력 박스 + 골드 포커스.
// Required<> — 키 하나라도 빠지면 타입 오류(특히 hint: 빠지면 고른 출생지 줄이 크림 카드 위 흰 글씨).
const lightFieldClasses: Required<BirthFieldsClasses> = {
  field: 'flex flex-col gap-1.5',
  label: 'text-[12.5px] font-semibold tracking-[0.02em] text-[#6c665b]',
  input:
    'w-full rounded-xl border border-[#e2dccf] bg-white px-3 py-2.5 text-[16px] text-[#211f1b] outline-none transition focus:border-[#c9a85f] disabled:cursor-not-allowed disabled:opacity-50',
  row: 'grid grid-cols-2 gap-2.5',
  checkboxLabel: 'mt-1.5 flex cursor-pointer items-center gap-1.5 text-[12px] text-[#6c665b]',
  // color-scheme:light — 없으면 사이트의 어두운 색 구성이 빈 상자를 어둡게 칠해 체크된 것처럼 보인다.
  checkbox: 'h-3.5 w-3.5 cursor-pointer accent-[#a9833b] [color-scheme:light]',
  suggestionList:
    'absolute left-0 right-0 top-[calc(100%+4px)] z-20 max-h-56 overflow-auto rounded-xl border border-[#e2dccf] bg-white p-1 shadow-[0_16px_40px_rgba(60,48,40,0.18)]',
  suggestionItem:
    'block w-full rounded-lg px-2.5 py-2 text-left text-[13px] text-[#211f1b] transition hover:bg-[rgba(169,131,59,0.12)]',
  // 고른 출생지 한 줄(점검 FX-05) — 크림 카드(#fcfbf7) 위 먹색, 대비 약 10:1.
  hint: 'text-[#44403c]',
}

interface Person {
  name: string
  birthDate: string
  birthTime: string
  timeUnknown: boolean
  gender: 'male' | 'female' | ''
  city: string
  latitude: number | null
  longitude: number | null
  timeZone: string | null
}

const emptyPerson = (): Person => ({
  name: '',
  birthDate: '',
  birthTime: '',
  timeUnknown: false,
  gender: '',
  city: '',
  latitude: null,
  longitude: null,
  timeZone: null,
})

// "저장된 정보 불러오기" 옵션 — 로그인: 내 정보(DB 프로필) + 등록된 지인. 비로그인: 이 기기에 저장된 생일.
// 상담사 CompatPersonPickerModal 과 동일 셰이프 — 같은 패턴이 갈리지 않게.
interface LoadOption {
  key: string
  label: string
  sub?: string
  name: string
  birthDate: string
  birthTime: string
  timeUnknown: boolean
  gender: 'male' | 'female' | ''
  city: string
  latitude: number | null
  longitude: number | null
  timeZone: string | null
}

// 이 기기에 저장된 생일(localStorage) → "내 정보" 옵션.
const storedToOption = (seed: StoredBirthInfo, isKo: boolean): LoadOption => ({
  key: 'me',
  label: isKo ? '내 정보' : 'My info',
  name: seed.name || '',
  birthDate: seed.birthDate,
  // tri-state SSOT — 명시 플래그가 있으면 신뢰(false + '00:00' = 실제 자정).
  ...timeToState(seed.birthTime, seed.birthTimeUnknown),
  gender: normGender(seed.gender),
  city: seed.city || '',
  latitude: seed.latitude ?? null,
  longitude: seed.longitude ?? null,
  timeZone: seed.timeZone ?? null,
})

// LoadOption → free 페이지 Person 매핑. 좌표·타임존까지 실어 도시 재선택 경고 방지.
const optionToPerson = (o: LoadOption): Person => ({
  name: o.name,
  birthDate: o.birthDate,
  birthTime: o.timeUnknown ? '' : o.birthTime,
  timeUnknown: o.timeUnknown,
  gender: o.gender,
  city: o.city,
  latitude: o.latitude,
  longitude: o.longitude,
  timeZone: o.timeZone,
})

// unwrap / pillars 변환 — CompatChartModal 과 동일 로직(SSOT 가 갈리지 않게).
function unwrapSaju(raw: unknown): Record<string, unknown> | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  return (r.data as Record<string, unknown>) ?? r
}
function unwrapAstro(raw: unknown): Record<string, unknown> | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const r = raw as Record<string, unknown>
  const data = (r.data as Record<string, unknown>) ?? r
  return (
    (data.chartData as Record<string, unknown>) ?? (r.chartData as Record<string, unknown>) ?? data
  )
}
function sajuToPillars(saju: Record<string, unknown> | undefined): SajuPillarInput[] | null {
  if (!saju) return null
  const pillars = (saju.pillars as Record<string, unknown> | undefined) ?? undefined
  const cell = (p: unknown): SajuPillarInput => {
    const o = (p ?? {}) as Record<string, unknown>
    const hs = (o.heavenlyStem ?? {}) as Record<string, unknown>
    const eb = (o.earthlyBranch ?? {}) as Record<string, unknown>
    return { stem: String(hs.name ?? ''), branch: String(eb.name ?? '') }
  }
  const out = [
    cell(saju.yearPillar ?? pillars?.year),
    cell(saju.monthPillar ?? pillars?.month),
    cell(saju.dayPillar ?? pillars?.day),
    cell(saju.timePillar ?? saju.hourPillar ?? pillars?.time),
  ]
  if (!out[2].stem || !out[2].branch) return null
  return out
}

// 한글 받침 유무로 주제 조사(은/는) — "준영는"(X) → "준영은"(O). (CompatChartModal 동일)
function withNeun(name: string): string {
  if (!name) return name
  const c = name.charCodeAt(name.length - 1)
  if (c >= 0xac00 && c <= 0xd7a3) return name + ((c - 0xac00) % 28 !== 0 ? '은' : '는')
  return name + '는'
}

const apiHeaders = {
  'Content-Type': 'application/json',
  'X-API-Token': process.env.NEXT_PUBLIC_API_TOKEN || '',
}

export default function FreeCompatibilityPage() {
  const { locale } = useI18n()
  const isKo = locale === 'ko'
  const [personA, setPersonA] = useState<Person>(emptyPerson)
  const [personB, setPersonB] = useState<Person>(emptyPerson)
  const [phase, setPhase] = useState<'input' | 'loading' | 'result'>('input')
  const [report, setReport] = useState<CompatReport | null>(null)
  // 초대 링크(?invite=)로 들어온 세션 표식 — 결과 완주 시 invite_converted 계측.
  // ref 는 콜백(analyze/onReset)용, state 는 렌더용(공유 프롬프트를 "초대자에게
  // 되돌려 보내기"로 프레이밍). 둘 다 초대 effect 에서 함께 세운다.
  const cameFromInviteRef = useRef(false)
  const [cameFromInvite, setCameFromInvite] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // ── 저장된 정보 불러오기 ─────────────────────────────────────────────
  const { status } = useSession()
  const [loadOptions, setLoadOptions] = useState<LoadOption[]>([])
  const [openDropdown, setOpenDropdown] = useState<'a' | 'b' | null>(null)

  useEffect(() => {
    // 이 기기에 저장된 생일을 먼저 — 로그인했으면 서버 목록이 오면 바뀌고, 아니면 이것이 전부다.
    const stored = getStoredBirthInfo()
    const seed = stored?.birthDate ? storedToOption(stored, isKo) : null
    setLoadOptions(seed ? [seed] : [])
    // 로그인 전에는 서버 목록(/api/me/*)을 부르지 않는다(401).
    if (status !== 'authenticated') return
    let cancelled = false

    const collect = async () => {
      const opts: LoadOption[] = []
      // 내 정보 — DB 프로필 우선
      try {
        const res = await fetch('/api/me/profile')
        if (res.ok) {
          const u = (await res.json())?.user
          if (u && (u.birthDate || u.birthTime)) {
            opts.push({
              key: 'me',
              label: isKo ? '내 정보' : 'My info',
              sub: u.name || undefined,
              name: u.name || '',
              birthDate: u.birthDate || '',
              // DB 명시 플래그(tri-state) — 실제 자정 출생('00:00' + false) 보존.
              ...timeToState(u.birthTime, u.birthTimeUnknown),
              gender: normGender(u.gender),
              city: u.birthCity || '',
              latitude: u.latitude ?? null,
              longitude: u.longitude ?? null,
              timeZone: u.tzId ?? null,
            })
          }
        }
      } catch {
        /* fall through to local seed */
      }
      if (seed && !opts.some((o) => o.key === 'me')) opts.push(seed)
      // 등록된 지인
      try {
        const res = await fetch('/api/me/circle?limit=50')
        if (res.ok) {
          const people = (await res.json())?.data?.people
          if (Array.isArray(people)) {
            for (const p of people) {
              if (!p?.name) continue
              opts.push({
                key: `circle-${p.id}`,
                label: p.name,
                sub: p.relation || undefined,
                name: p.name || '',
                birthDate: p.birthDate || '',
                // Circle DB 명시 플래그(tri-state) — 레거시 행(NULL)은 휴리스틱.
                ...timeToState(p.birthTime, p.birthTimeUnknown),
                gender: normGender(p.gender),
                city: p.birthCity || '',
                latitude: p.latitude ?? null,
                longitude: p.longitude ?? null,
                timeZone: p.tzId ?? null,
              })
            }
          }
        }
      } catch {
        /* ignore — 지인 목록은 선택적 */
      }
      if (!cancelled) setLoadOptions(opts)
    }

    void collect()
    return () => {
      cancelled = true
    }
  }, [status, isKo])

  // 2-player 프리필 — 공유 링크(?invite=token)로 들어오면 공유자(personA)를 채워
  // 받은 사람은 자기 생일(personB)만 넣으면 된다(바이럴 루프). 공유자가 옵트인한
  // 경우에만 invite 가 있다(미동의면 평소대로 둘 다 입력).
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get('invite')
    if (!token) return
    // 바이럴 퍼널 — 초대 링크로 실제 랜딩한 수(프리필 성공 여부와 별개).
    trackFunnel('compat_free.invite_landed')
    cameFromInviteRef.current = true
    setCameFromInvite(true)
    let cancelled = false
    void (async () => {
      try {
        const res = await fetch(`/api/compatibility/share?token=${encodeURIComponent(token)}`)
        if (!res.ok) return
        const inv = (await res.json())?.invite
        const p = inv?.inviter
        if (!p || cancelled) return
        trackFunnel('compat_free.invite_prefilled')
        setPersonA({
          name: p.name || inv.nameA || '',
          birthDate: p.birthDate || '',
          birthTime: p.timeUnknown ? '' : p.birthTime || '',
          timeUnknown: !!p.timeUnknown,
          gender: normGender(p.gender),
          city: p.city || '',
          latitude: typeof p.lat === 'number' ? p.lat : null,
          longitude: typeof p.lon === 'number' ? p.lon : null,
          timeZone: p.tz || null,
        })
      } catch {
        /* ignore — 프리필 실패해도 사용자가 직접 입력 가능 */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  // 카드 외부 클릭 시 dropdown 닫기.
  useEffect(() => {
    if (openDropdown === null) return
    const onClick = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('[data-load-dropdown]')) setOpenDropdown(null)
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [openDropdown])

  const applyOption = (target: 'a' | 'b', opt: LoadOption) => {
    ;(target === 'a' ? setPersonA : setPersonB)(optionToPerson(opt))
    setOpenDropdown(null)
  }

  const patch = (setter: typeof setPersonA) => (p: BirthFieldsPatch) =>
    setter((prev) => ({
      ...prev,
      birthDate: p.birthDate ?? prev.birthDate,
      birthTime: p.birthTime ?? prev.birthTime,
      timeUnknown: p.timeUnknown ?? prev.timeUnknown,
      gender: (p.gender as Person['gender']) ?? prev.gender,
      city: p.city ?? prev.city,
      latitude: p.latitude !== undefined ? p.latitude : prev.latitude,
      longitude: p.longitude !== undefined ? p.longitude : prev.longitude,
      timeZone: p.timeZone !== undefined ? p.timeZone : prev.timeZone,
    }))

  // 생일 둘이면 충분하다 — 시각 · 도시 · 성별은 선택이고, 비면 결과가 무엇을 뺐는지 적는다.
  const ready = !!personA.birthDate && !!personB.birthDate

  const analyze = useCallback(async () => {
    setError(null)
    setPhase('loading')
    try {
      // 시간 모름 → 정오 앵커(SSOT: birthTimeAnchor). 예전 '00:00' 앵커는
      // 진태양시 보정(-32분)으로 일주가 전날로 밀려 통합리포트와 다른 사주가 나왔다.
      const anchorOf = (p: Person) => resolveBirthTimeAnchor(p.birthTime, p.timeUnknown).time
      const sajuPayload = (p: Person) => ({
        birthDate: p.birthDate,
        birthTime: anchorOf(p),
        // 미상이면 /api/saju 가 삼주로 분석하고 시주를 null 로 낸다(CONVENTIONS §5).
        birthTimeUnknown: resolveBirthTimeAnchor(p.birthTime, p.timeUnknown).timeUnknown,
        // 고르지 않았으면 '남'으로 채우지 않는다(이 화면이 쓰는 네 기둥은 성별과 무관하다).
        gender: p.gender || 'prefer_not',
        calendarType: 'solar' as const,
        timezone: birthTzOf(p),
        // 좌표 미상 → 출생 타임존 기준점(존 기준 좌표, OD-2·SAJU-9).
        latitude: p.latitude ?? defaultLatitudeFor(birthTzOf(p)),
        longitude: p.longitude ?? defaultLongitudeFor(birthTzOf(p)),
      })
      const astroPayload = (p: Person) => ({
        date: p.birthDate,
        time: anchorOf(p),
        latitude: p.latitude ?? defaultLatitudeFor(birthTzOf(p)),
        longitude: p.longitude ?? defaultLongitudeFor(birthTzOf(p)),
        timeZone: birthTzOf(p),
      })

      const post = (url: string, body: unknown) =>
        fetch(url, { method: 'POST', headers: apiHeaders, body: JSON.stringify(body) })

      const [sajuA, sajuB, astroA, astroB] = await Promise.all([
        post('/api/saju', sajuPayload(personA)),
        post('/api/saju', sajuPayload(personB)),
        post('/api/astrology', astroPayload(personA)),
        post('/api/astrology', astroPayload(personB)),
      ])

      const [sajuAJson, sajuBJson, astroAJson, astroBJson] = await Promise.all([
        sajuA.ok ? sajuA.json() : null,
        sajuB.ok ? sajuB.json() : null,
        astroA.ok ? astroA.json() : null,
        astroB.ok ? astroB.json() : null,
      ])

      const reportRes = await post('/api/compatibility/report', {
        astroA: unwrapAstro(astroAJson) ?? null,
        astroB: unwrapAstro(astroBJson) ?? null,
        pillarsA: sajuToPillars(unwrapSaju(sajuAJson)),
        pillarsB: sajuToPillars(unwrapSaju(sajuBJson)),
        // 플래그 미체크여도 시간이 빈 값이면 미상 — 앵커와 같은 판정(SSOT)으로 통일.
        timeUnknownA: resolveBirthTimeAnchor(personA.birthTime, personA.timeUnknown).timeUnknown,
        timeUnknownB: resolveBirthTimeAnchor(personB.birthTime, personB.timeUnknown).timeUnknown,
        // 도시를 고르지 않았으면 좌표는 시간대 기준점일 뿐이다 — 상승궁 · 하우스를 가리게 알린다.
        cityUnknownA: !hasBirthPlace(personA),
        cityUnknownB: !hasBirthPlace(personB),
        // 배우자성은 성별로 갈린다(남=재성이 처, 여=관성이 부) — 서버가 정규화한다.
        genderA: personA.gender,
        genderB: personB.gender,
        lang: locale,
      })
      const reportJson = (reportRes.ok ? await reportRes.json() : null) as {
        data?: CompatReport
      } | null
      const rep = reportJson?.data ?? null
      if (!rep) {
        setError(
          isKo
            ? '궁합을 계산하지 못했어요. 입력을 확인하고 다시 시도해 주세요.'
            : 'Could not compute compatibility. Check the inputs and try again.'
        )
        setPhase('input')
        return
      }
      setReport(rep)
      setPhase('result')
      // 바이럴 퍼널 종점 — 초대받아 들어온 사람이 자기 결과까지 완주.
      if (cameFromInviteRef.current) trackFunnel('compat_free.invite_converted')
    } catch (e) {
      logger.error('[compat-free] analyze failed', e instanceof Error ? e : undefined)
      setError(isKo ? '네트워크 오류가 발생했어요.' : 'A network error occurred.')
      setPhase('input')
    }
  }, [personA, personB, isKo, locale])

  const labelA = personA.name.trim() || (isKo ? 'A' : 'A')
  const labelB = personB.name.trim() || (isKo ? 'B' : 'B')

  // 결정적 신호 한 줄 — 일주 배우자성 우선, 없으면 가장 강한 시너스트리. (모달과 동일 결)
  const headlineReason: string | null = (() => {
    const sp = report?.spouseStars?.[0]
    // 성별을 모르면 남녀 양쪽 자리를 다 센 값이다 — 공유 카드에서 '배우자 자리'라고 단정하지 않는다.
    if (sp?.isDayPillar && (sp.from === 'A' ? personA : personB).gender) {
      const feeling = spouseFeeling(sp.sibsin, sp.role, isKo)
      const who = sp.from === 'A' ? labelA : labelB
      const other = sp.from === 'A' ? labelB : labelA
      return isKo
        ? `${who}에게 ${withNeun(other)} '${feeling}'의 짝으로 와요. 게다가 바로 배우자 자리에 떠 있고요.`
        : `${other} lands right in ${who}'s spouse seat — a "${feeling}" match.`
    }
    const a0 = report?.synView?.aspects?.[0]
    if (a0) {
      return isKo
        ? `${labelA} ${josa(a0.a, '과/와')} ${labelB} ${josa(a0.b, '이/가')} ${josa(a0.label, '으로/로')} ${a0.strength} 이어져 있어요.`
        : `${labelA}'s ${a0.a} and ${labelB}'s ${a0.b} connect in ${a0.label}, ${a0.strength}.`
    }
    return null
  })()

  return (
    <main className={s.page}>
      <div className={s.container}>
        <Link href="/free" className={s.back}>
          ← {isKo ? '무료 도구 홈' : 'Free tools'}
        </Link>

        <p className={s.eyebrow}>
          {isKo ? '무료 궁합 · 로그인 없이' : 'FREE COMPATIBILITY · NO SIGN-UP'}
        </p>
        <h1 className={s.h1}>
          {isKo ? '두 사람의 궁합, 지금 무료로' : 'Your compatibility, free right now'}
        </h1>

        {phase === 'result' && report ? (
          <ResultView
            report={report}
            headlineReason={headlineReason}
            labelA={labelA}
            labelB={labelB}
            isKo={isKo}
            locale={locale}
            missing={missingDetailLines(personA, personB, locale)}
            onAddMissing={() => setPhase('input')}
            // 유료 상담사로 두 사람을 그대로 — 다시 입력하지 않게(상담사가 받는 ?persons= 형식).
            counselorHref={buildCompatCounselorHref([
              toCounselorPerson(personA, labelA),
              toCounselorPerson(personB, labelB),
            ])}
            cameFromInvite={cameFromInvite}
            inviter={
              personA.birthDate && (personA.gender === 'male' || personA.gender === 'female')
                ? {
                    name: personA.name || (isKo ? 'A' : 'A'),
                    birthDate: personA.birthDate,
                    birthTime: personA.timeUnknown ? undefined : personA.birthTime || undefined,
                    timeUnknown: personA.timeUnknown,
                    gender: personA.gender,
                    city: personA.city || undefined,
                    lat: personA.latitude ?? undefined,
                    lon: personA.longitude ?? undefined,
                    tz: personA.timeZone || undefined,
                  }
                : undefined
            }
            onReset={() => {
              setReport(null)
              // 재짝짓기(바이럴 K 배수) — "나"는 그대로 두고 상대만 비워, 두 번째
              // 사람과 원탭으로 또 본다(내 생일 재입력 마찰 제거). 초대로 들어왔으면
              // 내가 personB(상대=초대자=A), 아니면 내가 personA.
              if (cameFromInviteRef.current) setPersonA(emptyPerson())
              else setPersonB(emptyPerson())
              setPhase('input')
            }}
          />
        ) : (
          <>
            <p className={s.lead}>
              {isKo
                ? '두 사람의 생일만 있으면 돼요. 태어난 시간과 도시를 넣으면 더 정확해져요.'
                : 'Two birthdays are enough. Birth times and cities make it more exact.'}
            </p>

            <PersonForm
              title={isKo ? '첫 번째 사람' : 'Person A'}
              accent="#c2548a"
              person={personA}
              onName={(name) => setPersonA((p) => ({ ...p, name }))}
              onChange={patch(setPersonA)}
              locale={locale}
              idPrefix="cf-a"
              loadOptions={loadOptions}
              showDropdown={openDropdown === 'a'}
              onToggleDropdown={() => setOpenDropdown((d) => (d === 'a' ? null : 'a'))}
              onPickOption={(opt) => applyOption('a', opt)}
            />
            <PersonForm
              title={isKo ? '두 번째 사람' : 'Person B'}
              accent="#3f7cae"
              person={personB}
              onName={(name) => setPersonB((p) => ({ ...p, name }))}
              onChange={patch(setPersonB)}
              locale={locale}
              idPrefix="cf-b"
              loadOptions={loadOptions}
              showDropdown={openDropdown === 'b'}
              onToggleDropdown={() => setOpenDropdown((d) => (d === 'b' ? null : 'b'))}
              onPickOption={(opt) => applyOption('b', opt)}
            />

            {error ? <p className={s.error}>{error}</p> : null}

            <button
              type="button"
              disabled={!ready || phase === 'loading'}
              onClick={() => void analyze()}
              className={s.cta}
            >
              {phase === 'loading' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {isKo ? '궁합을 보고 있어요…' : 'Reading your match…'}
                </>
              ) : (
                <>
                  <Heart className="w-4 h-4" />
                  {isKo ? '궁합 보기' : 'See our match'}
                </>
              )}
            </button>
            {!ready ? (
              <p className={s.hint}>
                {isKo
                  ? '두 사람의 생년월일을 넣으면 볼 수 있어요.'
                  : 'Add both birth dates to see your match.'}
              </p>
            ) : null}
          </>
        )}
      </div>
    </main>
  )
}

// 한 사람 입력 카드 — 이름 + 공용 BirthInfoFields(도시 자동완성 → 좌표/타임존).
function PersonForm({
  title,
  accent,
  person,
  onName,
  onChange,
  locale,
  idPrefix,
  loadOptions,
  showDropdown,
  onToggleDropdown,
  onPickOption,
}: {
  title: string
  accent: string
  person: Person
  onName: (name: string) => void
  onChange: (p: BirthFieldsPatch) => void
  locale: 'ko' | 'en'
  idPrefix: string
  loadOptions: LoadOption[]
  showDropdown: boolean
  onToggleDropdown: () => void
  onPickOption: (opt: LoadOption) => void
}) {
  const isKo = locale === 'ko'
  return (
    <div className={s.personCard}>
      <div className={s.personHead}>
        <p className={s.personTitle} style={{ color: accent }}>
          {title}
        </p>
        {/* 저장된 정보 불러오기 — 이 기기에 저장된 생일, 로그인했으면 등록한 지인까지 */}
        {loadOptions.length > 0 ? (
          <div className={s.loadWrap} data-load-dropdown>
            <button type="button" onClick={onToggleDropdown} className={s.loadBtn}>
              <Download className="w-3 h-3" />
              {isKo ? '저장된 정보 불러오기' : 'Load saved info'}
              <ChevronDown className="w-3 h-3" />
            </button>
            {showDropdown ? (
              <ul role="listbox" className={s.loadList}>
                {loadOptions.map((o) => (
                  <li key={o.key}>
                    <button type="button" onClick={() => onPickOption(o)} className={s.loadItem}>
                      <span className={s.loadItemLabel}>{o.label}</span>
                      {o.sub ? <span className={s.loadItemSub}>· {o.sub}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className={s.field}>
        <label htmlFor={`${idPrefix}-name`} className={s.label}>
          {isKo ? '이름 (선택)' : 'Name (optional)'}
        </label>
        <input
          id={`${idPrefix}-name`}
          type="text"
          value={person.name}
          onChange={(e) => onName(e.target.value)}
          placeholder={isKo ? '예: 준영' : 'e.g. Alex'}
          maxLength={20}
          className={s.input}
        />
      </div>
      <BirthInfoFields
        locale={locale}
        birthDate={person.birthDate}
        birthTime={person.birthTime}
        timeUnknown={person.timeUnknown}
        gender={person.gender}
        city={person.city}
        latitude={person.latitude}
        onChange={onChange}
        classes={lightFieldClasses}
        idPrefix={idPrefix}
        genderNote={
          isKo
            ? '선택. 사주는 남녀에 따라 짝의 자리를 다르게 봐요.'
            : 'Optional. Saju reads partners differently for men and women.'
        }
      />
    </div>
  )
}

// 테마 카드 — 질문형 제목(아이콘) + 대표 2개 단락 + "+N개 더 보기"(접힘).
// 출처별 섹션 대신 "사람들이 실제 궁금해하는 질문"으로 묶어 골라 읽게 한다.
function ThemeCard({ theme, isKo }: { theme: FreeReportTheme; isKo: boolean }) {
  const top = theme.paragraphs.slice(0, 2)
  const rest = theme.paragraphs.slice(2)
  return (
    <section className={s.section}>
      <div className={s.secHead}>
        <span className={s.secTitleWrap}>
          <span className={s.secIcon} aria-hidden="true">
            {theme.icon}
          </span>
          <h2 className={s.secTitle}>{theme.title}</h2>
        </span>
        {typeof theme.score === 'number' ? (
          <span className={s.themeScore}>
            <span className={s.themeScoreCap}>{theme.scoreCaption}</span>
            <span
              className={`${s.themeScoreNum} ${theme.id === 'friction' ? s.themeScoreNumClash : ''}`}
            >
              {theme.score}
            </span>
          </span>
        ) : null}
      </div>
      {typeof theme.score === 'number' ? (
        <div className={s.themeBar} aria-hidden="true">
          <div
            className={`${s.themeBarFill} ${theme.id === 'friction' ? s.themeBarFillClash : ''}`}
            style={{ width: `${theme.score}%` }}
          />
        </div>
      ) : null}
      {theme.hook ? <p className={s.themeHook}>{theme.hook}</p> : null}
      {top.map((p, i) => (
        <p key={i} className={s.para}>
          {p}
        </p>
      ))}
      {rest.length ? (
        <details className={s.themeMore}>
          <summary className={s.themeMoreSummary}>
            {isKo ? `+ ${rest.length}개 더 보기` : `+ ${rest.length} more`}
          </summary>
          {rest.map((p, i) => (
            <p key={i} className={s.para}>
              {p}
            </p>
          ))}
        </details>
      ) : null}
    </section>
  )
}

// 용어 풀이 — 접고 펼치는 더보기. (사주·점성 모르는 사람이 한 번에 정리)
function GlossaryBlock({
  entries,
  isKo,
}: {
  entries: { term: string; body: string }[]
  isKo: boolean
}) {
  if (!entries.length) return null
  return (
    <details className={s.glossary}>
      <summary className={s.glossarySummary}>
        📖 {isKo ? '용어 풀이 — 쉽게 한 번에' : 'Glossary — plain meanings'}
      </summary>
      <dl className={s.glossaryList}>
        {entries.map((e, i) => (
          <div key={i} className={s.glossaryRow}>
            <dt className={s.glossaryTerm}>{e.term}</dt>
            <dd className={s.glossaryDef}>{e.body}</dd>
          </div>
        ))}
      </dl>
    </details>
  )
}

// 결과 — 풍부한 무료 리포트: 도입 + 밴드 + 한눈에 + 신호별 섹션 + 용어풀이 + 공유 + 유료 CTA.
function ResultView({
  report,
  headlineReason,
  labelA,
  labelB,
  isKo,
  locale,
  missing,
  onAddMissing,
  counselorHref,
  cameFromInvite,
  inviter,
  onReset,
}: {
  report: CompatReport
  headlineReason: string | null
  labelA: string
  labelB: string
  isKo: boolean
  locale: 'ko' | 'en'
  /** 비운 칸 때문에 짐작하거나 뺀 것(missingDetails) — 없으면 빈 배열. */
  missing: string[]
  onAddMissing: () => void
  /** 두 사람을 실은 유료 궁합 상담사 링크(counselorHandoff). */
  counselorHref: string
  cameFromInvite?: boolean
  inviter?: CompatInviter
  onReset: () => void
}) {
  const view = buildFreeCompatNarrative(report, { labelA, labelB, lang: locale })
  // 이름 미입력 — 카드가 "A ♥ B" 로 나가면 개인화가 즉사한다. 공유 블록에서 유도.
  const namesMissing = labelA === 'A' || labelB === 'B'
  // 퍼널 — 결과 화면 노출(폼이 아니라 풀이가 실제로 렌더된 시점). 한 번만 전송.
  useEffect(() => {
    trackFunnel('compat_free.report_viewed')
  }, [])
  const verdict = view.verdict
  // 공유카드 자극적 카피 — 점수·톤 기반 결정적 등급 + 헤드라인(강조구). 한 번만 계산.
  const shareCopy =
    view.overallScore != null
      ? freeCompatShareCopy(report, locale, view.overallScore, verdict?.tone ?? 'neutral')
      : null
  const toneClass =
    verdict?.tone === 'aligned'
      ? s.aligned
      : verdict?.tone === 'tension'
        ? s.tension
        : verdict?.tone === 'mixed'
          ? s.mixed
          : s.neutral

  return (
    <div>
      <p className={s.resultHead}>
        {labelA} <Heart className="inline w-3.5 h-3.5" style={{ color: '#c2548a' }} /> {labelB}
      </p>

      {/* 헤드라인 총점 — 한눈에 박히는 큰 숫자 (캡처/공유 후크) */}
      {view.overallScore != null ? (
        <div className={s.scoreHero}>
          <div
            className={s.scoreRing}
            style={{ ['--pct' as string]: `${view.overallScore}` }}
            aria-hidden="true"
          >
            <span className={s.scoreRingNum}>{view.overallScore}</span>
          </div>
          <div className={s.scoreHeroText}>
            <span className={s.scoreHeroLabel}>{isKo ? '우리 궁합' : 'Our match'}</span>
            <span className={s.scoreHeroGrade}>{view.overallGrade}</span>
          </div>
        </div>
      ) : null}

      {/* 점수 "왜" — 무엇이 점수를 올리고 내렸는지(블랙박스 % 불신 해소·신뢰) */}
      {view.scoreDrivers ? (
        <p
          style={{
            fontSize: 13,
            lineHeight: 1.5,
            opacity: 0.72,
            textAlign: 'center',
            marginTop: 2,
          }}
        >
          {isKo ? '올린 요인 ' : 'Lifted by '}
          {view.scoreDrivers.lifts.map((d) => `${d.label} ${d.score}`).join(' · ')}
          {view.scoreDrivers.weighs.length ? (
            <>
              {isKo ? '  ·  내린 요인 ' : '  ·  weighed by '}
              {view.scoreDrivers.weighs.map((d) => `${d.label} ${d.score}`).join(' · ')}
            </>
          ) : null}
        </p>
      ) : null}

      {/* 리포트 도입 — 어떻게 읽는지 */}
      <p className={s.intro}>{view.intro}</p>

      {/* 비운 칸(시각 · 도시 · 성별) — 무엇을 짐작하거나 뺐는지, 그리고 채우러 돌아가는 길 */}
      {missing.length ? (
        <section className={s.missing} aria-labelledby="compat-missing">
          <h2 id="compat-missing" className={s.missingTitle}>
            {isKo ? '비어 있어서 짐작하거나 뺀 것' : 'What we had to guess or leave out'}
          </h2>
          <ul className={s.missingList}>
            {missing.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p>
            {isKo ? '채우면 점수가 달라질 수 있어요.' : 'Fill these in and the score can change.'}
          </p>
          <button type="button" onClick={onAddMissing} className={s.missingBtn}>
            {isKo ? '빠진 칸 채우기' : 'Add the missing details'}
          </button>
        </section>
      ) : null}

      {/* 끌림/마찰 밴드 — 가짜 정밀 점수(N/100) 대신 verdict 밴드 + 분해 바.
          verdict 는 위 헤드라인 총점과 같은 점수로 쓴다(FX-04: 카드가 막대 평균으로 따로 판정해
          '70 · 잘 맞는 편' 바로 아래 '결이 많이 달라 — 조심'이 떴다). 막대는 엔진 값 그대로. */}
      <div className={s.bandWrap}>
        <ScoreBreakdown
          total={view.overallScore ?? undefined}
          breakdown={report.band}
          lang={locale}
          variant="band"
          theme="light"
        />
      </div>

      {/* 한눈에 — 동·서 교차 종합 + 초보자용 풀이 */}
      {verdict ? (
        <div className={s.hero}>
          <p className={`${s.heroText} ${toneClass}`}>{verdict.text}</p>
          <p className={s.heroSub}>{verdict.expansion}</p>
        </div>
      ) : null}

      {/* 궁금한 것부터 — 질문 주제별 테마 카드 */}
      {view.themes.length ? (
        <p className={s.secLead}>
          {isKo
            ? `궁금한 것부터 — ${view.themes.length}가지`
            : `Start with what you're curious about — ${view.themes.length} themes`}
        </p>
      ) : null}
      {view.themes.map((th) => (
        <ThemeCard key={th.id} theme={th} isKo={isKo} />
      ))}

      {/* 용어 풀이 */}
      <GlossaryBlock entries={view.glossary} isKo={isKo} />

      {/* 공유 — 바이럴 루프. 1080×1080 이미지 카드(점수·등급·상위 테마 칩) + 링크.
          초대(?invite=)로 들어온 사람에겐 "초대한 사람에게 결과 되돌려 보내기"로
          프레이밍 — 같은 채널(카톡 등)로 루프가 A에게 되돌아가 K가 배가된다. */}
      <div className={s.share}>
        <div className={s.sharePrompt}>
          <p className={s.sharePromptTitle}>
            {cameFromInvite
              ? isKo
                ? `${labelA}님도 결과를 기다려요 👀`
                : `${labelA} is waiting to see this 👀`
              : isKo
                ? '친구는 몇 점 나올까? 👀'
                : 'What score would your friends get? 👀'}
          </p>
          <p className={s.sharePromptSub}>
            {cameFromInvite
              ? isKo
                ? `이 카드를 ${labelA}님에게 보내면, 두 사람이 같은 결과를 같이 봐요.`
                : `Send this card back to ${labelA} — you'll both be looking at the same result.`
              : isKo
                ? '이 카드를 공유하면, 친구는 생년월일만 넣고 바로 자기 궁합을 확인해요.'
                : 'Share this card — your friends just add their birth date and get their own match instantly.'}
          </p>
          {/* 이름 유도 — 이름이 비면 카드가 "A ♥ B" 로 나가 남 얘기처럼 보인다.
              위로 올라가 이름을 넣으면 "우리 카드" 가 돼 개인화·재공유가 오른다. */}
          {namesMissing ? (
            <p className={s.shareNameHint}>
              {isKo
                ? '💡 위에서 이름을 넣으면 카드에 이름이 박혀 “우리 카드”가 돼요.'
                : '💡 Add names above and they’ll appear on the card — makes it truly yours.'}
            </p>
          ) : null}
        </div>
        <ShareCompatibilityButton
          data={{
            isKo,
            nameA: labelA,
            nameB: labelB,
            // crossVerdict 가 없는 리포트(사주 cross·별자리 aspect 둘 다 없음)도 공유
            // 가능해야 한다 — 빈 verdict 는 공유 API zod(min1)에서 400 으로 막혀 바이럴
            // 루프가 조용히 끊겼다. 신호 없을 때만 중립 한 줄로 폴백.
            verdict:
              verdict?.text ||
              (isKo
                ? '끌림과 마찰이 고르게 섞인 사이예요.'
                : 'A balanced mix of pull and friction.'),
            verdictTone: verdict?.tone || 'neutral',
            headline: headlineReason || '',
            score: view.overallScore,
            // 공유카드 자극적 카피 — 점수·톤 기반 결정적 등급 + 헤드라인(강조구).
            grade: shareCopy?.grade ?? view.overallGrade,
            punch: shareCopy?.punch ?? null,
            accent: shareCopy?.accent ?? null,
            // 상위 테마 점수 칩 — 마찰 제외, 점수 높은 3개(끌림 88 · 케미 82 · 소통 79).
            chips: view.themes
              .filter((th) => th.id !== 'friction' && typeof th.score === 'number')
              .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
              .slice(0, 3)
              .map((th) => ({ label: th.scoreCaption ?? '', value: th.score as number })),
          }}
          inviter={inviter}
        />
        {/* 게스트 로그인 안내는 끈다 — 두 사람·결과가 React state 에만 있어 Google 로그인
            (전체 페이지 이동) 뒤 돌아오면 빈 폼이 된다. 로그인 유저에겐 초대 버튼 그대로. */}
        <ReferralInviteButton isKo={isKo} guestSignIn={false} />
      </div>

      {/* 깊은 해석(처방·시기·1:1)은 유료 궁합 상담사 — 가장 눈에 띄는 CTA */}
      <div className={s.closing}>
        <p className={s.closingText}>{view.closing}</p>
        <Link
          href={counselorHref}
          // 생년 정보가 실린 링크 — 화면에 보인다고 미리 요청(prefetch)하지 않는다.
          prefetch={false}
          className={s.counselorCta}
          onClick={() => trackFunnel('compat_free.counselor_cta')}
        >
          <Sparkles className="w-4 h-4" />
          {isKo ? '상담사에게 더 깊이 묻기 →' : 'Ask the counselor for more →'}
        </Link>
      </div>

      <button type="button" onClick={onReset} className={s.resetBtn}>
        {isKo ? '나로 다른 사람이랑 또 보기' : 'Match me with someone else'}
      </button>
    </div>
  )
}
