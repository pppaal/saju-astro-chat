'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// 어드민 공통 네비게이션. layout.tsx 에서 모든 /admin/* 페이지 상단에 렌더된다.
// 메뉴가 많아져 그룹(드롭다운)으로 정리했다. 새 페이지는 해당 그룹 items 에
// 한 줄만 추가하면 된다.
type NavItem = { href: string; label: string }
type NavGroup = { label: string; items: NavItem[] }

const HOME: NavItem = { href: '/admin', label: '개요' }

const NAV_GROUPS: NavGroup[] = [
  {
    label: '운영',
    items: [
      { href: '/admin/users', label: '유저 검색' },
      { href: '/admin/credits', label: '크레딧 관리' },
      { href: '/admin/reconcile', label: '결제 점검·복구' },
    ],
  },
  {
    label: '지표',
    items: [
      { href: '/admin/team', label: 'AI 팀' },
      { href: '/admin/visitors', label: '방문자' },
      { href: '/admin/dashboard', label: '상세 지표' },
      { href: '/admin/revenue', label: '매출·크레딧' },
      { href: '/admin/funnel', label: '전환 퍼널' },
      { href: '/admin/free-funnel', label: '무료 퍼널' },
    ],
  },
  {
    label: '모니터링',
    items: [
      { href: '/admin/webhooks', label: '결제·웹훅' },
      { href: '/admin/anomalies', label: '이상징후' },
      { href: '/admin/audit', label: '감사로그' },
      { href: '/admin/push', label: '푸시 진단' },
      { href: '/admin/automation', label: '자동화 상태' },
    ],
  },
  {
    label: '콘텐츠',
    items: [
      { href: '/admin/social', label: '소셜 자동화' },
      { href: '/admin/agent', label: '소셜 에이전트' },
    ],
  },
]

export default function AdminNav() {
  const pathname = usePathname()
  const [open, setOpen] = useState<string | null>(null)
  // 열린 드롭다운이 화면 오른쪽 밖으로 나가면 버튼 오른쪽 끝에 맞춘다(폰 390px 에서
  // 모니터링 메뉴가 가로 스크롤을 만들던 문제).
  const [alignRight, setAlignRight] = useState(false)
  const navRef = useRef<HTMLElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  // 바깥 클릭 / Esc / 경로 변경 시 드롭다운 닫기.
  useEffect(() => setOpen(null), [pathname])
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) setOpen(null)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null)
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [])
  useLayoutEffect(() => {
    const menu = menuRef.current
    if (!open || !menu?.parentElement) return
    // 현재 정렬과 무관하게 '왼쪽 정렬이면 오른쪽 끝이 어디인가'로 판단한다.
    const anchor = menu.parentElement.getBoundingClientRect()
    setAlignRight(anchor.left + menu.offsetWidth > window.innerWidth - 8)
  }, [open])

  const homeActive = pathname === '/admin'
  const groupActive = (g: NavGroup) => g.items.some((i) => pathname?.startsWith(i.href))

  return (
    <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/admin" className="-my-2.5 flex min-h-[44px] items-center gap-2">
          <span className="text-base font-semibold tracking-tight text-stone-900">DestinyPal</span>
          <span className="rounded-full bg-stone-900 px-2 py-0.5 text-[11px] font-medium text-white">
            ADMIN
          </span>
        </Link>

        <nav ref={navRef} className="flex flex-wrap items-center gap-1">
          <Link
            href={HOME.href}
            className={
              homeActive
                ? 'flex min-h-[44px] items-center rounded-full bg-stone-900 px-3 py-1.5 text-sm font-medium text-white'
                : 'flex min-h-[44px] items-center rounded-full px-3 py-1.5 text-sm font-medium text-stone-600 transition hover:bg-stone-100 hover:text-stone-900'
            }
          >
            {HOME.label}
          </Link>

          {NAV_GROUPS.map((group) => {
            const isOpen = open === group.label
            const active = groupActive(group)
            return (
              <div key={group.label} className="relative">
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : group.label)}
                  className={
                    active
                      ? 'flex items-center gap-1 rounded-full bg-stone-900 px-3 py-1.5 text-sm font-medium text-white'
                      : 'flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-medium text-stone-600 transition hover:bg-stone-100 hover:text-stone-900'
                  }
                  aria-expanded={isOpen}
                >
                  {group.label}
                  <svg
                    width="10"
                    height="10"
                    viewBox="0 0 12 12"
                    className={`transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    fill="none"
                  >
                    <path
                      d="M2.5 4.5L6 8l3.5-3.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
                {isOpen && (
                  <div
                    ref={menuRef}
                    data-align={alignRight ? 'right' : 'left'}
                    className={`absolute ${alignRight ? 'right-0' : 'left-0'} top-full z-30 mt-1 min-w-[160px] overflow-hidden rounded-xl border border-stone-200 bg-white py-1 shadow-lg`}
                  >
                    {group.items.map((item) => {
                      const itemActive = pathname?.startsWith(item.href)
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={
                            itemActive
                              ? 'flex min-h-[44px] items-center bg-stone-100 px-4 py-2 text-sm font-medium text-stone-900'
                              : 'flex min-h-[44px] items-center px-4 py-2 text-sm text-stone-600 transition hover:bg-stone-50 hover:text-stone-900'
                          }
                        >
                          {item.label}
                        </Link>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </nav>
      </div>
    </header>
  )
}
