'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { signOut, useSession } from 'next-auth/react'
import { ENABLED_SERVICES, type EnabledServiceId } from '@/config/enabledServices'
import GoogleLoginPanel from '@/components/auth/GoogleLoginPanel'
import { clearClientCacheAndSignOut } from '@/lib/auth/clearClientCache'
import { useFocusTrap } from '@/hooks/useFocusTrap'

type AccountIcon = 'user' | 'key' | 'tarotHistory' | 'credits' | 'logout'
type RowIcon = AccountIcon | EnabledServiceId

/** 'dark' 변형(우주 테마 화면)이 쓰는 기존 이모지 — 서비스 행은 enabledServices 의 icon. */
const ACCOUNT_EMOJI: Record<AccountIcon, string> = {
  user: '👤',
  key: '🔑',
  tarotHistory: '🔮',
  credits: '💳',
  logout: '🚪',
}

/** 'light' 변형(v9 종이 홈) — 이모지 대신 선 기호(16px 격자 · 1.5 선 · currentColor, SPEC9 규칙 10). */
const ROW_PATH: Record<RowIcon, string> = {
  user: 'M8 8.1a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2ZM3 14c.6-2.8 2.6-4.2 5-4.2s4.4 1.4 5 4.2',
  key: 'M5.5 13.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM7.6 8.4l5.9-5.9M11 5l1.6 1.6',
  tarotHistory: 'M4 2h8v12H4zM8 5.5 10 8l-2 2.5L6 8z',
  credits: 'M2 4h12v8.5H2zM2 7h12M4.5 10H7',
  logout: 'M9.5 3H4v10h5.5M7.5 8h6M11.5 6l2 2-2 2',
  destinyMap: 'M3 3.5h10v7H7.5L4.5 13v-2.5H3z',
  tarot: 'M4 2h8v12H4zM8 5.5 10 8l-2 2.5L6 8z',
  calendar: 'M2.5 3.5h11v10h-11zM2.5 6.5h11M5.5 2v3M10.5 2v3',
  compatibility:
    'M6 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM10 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z',
}

function RowGlyph({ icon, light, emoji }: { icon: RowIcon; light: boolean; emoji?: string }) {
  return (
    <span aria-hidden="true" className="inline-flex w-5 items-center justify-center text-base">
      {light ? (
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          focusable="false"
        >
          <path d={ROW_PATH[icon]} />
        </svg>
      ) : (
        (emoji ?? ACCOUNT_EMOJI[icon as AccountIcon])
      )}
    </span>
  )
}

interface MenuDrawerPanelProps {
  open: boolean
  onClose: () => void
  locale: 'en' | 'ko'
  /** 'dark' = 다크 cosmic (기본), 'light' = 흰 배경 (v9 홈 등 밝은 화면). */
  variant?: 'dark' | 'light'
  /** 열릴 때 로그인 패널을 바로 펼친다(홈 'Sign in' 알약). 기본 false. */
  initialLoginOpen?: boolean
}

/**
 * 사이트 전체에서 공유하는 햄버거 드로어 패널.
 * 메뉴 항목은 어디서나 동일. 단, 타로 컨텍스트일 때만 '타로 리딩 기록' 노출.
 * 패널 색은 variant 로만 결정 — 로그인 상태에 따른 자동 색 변화 없음. 'light'(v9 종이 홈)는 행 아이콘을
 * 이모지 대신 선 기호로 그린다(RowGlyph).
 */
export function MenuDrawerPanel({
  open,
  onClose,
  locale,
  variant = 'dark',
  initialLoginOpen = false,
}: MenuDrawerPanelProps) {
  const [loginPanelOpen, setLoginPanelOpen] = useState(false)
  const [profileName, setProfileName] = useState<string | null>(null)
  const { data: session, status } = useSession()
  const pathname = usePathname()
  const isAuthed = status === 'authenticated'
  const userName =
    profileName || session?.user?.name || session?.user?.email || (isAuthed ? 'Account' : null)
  const isKo = locale === 'ko'
  const isInTarot = pathname?.startsWith('/tarot') ?? false
  const isLight = variant === 'light'

  // 닫히면 로그인 패널을 접고, 열릴 때는 호출자가 원하면(홈 'Sign in') 바로 펼친다.
  useEffect(() => {
    setLoginPanelOpen(open && initialLoginOpen)
  }, [open, initialLoginOpen])

  // session.user.name 은 OAuth cache 라 사용자가 프로필에서 이름 바꿔도
  // 안 갱신됨. drawer 열릴 때 /api/me/profile 의 최신 user.name 가져오기.
  useEffect(() => {
    if (!isAuthed) {
      setProfileName(null)
      return
    }
    if (!open) return
    let cancelled = false
    fetch('/api/me/profile', {
      credentials: 'include',
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return
        const name = (data?.user?.name as string | undefined) || (data?.name as string | undefined)
        if (name && name.trim()) setProfileName(name.trim())
      })
      .catch(() => {
        /* keep session.user.name fallback */
      })
    return () => {
      cancelled = true
    }
  }, [isAuthed, open])

  // 포커스를 서랍 안으로 · Tab 가둠 · 뒤의 페이지는 inert · Esc 로 닫기 · 닫히면 햄버거로(M1). 막(backdrop)
  // 은 서랍(aside) 바깥 형제라 둘을 감싼 요소에 단다 — 막까지 inert 가 되면 눌러 닫을 수 없다.
  const trapRef = useFocusTrap(open, { onEscape: onClose })

  useEffect(() => {
    if (!open) return
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [open])

  if (!open) return null

  const panelClass = isLight
    ? 'bg-white border-r border-[#e7e5e4] shadow-[4px_0_24px_rgba(0,0,0,0.08)]'
    : 'bg-gradient-to-b from-[#120c24] to-[#06040f] border-r border-white/10 shadow-[0_0_60px_rgba(0,0,0,0.6)]'

  const headerBorderClass = isLight ? 'border-b border-[#e7e5e4]' : 'border-b border-white/8'

  const logoClass = isLight ? 'text-stone-900' : 'text-white'

  const iconBtnClass = isLight
    ? 'text-stone-500 hover:text-stone-900 hover:bg-stone-100'
    : 'text-white/85 hover:text-white hover:bg-white/10'

  const authRowClass = isLight ? 'bg-stone-100 text-stone-800' : 'bg-white/[0.04] text-white/90'

  const authBtnClass = isLight
    ? 'bg-stone-100 text-stone-800 hover:bg-stone-200'
    : 'bg-white/[0.04] text-white/90 hover:bg-white/[0.08]'

  const sectionTitleClass = isLight ? 'text-stone-500' : 'text-[rgba(232,204,138,0.55)]'

  const linkClass = isLight
    ? 'text-stone-700 hover:bg-stone-100 hover:text-stone-900'
    : 'text-white/90 hover:bg-white/[0.06]'

  const footerBorderClass = isLight ? 'border-t border-[#e7e5e4]' : 'border-t border-white/8'
  const footerTextClass = isLight ? 'text-stone-500' : 'text-white/45'
  const footerLinkHoverClass = isLight ? 'hover:text-stone-900' : 'hover:text-white/80'
  const overlayClass = isLight ? 'bg-stone-900/40' : 'bg-black/55'

  return (
    // display: contents — 감싼 요소는 상자를 만들지 않는다(막 · 서랍은 둘 다 fixed, 배치 그대로).
    <div ref={trapRef} className="contents">
      <div
        onClick={onClose}
        aria-hidden="true"
        className={`fixed inset-0 z-[var(--z-modal-backdrop)] backdrop-blur-sm ${overlayClass}`}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={isKo ? '메뉴' : 'Menu'}
        className={`fixed top-0 left-0 bottom-0 z-[var(--z-modal)] w-[min(320px,86vw)]
          flex flex-col ${panelClass}`}
      >
        <div className={`flex items-center justify-between px-5 py-4 ${headerBorderClass}`}>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              onClick={onClose}
              aria-label={isKo ? '홈으로' : 'Home'}
              data-icon-only="true"
              className={`inline-flex items-center justify-center w-8 h-8 rounded-full
                border-0 outline-none bg-transparent shadow-none transition-colors ${iconBtnClass}`}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 11.5 12 4l9 7.5" />
                <path d="M5 10v10h14V10" />
              </svg>
            </Link>
            <span className={`font-bold tracking-wide ${logoClass}`}>DestinyPal</span>
          </div>
          <button
            type="button"
            data-icon-only="true"
            onClick={onClose}
            aria-label={isKo ? '닫기' : 'Close'}
            className={`inline-flex items-center justify-center w-8 h-8 rounded-full
              border-0 outline-none bg-transparent p-0 shadow-none cursor-pointer transition-colors ${iconBtnClass}`}
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M6 6l12 12" />
              <path d="M18 6l-12 12" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4 flex flex-col gap-1">
          <div className="px-2 pb-2">
            {isAuthed ? (
              <div className={`flex items-center gap-3 px-3 py-2.5 rounded-xl ${authRowClass}`}>
                <RowGlyph icon="user" light={isLight} />
                <span className="text-sm truncate">{userName}</span>
              </div>
            ) : !loginPanelOpen ? (
              <button
                type="button"
                onClick={() => setLoginPanelOpen(true)}
                aria-expanded={false}
                aria-controls="menu-drawer-login-panel"
                className={`flex w-full items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer
                  transition-colors text-left ${authBtnClass}`}
              >
                <RowGlyph icon="key" light={isLight} />
                <span className="text-sm">{isKo ? '로그인' : 'Login'}</span>
              </button>
            ) : (
              <GoogleLoginPanel
                locale={isKo ? 'ko' : 'en'}
                callbackUrl="/"
                onLinkNavigate={onClose}
                panelId="menu-drawer-login-panel"
                variant={variant}
              />
            )}
          </div>

          <p
            className={`px-3 pt-2 pb-1 text-[11px] uppercase tracking-[0.12em] ${sectionTitleClass}`}
          >
            {isKo ? '서비스' : 'Services'}
          </p>
          {ENABLED_SERVICES.map((service) => (
            <Link
              key={service.id}
              href={service.href}
              onClick={onClose}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors ${linkClass}`}
            >
              <RowGlyph icon={service.id} light={isLight} emoji={service.icon} />
              <span className="text-sm">{isKo ? service.label.ko : service.label.en}</span>
            </Link>
          ))}

          <p
            className={`px-3 pt-4 pb-1 text-[11px] uppercase tracking-[0.12em] ${sectionTitleClass}`}
          >
            {isKo ? '계정' : 'Account'}
          </p>
          <Link
            href="/profile"
            onClick={onClose}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl ${linkClass}`}
          >
            <RowGlyph icon="user" light={isLight} />
            <span className="text-sm">{isKo ? '내 정보' : 'My Info'}</span>
          </Link>
          {isAuthed && isInTarot && (
            <Link
              href="/tarot/history"
              onClick={onClose}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl ${linkClass}`}
            >
              <RowGlyph icon="tarotHistory" light={isLight} />
              <span className="text-sm">{isKo ? '타로 리딩 기록' : 'My Tarot Readings'}</span>
            </Link>
          )}
          <Link
            href="/pricing"
            onClick={onClose}
            className={`flex items-center gap-3 px-3 py-2.5 rounded-xl ${linkClass}`}
          >
            <RowGlyph icon="credits" light={isLight} />
            <span className="text-sm">{isKo ? '크레딧 충전' : 'Recharge Credits'}</span>
          </Link>
          {isAuthed && (
            <button
              type="button"
              onClick={() => {
                onClose()
                // Purge SW caches before sign-out so the next user on a
                // shared device can't see this user's data.
                void clearClientCacheAndSignOut(() => signOut({ callbackUrl: '/' }))
              }}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer text-left ${linkClass}`}
            >
              <RowGlyph icon="logout" light={isLight} />
              <span className="text-sm">{isKo ? '로그아웃' : 'Logout'}</span>
            </button>
          )}
        </div>

        <div
          className={`flex flex-wrap gap-x-4 gap-y-2 px-5 py-4 text-[11px] ${footerBorderClass} ${footerTextClass}`}
        >
          <Link href="/policy/terms" onClick={onClose} className={footerLinkHoverClass}>
            {isKo ? '이용약관' : 'Terms'}
          </Link>
          <Link href="/policy/privacy" onClick={onClose} className={footerLinkHoverClass}>
            {isKo ? '개인정보' : 'Privacy'}
          </Link>
          <Link href="/policy/refund" onClick={onClose} className={footerLinkHoverClass}>
            {isKo ? '환불 정책' : 'Refund'}
          </Link>
          <Link href="/about" onClick={onClose} className={footerLinkHoverClass}>
            {isKo ? '소개' : 'About'}
          </Link>
          <Link href="/faq" onClick={onClose} className={footerLinkHoverClass}>
            FAQ
          </Link>
          <Link href="/blog" onClick={onClose} className={footerLinkHoverClass}>
            {isKo ? '블로그' : 'Blog'}
          </Link>
          <Link href="/contact" onClick={onClose} className={footerLinkHoverClass}>
            {isKo ? '문의' : 'Contact'}
          </Link>
        </div>
      </aside>
    </div>
  )
}
