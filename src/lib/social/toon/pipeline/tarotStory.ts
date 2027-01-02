// src/lib/social/toon/pipeline/tarotStory.ts
//
// The evening Tarot Story takes its card and words from the day's tarot post. On a comics day there is none,
// so this adds one in memory: the card of the day from the same table, its own meaning as the sentence. No AI,
// never stored, never posted to the feed. Days without comics are returned as they are.

import { holidayNameEn } from '../../holidays'
import type { SocialPostDraft } from '../../types'
import { textProblem } from '../../visualText'

export async function withTarotStoryDraft(
  date: string,
  drafts: SocialPostDraft[]
): Promise<SocialPostDraft[]> {
  if (!drafts.some((d) => d.toon)) return drafts
  // The example card and the written post may be about a tarot card, too, and are no tarot post of the old kind.
  if (drafts.some((d) => !d.toon && !d.extra && (d.category ?? 'tarot') === 'tarot')) return drafts
  const [{ subjectFor, ctaUrlFor }, { buildTemplateDraft }] = await Promise.all([
    import('../../generateDrafts'),
    import('../../draftTemplates'),
  ])
  const subject = subjectFor('tarot', date)
  const draft = buildTemplateDraft({
    date,
    category: 'tarot',
    subject,
    ctaUrl: ctaUrlFor('tarot', subject),
  })
  const words = subject.keywordsEn
    .map((w) => w.trim())
    .filter((w) => w && textProblem(w, { onHoliday: holidayNameEn(date) !== null }) === null)
    .slice(0, 3)
    .join(', ')
    .toLowerCase()
  const hook = words ? `${words.charAt(0).toUpperCase()}${words.slice(1)}.` : draft.hook
  return [...drafts, { ...draft, id: `tarot-story-${date}`, hook }]
}
