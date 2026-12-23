'use client'

import { useState } from 'react'
import { useDialog } from '@/components/site/Dialog'
import type { SiteLocale } from '@/components/site/links'
import { useToast } from '@/components/site/Toast'
import { apiFetch } from '@/lib/api'
import { logger } from '@/lib/logger'
import { copyToClipboard } from '@/lib/utils/clipboard'

const WORDS = {
  en: {
    network: 'We couldn’t reach our server. Check your connection and try again.',
    ready: 'Your link is ready',
    send: 'Send the link',
    copy: 'Copy the link',
    later: 'Not now',
    copyYourself: 'Copy this link',
  },
  ko: {
    network: '서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.',
    ready: '링크가 준비됐어요',
    send: '링크 보내기',
    copy: '링크 복사하기',
    later: '다음에 할게요',
    copyYourself: '이 링크를 복사해 주세요',
  },
} as const

export interface LinkOrder {
  /** The server makes the link here. It keeps the body, and answers with the address in this field. */
  path: string
  body?: object
  field: 'url' | 'referralUrl'
  title: string
  text: string
  /** Copies the sentence together with the address. */
  withText?: boolean
  copied: string
  failed: string
}

/** To the phone's own share sheet, or into the clipboard. */
async function handOver({ title, text, withText }: LinkOrder, url: string) {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text, url })
      return 'gone'
    } catch (error) {
      // Closed without sending it to anybody: that is an answer, too.
      if ((error as { name?: string } | null)?.name === 'AbortError') return 'gone'
    }
  }
  return (await copyToClipboard(withText ? `${text}\n${url}` : url)) ? 'copied' : 'refused'
}

/** Has a link made, then hands it over. Put `dialog` once into the component's output. */
export function useSendLink(locale: SiteLocale) {
  const w = WORDS[locale]
  const toast = useToast()
  const { ask, tell, dialog } = useDialog(locale)
  const [busy, setBusy] = useState(false)

  const make = async ({ path, body, field, failed }: LinkOrder) => {
    setBusy(true)
    try {
      const response = await apiFetch(path, {
        method: 'POST',
        ...(body && {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
      })
      const answer = (await response.json().catch(() => null)) as {
        data?: Partial<Record<LinkOrder['field'], string>>
      } | null
      const url = answer?.data?.[field]
      if (response.ok && url) return url
      toast.error(failed)
    } catch (error) {
      logger.error('[useSendLink] no link', error instanceof Error ? error : undefined)
      toast.error(w.network)
    } finally {
      setBusy(false)
    }
    return null
  }

  const send = async (order: LinkOrder) => {
    const url = await make(order)
    if (!url) return
    let outcome = await handOver(order, url)
    // An iPhone shares and copies only right after a tap, and waiting for the link may have used that tap
    // up. Here is the link, and a button for the next one.
    if (outcome === 'refused') {
      const yes = typeof navigator.share === 'function' ? w.send : w.copy
      if (!(await ask({ title: w.ready, text: url, yes, no: w.later }))) return
      outcome = await handOver(order, url)
    }
    if (outcome === 'copied') toast.success(order.copied)
    if (outcome === 'refused') await tell({ title: w.copyYourself, text: url })
  }

  return { busy, send, dialog }
}
