// src/lib/social/agent/editDraft.ts
//
// edit_draft 도구 — 미게시 초안의 문구만 바꾼다. 생성 초안과 같은 검사(validateCandidate +
// 개인 예언 금지)를 통과한 뒤, 바뀐 플랫폼 글은 안전 검사(kind safety, 생성 초안과 같은 하드 제로
// 목록) 1회를 지나야 저장한다. 정규식은 뒷받침일 뿐이라 에이전트 수정도 모델 문을 지난다.
//   - 검사 실패(문제 코드) · 안전 검사 보류(safety_veto) · 검사 호출 실패(safety_unavailable,
//     fail closed)면 아무것도 저장하지 않는다.
//   - 한 플랫폼이 보류된 초안(vetoed)은 남은 플랫폼만 검증한다. 에이전트가 보류된 플랫폼 글을 새로
//     쓰면 그 플랫폼도 검증·안전 검사를 지나야 하고, 통과하면 vetoed.<platform> 을 지운다.
// 후크를 바꾸면 카드 이미지 URL 의 h 파라미터도 바꾼다. 캐러셀·릴스가 이미 있으면 (옛 후크가
// 그림에 박혀 있어) 후크 변경은 거절한다 — 캡션은 바꿀 수 있다. 안전 검사(몇 초) 사이에 캐러셀이
// 생기거나 게시가 시작될 수 있어, 검사 뒤 초안을 다시 읽어 두 규칙을 다시 본다.
//   - 남은 시간이 모자라 안전 검사가 시작조차 못 했으면 'deadline' — 에이전트 루프가 이 도구를
//     [이어서 진행] 때 다시 실행한다 (generate_drafts 와 같은 결말).

import { logger } from '@/lib/logger'
import {
  getDrafts,
  hasPublishRecord,
  publishedDraftIds,
  updateDraft,
} from '@/lib/social/draftStore'
import {
  buildSafetyUserPrompt,
  normalizeHashtags,
  runSafetyCheck,
  validateCandidate,
  type DraftCandidate,
} from '@/lib/social/draftJudge'
import { holidayJudgeLineEn, holidayNameEn } from '@/lib/social/holidays'
import { loadRecentJudgeLines, storedSubjectOf } from '@/lib/social/generateDrafts'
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

/** 플랫폼이 빠진 초안(보류)에서 그 플랫폼 칸에만 걸리는 문제 코드 — 검증에서 뺀다. */
const PLATFORM_ONLY_PROBLEMS: Record<'instagram' | 'threads', ReadonlySet<string>> = {
  instagram: new Set([
    'ig_caption_missing',
    'ig_hashtag_count',
    'ig_missing_brand_tag',
    'ig_missing_tarot_tag',
  ]),
  threads: new Set(['threads_caption_missing', 'threads_hashtag_count', 'threads_too_long']),
}

const SAFETY_PLATFORMS = ['instagram', 'threads'] as const
type SafetyPlatform = (typeof SAFETY_PLATFORMS)[number]

export async function applyDraftEdit(
  date: string,
  id: string,
  patch: DraftEditPatch,
  opts: { deadlineMs?: number } = {}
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

  // 이 초안에 있는 플랫폼 + 이번에 글을 쓰는 플랫폼. 보류돼 빠진 플랫폼은 손대지 않으면 검증하지
  // 않는다(캡션 없음으로 수정이 막혀 한 플랫폼 초안을 고칠 수 없던 것).
  const touched: Record<SafetyPlatform, boolean> = {
    instagram: patch.instagram_caption !== null || patch.instagram_hashtags !== null,
    threads: patch.threads_caption !== null || patch.threads_hashtags !== null,
  }
  const on: Record<SafetyPlatform, boolean> = {
    instagram: Boolean(ig?.caption) || touched.instagram,
    threads: Boolean(th?.caption) || touched.threads,
  }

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
  // 안전 검사할 플랫폼 — 이번 수정으로 공개 글이 바뀐 플랫폼만(후크는 두 플랫폼 글에 들어간다).
  // 아래 발행 규칙 태그 자르기는 글을 줄일 뿐이라 검사 대상이 아니다.
  const hookChanged = hook !== draft.hook
  const recheck = SAFETY_PLATFORMS.filter(
    (p) =>
      on[p] &&
      (hookChanged ||
        (p === 'instagram'
          ? changed.includes('instagram_caption') || changed.includes('instagram_hashtags')
          : changed.includes('threads_caption') || changed.includes('threads_hashtags')))
  )
  // 저장된 태그가 발행 규칙으로 줄었으면 그것도 바뀐 필드로 알린다(감사 로그·어드민 보고).
  if (
    on.instagram &&
    !changed.includes('instagram_hashtags') &&
    igTags.join(' ') !== storedIgTags.join(' ')
  ) {
    changed.push('instagram_hashtags')
  }

  const candidate: DraftCandidate = {
    hook,
    instagram: on.instagram
      ? { caption: igCaption, hashtags: igTags }
      : { caption: '', hashtags: [] },
    threads: on.threads
      ? { caption: threadsCaption, hashtags: threadsTags }
      : { caption: '', hashtags: [] },
    youtube: {
      caption: yt?.caption ?? '',
      script: yt?.script ?? '',
      hashtags: yt?.hashtags ?? [],
    },
  }
  const subject = storedSubjectOf({ ...draft, category })
  // 생성 때 소재 스냅샷으로 검증 — 주제 계획·시리즈 초안도 같은 소재로 본다.
  const check = validateCandidate(candidate, subject, category, {
    onHoliday: holidayNameEn(date) !== null,
  })
  const problems = check.problems.filter((code) =>
    SAFETY_PLATFORMS.every((p) => on[p] || !PLATFORM_ONLY_PROBLEMS[p].has(code))
  )
  if (!on.instagram && !on.threads) problems.push('no_platform_text')
  if (
    [hook, on.instagram ? igCaption : '', on.threads ? threadsCaption : ''].some((t) =>
      PERSONAL_PREDICTION_RE.test(t)
    )
  ) {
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

  if (hookChanged && hasVisual(draft)) {
    return {
      ok: false,
      code: 'hook_locked_by_visual',
      message:
        'This draft already has a carousel or reel showing the old hook. Captions can still change.',
    }
  }

  // 저장 기준 초안 — 안전 검사를 거치면 검사 뒤 다시 읽은 초안으로 바뀐다.
  let current: SocialPostDraft = draft

  // 안전 검사 — 바뀐 플랫폼 글만 보낸다(검사하지 않는 플랫폼 칸은 비운다: "캡션 없음 = ok").
  if (recheck.length > 0) {
    const shown: DraftCandidate = {
      ...candidate,
      instagram: recheck.includes('instagram')
        ? candidate.instagram
        : { caption: '', hashtags: [] },
      threads: recheck.includes('threads') ? candidate.threads : { caption: '', hashtags: [] },
    }
    const recent = await loadRecentJudgeLines(date).catch(() => undefined)
    const safety = await runSafetyCheck({
      userPrompt: buildSafetyUserPrompt(
        subject,
        shown,
        recent,
        holidayJudgeLineEn(date) ?? undefined
      ),
      label: 'social-safety-edit',
      ...(opts.deadlineMs !== undefined ? { deadlineMs: opts.deadlineMs } : {}),
    })
    if (!safety.ok && safety.reason === 'error' && safety.detail === 'deadline') {
      logger.info('[social/agent] edit safety check deferred — too close to the turn deadline', {
        draft: id.slice(0, 8),
      })
      return {
        ok: false,
        code: 'deadline',
        message:
          'Not enough time was left in this turn for the safety check, so nothing was saved. The edit runs again when the turn continues.',
      }
    }
    if (!safety.ok) {
      logger.warn('[social/agent] edit safety check failed — edit not saved (fail closed)', {
        draft: id.slice(0, 8),
        reason: safety.reason,
      })
      return {
        ok: false,
        code: 'safety_unavailable',
        message:
          safety.reason === 'budget' || safety.reason === 'disabled'
            ? 'The safety check could not run (social budget or mode), so nothing was saved. Try again when the budget allows.'
            : 'The safety check could not run, so nothing was saved. Try again in a minute.',
        details: { reason: safety.reason },
      }
    }
    const flagged = recheck.filter((p) => !safety.verdict[p].ok)
    if (flagged.length > 0) {
      // 사유 코드·플랫폼만 — 모델 문장·본문은 남기지 않는다.
      logger.info('[social/agent] edit safety check flagged the text — not saved', {
        draft: id.slice(0, 8),
        platforms: flagged,
      })
      return {
        ok: false,
        code: 'safety_veto',
        message:
          'The safety check flagged the edited text (engagement bait, fear, money or health promises, a holiday framed as a bad day, pairing two zodiac animals, fake social proof or a near-copy of a recent post). Nothing was saved. Rewrite it without that.',
        details: { platforms: flagged },
      }
    }
    // 검사하는 사이 게시가 시작됐거나 캐러셀·릴스가 생겼을 수 있다 — 다시 읽어 같은 규칙을 본다
    // (예전엔 게시만 다시 봐서, 그 사이 저장된 캐러셀의 표지가 옛 후크인 채 캡션 후크만 바뀌었다).
    const fresh = (await getDrafts(date)).find((d) => d.id === id)
    if (!fresh) {
      return { ok: false, code: 'not_found', message: 'No draft with this id on this date.' }
    }
    if (hasPublishRecord(fresh) || (await publishedDraftIds([fresh])).has(fresh.id)) {
      return { ok: false, code: 'published', message: 'Published drafts cannot be edited.' }
    }
    if (hookChanged && hasVisual(fresh)) {
      return {
        ok: false,
        code: 'hook_locked_by_visual',
        message:
          'A carousel or reel showing the old hook was made while this edit was being checked. Nothing was saved. Captions can still change.',
      }
    }
    current = fresh
  }

  // 전체 variants 를 넘긴다 (updateDraft 의 병합은 패치에 없는 미게시 플랫폼을 버린다).
  // 글이 없는 플랫폼(보류됐고 이번에 쓰지 않음)은 만들지 않는다. 글이 아닌 칸(카드 URL·보류
  // 표시)은 다시 읽은 초안 기준 — 검사 사이에 바뀐 값을 옛 값으로 덮지 않게.
  const variants: SocialVariant[] = current.variants.map((v) => {
    if (v.platform === 'threads' && on.threads)
      return { ...v, caption: threadsCaption, hashtags: threadsTags }
    if (v.platform === 'instagram' && on.instagram)
      return { ...v, caption: igCaption, hashtags: igTags }
    return { ...v }
  })
  if (!variant(current, 'threads') && on.threads)
    variants.push({ platform: 'threads', caption: threadsCaption, hashtags: threadsTags })
  if (!variant(current, 'instagram') && on.instagram)
    variants.push({ platform: 'instagram', caption: igCaption, hashtags: igTags })

  // 보류됐던 플랫폼 글을 새로 써서 검증·안전 검사를 지났으면 보류 표시를 지운다.
  let vetoedPatch: { vetoed?: SocialPostDraft['vetoed'] } = {}
  if (current.vetoed) {
    const next = { ...current.vetoed }
    for (const p of SAFETY_PLATFORMS) if (on[p] && recheck.includes(p)) delete next[p]
    if (Object.keys(next).length !== Object.keys(current.vetoed).length) {
      vetoedPatch = { vetoed: Object.keys(next).length > 0 ? next : undefined }
    }
  }

  const updated = await updateDraft(date, id, {
    hook,
    variants,
    ...(hookChanged && current.cardImage
      ? { cardImage: rewriteCardHook(current.cardImage, hook) }
      : {}),
    ...vetoedPatch,
  })
  if (!updated) {
    return { ok: false, code: 'write_failed', message: 'The draft could not be saved. Try again.' }
  }
  return { ok: true, draft: updated, before: draft, changed }
}
