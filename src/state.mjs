/**
 * Normalized local state shared by the Host file store and the browser cache.
 * Schema v2 stores every template directly, including the default template
 * seeded on first use. Legacy v1 state kept the default template outside the
 * user list and is migrated once by inserting it as an ordinary template.
 */

import { DEFAULT_TEMPLATES } from './templates.mjs';
import { MAX_TITLE_LENGTH, normalizeTemplate } from './matcher.mjs';

export const SCHEMA_VERSION = 2;
// Keep room for 200 historical user templates plus the shipped default seed.
export const MAX_USER_TEMPLATES = 201;

const LEGACY_DEFAULT_ID_ALIASES = new Map([
  ['weekly-report', 'learn-new-term'],
  ['learn-new-term', 'learn-new-term'],
]);
const CUSTOM_TITLE_SUFFIX = '（自定义）';

function cloneTemplate(template) {
  return { ...template, triggers: [...template.triggers] };
}

/**
 * Keep an existing template when its title collides with the default template
 * being inserted during migration, instead of silently dropping it.
 */
function uniqueCustomTitle(title, usedTitles) {
  if (!usedTitles.has(title.toLowerCase())) return title;
  const suffixPattern = /（自定义(?: \d+)?）$/u;
  const baseTitle = suffixPattern.test(title) ? title.replace(suffixPattern, '') : title;
  const makeCandidate = (index) => {
    const suffix = index === 1 ? CUSTOM_TITLE_SUFFIX : `（自定义 ${index}）`;
    const base = baseTitle.length + suffix.length > MAX_TITLE_LENGTH
      ? baseTitle.slice(0, Math.max(1, MAX_TITLE_LENGTH - suffix.length)).trim()
      : baseTitle;
    return `${base}${suffix}`;
  };
  let index = 1;
  let candidate = makeCandidate(index);
  while (usedTitles.has(candidate.toLowerCase())) {
    index += 1;
    candidate = makeCandidate(index);
  }
  return candidate;
}

/**
 * Create the default state used when no local file exists.
 * @returns a fresh default state value.
 */
export function defaultState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    settings: { enabled: true },
    templates: DEFAULT_TEMPLATES.map(cloneTemplate),
  };
}

/**
 * Validate and detach arbitrary local state, dropping invalid entries rather
 * than letting a corrupt or hand-edited file break the composer.
 * @param raw - parsed file/request state.
 * @returns normalized state.
 */
export function normalizeState(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const sourceVersion = Number.isFinite(source.schemaVersion) ? source.schemaVersion : 1;
  if (sourceVersion > SCHEMA_VERSION) {
    throw new Error('unsupported prompt-autofill state schema');
  }
  const migrating = sourceVersion < SCHEMA_VERSION;
  const revision = Number.isSafeInteger(source.revision) && source.revision >= 0
    ? source.revision
    : 0;
  const legacyDisabledSeedIds = new Set();
  if (migrating) {
    for (const id of Array.isArray(source.disabledBuiltinIds) ? source.disabledBuiltinIds : []) {
      if (typeof id !== 'string') continue;
      const mapped = LEGACY_DEFAULT_ID_ALIASES.get(id);
      if (mapped) legacyDisabledSeedIds.add(mapped);
    }
  }
  const pendingTemplates = [];
  const existingIds = new Set();
  for (const candidate of Array.isArray(source.templates) ? source.templates : []) {
    const template = normalizeTemplate(candidate, { source: 'user' });
    if (template === null) continue;
    pendingTemplates.push(template);
    existingIds.add(template.id);
  }
  const seedTemplates = migrating
    ? DEFAULT_TEMPLATES
      .filter((seed) => !existingIds.has(seed.id))
      .map(cloneTemplate)
    : [];
  const seedTitleKeys = new Set(seedTemplates.map((seed) => seed.title.toLowerCase()));
  const templates = [];
  const seenTemplateIds = new Set();
  const seenTitleKeys = new Set();
  for (const pendingTemplate of pendingTemplates) {
    if (templates.length >= MAX_USER_TEMPLATES) break;
    if (seenTemplateIds.has(pendingTemplate.id)) continue;
    let template = pendingTemplate;
    let titleKey = template.title.toLowerCase();
    if (seedTitleKeys.has(titleKey) || (migrating && seenTitleKeys.has(titleKey))) {
      const customTitle = uniqueCustomTitle(template.title, new Set([
        ...seedTitleKeys,
        ...seenTitleKeys,
      ]));
      if (customTitle !== template.title) {
        template = { ...template, title: customTitle };
        titleKey = template.title.toLowerCase();
      }
    }
    if (seedTitleKeys.has(titleKey) || seenTitleKeys.has(titleKey)) continue;
    seenTitleKeys.add(titleKey);
    seenTemplateIds.add(template.id);
    templates.push(template);
  }
  const seededTemplates = [];
  for (const seed of seedTemplates) {
    if (templates.length + seededTemplates.length >= MAX_USER_TEMPLATES) break;
    if (seenTemplateIds.has(seed.id) || seenTitleKeys.has(seed.title.toLowerCase())) continue;
    const enabled = seed.enabled !== false && !legacyDisabledSeedIds.has(seed.id);
    seededTemplates.push({ ...seed, enabled });
    seenTemplateIds.add(seed.id);
    seenTitleKeys.add(seed.title.toLowerCase());
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    revision,
    settings: {
      enabled: source.settings && typeof source.settings === 'object'
        ? source.settings.enabled !== false
        : true,
    },
    templates: [...seededTemplates, ...templates],
  };
}
