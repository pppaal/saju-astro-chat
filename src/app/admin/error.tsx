'use client'

import { useEffect } from 'react'
import { NoticeSheet } from '@/components/site/NoticePage'
import { useRetry } from '@/components/site/RouteError'
import { useStaleChunkReload } from '@/hooks/useStaleChunkReload'
import { logger } from '@/lib/logger'

// 어드민 전용 에러 바운더리. 방문자용 말로 뭉개지 말고, admin 페이지(특히 dashboard)에서 렌더 중
// throw 된 실제 에러 메시지·스택을 화면에 그대로 노출한다. admin 은 인증된 내부 경로라 진단 정보
// 노출이 안전하고, 이게 있어야 무엇이 터지는지 알 수 있다.
export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const reloading = useStaleChunkReload(error)
  const { retry, trying } = useRetry(reset)

  useEffect(() => {
    logger.error('[admin] page error', {
      message: error.message,
      digest: error.digest,
      stack: error.stack,
    })
  }, [error])

  // 배포로 사라진 청크 에러 — 자동 리로드 1회로 복구 중. 에러 UI 깜빡임 방지.
  if (reloading) return <div className="min-h-[100svh]" aria-hidden="true" />

  return (
    <NoticeSheet
      kind="error"
      as="h1"
      locale="ko"
      title="어드민 페이지 오류"
      text="이 페이지를 렌더링하는 중 오류가 발생했어요. 아래 메시지를 개발자에게 전달하세요."
      actions={[
        { label: '다시 시도', onClick: retry, busy: trying, busyLabel: '다시 시도하는 중이에요' },
        { label: '개요로', href: '/admin' },
      ]}
    >
      <pre className="mt-4 overflow-x-auto whitespace-pre-wrap break-words border border-current p-3 text-[14px]">
        {error.message || '(메시지 없음)'}
        {error.digest && `\ndigest: ${error.digest}`}
      </pre>
      {error.stack && (
        <details className="mt-3">
          <summary className="cursor-pointer py-3">스택 트레이스 보기</summary>
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words border border-current p-3 text-[14px]">
            {error.stack}
          </pre>
        </details>
      )}
    </NoticeSheet>
  )
}
