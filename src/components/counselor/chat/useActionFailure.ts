'use client'

import { useCallback } from 'react'
import type { SiteLocale } from '@/components/site/links'
import { useToast } from '@/components/ui/Toast'
import type { ChatActionsError } from '@/lib/counselor/useChatActions'
import { CHAT_WORDS } from './words'

/** Says it when a chat could not be renamed or deleted, from the menu or from the chat on the screen. */
export function useActionFailure(locale: SiteLocale): (error: ChatActionsError) => void {
  const toast = useToast()
  return useCallback(
    ({ kind, status }) => {
      const { failed, signInAgain } = CHAT_WORDS[locale]
      toast.error(status === 401 ? `${failed[kind]} ${signInAgain}` : failed[kind])
    },
    [locale, toast]
  )
}
