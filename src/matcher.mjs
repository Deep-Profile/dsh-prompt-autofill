/**
 * Pure prompt-template validation, rendering, and deterministic matching.
 * Browser and Host both use this module.
 */

export const INPUT_PLACEHOLDER = '{{input}}';
export const MAX_TITLE_LENGTH = 24;
export const MAX_CATEGORY_LENGTH = 20;
export const MAX_TRIGGER_COUNT = 8;
export const MIN_TRIGGER_LENGTH = 2;
export const MAX_TRIGGER_LENGTH = 20;
export const MAX_CONTENT_LENGTH = 12000;
export const MAX_TEMPLATES = 200;
export const MAX_PRIORITY = 100000;

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
const ASCII_WORD_PHRASE = /^[a-z0-9]+(?:[ -][a-z0-9]+)*$/;

function trimmedString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function countInputPlaceholders(content) {
  if (typeof content !== 'string') return 0;
  return content.split(INPUT_PLACEHOLDER).length - 1;
}

/**
 * Validate and normalize one template. Returns null when the input is unusable.
 * @param raw - template candidate.
 * @param options - optional source override.
 * @returns normalized template, or null.
 */
export function normalizeTemplate(raw, options = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const id = trimmedString(raw.id);
  if (!ID_PATTERN.test(id)) return null;
  const title = trimmedString(raw.title);
  if (!title || title.length > MAX_TITLE_LENGTH) return null;
  const category = trimmedString(raw.category);
  if (!category || category.length > MAX_CATEGORY_LENGTH) return null;
  if (
    !Array.isArray(raw.triggers)
    || raw.triggers.length === 0
    || raw.triggers.length > MAX_TRIGGER_COUNT
  ) {
    return null;
  }
  const triggers = [];
  const seenTriggers = new Set();
  for (const item of raw.triggers) {
    const trigger = trimmedString(item);
    if (
      trigger.length < MIN_TRIGGER_LENGTH
      || trigger.length > MAX_TRIGGER_LENGTH
    ) {
      return null;
    }
    const key = trigger.toLowerCase();
    if (seenTriggers.has(key)) continue;
    seenTriggers.add(key);
    triggers.push(trigger);
  }
  if (triggers.length === 0) return null;
  const content = typeof raw.content === 'string'
    ? raw.content.replace(/\r\n/g, '\n').trim()
    : '';
  if (!content || content.length > MAX_CONTENT_LENGTH) return null;
  if (countInputPlaceholders(content) > 1) return null;
  const source = options.source ?? raw.source;
  if (source !== 'user') return null;
  let priority = 0;
  if (Number.isFinite(raw.priority)) {
    priority = Math.max(-MAX_PRIORITY, Math.min(MAX_PRIORITY, Math.trunc(raw.priority)));
  }
  return {
    id,
    title,
    category,
    triggers,
    content,
    enabled: raw.enabled !== false,
    priority,
    source,
  };
}

/**
 * Fill a template with the current draft. A template may contain at most one
 * input placeholder: when present it is replaced by the draft; when absent the
 * template body is appended after the original draft so the user's text is
 * always preserved.
 * @param content - template body.
 * @param draft - current composer draft.
 * @returns rendered prompt, or null when the template cannot be rendered.
 */
export function renderTemplate(content, draft) {
  if (typeof content !== 'string' || typeof draft !== 'string') return null;
  const placeholders = countInputPlaceholders(content);
  if (placeholders > 1) return null;
  if (placeholders === 0) return draft ? `${draft}\n\n${content}` : content;
  return content.replace(INPUT_PLACEHOLDER, () => draft);
}

function phraseIndex(draftLower, phrase) {
  if (ASCII_WORD_PHRASE.test(phrase)) {
    const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(phrase)}(?![a-z0-9])`);
    const match = pattern.exec(draftLower);
    return match ? match.index + match[1].length : -1;
  }
  return draftLower.indexOf(phrase);
}

function phrasesFor(template) {
  const phrases = [];
  const seen = new Set();
  const candidates = [
    template.title,
    ...(Array.isArray(template.triggers) ? template.triggers : []),
  ];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const phrase = candidate.trim().toLowerCase();
    if (phrase.length < MIN_TRIGGER_LENGTH || seen.has(phrase)) continue;
    seen.add(phrase);
    phrases.push(phrase);
  }
  return phrases;
}

/**
 * Match every enabled template whose title or trigger appears in the draft.
 * Latin phrases are matched on alphanumeric boundaries so "bug" does not
 * match "debug" and "review" does not match "preview".
 * @param draft - current composer draft.
 * @param templates - templates to search.
 * @returns all matches, sorted by relevance.
 */
export function matchTemplates(draft, templates) {
  if (typeof draft !== 'string' || !Array.isArray(templates)) return [];
  const trimmedDraft = draft.trim();
  if (!trimmedDraft) return [];
  const draftLower = trimmedDraft.toLowerCase();
  const results = [];
  templates.forEach((template, index) => {
    if (!template || template.enabled === false) return;
    const phrases = phrasesFor(template);
    let tier = 0;
    let matchedCount = 0;
    let longest = 0;
    for (const phrase of phrases) {
      const at = phraseIndex(draftLower, phrase);
      if (at < 0) continue;
      let candidateTier = 1;
      if (draftLower === phrase) candidateTier = 3;
      else if (at === 0) candidateTier = 2;
      matchedCount += 1;
      longest = Math.max(longest, phrase.length);
      tier = Math.max(tier, candidateTier);
    }
    if (tier === 0) return;
    const priority = Number.isFinite(template.priority) ? template.priority : 0;
    results.push({ template, tier, matchedCount, longest, priority, index });
  });
  results.sort(
    (left, right) =>
      right.tier - left.tier
      || right.matchedCount - left.matchedCount
      || right.longest - left.longest
      || right.priority - left.priority
      || left.index - right.index,
  );
  return results.map(({ template, tier, matchedCount, longest }) => ({
    template,
    tier,
    matchedCount,
    longest,
  }));
}

/**
 * Filter stored templates down to enabled entries while keeping display order.
 * @param templates - stored templates.
 * @returns active templates.
 */
export function collectActiveTemplates(templates) {
  const active = [];
  const seenIds = new Set();
  for (const template of Array.isArray(templates) ? templates : []) {
    if (!template || template.enabled === false) continue;
    if (seenIds.has(template.id)) continue;
    seenIds.add(template.id);
    active.push(template);
  }
  return active;
}
