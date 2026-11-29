// 파일 경로: components/AuthProvider.tsx

'use client' // 이 컴포넌트는 클라이언트 측에서 실행됨을 명시

import { SessionContext, SessionProvider, useSession } from 'next-auth/react'
import React, { useCallback, useEffect, useRef, useState } from 'react'
import SessionSync from '@/components/auth/SessionSync'
import { useStreamSettledValue } from '@/hooks/useStreamSettledValue'

type Props = {
  children: React.ReactNode
}

type SessionValue = ReturnType<typeof useSession>

/** next-auth SessionProvider 의 값을 바깥(AuthProvider)으로 올려 보낸다. */
function SessionRelay({ onChange }: { onChange: (value: SessionValue) => void }) {
  const value = useSession()
  useEffect(() => {
    onChange(value)
  }, [value, onChange])
  return null
}

// next-auth 의 SessionProvider 는 마운트 직후 /api/auth/session 응답으로 상태를 바꾼다
// (loading → authenticated/unauthenticated). 그 provider 가 페이지의 조상이면, 응답이
// 스트리밍 공개 대기 중에 도착할 때 React 가 loading.tsx 경계를 클라이언트에서 새로 그려
// 숨은 서버 사본과 DOM 이 겹친다(D27 — useStreamSettledValue 주석). 컨텍스트 변경은 같은
// 컨텍스트의 안쪽 provider 로도 막히지 않으므로, SessionProvider 는 페이지와 형제로 두고
// 그 값을 같은 SessionContext 로 다시 내려보낸다 — 바뀐 값은 공개가 끝난 뒤에만.
// useSession · signIn · signOut 은 그대로 동작한다(signIn/signOut 은 SessionProvider 가
// 등록한 전역 갱신 훅을 쓰고, useSession 은 이 SessionContext 를 읽는다).
export default function AuthProvider({ children }: Props) {
  const liveRef = useRef<SessionValue | null>(null)
  // 첫 값 — SessionProvider 의 첫 렌더(세션 미전달 · 로딩 중)와 같은 모양. update 는
  // 실제 provider 의 것으로 넘긴다.
  const [live, setLive] = useState<SessionValue>(() => ({
    data: null,
    status: 'loading',
    update: async (data?: unknown) => (liveRef.current ? liveRef.current.update(data) : null),
  }))
  const onChange = useCallback((value: SessionValue) => {
    liveRef.current = value
    setLive(value)
  }, [])
  const session = useStreamSettledValue(live)

  return (
    <>
      <SessionProvider refetchOnWindowFocus={false} refetchWhenOffline={false} refetchInterval={0}>
        <SessionSync />
        <SessionRelay onChange={onChange} />
      </SessionProvider>
      <SessionContext.Provider value={session}>{children}</SessionContext.Provider>
    </>
  )
}
