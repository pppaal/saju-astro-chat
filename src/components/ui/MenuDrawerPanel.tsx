'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { ENABLED_SERVICES } from '@/config/enabledServices'
import GoogleLoginPanel from '@/components/auth/GoogleLoginPanel'
import { SMALL_LINKS } from '@/components/site/links'
import { useMenuAccount } from '@/components/site/useMenuAccount'

const ACCOUNT_ICONS: Record<string, string> = {
  '/profile': '👤',
  '/tarot/history': '🔮',
  '/pricing': '💳',
}

interface MenuDrawerPanelProps {
  open: boolean
  onClose: () => void
  locale: 'en' | 'ko'
  /** 'dark' = 다크 cosmic (기본), 'light' = 흰 배경 (메인 premium-white). */
  variant?: 'dark' | 'light'
}

/**
 * 아직 새 룩(components/site)으로 바뀌지 않은 화면들이 쓰는 햄버거 드로어 패널.
 * 항목 · 이름 · 로그인 · 로그아웃 규칙은 새 메뉴(SiteMenu)와 한 곳을 같이 쓴다(useMenuAccount, links).
 * 메뉴 항목은 어디서나 동일. 단, 타로 컨텍스트일 때만 '타로 리딩 기록' 노출.
 * 패널 색은 variant 로만 결정 — 로그인 상태에 따른 자동 색 변화 없음.
 */
export function MenuDrawerPanel({ open, onClose, locale, variant = 'dark' }: MenuDrawerPanelProps) {
  const { isAuthed, userName, loginPanelOpen, openLoginPanel, accountLinks, signOutNow } =
    useMenuAccount(open, onClose)
  const isKo = locale === 'ko'
  const isLight = variant === 'light'

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, onClose])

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
    <>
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
        // 인앱 브라우저 안내 배너가 떠 있으면 그 아래에서 시작(배너가 드로어 머리를 가리지 않게).
        style={{ top: 'var(--inapp-notice-h, 0px)' }}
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
                <span aria-hidden="true" className="inline-flex w-5 items-center justify-center">
                  👤
                </span>
                <span className="text-sm truncate">{userName}</span>
              </div>
            ) : !loginPanelOpen ? (
              <button
                type="button"
                onClick={openLoginPanel}
                aria-expanded={false}
                aria-controls="menu-drawer-login-panel"
                className={`flex w-full items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer
                  transition-colors text-left ${authBtnClass}`}
              >
                <span aria-hidden="true" className="inline-flex w-5 items-center justify-center">
                  🔑
                </span>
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
              <span
                aria-hidden="true"
                className="inline-flex w-5 items-center justify-center text-base"
              >
                {service.icon}
              </span>
              <span className="text-sm">{isKo ? service.label.ko : service.label.en}</span>
            </Link>
          ))}

          <p
            className={`px-3 pt-4 pb-1 text-[11px] uppercase tracking-[0.12em] ${sectionTitleClass}`}
          >
            {isKo ? '계정' : 'Account'}
          </p>
          {accountLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={onClose}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl ${linkClass}`}
            >
              <span aria-hidden="true" className="inline-flex w-5 items-center justify-center">
                {ACCOUNT_ICONS[link.href]}
              </span>
              <span className="text-sm">{isKo ? link.ko : (link.oldEn ?? link.en)}</span>
            </Link>
          ))}
          {isAuthed && (
            <button
              type="button"
              onClick={signOutNow}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer text-left ${linkClass}`}
            >
              <span aria-hidden="true" className="inline-flex w-5 items-center justify-center">
                🚪
              </span>
              <span className="text-sm">{isKo ? '로그아웃' : 'Logout'}</span>
            </button>
          )}
        </div>

        <div
          className={`flex flex-wrap gap-x-4 gap-y-2 px-5 py-4 text-[11px] ${footerBorderClass} ${footerTextClass}`}
        >
          {SMALL_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={onClose}
              className={footerLinkHoverClass}
            >
              {isKo ? link.ko : link.en}
            </Link>
          ))}
        </div>
      </aside>
    </>
  )
}
