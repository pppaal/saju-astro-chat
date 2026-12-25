'use client'

// 무료 궁합 — 로그인 없이 두 사람 생년월일만 넣으면 바로 결과. 바이럴 미끼:
// 친구·연인과 함께 해보고(소셜성), 결과를 공유(/r 링크)해 다시 사람을 끌어온다.
// 깊은 관계 상담(처방·시기·1:1)은 유료 궁합 상담사의 몫이라 맨 아래 한 걸음으로 전환.
//
// 이 파일은 입력과 계산 흐름만 갖는다. 결과 화면은 MatchResult, 문구는 words.ts.
//
// 계산 파이프라인은 검증된 상담사 경로를 그대로 재사용한다:
//   /api/saju ×2 + /api/astrology ×2 → /api/compatibility/report
// (모두 requireToken 만이라 무로그인 가능. unwrap/pillars 헬퍼는 상담사
//  CompatChartModal 과 동일 — 셰이프가 갈리지 않게 같은 변환을 쓴다.)

import { useState, useCallback, useEffect, useRef } from 'react'
import { useI18n } from '@/i18n/I18nProvider'
import { BirthFields, EMPTY_BIRTH, type BirthDraft } from '@/components/birth/paper/BirthFields'
import {
  SavedPeople,
  useSavedPeople,
  type SavedPerson,
} from '@/components/counselor/chat/savedPeople'
import { ReferralInviteButton } from '@/components/referral/ReferralInviteButton'
import { Button } from '@/components/site/Button'
import { TextField } from '@/components/site/Field'
import type { SiteLocale } from '@/components/site/links'
import { SitePage } from '@/components/site/SitePage'
import site from '@/components/site/site.module.css'
import { normGender } from '@/app/(main)/birthInfoStorage'
import { resolveBirthTimeAnchor } from '@/lib/saju/birthTimeAnchor'
import { spouseFeeling } from '@/lib/compatibility/compatChartLabels'
import type { SajuPillarInput } from '@/lib/compatibility/sajuSynastryFormatter'
import type { CompatReport } from '@/lib/compatibility/compatReport'
import { josa } from '@/lib/compatibility/freeReport/buildNarrative'
import { trackFunnel } from '@/lib/metrics/trackFunnel'
import {
  buildCompatCounselorHref,
  toCounselorPerson,
} from '@/app/compatibility/lib/counselorHandoff'
import { logger } from '@/lib/logger'
import { defaultLatitudeFor, defaultLongitudeFor, getUserTimezone } from '@/lib/saju/timezone'
import { resolveBirthTimezoneOnDevice } from '@/lib/datetime/resolveTimezone'
import { MatchResult } from './MatchResult'
import { hasBirthPlace, missingDetailLines } from './missingDetails'
import styles from './free.module.css'
import { MATCH_WORDS } from './words'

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

type Person = BirthDraft & { name: string }

const emptyPerson = (): Person => ({ ...EMPTY_BIRTH, name: '' })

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
  const words = MATCH_WORDS[locale]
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

  // 저장된 정보 불러오기 — 이 기기에 저장된 생일, 로그인했으면 등록한 지인까지.
  // 서버가 그린 첫 화면과 어긋나지 않게 화면이 뜬 뒤에 찾는다.
  const [here, setHere] = useState(false)
  useEffect(() => setHere(true), [])
  const people = useSavedPeople(here)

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
        setError(words.failed)
        setPhase('input')
        return
      }
      setReport(rep)
      setPhase('result')
      // 바이럴 퍼널 종점 — 초대받아 들어온 사람이 자기 결과까지 완주.
      if (cameFromInviteRef.current) trackFunnel('compat_free.invite_converted')
    } catch (e) {
      logger.error('[compat-free] analyze failed', e instanceof Error ? e : undefined)
      setError(words.offline)
      setPhase('input')
    }
  }, [personA, personB, words, locale])

  const labelA = personA.name.trim() || 'A'
  const labelB = personB.name.trim() || 'B'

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

  if (phase === 'result' && report) {
    return (
      <SitePage key="result" locale={locale} title={words.title} width="text">
        <MatchResult
          report={report}
          headlineReason={headlineReason}
          labelA={labelA}
          labelB={labelB}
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
                  name: personA.name || 'A',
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
          // 게스트 로그인 안내는 끈다 — 두 사람·결과가 React state 에만 있어 Google 로그인
          // (전체 페이지 이동) 뒤 돌아오면 빈 폼이 된다. 로그인 유저에겐 초대 버튼 그대로.
          invite={<ReferralInviteButton isKo={isKo} guestSignIn={false} />}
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
      </SitePage>
    )
  }

  return (
    <SitePage key="form" locale={locale} title={words.title} lead={words.lead} art="rings">
      <div className={styles.people}>
        <PersonForm
          title={words.first}
          person={personA}
          onChange={(patch) => setPersonA((p) => ({ ...p, ...patch }))}
          locale={locale}
          people={people}
        />
        <PersonForm
          title={words.second}
          person={personB}
          onChange={(patch) => setPersonB((p) => ({ ...p, ...patch }))}
          locale={locale}
          people={people}
        />
      </div>
      <div className={styles.go}>
        {error && (
          <p role="alert" className={styles.problem}>
            {error}
          </p>
        )}
        <Button
          disabled={!ready}
          busy={phase === 'loading'}
          busyLabel={words.seeing}
          onClick={() => void analyze()}
        >
          {words.see}
        </Button>
        {!ready && <p className={styles.note}>{words.need}</p>}
      </div>
    </SitePage>
  )
}

// 한 사람 — 저장된 사람 고르기, 이름, 공용 생일 칸. 생일만 있으면 되고 나머지는 비워도 된다.
function PersonForm({
  title,
  person,
  onChange,
  locale,
  people,
}: {
  title: string
  person: Person
  onChange: (patch: Partial<Person>) => void
  locale: SiteLocale
  people: readonly SavedPerson[]
}) {
  const words = MATCH_WORDS[locale]
  return (
    <section aria-label={title} className={`${site.card} ${styles.person}`}>
      <h2 className={site.h3}>{title}</h2>
      <SavedPeople
        locale={locale}
        people={people}
        onPick={({ name, birth }) => onChange({ name, ...birth })}
      />
      <TextField
        label={words.name}
        hint={words.nameNote}
        value={person.name}
        maxLength={20}
        autoComplete="off"
        onChange={(event) => onChange({ name: event.target.value })}
      />
      <BirthFields
        locale={locale}
        value={person}
        onChange={onChange}
        genderNote={words.genderNote}
      />
    </section>
  )
}
