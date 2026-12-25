'use client'

import React from 'react'
import { logger } from '@/lib/logger'
import { CHAT_LIMITS, CHAT_TIMINGS } from '../chat-constants'
import { extractTextFromPDF } from '../pdf-parser'

interface UseFileUploadOptions {
  lang: string
  setNotice: (notice: string | null) => void
}

interface UseFileUploadReturn {
  cvText: string
  /** Shown as long as the file goes with the question. Empty when it couldn't be read. */
  cvName: string
  parsingPdf: boolean
  handleFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>
  clearFile: () => void
}

/** A file that was read shows its name in the box. Only what the visitor can't see there gets words. */
const WORDS = {
  en: {
    tooBig: 'This file is too big. The limit is 10 MB.',
    long: 'This file is long, so we read about the first 1,000 words.',
    empty: 'We found no words in this file.',
    picture: 'This PDF is a picture of a page, so we can’t read it. Please use one with real text.',
    broken: 'We couldn’t read this file.',
  },
  ko: {
    tooBig: '파일이 너무 커요. 10MB까지 올릴 수 있어요.',
    long: '파일이 길어서 앞부분만 읽었어요. (약 6,000자)',
    empty: '이 파일에는 읽을 글이 없어요.',
    picture: '스캔된 PDF는 글을 읽을 수 없어요. 글자가 들어 있는 PDF를 올려 주세요.',
    broken: '이 파일을 읽지 못했어요.',
  },
}

// Reject oversized files before reading them into memory — large PDFs read fully into an ArrayBuffer
// + parsed in one pass caused "low memory" crashes on mobile. Text uploads only need the first few
// thousand chars anyway.
const MAX_FILE_BYTES = 10 * 1024 * 1024 // 10MB

export function useFileUpload({ lang, setNotice }: UseFileUploadOptions): UseFileUploadReturn {
  const [cvText, setCvText] = React.useState('')
  const [cvName, setCvName] = React.useState('')
  const [parsingPdf, setParsingPdf] = React.useState(false)

  const handleFileUpload = React.useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file) return
      const w = WORDS[lang === 'ko' ? 'ko' : 'en']

      if (file.size > MAX_FILE_BYTES) {
        setNotice(w.tooBig)
        e.target.value = '' // let the user pick another file immediately
        return
      }

      const failed = (why: string) => {
        setCvText('')
        setCvName('')
        setNotice(why)
      }
      const read = (text: string) => {
        if (!text.trim()) return failed(w.empty)
        setCvText(text.slice(0, CHAT_LIMITS.MAX_CV_CHARS))
        const cut = text.length > CHAT_LIMITS.MAX_CV_CHARS
        setNotice(cut ? w.long : null)
        if (cut) setTimeout(() => setNotice(null), CHAT_TIMINGS.NOTICE_DISMISS)
      }

      logger.info('[CV Upload] File:', { name: file.name, type: file.type, size: file.size })
      // Only one file is kept: a new one takes the place of the one before.
      setCvName(file.name)

      if (file.type === 'application/pdf' || file.name.endsWith('.pdf')) {
        setParsingPdf(true)
        try {
          const text = await extractTextFromPDF(file)
          logger.info('[CV Upload] PDF parsed, text length:', { length: text.length })
          read(text)
        } catch (err: unknown) {
          logger.error('[PDF] parse error:', err)
          failed((err as Error)?.message === 'SCANNED_PDF' ? w.picture : w.broken)
        } finally {
          setParsingPdf(false)
        }
        return
      }

      const reader = new FileReader()
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : ''
        logger.info('[CV Upload] Text file loaded, length:', { length: text.length })
        read(text)
      }
      reader.onerror = () => {
        logger.error('[FileReader] error:', reader.error)
        failed(w.broken)
      }
      reader.readAsText(file)
    },
    [lang, setNotice]
  )

  const clearFile = React.useCallback(() => {
    setCvText('')
    setCvName('')
    setParsingPdf(false)
    setNotice(null)
  }, [setNotice])

  return { cvText, cvName, parsingPdf, handleFileUpload, clearFile }
}
