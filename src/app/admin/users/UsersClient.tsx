'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { formatKstDate } from '@/lib/admin/formatKst'
import { askAdmin, UNREADABLE_ANSWER } from '../adminErrorMessages'
import { EmptyBox, FailedBox, LoadingBox } from '../LoadState'
import { STACK } from '../phoneTable'
import { useLatestRequest } from '../useLatestRequest'
import UserDetailPanel, { roleName } from './UserDetailPanel'

interface SearchUser {
  id: string
  email: string | null
  name: string | null
  role: string
  createdAt: string
}

export default function UsersClient({ initialQuery = '' }: { initialQuery?: string } = {}) {
  const [q, setQ] = useState(initialQuery)
  const [results, setResults] = useState<SearchUser[] | null>(null)
  const [capped, setCapped] = useState(false)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [tooShort, setTooShort] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  /** 같은 유저를 다시 눌러도 상세를 새로 읽게 하는 숫자(크레딧을 주고 돌아왔을 때). */
  const [taps, setTaps] = useState(0)

  // 마지막 검색만 화면에 넣는다. 상세는 UserDetailPanel 이 유저마다 따로 읽는다.
  const beginSearch = useLatestRequest()
  const lastAutoOpen = useRef(false)

  // override: 딥링크(?q=)처럼 입력칸 state 가 아직 반영되기 전에 검색할 때.
  // autoOpen: User ID 가 정확히 맞거나 결과가 1명이면 상세까지 연다.
  const search = useCallback(
    async (override?: string, autoOpen = false) => {
      const query = (override ?? q).trim()
      setTooShort(query.length < 2)
      if (query.length < 2) return
      const req = beginSearch()
      lastAutoOpen.current = autoOpen
      setSearching(true)
      setResults(null)
      setSelectedId(null)
      const answer = await askAdmin<{ users: SearchUser[]; capped?: boolean }>(
        `/api/admin/users?q=${encodeURIComponent(query)}`,
        { cache: 'no-store', signal: req.signal }
      )
      if (!req.isLatest() || req.signal.aborted) return
      setSearching(false)
      if (!answer.ok || !Array.isArray(answer.data.users)) {
        setSearchError(answer.ok ? UNREADABLE_ANSWER : answer.message)
        return
      }
      const { users } = answer.data
      setSearchError(null)
      setResults(users)
      setCapped(Boolean(answer.data.capped))
      if (autoOpen) {
        const match =
          users.find((u) => u.id === query) ?? (users.length === 1 ? users[0] : undefined)
        if (match) setSelectedId(match.id)
      }
    },
    [q, beginSearch]
  )

  // 딥링크로 들어온 검색어는 한 번만 자동 실행.
  const initialRan = useRef(false)
  useEffect(() => {
    if (initialRan.current) return
    initialRan.current = true
    if (initialQuery.trim().length >= 2) void search(initialQuery, true)
  }, [initialQuery, search])

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-semibold tracking-tight text-stone-900">유저 검색</h1>
        <p className="mt-1 text-base leading-relaxed text-stone-600">
          이메일, 이름, 유저 ID로 찾아요. 이메일과 이름은 일부만 넣어도 돼요.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          void search()
        }}
        className="mb-6 flex gap-2"
      >
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="이메일 / 이름 / 유저 ID"
          aria-label="찾을 유저"
          className="min-h-[44px] min-w-0 flex-1 rounded-full border border-stone-300 bg-white px-4 py-2 text-base text-stone-900 outline-none focus:border-stone-500"
        />
        <button
          type="submit"
          disabled={searching}
          className="min-h-[44px] shrink-0 rounded-full bg-stone-900 px-5 py-2 text-base font-medium text-white transition hover:bg-stone-800 disabled:opacity-50"
        >
          {searching ? '검색 중…' : '검색'}
        </button>
      </form>

      {tooShort && (
        <p role="alert" className="mb-6 text-base text-rose-700">
          두 글자 이상 넣어 주세요.
        </p>
      )}
      {searchError && (
        <FailedBox
          what="검색 결과를"
          reason={searchError}
          onRetry={() => void search(undefined, lastAutoOpen.current)}
          retrying={searching}
        />
      )}
      {searching && !searchError && (
        <div className="mb-8">
          <LoadingBox>찾는 중…</LoadingBox>
        </div>
      )}

      {results && (
        <section className="mb-8">
          <h2 className="mb-3 text-base font-semibold uppercase tracking-wide text-stone-500">
            검색 결과 ({results.length}
            {capped ? '+' : ''}명{capped ? ', 검색어를 더 구체적으로' : ''})
          </h2>
          {results.length === 0 ? (
            <EmptyBox>
              <p className="font-semibold text-stone-800">이렇게 가입한 유저가 없어요.</p>
              <p className="mt-2">이메일이나 이름의 일부만 넣어서 다시 찾아 보세요.</p>
            </EmptyBox>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
              <table className={STACK.table}>
                <thead className={STACK.head}>
                  <tr className="border-b border-stone-200 text-left text-stone-500">
                    <th className="px-4 py-2 font-medium">이메일</th>
                    <th className="px-4 py-2 font-medium">이름</th>
                    <th className="px-4 py-2 font-medium">역할</th>
                    <th className="px-4 py-2 text-right font-medium">가입일</th>
                  </tr>
                </thead>
                <tbody className={STACK.body}>
                  {results.map((u) => (
                    <tr
                      key={u.id}
                      onClick={() => {
                        setSelectedId(u.id)
                        setTaps((n) => n + 1)
                      }}
                      className={`${STACK.row} cursor-pointer transition hover:bg-stone-50 ${
                        selectedId === u.id ? 'bg-stone-50' : ''
                      }`}
                    >
                      <td className="w-full break-all font-mono text-stone-700 sm:w-auto sm:break-normal sm:px-4 sm:py-3">
                        {u.email || '—'}
                      </td>
                      <td className="min-w-0 flex-1 text-stone-600 sm:px-4 sm:py-3">
                        {u.name || '—'}
                      </td>
                      <td className="whitespace-nowrap text-stone-600 sm:px-4 sm:py-3">
                        {roleName(u.role)}
                      </td>
                      <td
                        data-label="가입"
                        className={`${STACK.label} whitespace-nowrap text-stone-500 sm:px-4 sm:py-3 sm:text-right`}
                      >
                        {formatKstDate(u.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {selectedId && <UserDetailPanel key={`${selectedId}:${taps}`} id={selectedId} />}
    </div>
  )
}
