/**
 * Browser-side state cache for prompt-autofill.
 * The Host JSON file is authoritative; this store only holds the current
 * snapshot and serializes debounced saves.
 */

import { defaultState, normalizeState } from './state.mjs';
import { normalizeTemplate } from './matcher.mjs';

const PROMPT_AUTOFILL_STATE_ENDPOINT = '/prompt-autofill/state';
const PROMPT_AUTOFILL_SAVE_DELAY = 200;

function promptAutofillDefaultStore() {
  return {
    ready: false,
    loadError: null,
    saveError: null,
    saving: false,
    state: defaultState(),
  };
}

let promptAutofillStore = promptAutofillDefaultStore();
let promptAutofillSavedState = promptAutofillStore.state;
let promptAutofillLoadPromise = null;
let promptAutofillPersistTimer = null;
let promptAutofillPersistInFlight = null;
let promptAutofillDirty = false;
const promptAutofillStoreListeners = new Set();

function emitPromptAutofillStore() {
  for (const listener of promptAutofillStoreListeners) {
    try {
      listener();
    } catch (error) {
      console.error('[prompt-autofill] store listener failed:', error);
    }
  }
}

function setPromptAutofillStore(patch) {
  promptAutofillStore = { ...promptAutofillStore, ...patch };
  emitPromptAutofillStore();
}

export function subscribePromptAutofillStore(listener) {
  promptAutofillStoreListeners.add(listener);
  return () => promptAutofillStoreListeners.delete(listener);
}

export function getPromptAutofillStore() {
  return promptAutofillStore;
}

function normalizePromptAutofillClientState(raw) {
  try {
    return normalizeState(raw);
  } catch (error) {
    return defaultState();
  }
}

async function fetchPromptAutofillState() {
  const response = await fetch(PROMPT_AUTOFILL_STATE_ENDPOINT, {
    credentials: 'same-origin',
    headers: { accept: 'application/json' },
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`state load failed (${response.status})`);
  return normalizePromptAutofillClientState(await response.json());
}

/**
 * Load the local Host state once. On failure the plugin falls back to
 * defaults so the initial template keeps working; the popover reports the
 * failure and offers a retry.
 * @param force - reload even when the store is already ready.
 * @returns the load promise.
 */
export function ensurePromptAutofillLoaded(force = false) {
  if (promptAutofillLoadPromise) return promptAutofillLoadPromise;
  if (!force && promptAutofillStore.ready) return Promise.resolve(promptAutofillStore.state);
  if (force) {
    setPromptAutofillStore({
      ready: false,
      loadError: null,
      saveError: null,
      saving: false,
    });
  }
  const load = (async () => {
    try {
      const state = await fetchPromptAutofillState();
      promptAutofillSavedState = state;
      setPromptAutofillStore({
        ready: true,
        state,
        loadError: null,
        saveError: null,
        saving: false,
      });
    } catch (error) {
      promptAutofillSavedState = defaultState();
      setPromptAutofillStore({
        ready: true,
        state: promptAutofillSavedState,
        loadError: 'load_failed',
        saveError: null,
        saving: false,
      });
    } finally {
      promptAutofillLoadPromise = null;
    }
  })();
  promptAutofillLoadPromise = load;
  return load;
}

function schedulePromptAutofillPersist() {
  if (promptAutofillPersistTimer !== null) clearTimeout(promptAutofillPersistTimer);
  promptAutofillPersistTimer = setTimeout(() => {
    promptAutofillPersistTimer = null;
    void flushPromptAutofillPersist();
  }, PROMPT_AUTOFILL_SAVE_DELAY);
}

function clearPromptAutofillPersistTimer() {
  if (promptAutofillPersistTimer !== null) {
    clearTimeout(promptAutofillPersistTimer);
    promptAutofillPersistTimer = null;
  }
}

function flushPromptAutofillPersist() {
  if (promptAutofillPersistInFlight) return promptAutofillPersistInFlight;
  if (!promptAutofillDirty) return Promise.resolve(true);
  promptAutofillDirty = false;
  const outgoing = promptAutofillStore.state;
  const baseRevision = promptAutofillSavedState.revision;
  setPromptAutofillStore({ saving: true });
  const request = (async () => {
    try {
      const response = await fetch(PROMPT_AUTOFILL_STATE_ENDPOINT, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({ baseRevision, state: outgoing }),
      });
      if (response.status === 409) {
        const payload = await response.json().catch(() => null);
        const current = payload && payload.state
          ? normalizePromptAutofillClientState(payload.state)
          : await fetchPromptAutofillState();
        promptAutofillSavedState = current;
        promptAutofillDirty = false;
        setPromptAutofillStore({
          state: current,
          saveError: 'conflict',
          saving: false,
        });
        return false;
      }
      if (!response.ok) throw new Error(`state save failed (${response.status})`);
      const saved = normalizePromptAutofillClientState(await response.json());
      promptAutofillSavedState = saved;
      if (promptAutofillDirty) {
        // A newer edit was queued while this request was in flight; keep it.
        setPromptAutofillStore({ saving: false });
      } else {
        setPromptAutofillStore({ state: saved, saveError: null, saving: false });
      }
      return true;
    } catch (error) {
      promptAutofillDirty = false;
      setPromptAutofillStore({
        state: promptAutofillSavedState,
        saveError: 'save_failed',
        saving: false,
      });
      return false;
    } finally {
      promptAutofillPersistInFlight = null;
      if (promptAutofillDirty) schedulePromptAutofillPersist();
    }
  })();
  promptAutofillPersistInFlight = request;
  return request;
}

function mutatePromptAutofill(mutator) {
  if (!promptAutofillStore.ready || promptAutofillStore.loadError) return;
  const next = normalizePromptAutofillClientState(mutator(promptAutofillStore.state));
  promptAutofillDirty = true;
  setPromptAutofillStore({ state: next, saveError: null });
  schedulePromptAutofillPersist();
}

export function setPromptAutofillEnabled(enabled) {
  mutatePromptAutofill((state) => ({
    ...state,
    settings: { ...state.settings, enabled: enabled !== false },
  }));
}

export function setPromptAutofillTemplateEnabled(id, enabled) {
  if (!promptAutofillStore.state.templates.some((template) => template.id === id)) return;
  mutatePromptAutofill((state) => ({
    ...state,
    templates: state.templates.map((template) => (
      template.id === id
        ? { ...template, enabled: enabled !== false }
        : template
    )),
  }));
}

/**
 * Remove several templates in one optimistic state update.
 * @param ids - template ids to remove.
 * @returns number of existing templates removed.
 */
export function removePromptAutofillTemplates(ids) {
  if (!promptAutofillStore.ready || promptAutofillStore.loadError) return 0;
  const wanted = new Set(Array.isArray(ids) ? ids : []);
  if (wanted.size === 0) return 0;
  const removed = promptAutofillStore.state.templates.reduce(
    (count, template) => count + (wanted.has(template.id) ? 1 : 0),
    0,
  );
  if (removed === 0) return 0;
  mutatePromptAutofill((state) => ({
    ...state,
    templates: state.templates.filter((template) => !wanted.has(template.id)),
  }));
  return removed;
}

export function removePromptAutofillTemplate(id) {
  return removePromptAutofillTemplates([id]) > 0;
}

/**
 * Add one user template and wait for the Host to accept it. The form can use
 * the result to decide whether its entered content may be discarded.
 * @param raw - user template fields.
 * @returns success with the normalized template, or a stable error code.
 */
export async function addPromptAutofillTemplate(raw) {
  if (!promptAutofillStore.ready || promptAutofillStore.loadError) {
    return { ok: false, error: 'unavailable' };
  }
  if (promptAutofillPersistInFlight) await promptAutofillPersistInFlight;
  if (!promptAutofillStore.ready || promptAutofillStore.loadError) {
    return { ok: false, error: 'unavailable' };
  }
  const normalized = normalizeTemplate(raw, { source: 'user' });
  if (!normalized) return { ok: false, error: 'invalid' };
  const lowerTitle = normalized.title.toLowerCase();
  const titleExists = promptAutofillStore.state.templates.some(
    (template) => template.title.toLowerCase() === lowerTitle,
  );
  if (titleExists) return { ok: false, error: 'duplicate_title' };
  const idExists = promptAutofillStore.state.templates.some(
    (template) => template.id === normalized.id,
  );
  if (idExists) return { ok: false, error: 'duplicate_id' };
  mutatePromptAutofill((state) => ({
    ...state,
    templates: [...state.templates, normalized],
  }));
  clearPromptAutofillPersistTimer();
  const saved = await flushPromptAutofillPersist();
  if (!saved) {
    return { ok: false, error: promptAutofillStore.saveError || 'save_failed' };
  }
  return { ok: true, template: normalized };
}

/**
 * Update one existing user template while preserving its id, category,
 * enabled state, priority, and source.
 * @param id - existing user template id.
 * @param raw - updated title, triggers, and content fields.
 * @returns success with the normalized template, or a stable error code.
 */
export async function updatePromptAutofillTemplate(id, raw) {
  if (!promptAutofillStore.ready || promptAutofillStore.loadError) {
    return { ok: false, error: 'unavailable' };
  }
  if (promptAutofillPersistInFlight) await promptAutofillPersistInFlight;
  if (!promptAutofillStore.ready || promptAutofillStore.loadError) {
    return { ok: false, error: 'unavailable' };
  }
  const existing = promptAutofillStore.state.templates.find((template) => template.id === id);
  if (!existing) return { ok: false, error: 'not_found' };
  const draft = raw && typeof raw === 'object' ? raw : {};
  const normalized = normalizeTemplate({
    id: existing.id,
    title: draft.title,
    category: existing.category,
    triggers: draft.triggers,
    content: draft.content,
    enabled: existing.enabled,
    priority: existing.priority,
  }, { source: 'user' });
  if (!normalized) return { ok: false, error: 'invalid' };
  const lowerTitle = normalized.title.toLowerCase();
  const titleExists = promptAutofillStore.state.templates.some(
    (template) => template.id !== id && template.title.toLowerCase() === lowerTitle,
  );
  if (titleExists) return { ok: false, error: 'duplicate_title' };
  mutatePromptAutofill((state) => ({
    ...state,
    templates: state.templates.map((template) => (
      template.id === id ? normalized : template
    )),
  }));
  clearPromptAutofillPersistTimer();
  const saved = await flushPromptAutofillPersist();
  if (!saved) {
    return { ok: false, error: promptAutofillStore.saveError || 'save_failed' };
  }
  return { ok: true, template: normalized };
}

/**
 * Stop pending client writes when the plugin unloads.
 */
export function stopPromptAutofillSync() {
  clearPromptAutofillPersistTimer();
  if (promptAutofillDirty) void flushPromptAutofillPersist();
}
