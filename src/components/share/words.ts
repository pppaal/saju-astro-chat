import type { SiteLocale } from '@/components/site/links'

interface ShareWords {
  /** The button on the page, and what it says while the picture is made. */
  open: string
  opening: string
  /** Under the title of the window. */
  text: string
  preview: string
  link: string
  linkBusy: string
  linkCopied: string
  picture: string
  save: string
  close: string
  story: {
    open: string
    opening: string
    title: string
    text: string
    share: string
    failed: string
  }
}

/** What the windows for sending a result say. Tarot, a couple and the story picture share them. */
export const SHARE_WORDS: Record<SiteLocale, ShareWords> = {
  en: {
    open: 'Share result',
    opening: 'Preparing preview…',
    text: 'Send a link, or save the picture and post it anywhere.',
    preview: 'Share card preview',
    link: 'Share link',
    linkBusy: 'Creating link…',
    linkCopied: 'Link copied!',
    picture: 'Share image',
    save: 'Save image',
    close: 'Close',
    story: {
      open: 'Story size (9:16)',
      opening: 'Making story image…',
      title: 'Story image preview',
      text: 'Add the saved image to your Instagram or Threads story.',
      share: 'Share to story',
      failed: 'Could not create the story image. Please try again.',
    },
  },
  ko: {
    open: '결과 공유하기',
    opening: '미리보기 만드는 중…',
    text: '링크를 보내거나, 이미지를 저장해 원하는 곳에 올려 보세요.',
    preview: '공유 카드 미리보기',
    link: '링크로 공유',
    linkBusy: '링크 만드는 중…',
    linkCopied: '링크 복사됨!',
    picture: '이미지 공유',
    save: '이미지 저장',
    close: '닫기',
    story: {
      open: '스토리용 (9:16)',
      opening: '스토리 이미지 만드는 중…',
      title: '스토리 이미지 미리보기',
      text: '저장한 세로 이미지를 인스타그램·스레드 스토리에 올려 보세요.',
      share: '스토리에 공유',
      failed: '스토리 이미지를 만들지 못했어요. 다시 시도해 주세요.',
    },
  },
}
