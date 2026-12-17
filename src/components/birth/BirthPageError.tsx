'use client'

import { useEffect, useState, useTransition } from 'react'
import dynamic from 'next/dynamic'
import { usePathname, useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { logger } from '@/lib/logger'
import { useStaleChunkReload } from '@/hooks/useStaleChunkReload'
import { useI18n } from '@/i18n/I18nProvider'
import { ErrorScreen } from '@/components/ui/ErrorScreen'
import {
  buildReportBirthQuery,
  getStoredBirthInfo,
  type StoredBirthInfo,
} from '@/app/(main)/birthInfoStorage'
import {
  birthInfoFromQuery,
  birthQueryKey,
  clearBirthRouteFailure,
  markBirthRouteFailed,
  sameBirthQuery,
} from './birthRouteFailure'

// 폼은 "생년월일 고치기"를 누를 때만 — 오류 화면 첫 그림을 가볍게.
const BirthInfoModal = dynamic(() => import('@/app/(main)/components/BirthInfoModal'), {
  ssr: false,
})

export type BirthPageKind = 'calendar' | 'destiny'

/** 화면에 보이는 말 — ko/en 짝(영어 전용 중엔 en 만 쓰인다). */
export const BIRTH_PAGE_ERROR_COPY = {
  calendar: {
    title: {
      ko: '지금은 운흐름 달력을 만들지 못했어요',
      en: 'We couldn’t build your calendar right now',
    },
  },
  destiny: {
    title: {
      ko: '지금은 인생 흐름을 만들지 못했어요',
      en: 'We couldn’t build your life overview right now',
    },
  },
  preview: {
    title: {
      ko: '지금은 샘플 달력을 불러오지 못했어요',
      en: 'We couldn’t load the sample calendar right now',
    },
    message: {
      ko: '저희 쪽 문제예요. 잠시 뒤 다시 시도하거나, 내 생년월일로 내 달력을 열어 보세요.',
      en: 'This one’s on us. Try again in a moment, or open your own calendar with your birth info.',
    },
    secondary: { ko: '내 달력 보기', en: 'See my own calendar' },
  },
  message: {
    ko: '저희 쪽 문제예요 — 입력하신 생년월일 탓이 아니에요. 잠시 뒤 다시 시도하거나, 잘못 들어간 정보가 보이면 고쳐 주세요.',
    en: 'This one’s on us — it isn’t a problem with your birth details. Try again in a moment, or edit your details if something looks off.',
  },
  retry: { ko: '다시 시도', en: 'Try again' },
  retrying: { ko: '다시 시도하는 중…', en: 'Trying again…' },
  edit: { ko: '생년월일 고치기', en: 'Edit birth info' },
  home: { ko: '홈으로', en: 'Back to home' },
  modalTitle: { ko: '생년월일 고치기', en: 'Edit birth info' },
  modalSubmit: { ko: '이 정보로 다시 보기', en: 'Try with these details' },
} as const

/**
 * 생일 기반 페이지(/calendar · /calendar/preview · /destiny)의 오류 화면(사이트 점검 FX-15).
 *
 * 예전 화면은 "생년월일 · 시간 · 장소가 맞는지 확인하라"며 사용자 탓을 했고, 다시 들어오면
 * BirthGate 가 같은 실패 주소로 자동 이동해 오류 화면에 갇혔다. 이제는:
 *  - 솔직한 말 — 저희 쪽 문제(서버 계산 실패)라고 말한다.
 *  - 다시 시도 — 서버 컴포넌트를 새로 받아(router.refresh) 경계를 푼다.
 *  - 생년월일 고치기 — 주소에 출생 정보가 있으면 그 값으로 채운 폼을 이 자리에서 연다.
 *    로그인 본명으로 연 화면(주소에 출생 정보 없음)이면 프로필로 간다.
 *  - 실패한 출생 주소를 적어 둬(birthRouteFailure) 다음 방문에 자동 이동 대신 폼을 보여 준다.
 */
export default function BirthPageError({
  error,
  reset,
  page,
}: {
  error: Error & { digest?: string }
  reset: () => void
  page: BirthPageKind
}) {
  const reloadingStaleChunk = useStaleChunkReload(error)
  const { locale } = useI18n()
  const lang: 'ko' | 'en' = locale === 'ko' ? 'ko' : 'en'
  const router = useRouter()
  const pathname = usePathname() ?? ''
  const { status } = useSession()
  const [pending, startTransition] = useTransition()
  const [editing, setEditing] = useState(false)
  const [search, setSearch] = useState('')

  const base = page === 'destiny' ? '/destiny' : '/calendar'
  const isPreview = page === 'calendar' && pathname.startsWith('/calendar/preview')
  const hasBirthQuery = birthQueryKey(search) !== null

  useEffect(() => {
    logger.error(`${page === 'destiny' ? 'Destiny' : 'Calendar'} error:`, {
      message: error.message,
      digest: error.digest,
      stack: error.stack,
      path: pathname,
    })
    const s = window.location.search
    setSearch(s)
    if (!pathname.startsWith('/calendar/preview')) markBirthRouteFailed(base, s)
  }, [error, base, page, pathname])

  if (reloadingStaleChunk) {
    return <div className="min-h-[100svh]" aria-hidden="true" />
  }

  const C = BIRTH_PAGE_ERROR_COPY
  const retry = () =>
    startTransition(() => {
      router.refresh()
      reset()
    })

  const onSaved = (info: StoredBirthInfo) => {
    clearBirthRouteFailure()
    setEditing(false)
    startTransition(() => {
      router.replace(`${base}?${buildReportBirthQuery(info, lang)}`)
      reset()
    })
  }

  const secondary = isPreview
    ? { label: C.preview.secondary[lang], href: '/calendar' }
    : hasBirthQuery
      ? { label: C.edit[lang], onClick: () => setEditing(true) }
      : // 로그인 본명으로 연 화면 — 본명은 프로필에서 고친다.
        { label: C.edit[lang], href: '/profile' }

  // 이 화면이 내 저장 정보로 열린 거면 고친 값을 저장하고, 링크로 받은 다른 사람이면 덮어쓰지 않는다.
  const editingMine =
    editing && sameBirthQuery(search, buildReportBirthQuery(getStoredBirthInfo(), lang))

  return (
    <>
      <ErrorScreen
        variant="dark"
        title={isPreview ? C.preview.title[lang] : C[page].title[lang]}
        message={isPreview ? C.preview.message[lang] : C.message[lang]}
        primaryAction={{
          label: C.retry[lang],
          busyLabel: C.retrying[lang],
          busy: pending,
          onClick: retry,
        }}
        secondaryAction={secondary}
        tertiaryAction={{ label: C.home[lang], href: '/' }}
        diagnosticId={error.digest}
      />
      {editing && (
        <BirthInfoModal
          open
          initial={birthInfoFromQuery(search)}
          locale={lang}
          persist={editingMine}
          onClose={() => setEditing(false)}
          onSaved={onSaved}
          title={C.modalTitle[lang]}
          submitLabel={C.modalSubmit[lang]}
          signedIn={
            status === 'authenticated' ? true : status === 'unauthenticated' ? false : undefined
          }
        />
      )}
    </>
  )
}
