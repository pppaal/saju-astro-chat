'use client'

/**
 * "Change" on /2027: the birthday window, filled with what the page was made for. Saving opens the free
 * page again for the new birthday. It touches neither the purchase nor its key.
 */

import { useState, useTransition, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import BirthInfoModal from '@/app/(main)/components/BirthInfoModal'
import {
  buildReportBirthQuery,
  getStoredBirthInfo,
  type StoredBirthInfo,
} from '@/app/(main)/birthInfoStorage'
import { birthQueryKey, sameBirthQuery } from '@/components/birth/birthRouteFailure'
import type { YearReportBirthBody } from '@/lib/destiny/yearReport/input'
import { siteFonts } from '@/components/site/fonts'
import { birthForForm } from './birthInWords'
import paperWindow from './paperWindow.module.css'

type Lang = 'ko' | 'en'

export interface ChangeBirthday {
  open: () => void
  /** The page for the new birthday is on its way. */
  moving: boolean
  /** The window; nothing while it is closed. */
  form: ReactNode
}

/** 카드가 내 생일로 열렸는가 — 주소에 생일이 없거나(계정의 생일) 이 기기의 내 정보와 같다. 아니면(남의 링크)
    폼에서 고쳐도 내 정보는 그대로 둔다 — BirthPageError 의 editingMine 과 같은 규칙. */
function isMyBirthday(lang: Lang): boolean {
  const search = window.location.search
  return (
    birthQueryKey(search) === null ||
    sameBirthQuery(search, buildReportBirthQuery(getStoredBirthInfo(), lang))
  )
}

export function useChangeBirthday({
  lang,
  title,
  birth,
  place,
  viewerTz,
  onChange,
}: {
  lang: Lang
  /** Above the form. */
  title: string
  birth: YearReportBirthBody
  /** 출생지를 화면에서 부르는 말(도시 이름) — 폼 채우기에만. */
  place: string | null
  viewerTz: string | null
  onChange?: () => void
}): ChangeBirthday {
  const router = useRouter()
  const { status } = useSession()
  const [formOpen, setFormOpen] = useState(false)
  const formBirth = formOpen ? birthForForm(birth, place, getStoredBirthInfo()) : null
  const [moving, startMove] = useTransition()

  /** 고친 생일로 미리보기를 다시 연다 — 첫 화면의 폼과 같은 주소(보는 사람 tz 는 지금 것 그대로). */
  function openPreview(info: StoredBirthInfo) {
    setFormOpen(false)
    onChange?.()
    const q = new URLSearchParams(buildReportBirthQuery(info, lang))
    if (viewerTz) q.set('vtz', viewerTz)
    startMove(() => router.push(`/2027?${q}`))
  }

  return {
    open: () => setFormOpen(true),
    moving,
    // 화면 스타일(.root)의 제목 · 문단 규칙이 창까지 덮지 않게 body 에 그린다(YearLanding 과 같은 이유).
    // 열 때마다 새로 만든다 — 폼은 처음 그릴 때의 값으로 채워진다.
    form:
      formBirth &&
      createPortal(
        <div className={`${siteFonts} ${paperWindow.paper}`}>
          <BirthInfoModal
            open
            initial={formBirth}
            persist={isMyBirthday(lang)}
            // 좌표로만 아는 출생지는 도시 칸을 비우고, 그 좌표를 연한 글씨로 보여 준다.
            cityPlaceholder={formBirth.city ? undefined : (place ?? undefined)}
            locale={lang}
            onClose={() => setFormOpen(false)}
            onSaved={openPreview}
            onDeleted={() => {
              setFormOpen(false)
              startMove(() => router.push('/2027'))
            }}
            title={title}
            submitLabel={lang === 'ko' ? '바꾸기' : 'Update'}
            signedIn={status !== 'unauthenticated'}
          />
        </div>,
        document.body
      ),
  }
}
