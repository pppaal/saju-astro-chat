// src/lib/social/agent/editDraft.ts
//
// edit_draft 도구 — 미게시 초안의 문구만 바꾼다. 생성 초안과 같은 검사(validateCandidate +
// 개인 예언 금지)를 통과해야 저장한다. 실패하면 아무것도 저장하지 않고 문제 코드만 돌려준다.
// 후크를 바꾸면 카드 이미지 URL 의 h 파라미터도 바꾼다. 캐러셀·릴스가 이미 있으면 (옛 후크가
// 그림에 박혀 있어) 후크 변경은 거절한다 — 캡션은 바꿀 수 있다.

import {
  getDrafts,
  hasPublishRecord,
  publishedDraftIds,
  updateDraft,
} from '@/lib/social/draftStore'
import { normalizeHashtags, validateCandidate, type DraftCandidate } from '@/lib/social/draftJudge'
import { holidayNameEn } from '@/lib/social/holidays'
import { storedSubjectOf } from '@/lib/social/generateDrafts'
import { instagramPublishHashtags } from '@/lib/social/publish/tags'
import { PERSONAL_PREDICTION_RE } from '@/lib/social/publicTextRules'
import {
  draftCategory,
  type SocialPlatform,
  type SocialPostDraft,
  type SocialVariant,
} from '@/lib/social/types'

export interface DraftEditPatch {
  hook: string | null
  threads_caption: string | null
  threads_hashtags: string[] | null
  instagram_caption: string | null
  instagram_hashtags: string[] | null
}

export type DraftEditField = keyof DraftEditPatch

export type DraftEditResult =
  | {
      ok: true
      draft: SocialPostDraft
      /** 고치기 전 초안 (감사 로그의 이전 값) */
      before: SocialPostDraft
      changed: DraftEditField[]
    }
  | { ok: false; code: string; message: string; details?: Record<string, unknown> }

const CARD_URL_PREFIX = '/api/social/card?'
const CARD_HOOK_PARAM_MAX = 140

function variant(d: SocialPostDraft, p: SocialPlatform): SocialVariant | undefined {
  return d.variants.find((v) => v.platform === p)
}

/** /api/social/card?… 의 h 파라미터만 새 후크로 바꾼다. 다른 형태의 URL 이면 그대로. */
export function rewriteCardHook(cardImage: string, hook: string): string {
  if (!cardImage.startsWith(CARD_URL_PREFIX)) return cardImage
  const params = new URLSearchParams(cardImage.slice(CARD_URL_PREFIX.length))
  params.set('h', hook.slice(0, CARD_HOOK_PARAM_MAX))
  return `${CARD_URL_PREFIX}${params.toString()}`
}

function hasVisual(d: SocialPostDraft): boolean {
  return Boolean(
    (Array.isArray(d.slides) && d.slides.length > 0) ||
    (Array.isArray(d.slideImageUrls) && d.slideImageUrls.length > 0) ||
    d.videoUrl
  )
}

export async function applyDraftEdit(
  date: string,
  id: string,
  patch: DraftEditPatch
): Promise<DraftEditResult> {
  const fields = (Object.keys(patch) as DraftEditField[]).filter((k) => patch[k] !== null)
  if (fields.length === 0) {
    return {
      ok: false,
      code: 'nothing_to_change',
      message: 'Pass new text for at least one field.',
    }
  }

  const draft = (await getDrafts(date)).find((d) => d.id === id)
  if (!draft)
    return { ok: false, code: 'not_found', message: 'No draft with this id on this date.' }
  if (hasPublishRecord(draft) || (await publishedDraftIds([draft])).has(draft.id)) {
    return { ok: false, code: 'published', message: 'Published drafts cannot be edited.' }
  }

  const th = variant(draft, 'threads')
  const ig = variant(draft, 'instagram')
  const yt = variant(draft, 'youtube')
  const category = draftCategory(draft)

  const hook = patch.hook !== null ? patch.hook.trim() : draft.hook
  const threadsCaption =
    patch.threads_caption !== null ? patch.threads_caption.trim() : (th?.caption ?? '')
  const threadsTags =
    patch.threads_hashtags !== null
      ? normalizeHashtags(patch.threads_hashtags)
      : (th?.hashtags ?? [])
  const igCaption =
    patch.instagram_caption !== null ? patch.instagram_caption.trim() : (ig?.caption ?? '')
  // 태그를 고치지 않는 수정이면 저장된 IG 태그에 발행 규칙(≤ 5개, 타로는 브랜드 태그 제외,
  // 앵커에서 뺀 태그 제외)을 먼저 적용한다 — 예전 초안(6~7개)도 캡션만 고칠 수 있게. 발행이
  // 어차피 같은 규칙으로 자르므로 게시물은 달라지지 않는다.
  const storedIgTags = ig?.hashtags ?? []
  const igTags =
    patch.instagram_hashtags !== null
      ? normalizeHashtags(patch.instagram_hashtags)
      : instagramPublishHashtags(storedIgTags, category)

  const changed = fields.filter((f) => {
    switch (f) {
      case 'hook':
        return hook !== draft.hook
      case 'threads_caption':
        return threadsCaption !== (th?.caption ?? '')
      case 'threads_hashtags':
        return threadsTags.join(' ') !== (th?.hashtags ?? []).join(' ')
      case 'instagram_caption':
        return igCaption !== (ig?.caption ?? '')
      case 'instagram_hashtags':
        return igTags.join(' ') !== storedIgTags.join(' ')
    }
  })
  if (changed.length === 0) {
    return {
      ok: false,
      code: 'nothing_to_change',
      message: 'The new text equals the current text.',
    }
  }
  // 저장된 태그가 발행 규칙으로 줄었으면 그것도 바뀐 필드로 알린다(감사 로그·어드민 보고).
  if (!changed.includes('instagram_hashtags') && igTags.join(' ') !== storedIgTags.join(' ')) {
    changed.push('instagram_hashtags')
  }

  const candidate: DraftCandidate = {
    hook,
    instagram: { caption: igCaption, hashtags: igTags },
    threads: { caption: threadsCaption, hashtags: threadsTags },
    youtube: {
      caption: yt?.caption ?? '',
      script: yt?.script ?? '',
      hashtags: yt?.hashtags ?? [],
    },
  }
  // 생성 때 소재 스냅샷으로 검증 — 주제 계획·시리즈 초안도 같은 소재로 본다.
  const check = validateCandidate(candidate, storedSubjectOf({ ...draft, category }), category, {
    onHoliday: holidayNameEn(date) !== null,
  })
  const problems = [...check.problems]
  if ([hook, igCaption, threadsCaption].some((t) => PERSONAL_PREDICTION_RE.test(t))) {
    problems.push('personal_prediction')
  }
  if (problems.length > 0) {
    return {
      ok: false,
      code: 'validation_failed',
      message: 'The edited text failed the draft checks. Nothing was saved.',
      details: { problems },
    }
  }

  const hookChanged = hook !== draft.hook
  if (hookChanged && hasVisual(draft)) {
    return {
      ok: false,
      code: 'hook_locked_by_visual',
      message:
        'This draft already has a carousel or reel showing the old hook. Captions can still change.',
    }
  }

  // 전체 variants 를 넘긴다 (updateDraft 의 병합은 패치에 없는 미게시 플랫폼을 버린다).
  const variants: SocialVariant[] = draft.variants.map((v) => {
    if (v.platform === 'threads') return { ...v, caption: threadsCaption, hashtags: threadsTags }
    if (v.platform === 'instagram') return { ...v, caption: igCaption, hashtags: igTags }
    return { ...v }
  })
  if (!th) variants.push({ platform: 'threads', caption: threadsCaption, hashtags: threadsTags })
  if (!ig) variants.push({ platform: 'instagram', caption: igCaption, hashtags: igTags })

  const updated = await updateDraft(date, id, {
    hook,
    variants,
    ...(hookChanged && draft.cardImage
      ? { cardImage: rewriteCardHook(draft.cardImage, hook) }
      : {}),
  })
  if (!updated) {
    return { ok: false, code: 'write_failed', message: 'The draft could not be saved. Try again.' }
  }
  return { ok: true, draft: updated, before: draft, changed }
}
