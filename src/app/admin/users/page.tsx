import UsersClient from './UsersClient'

// 유저 검색 + 드릴다운 — 인증 가드는 /admin/layout.tsx 에서 공통 처리.
export const dynamic = 'force-dynamic'

// ?q= 로 들어오면(이상징후·감사로그·경보 이슈의 링크) 바로 검색하고, User ID 가
// 정확히 맞으면 상세까지 연다.
export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const sp = await searchParams
  const q = typeof sp?.q === 'string' ? sp.q.slice(0, 200) : ''
  return <UsersClient initialQuery={q} />
}
