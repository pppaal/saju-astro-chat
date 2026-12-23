import type { ReactNode } from 'react'

/** 스크립트가 아직이거나 새 탭으로 열 때 — 홈의 같은 창(로그인 없이도 된다). */
export const EDIT_BIRTH_HREF = '/?openBirth=1'

/**
 * 'Change'(머리 줄) · 'Add your birth time'(출생 시각 미상) — 이 자리에서 출생 정보 창(EditBirth)을 연다.
 * 예전 'Add your birth time' 은 프로필로 보내 손님은 로그인 벽을 만났다.
 */
export function EditBirthLink({
  className,
  label,
  onOpen,
  children,
}: {
  className?: string
  /** 보이는 글이 짧을 때('Change') 읽기 이름. */
  label?: string
  onOpen?: () => void
  children: ReactNode
}) {
  return (
    <a
      className={className}
      href={EDIT_BIRTH_HREF}
      aria-label={label}
      aria-haspopup="dialog"
      onClick={(e) => {
        if (!onOpen || e.metaKey || e.ctrlKey || e.shiftKey) return
        e.preventDefault()
        onOpen()
      }}
    >
      {children}
    </a>
  )
}
