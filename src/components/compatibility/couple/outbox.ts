/** Getting a message, a link or a picture out of this page: the phone's own share sheet, else copy. */
export type Handed = 'shared' | 'copied' | 'aborted' | 'failed'

/** The phone's sheet. On a computer people paste, and its sheet is in the way there. */
export const hasShareSheet = () =>
  typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches

/** 'aborted': the visitor closed the sheet. 'failed': the browser did not let us open it. */
export async function share(data: ShareData): Promise<Handed> {
  try {
    await navigator.share(data)
    return 'shared'
  } catch (error) {
    return error instanceof Error && error.name === 'AbortError' ? 'aborted' : 'failed'
  }
}

export async function copy(text: string): Promise<Handed> {
  try {
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'failed'
  }
}

/** What goes into the chat: the message, then the link on its own line. */
export const messageWithLink = (message: string, url: string) => `${message}\n${url}`
