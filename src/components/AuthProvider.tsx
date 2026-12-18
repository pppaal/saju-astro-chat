'use client'

import { SessionContext, SessionProvider } from 'next-auth/react'
import React, { startTransition, useCallback, useContext, useEffect, useRef, useState } from 'react'
import SessionSync from '@/components/auth/SessionSync'

type Props = {
  children: React.ReactNode
}

type SessionValue = NonNullable<React.ContextType<typeof SessionContext>>

// next-auth SessionProvider 가 session prop 없이 처음 그리는 값과 같다
// (next-auth 5.0.0-beta.32 react.js 233-242 · 329-353: session 은 undefined, status 'loading',
// update 는 loading 동안 아무것도 하지 않고 undefined 를 돌려준다). 서버 HTML 도 이 값으로 그린다.
const SESSION_LOADING_VALUE = {
  data: undefined,
  status: 'loading',
  update: async () => undefined,
} as unknown as SessionValue

// next-auth SessionProvider 안에서 그 값을 그대로 읽어 바깥으로 넘긴다. 로그인 · 로그아웃 ·
// update() · 탭 간 broadcast · 재조회는 모두 next-auth 의 SessionProvider 가 그대로 처리한다 —
// 여기서는 값이 바뀌었다는 것만 전한다.
function SessionRelay({ onChange }: { onChange: (value: SessionValue) => void }) {
  const value = useContext(SessionContext)
  const relayedRef = useRef(false)

  useEffect(() => {
    if (!value) {
      return
    }
    // 첫 조회가 끝나기 전 값은 SESSION_LOADING_VALUE 와 같은 상태(loading) — 넘길 것이 없다.
    if (!relayedRef.current && value.status === 'loading') {
      return
    }
    relayedRef.current = true
    onChange(value)
  }, [value, onChange])

  return null
}

// 세션 값은 transition 으로 앱에 적용한다. next-auth SessionProvider 는 마운트 뒤
// /api/auth/session 을 받아 loading → authenticated/unauthenticated 를 일반(급한) 업데이트로
// 바꾼다. 그 Provider 가 페이지 Suspense 경계(loading.tsx) 위에 있으면, 느린 네트워크에서 페이지
// 청크가 아직 안 와 dehydrated 로 남은 그 경계의 서버 HTML 을 React 가 버리고 loading.tsx 폴백을
// 띄웠다가 청크가 오면 다시 그렸다(홈 ~1.1초 빈 화면, /calendar 화면 교체).
// 그래서 next-auth SessionProvider 는 앱을 감싸지 않고 옆에 두고(그 급한 업데이트는 SessionSync
// · SessionRelay 만 다시 그린다), 앱이 읽는 next-auth SessionContext 에는 같은 값을 transition
// 으로 넘겨 준다 — 경계가 하이드레이션된 뒤에 적용된다. 안쪽에 같은 컨텍스트 Provider 를 하나 더
// 두는 방식은 안 된다: React 의 지연 컨텍스트 전파는 바깥 Provider 의 변경을 안쪽 서브트리의
// dehydrated 경계까지 급한 lane 으로 표시한다. useSession() · update() · signIn() · signOut() 은
// 그대로 next-auth 의 것을 쓴다.
export default function AuthProvider({ children }: Props) {
  const [session, setSession] = useState<SessionValue>(SESSION_LOADING_VALUE)

  const relay = useCallback((value: SessionValue) => {
    startTransition(() => setSession(value))
  }, [])

  return (
    <>
      <SessionProvider refetchOnWindowFocus={false} refetchWhenOffline={false} refetchInterval={0}>
        <SessionSync />
        <SessionRelay onChange={relay} />
      </SessionProvider>
      <SessionContext.Provider value={session}>{children}</SessionContext.Provider>
    </>
  )
}
