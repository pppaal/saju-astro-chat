'use client'

import { useEffect, useTransition } from 'react'
import { logger } from '@/lib/logger'
import { useStaleChunkReload } from '@/hooks/useStaleChunkReload'

/**
 * 관리 화면을 그리다가 멈췄을 때. 화면에는 무엇을 하면 되는지만 보여 주고,
 * 오류 원문·추적 번호·스택은 로거에만 남긴다.
 */
export default function AdminError({
  error,
  reset,
  retry,
}: {
  error: Error & { digest?: string }
  reset: () => void
  /** 서버에서 화면을 다시 받아 온다. reset 은 오류만 지우고 다시 받지는 않는다. */
  retry?: () => void
}) {
  const reloadingStaleChunk = useStaleChunkReload(error)
  const [retrying, startRetry] = useTransition()
  useEffect(() => {
    logger.error('[admin] page error', {
      message: error.message,
      digest: error.digest,
      stack: error.stack,
    })
  }, [error])

  // 배포로 사라진 청크 에러 — 자동 리로드 1회로 복구 중. 에러 UI 깜빡임 방지.
  if (reloadingStaleChunk) {
    return <div className="min-h-[100svh]" aria-hidden="true" />
  }

  return (
    <div className="mx-auto max-w-2xl px-5 py-12">
      <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6">
        <h1 className="text-lg font-semibold text-rose-800">이 화면을 열지 못했어요.</h1>
        <p className="mt-2 text-base leading-relaxed text-rose-800">
          ‘다시 불러오기’를 눌러 주세요. 그래도 안 되면 잠시 뒤 다시 들어와 주세요.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={retrying}
            onClick={() => startRetry(() => (retry ?? reset)())}
            className="min-h-[44px] rounded-full bg-stone-900 px-5 text-base font-medium text-white transition hover:bg-stone-800 disabled:opacity-60"
          >
            {retrying ? '다시 불러오는 중…' : '다시 불러오기'}
          </button>
          <a
            href="/admin"
            className="inline-flex min-h-[44px] items-center rounded-full border border-stone-300 bg-white px-5 text-base font-medium text-stone-700 transition hover:bg-stone-100"
          >
            개요로 가기
          </a>
        </div>
      </div>
    </div>
  )
}
