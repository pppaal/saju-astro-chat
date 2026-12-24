'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { signOut } from 'next-auth/react'
import { Trash2 } from 'lucide-react'
import { forgetMemberOnDevice } from '@/lib/auth/clearClientCache'
import { logger } from '@/lib/logger'
import { ACCOUNT_DELETION_TEXT } from '@/lib/user/accountDeletionText'
import { type Locale, ghostBtnCls, sectionLabelCls, serifStyle } from './profileShared'

interface Props {
  locale: Locale
  /** 계정 삭제 확인 문구: 이메일이 있으면 이메일, 없으면 "DELETE". */
  email: string | null | undefined
}

// 계정 위험 구역 — 계정 삭제 버튼 + 확인 모달. 삭제 상태는 전부 지역 상태.
export function AccountDangerZone({ locale, email }: Props) {
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const text = ACCOUNT_DELETION_TEXT[locale]

  // 계정 삭제 확인 문구: 이메일이 있으면 이메일, 없으면 "DELETE".
  const expectedConfirm = email || 'DELETE'
  const confirmMatches = deleteConfirm.trim().toLowerCase() === expectedConfirm.toLowerCase()

  const handleDeleteAccount = async () => {
    setDeleting(true)
    setDeleteError(null)
    try {
      const res = await fetch('/api/me/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: deleteConfirm.trim() }),
      })
      if (res.ok) {
        // The account is gone. Nothing that fails from here on may read as "not deleted".
        await forgetMemberOnDevice()
        try {
          await signOut({ callbackUrl: '/' })
        } catch (err) {
          logger.warn('[profile] sign-out after account deletion failed', err)
          window.location.assign('/')
        }
        return
      }
      const data = await res.json().catch(() => null)
      if (data?.error?.code === 'VALIDATION_ERROR') {
        setDeleteError(
          locale === 'ko' ? '확인 문구가 일치하지 않아요.' : 'Confirmation does not match.'
        )
      } else {
        setDeleteError(data?.error?.code === 'SERVICE_UNAVAILABLE' ? text.stillThere : text.failed)
      }
    } catch (err) {
      logger.warn('[profile] account delete failed', err)
      setDeleteError(text.failed)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <section className={`mt-9 rounded-3xl border border-[#e7c9c9] bg-white p-5 sm:p-6`}>
        <div className={sectionLabelCls}>
          <Trash2 className="h-3.5 w-3.5" />
          {locale === 'ko' ? '계정' : 'Account'}
        </div>
        <p className="mt-3 text-[13px] leading-relaxed text-[#78716c]">
          {text.gone} {text.kept}
        </p>
        <button
          type="button"
          onClick={() => {
            setDeleteConfirm('')
            setDeleteError(null)
            setDeleteOpen(true)
          }}
          className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#e0a3a3] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#b04242] transition hover:bg-[#fcf4f4]"
        >
          <Trash2 className="h-3.5 w-3.5" />
          {locale === 'ko' ? '계정 삭제' : 'Delete account'}
        </button>
      </section>

      {/* On the page itself and in the layer of windows, so header and footer lie below it. */}
      {deleteOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-[rgba(28,25,23,0.45)] p-4"
            onClick={() => {
              if (!deleting) setDeleteOpen(false)
            }}
            role="dialog"
            aria-modal="true"
            aria-label={locale === 'ko' ? '계정 삭제 확인' : 'Confirm account deletion'}
          >
            <div
              className="max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-2xl border border-[#e7e5e4] bg-white p-5 shadow-[0_24px_48px_rgba(28,25,23,0.18)]"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-[16px] font-semibold text-[#1c1917]" style={serifStyle}>
                {locale === 'ko' ? '정말 계정을 삭제할까요?' : 'Delete your account?'}
              </h3>
              <p className="mt-2 text-[13px] leading-relaxed text-[#57534e]">
                {text.noUndo} {text.gone}
              </p>
              <p className="mt-2 text-[13px] leading-relaxed text-[#57534e]">{text.kept}</p>
              <p className="mt-2 text-[13px] leading-relaxed text-[#57534e]">
                {text.links} {text.copies}
              </p>
              <p className="mt-2 text-[13px] leading-relaxed text-[#57534e]">{text.device}</p>
              <p className="mt-3 text-[12px] text-[#78716c]">
                {locale === 'ko' ? (
                  <>
                    확인을 위해 <b className="text-[#1c1917]">{expectedConfirm}</b> 를 입력하세요.
                  </>
                ) : (
                  <>
                    Type <b className="text-[#1c1917]">{expectedConfirm}</b> to confirm.
                  </>
                )}
              </p>
              <input
                value={deleteConfirm}
                onChange={(e) => {
                  setDeleteConfirm(e.target.value)
                  if (deleteError) setDeleteError(null)
                }}
                placeholder={expectedConfirm}
                aria-label={locale === 'ko' ? '확인 문구' : 'Confirmation text'}
                className="mt-2 w-full rounded-lg border border-[#d8d5cf] bg-white px-3 py-2 text-[14px] text-[#1c1917] outline-none focus:border-[#a07a3c]"
              />
              {deleteError && (
                <p className="mt-2 text-[12px] text-red-600" role="alert">
                  {deleteError}
                </p>
              )}
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteOpen(false)}
                  disabled={deleting}
                  className={ghostBtnCls}
                >
                  {locale === 'ko' ? '취소' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeleteAccount()}
                  disabled={deleting || !confirmMatches}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#b04242] px-3.5 py-1.5 text-[12px] font-medium text-white transition hover:bg-[#963636] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {deleting
                    ? locale === 'ko'
                      ? '삭제 중…'
                      : 'Deleting…'
                    : locale === 'ko'
                      ? '영구 삭제'
                      : 'Delete forever'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  )
}
