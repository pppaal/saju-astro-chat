import { repairMojibakeText } from '@/lib/text/mojibake'

type CounselorLang = 'ko' | 'en'

const CONTROL_CHAR_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g

// The finished answer the chat shows and saves. It must render exactly as the
// stream did: the bubble draws the streamed text through the same chain
// (ChatBubbleContent → MarkdownMessage), so this only does safety cleanup —
// mojibake repair, line endings, control characters, outer whitespace — and
// never reshapes the text.
//
// It used to canonicalize headings onto an old four-section template
// ("**Why**" → "## Evidence", "**근거**" → "## 근거"). Nothing reads those
// sections (the follow-up chips match topic words, saved messages are shown
// through the same bubble), and the rewrite renamed the model's own heading
// and, once the bubble dropped the "## ", ran it into the paragraph below the
// moment the answer finished. A heading the model writes, bold line or "## X",
// keeps its own words and is shown by the bubble (stripReportMarkdown keeps a
// "## X" line as a bold line, normalizeChatMarkdown sets it apart).
//
// `lang` stays in the signature so callers keep passing the answer language.
export function normalizeCounselorResponse(raw: string, _lang: CounselorLang): string {
  return repairMojibakeText(raw || '')
    .replace(/\r\n?/g, '\n')
    .replace(CONTROL_CHAR_REGEX, '')
    .trim()
}
