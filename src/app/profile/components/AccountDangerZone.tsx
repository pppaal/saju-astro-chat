'use client'

import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { lazyWindow, LoadPageAgain } from '@/components/site/lazyWindow'
import { AI_PROVIDER_COPY } from '@/lib/legal/aiProviderCopy'
import { type Locale, sectionLabelCls } from './profileShared'

const DeleteAccountWindow = lazyWindow(() => import('./DeleteAccountWindow'), LoadPageAgain)

interface Props {
  locale: Locale
  /** 계정 삭제 확인 문구: 이메일이 있으면 이메일, 없으면 "DELETE". */
  email: string | null | undefined
}

// 계정 위험 구역 — 계정 삭제 버튼. 확인과 삭제는 DeleteAccountWindow 가 한다.
export function AccountDangerZone({ locale, email }: Props) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <section className={`mt-9 rounded-3xl border border-[#e7c9c9] bg-white p-5 sm:p-6`}>
        <div className={sectionLabelCls}>
          <Trash2 className="h-3.5 w-3.5" />
          {locale === 'ko' ? '계정' : 'Account'}
        </div>
        <p className="mt-3 text-[13px] leading-relaxed text-[#78716c]">
          {locale === 'ko'
            ? '계정을 삭제하면 프로필·지인·기록·크레딧 등 모든 데이터가 영구 삭제되며 되돌릴 수 없습니다.'
            : 'Deleting your account permanently removes all your data (profile, circle, history, credits) and cannot be undone.'}{' '}
          {AI_PROVIDER_COPY[locale]}
        </p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#e0a3a3] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#b04242] transition hover:bg-[#fcf4f4]"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {locale === 'ko' ? '계정 삭제' : 'Delete account'}
        </button>
      </section>

      {open && (
        <DeleteAccountWindow
          locale={locale}
          expected={email || 'DELETE'}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}
