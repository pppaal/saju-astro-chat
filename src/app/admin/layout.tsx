import { Metadata } from 'next'
import { ReactNode } from 'react'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { getServerSession } from '@/lib/auth/session'
import { isAdminUser } from '@/lib/auth/admin'
import { adminCallbackPath } from '@/lib/admin/callbackPath'
import AdminNav from './AdminNav'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  // 탭 제목을 페이지별로 — 여러 어드민 탭을 열어도 구분되게. 공개 사이트 제목
  // 템플릿('%s | DestinyPal')을 어드민 전용으로 덮는다.
  title: { default: 'DestinyPal 관리자', template: '%s · DestinyPal 관리자' },
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
}

// 모든 /admin/* 의 공통 셸 — 인증 가드 + 상단 네비게이션.
// 가드를 여기 한 곳에 모아 두면 새 어드민 페이지마다 가드를 다시 쓸 필요가
// 없다. 기존 하위 page 들의 개별 가드는 남겨둬도 무해(중복 방어).
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const session = await getServerSession()
  if (!session?.user?.id) {
    // 북마크·알림 링크로 연 하위 페이지(/admin/automation 등)로 로그인 후 돌아가게.
    const requested = adminCallbackPath((await headers()).get('x-pathname'))
    redirect(`/auth/signin?callbackUrl=${encodeURIComponent(requested)}`)
  }
  if (!(await isAdminUser(session.user.id))) {
    notFound()
  }

  return (
    // data-clarity-mask: 세션 리플레이 도구가 혹시 로드돼 있어도 어드민 화면의
    // 텍스트(고객 이메일·이름·결제 내역)는 가려서 기록하게 하는 2차 방어.
    <div className="min-h-screen bg-stone-50 text-stone-900" data-clarity-mask="true">
      <AdminNav />
      <main className="mx-auto max-w-5xl px-5 py-8">{children}</main>
    </div>
  )
}
