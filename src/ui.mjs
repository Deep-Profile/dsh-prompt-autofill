/**
 * Prompt autofill client UI.
 *
 * This file is concatenated after templates, matcher, state, client-store,
 * ui-copy, and styles by scripts/build.mjs, inside the browser module
 * factory where React is already available.
 */

import { collectActiveTemplates, countInputPlaceholders, matchTemplates, renderTemplate } from './matcher.mjs';
import { UI_ZH, UI_EN, PROMPT_AUTOFILL_NS } from './ui-copy.mjs';
import { UI_CSS } from './styles.mjs';
import { addPromptAutofillTemplate, ensurePromptAutofillLoaded, getPromptAutofillStore, removePromptAutofillTemplate, removePromptAutofillTemplates, subscribePromptAutofillStore, setPromptAutofillEnabled, setPromptAutofillTemplateEnabled, stopPromptAutofillSync, updatePromptAutofillTemplate } from './client-store.mjs';
import { comparableComposerText } from './editor-text.mjs';

const h = React.createElement;
const { useState, useEffect, useRef, useMemo } = React;

function promptAutofillFallbackFormat(dictionary, key, params) {
  let template = Object.prototype.hasOwnProperty.call(dictionary, key)
    ? dictionary[key]
    : key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name) => (
    name in params ? String(params[name]) : match
  ));
}

let promptAutofillTranslate = (key, params) => (
  promptAutofillFallbackFormat(UI_ZH, key, params)
);
const promptAutofillLocaleListeners = new Set();

function usePromptAutofillTranslation() {
  const [, setRevision] = useState(0);
  useEffect(() => {
    const listener = () => setRevision((value) => value + 1);
    promptAutofillLocaleListeners.add(listener);
    return () => promptAutofillLocaleListeners.delete(listener);
  }, []);
  return promptAutofillTranslate;
}

function usePromptAutofillStore() {
  const [snapshot, setSnapshot] = useState(() => getPromptAutofillStore());
  useEffect(() => {
    const update = () => setSnapshot(getPromptAutofillStore());
    update();
    return subscribePromptAutofillStore(update);
  }, []);
  return snapshot;
}

const selectPromptAutofillDraft = (state) => state.draft;
const selectPromptAutofillDraftRev = (state) => state.draftRev;
const selectPromptAutofillPhase = (state) => state.phase;
const selectPromptAutofillHasReferences = (state) => state.occurrences.length > 0;

function promptAutofillEditorOf(node) {
  if (!node || typeof node.closest !== 'function') return null;
  const editor = node.closest('[contenteditable]');
  if (!editor || editor.getAttribute('contenteditable') === 'false') return null;
  return editor;
}

function promptAutofillEditorMatches(editor, draft) {
  if (!editor) return false;
  return comparableComposerText(editor.textContent)
    === comparableComposerText(draft);
}

function promptAutofillEditorHasQuote(editor) {
  return Boolean(
    editor
    && typeof editor.querySelector === 'function'
    && editor.querySelector('[data-composer-quote]'),
  );
}

function promptAutofillHostMenuOpen() {
  const active = document.activeElement;
  if (document.querySelector(
    '[role="listbox"], [aria-haspopup="listbox"][aria-expanded="true"]',
  )) {
    return true;
  }
  if (!active) return false;
  if (typeof active.getAttribute === 'function' && active.getAttribute('aria-activedescendant')) {
    return true;
  }
  return Boolean(active.closest && active.closest('[aria-activedescendant]'));
}

function promptAutofillFocusEditor(editor) {
  try {
    if (editor && editor.isConnected && document.activeElement !== editor) {
      editor.focus();
    }
  } catch (error) {
    /* focus restoration is best effort */
  }
}

function promptAutofillReturnFocus(composer, fallback) {
  window.setTimeout(() => {
    try {
      if (composer && composer.isConnected) {
        composer.focus();
        return;
      }
      if (fallback && fallback.isConnected) fallback.focus();
    } catch (error) {
      /* focus restoration is best effort */
    }
  }, 0);
}

function parsePromptAutofillTriggers(value) {
  const parts = String(value || '')
    .split(/[\n,，、;；]+/u)
    .map((part) => part.trim())
    .filter(Boolean);
  const triggers = [];
  const seen = new Set();
  for (const part of parts) {
    const key = part.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    triggers.push(part);
  }
  return triggers;
}

function createPromptAutofillTemplateId() {
  return `user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function PromptAutofillStyle() {
  return h('style', null, UI_CSS);
}

function PromptAutofillCloseIcon() {
  return h(
    'svg',
    {
      width: 14,
      height: 14,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.8,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      'aria-hidden': 'true',
    },
    h('path', { d: 'M6 6l12 12M18 6 6 18' }),
  );
}

function PromptAutofillCandidates(props) {
  const t = usePromptAutofillTranslation();
  const store = usePromptAutofillStore();
  const sessionId = props.sessionId;
  const draft = props.useInput(selectPromptAutofillDraft);
  const draftRev = props.useInput(selectPromptAutofillDraftRev);
  const phase = props.useInput(selectPromptAutofillPhase);
  const hasReferences = props.useInput(selectPromptAutofillHasReferences);
  const actions = props.inputActions;

  const [matches, setMatches] = useState(null);
  const [suppressed, setSuppressed] = useState(false);
  const [success, setSuccess] = useState(null);
  const [engaged, setEngaged] = useState(false);
  const [composing, setComposing] = useState(false);
  const [hostMenuOpen, setHostMenuOpen] = useState(false);
  const barRef = useRef(null);
  const composerRef = useRef(null);
  const inputRef = useRef(null);
  const successRef = useRef(null);
  const previousSessionRef = useRef(sessionId);
  const composingRef = useRef(false);
  const hostMenuRef = useRef(false);
  const focusTimerRef = useRef(null);

  inputRef.current = { draft, draftRev, phase, hasReferences };
  successRef.current = success;

  const activeTemplates = useMemo(
    () => collectActiveTemplates(store.state.templates),
    [store.state.templates],
  );
  const activeTemplateIds = useMemo(
    () => new Set(activeTemplates.map((template) => template.id)),
    [activeTemplates],
  );
  const freshMatches = useMemo(() => {
    if (
      !matches
      || matches.sessionId !== sessionId
      || matches.draft !== draft
      || matches.draftRev !== draftRev
    ) {
      return [];
    }
    return matches.items.filter((entry) => activeTemplateIds.has(entry.template.id));
  }, [matches, sessionId, draft, draftRev, activeTemplateIds]);
  const baseEligible = engaged
    && !success
    && store.ready
    && store.state.settings.enabled
    && !suppressed
    && !composing
    && Boolean(draft.trim())
    && phase === 'plain'
    && !hasReferences;

  useEffect(() => {
    void ensurePromptAutofillLoaded();
  }, []);

  useEffect(() => {
    if (previousSessionRef.current === sessionId) return;
    previousSessionRef.current = sessionId;
    setMatches(null);
    setSuppressed(false);
    setSuccess(null);
  }, [sessionId]);

  useEffect(() => {
    const locateEngaged = () => {
      if (composingRef.current) {
        setEngaged(false);
        return;
      }
      const active = document.activeElement;
      if (!active) {
        setEngaged(false);
        return;
      }
      if (barRef.current && barRef.current.contains(active)) {
        setEngaged(true);
        return;
      }
      const editor = promptAutofillEditorOf(active);
      if (
        editor
        && !promptAutofillEditorHasQuote(editor)
        && promptAutofillEditorMatches(editor, inputRef.current.draft)
      ) {
        composerRef.current = editor;
        setEngaged(true);
      } else {
        setEngaged(false);
      }
    };
    const onFocusIn = () => {
      if (composingRef.current) return;
      locateEngaged();
    };
    const onFocusOut = () => {
      if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current);
      focusTimerRef.current = window.setTimeout(() => {
        focusTimerRef.current = null;
        locateEngaged();
      }, 0);
    };
    const onCompositionStart = (event) => {
      if (!promptAutofillEditorOf(event.target)) return;
      composingRef.current = true;
      setComposing(true);
      setEngaged(false);
    };
    const onCompositionEnd = (event) => {
      if (!promptAutofillEditorOf(event.target)) return;
      composingRef.current = false;
      setComposing(false);
      if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current);
      focusTimerRef.current = window.setTimeout(() => {
        focusTimerRef.current = null;
        locateEngaged();
      }, 0);
    };
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    document.addEventListener('compositionstart', onCompositionStart, true);
    document.addEventListener('compositionend', onCompositionEnd, true);
    locateEngaged();
    return () => {
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('focusout', onFocusOut, true);
      document.removeEventListener('compositionstart', onCompositionStart, true);
      document.removeEventListener('compositionend', onCompositionEnd, true);
      if (focusTimerRef.current !== null) {
        window.clearTimeout(focusTimerRef.current);
        focusTimerRef.current = null;
      }
    };
  }, [sessionId]);

  useEffect(() => {
    if (!baseEligible) {
      if (hostMenuRef.current) {
        hostMenuRef.current = false;
        setHostMenuOpen(false);
      }
      return undefined;
    }
    if (typeof MutationObserver !== 'function') return undefined;
    let frame = 0;
    let disposed = false;
    const check = () => {
      frame = 0;
      if (disposed) return;
      const open = promptAutofillHostMenuOpen();
      if (open === hostMenuRef.current) return;
      hostMenuRef.current = open;
      setHostMenuOpen(open);
    };
    const schedule = () => {
      if (disposed || frame !== 0) return;
      frame = window.requestAnimationFrame(check);
    };
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        'role',
        'aria-activedescendant',
        'aria-expanded',
        'aria-haspopup',
        'aria-hidden',
        'hidden',
        'class',
        'style',
      ],
    });
    const onFocusChange = () => schedule();
    document.addEventListener('focusin', onFocusChange, true);
    document.addEventListener('focusout', onFocusChange, true);
    check();
    return () => {
      disposed = true;
      if (frame !== 0) window.cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('focusin', onFocusChange, true);
      document.removeEventListener('focusout', onFocusChange, true);
    };
  }, [baseEligible]);

  useEffect(() => {
    if (!baseEligible || hostMenuOpen) {
      setMatches(null);
      return undefined;
    }
    const timer = window.setTimeout(() => {
      try {
        if (composingRef.current) return;
        if (promptAutofillHostMenuOpen()) {
          if (!hostMenuRef.current) {
            hostMenuRef.current = true;
            setHostMenuOpen(true);
          }
          return;
        }
        const editor = promptAutofillEditorOf(document.activeElement);
        if (
          !editor
          || promptAutofillEditorHasQuote(editor)
          || !promptAutofillEditorMatches(editor, draft)
        ) {
          setMatches(null);
          return;
        }
        const items = matchTemplates(draft, activeTemplates);
        if (!items.length) {
          setMatches(null);
          return;
        }
        setMatches({ draft, draftRev, sessionId, items });
      } catch (error) {
        setMatches(null);
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [
    draft,
    draftRev,
    baseEligible,
    hostMenuOpen,
    activeTemplates,
    sessionId,
  ]);

  useEffect(() => {
    const current = successRef.current;
    if (current && draft !== current.after) setSuccess(null);
  }, [draft]);

  useEffect(() => {
    if (!draft.trim()) {
      setSuppressed(false);
      setMatches(null);
      setSuccess(null);
    }
  }, [draft]);

  useEffect(() => {
    if (phase !== 'plain' && successRef.current) setSuccess(null);
  }, [phase]);

  useEffect(() => {
    if (!success) return undefined;
    const timer = window.setTimeout(() => setSuccess(null), 10000);
    return () => window.clearTimeout(timer);
  }, [success]);

  const keepComposerFocus = (event) => {
    event.preventDefault();
  };

  const restoreComposerFocus = (editor) => {
    promptAutofillFocusEditor(editor);
    window.setTimeout(() => promptAutofillFocusEditor(editor), 0);
  };

  const editorForAction = () => {
    const active = document.activeElement;
    if (barRef.current && active && barRef.current.contains(active)) {
      return composerRef.current;
    }
    const editor = promptAutofillEditorOf(active);
    if (editor) {
      composerRef.current = editor;
      return editor;
    }
    return composerRef.current;
  };

  const handleFill = (templateId) => {
    const current = inputRef.current;
    if (
      !current
      || current.phase !== 'plain'
      || current.hasReferences
      || hostMenuOpen
    ) {
      return;
    }
    if (
      !matches
      || matches.sessionId !== sessionId
      || matches.draft !== current.draft
      || matches.draftRev !== current.draftRev
    ) {
      setMatches(null);
      return;
    }
    const template = activeTemplates.find((candidate) => candidate.id === templateId);
    if (!template) {
      setMatches(null);
      return;
    }
    const editor = editorForAction();
    if (
      !editor
      || !editor.isConnected
      || editor.hasAttribute('data-composer-composing')
      || promptAutofillEditorHasQuote(editor)
      || !promptAutofillEditorMatches(editor, current.draft)
    ) {
      setMatches(null);
      return;
    }
    if (promptAutofillHostMenuOpen()) {
      if (!hostMenuRef.current) {
        hostMenuRef.current = true;
        setHostMenuOpen(true);
      }
      setMatches(null);
      return;
    }
    const rendered = renderTemplate(template.content, current.draft);
    if (!rendered) return;
    try {
      actions.setDraft(rendered);
    } catch (error) {
      return;
    }
    composerRef.current = editor;
    setMatches(null);
    setSuppressed(true);
    setSuccess({
      templateId: template.id,
      title: template.title,
      before: current.draft,
      after: rendered,
      sessionId,
    });
    restoreComposerFocus(editor);
  };

  const handleUndo = () => {
    const current = inputRef.current;
    if (
      !success
      || !current
      || current.phase !== 'plain'
      || current.hasReferences
      || current.draft !== success.after
    ) {
      return;
    }
    const editor = editorForAction();
    if (promptAutofillEditorHasQuote(editor)) return;
    try {
      actions.setDraft(success.before);
    } catch (error) {
      return;
    }
    setSuccess(null);
    restoreComposerFocus(editor);
  };

  const handleIgnore = () => {
    const editor = editorForAction();
    setMatches(null);
    setSuppressed(true);
    restoreComposerFocus(editor);
  };

  const showSuccess = Boolean(success) && phase === 'plain';
  const showCandidates = baseEligible
    && !hostMenuOpen
    && freshMatches.length > 0;
  const liveMessage = showSuccess
    ? t('candidate.filled', { title: success.title })
    : (showCandidates
      ? t('candidate.count', { count: freshMatches.length })
      : '');
  const liveRegion = h(
    'span',
    {
      className: 'dsh-pa-sr',
      role: 'status',
      'aria-live': 'polite',
      'aria-atomic': 'true',
    },
    liveMessage,
  );
  if (showSuccess) {
    return h(
      React.Fragment,
      null,
      h(PromptAutofillStyle),
      liveRegion,
      h(
        'div',
        { className: 'dsh-pa-dock' },
        h(
          'div',
          { ref: barRef, className: 'dsh-pa-surface dsh-pa-status' },
          h(
            'span',
            { className: 'dsh-pa-mark', 'aria-hidden': 'true' },
            t('brand.mark'),
          ),
          h(
            'span',
            { className: 'dsh-pa-status-label' },
            t('candidate.filled', { title: success.title }),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-pa-btn dsh-pa-btn-success',
              onMouseDown: keepComposerFocus,
              onClick: handleUndo,
              'aria-label': t('candidate.undoAria'),
            },
            t('candidate.undo'),
          ),
        ),
      ),
    );
  }

  if (!showCandidates) {
    return h(React.Fragment, null, h(PromptAutofillStyle), liveRegion);
  }

  return h(
    React.Fragment,
    null,
    h(PromptAutofillStyle),
    liveRegion,
    h(
      'div',
      { className: 'dsh-pa-dock' },
      h(
        'div',
        {
          ref: barRef,
          className: 'dsh-pa-surface',
          role: 'region',
          'aria-label': t('candidate.region'),
        },
        h(
          'div',
          { className: 'dsh-pa-head' },
          h(
            'span',
            { className: 'dsh-pa-mark', 'aria-hidden': 'true' },
            t('brand.mark'),
          ),
          h(
            'span',
            { className: 'dsh-pa-head-label' },
            t('candidate.count', { count: freshMatches.length }),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dsh-pa-btn dsh-pa-btn-quiet',
              onMouseDown: keepComposerFocus,
              onClick: handleIgnore,
              'aria-label': t('candidate.ignoreAria'),
            },
            t('candidate.ignore'),
          ),
        ),
        h(
          'div',
          { className: 'dsh-pa-list' },
          freshMatches.map((entry) => {
            const title = entry.template.title;
            return h(
              'button',
              {
                key: entry.template.id,
                type: 'button',
                className: 'dsh-pa-row dsh-pa-candidate',
                onMouseDown: keepComposerFocus,
                onClick: () => handleFill(entry.template.id),
                'aria-label': t('candidate.fillAria', { title }),
              },
              h(
                'span',
                { className: 'dsh-pa-row-text' },
                h('span', { className: 'dsh-pa-row-title' }, title),
              ),
              h(
                'span',
                {
                  className: 'dsh-pa-candidate-action',
                  'aria-hidden': 'true',
                },
                t('candidate.fill'),
              ),
            );
          }),
        ),
      ),
    ),
  );
}

function PromptAutofillSettingsButton(props) {
  const t = usePromptAutofillTranslation();
  const store = usePromptAutofillStore();
  const Portal = props.useDocumentPortal();
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const buttonRef = useRef(null);
  const popoverRef = useRef(null);
  const focusedForOpenRef = useRef(false);
  const lastComposerRef = useRef(null);
  const templateDialogRef = useRef(null);
  const formTitleRef = useRef(null);
  const addTemplateButtonRef = useRef(null);
  const editTemplateButtonsRef = useRef(new Map());
  const focusAddButtonRef = useRef(false);
  const focusEditTemplateIdRef = useRef(null);
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState(null);
  const [formTitle, setFormTitle] = useState('');
  const [formTriggers, setFormTriggers] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formError, setFormError] = useState(null);
  const [formSaving, setFormSaving] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [selectedTemplateIds, setSelectedTemplateIds] = useState([]);
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);
  const bulkDeleteButtonRef = useRef(null);
  const templates = store.state.templates;

  useEffect(() => {
    void ensurePromptAutofillLoaded();
  }, []);

  useEffect(() => {
    const rememberComposer = (event) => {
      const editor = promptAutofillEditorOf(event.target);
      if (editor) lastComposerRef.current = editor;
    };
    document.addEventListener('focusin', rememberComposer, true);
    rememberComposer({ target: document.activeElement });
    return () => document.removeEventListener('focusin', rememberComposer, true);
  }, []);

  useEffect(() => {
    if (open) return undefined;
    setDeleteConfirmId(null);
    setSelectedTemplateIds([]);
    setBulkDeleteConfirm(false);
    return undefined;
  }, [open]);

  useEffect(() => {
    setSelectedTemplateIds((current) => {
      if (current.length === 0) return current;
      const validIds = new Set(templates.map((template) => template.id));
      const next = current.filter((id) => validIds.has(id));
      return next.length === current.length ? current : next;
    });
  }, [templates]);

  useEffect(() => {
    setBulkDeleteConfirm(false);
  }, [selectedTemplateIds, templates]);

  useEffect(() => {
    const dialog = templateDialogRef.current;
    if (!dialog || !templateDialogOpen) return;
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    const input = formTitleRef.current;
    if (!input) return;
    try {
      input.focus();
    } catch (error) {
      /* focus is best effort */
    }
  }, [templateDialogOpen]);

  useEffect(() => {
    if (templateDialogOpen) return;
    setFormSaving(false);
    setFormError(null);
    setFormTitle('');
    setFormTriggers('');
    setFormContent('');
    setEditingTemplateId(null);
  }, [templateDialogOpen]);

  useEffect(() => {
    if (!open) return undefined;
    const updatePosition = () => {
      const button = buttonRef.current;
      if (!button) return;
      const rect = button.getBoundingClientRect();
      const margin = 8;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;
      if (
        rect.bottom < 0
        || rect.top > viewportHeight
        || rect.right < 0
        || rect.left > viewportWidth
      ) {
        setOpen(false);
        return;
      }
      const width = Math.min(440, Math.max(0, viewportWidth - margin * 2));
      const left = Math.max(margin, Math.min(rect.right - width, viewportWidth - margin - width));
      const spaceAbove = rect.top - margin;
      const spaceBelow = viewportHeight - rect.bottom - margin;
      const placeAbove = spaceAbove >= spaceBelow;
      const maxHeight = Math.min(
        560,
        viewportHeight * 0.82,
        Math.max(140, placeAbove ? spaceAbove : spaceBelow),
      );
      if (placeAbove) {
        setPosition({
          left,
          width,
          maxHeight,
          bottom: viewportHeight - rect.top + margin,
        });
      } else {
        setPosition({
          left,
          width,
          maxHeight,
          top: rect.bottom + margin,
        });
      }
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    const onScroll = (event) => {
      if (
        popoverRef.current
        && event.target
        && typeof event.target === 'object'
        && typeof popoverRef.current.contains === 'function'
        && popoverRef.current.contains(event.target)
      ) {
        return;
      }
      updatePosition();
    };
    document.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      document.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      focusedForOpenRef.current = false;
      return;
    }
    if (!position || focusedForOpenRef.current) return;
    focusedForOpenRef.current = true;
    if (focusEditTemplateIdRef.current) {
      const editId = focusEditTemplateIdRef.current;
      focusEditTemplateIdRef.current = null;
      const editButton = editTemplateButtonsRef.current.get(editId);
      if (editButton) {
        try {
          editButton.focus();
          return;
        } catch (error) {
          /* fall through to the panel */
        }
      }
    }
    if (focusAddButtonRef.current) {
      focusAddButtonRef.current = false;
      const addButton = addTemplateButtonRef.current;
      if (addButton) {
        try {
          addButton.focus();
          return;
        } catch (error) {
          /* fall through to the panel */
        }
      }
    }
    const popover = popoverRef.current;
    if (!popover) return;
    try {
      popover.focus({ preventScroll: true });
    } catch (error) {
      popover.focus();
    }
  }, [open, position]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      const target = event.target;
      if (!target || typeof target !== 'object' || typeof target.closest !== 'function') return;
      if (popoverRef.current && popoverRef.current.contains(target)) return;
      if (buttonRef.current && buttonRef.current.contains(target)) return;
      setOpen(false);
    };
    const onFocusIn = (event) => {
      const target = event.target;
      if (!target || typeof target.closest !== 'function') return;
      if (popoverRef.current && popoverRef.current.contains(target)) return;
      if (buttonRef.current && buttonRef.current.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      promptAutofillReturnFocus(lastComposerRef.current, buttonRef.current);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const clearTemplateForm = () => {
    setFormError(null);
    setFormTitle('');
    setFormTriggers('');
    setFormContent('');
  };

  const focusPopover = () => {
    const popover = popoverRef.current;
    if (!popover) return;
    try {
      popover.focus({ preventScroll: true });
    } catch (error) {
      popover.focus();
    }
  };

  const openAddTemplateDialog = () => {
    setDeleteConfirmId(null);
    setEditingTemplateId(null);
    focusAddButtonRef.current = false;
    focusEditTemplateIdRef.current = null;
    clearTemplateForm();
    setOpen(false);
    setTemplateDialogOpen(true);
  };

  const openEditTemplateDialog = (template) => {
    setDeleteConfirmId(null);
    setEditingTemplateId(template.id);
    focusAddButtonRef.current = false;
    focusEditTemplateIdRef.current = null;
    setFormError(null);
    setFormTitle(template.title);
    setFormTriggers(template.triggers.join('、'));
    setFormContent(template.content);
    setOpen(false);
    setTemplateDialogOpen(true);
  };

  const closeTemplateDialog = () => {
    if (formSaving) return;
    if (editingTemplateId) focusEditTemplateIdRef.current = editingTemplateId;
    else focusAddButtonRef.current = true;
    setTemplateDialogOpen(false);
    setOpen(true);
    setPosition(null);
  };

  const handleSaveTemplate = async (event) => {
    event.preventDefault();
    if (formSaving) return;
    const title = formTitle.trim();
    const parsedTriggers = parsePromptAutofillTriggers(formTriggers);
    const triggers = parsedTriggers.length > 0 ? parsedTriggers : [title];
    const content = formContent.replace(/\r\n/g, '\n').trim();
    if (!title || title.length > 24) {
      setFormError('settings.formErrorTitle');
      return;
    }
    if (
      triggers.length > 8
      || triggers.some((trigger) => trigger.length < 2 || trigger.length > 20)
    ) {
      setFormError('settings.formErrorTriggers');
      return;
    }
    if (!content) {
      setFormError('settings.formErrorContent');
      return;
    }
    if (countInputPlaceholders(content) > 1) {
      setFormError('settings.formErrorPlaceholder');
      return;
    }
    const editingId = editingTemplateId;
    setFormError(null);
    setFormSaving(true);
    let result;
    try {
      result = editingId
        ? await updatePromptAutofillTemplate(editingId, { title, triggers, content })
        : await addPromptAutofillTemplate({
            id: createPromptAutofillTemplateId(),
            title,
            category: t('settings.customCategory'),
            triggers,
            content,
            enabled: true,
            priority: 0,
          });
    } catch (error) {
      result = { ok: false, error: 'save_failed' };
    }
    setFormSaving(false);
    if (result && result.ok) {
      setTemplateDialogOpen(false);
      if (editingId) focusEditTemplateIdRef.current = editingId;
      else focusAddButtonRef.current = true;
      setOpen(true);
      setPosition(null);
      clearTemplateForm();
      setDeleteConfirmId(null);
      return;
    }
    if (result && result.error === 'duplicate_title') {
      setFormError('settings.formErrorDuplicate');
    } else if (result && result.error === 'not_found') {
      setFormError('settings.formErrorNotFound');
    } else if (result && result.error === 'conflict') {
      setFormError('settings.formErrorConflict');
    } else if (result && result.error === 'unavailable') {
      setFormError('settings.formErrorUnavailable');
    } else {
      setFormError('settings.formErrorSave');
    }
    window.setTimeout(() => {
      const input = formTitleRef.current;
      if (!input) return;
      try {
        input.focus();
      } catch (error) {
        /* focus is best effort */
      }
    }, 0);
  };

  const selectedTemplateIdSet = new Set(selectedTemplateIds);
  const selectedTemplateCount = templates.reduce(
    (count, template) => count + (selectedTemplateIdSet.has(template.id) ? 1 : 0),
    0,
  );
  const allTemplatesSelected = templates.length > 0
    && selectedTemplateCount === templates.length;

  const handleDeleteTemplate = (templateId) => {
    setBulkDeleteConfirm(false);
    if (deleteConfirmId === templateId) {
      focusPopover();
      removePromptAutofillTemplate(templateId);
      setDeleteConfirmId(null);
      return;
    }
    setDeleteConfirmId(templateId);
  };

  const handleSelectTemplate = (templateId, selected) => {
    setDeleteConfirmId(null);
    setSelectedTemplateIds((current) => {
      if (selected) {
        if (current.includes(templateId)) return current;
        return [...current, templateId];
      }
      if (!current.includes(templateId)) return current;
      return current.filter((id) => id !== templateId);
    });
  };

  const handleToggleAllTemplates = () => {
    if (templates.length === 0) return;
    setDeleteConfirmId(null);
    setSelectedTemplateIds(allTemplatesSelected
      ? []
      : templates.map((template) => template.id));
  };

  const handleBulkDelete = () => {
    setDeleteConfirmId(null);
    if (selectedTemplateCount === 0) {
      setSelectedTemplateIds([]);
      setBulkDeleteConfirm(false);
      return;
    }
    if (!bulkDeleteConfirm) {
      setBulkDeleteConfirm(true);
      return;
    }
    const ids = templates
      .filter((template) => selectedTemplateIdSet.has(template.id))
      .map((template) => template.id);
    focusPopover();
    removePromptAutofillTemplates(ids);
    setSelectedTemplateIds([]);
    setBulkDeleteConfirm(false);
  };

  const handleCancelBulkDelete = () => {
    setBulkDeleteConfirm(false);
    window.setTimeout(() => {
      const button = bulkDeleteButtonRef.current;
      if (!button) return;
      try {
        button.focus();
      } catch (error) {
        /* focus is best effort */
      }
    }, 0);
  };

  const controlsDisabled = !store.ready || Boolean(store.loadError);
  const popoverStyle = position ? { ...position } : null;
  const templateDialogTitle = editingTemplateId
    ? t('settings.editTemplate')
    : t('settings.addTemplate');
  const templateDialogIntro = editingTemplateId
    ? t('settings.editTemplateIntro')
    : t('settings.addTemplateIntro');

  let body = null;
  if (!store.ready) {
    body = h('p', { className: 'dsh-pa-note', role: 'status' }, t('settings.loading'));
  } else if (store.loadError) {
    body = h(
      React.Fragment,
      null,
      h(
        'p',
        { className: 'dsh-pa-note dsh-pa-note-error', role: 'alert' },
        t('settings.loadFailed'),
      ),
      h(
        'div',
        { className: 'dsh-pa-retry-row' },
        h(
          'button',
          {
            type: 'button',
            className: 'dsh-pa-btn',
            onClick: () => {
              void ensurePromptAutofillLoaded(true);
            },
          },
          t('settings.retry'),
        ),
      ),
    );
  } else {
    body = h(
      React.Fragment,
      null,
      h(
        'label',
        { className: 'dsh-pa-check' },
        h('input', {
          type: 'checkbox',
          checked: store.state.settings.enabled,
          disabled: formSaving,
          onChange: (event) => setPromptAutofillEnabled(event.target.checked),
        }),
        h(
          'span',
          { className: 'dsh-pa-check-text' },
          h('span', { className: 'dsh-pa-check-title' }, t('settings.enable')),
          h('span', { className: 'dsh-pa-check-sub' }, t('settings.enableHint')),
        ),
      ),
      h(
        'div',
        { className: 'dsh-pa-section' },
        h('div', { className: 'dsh-pa-section-title' }, t('settings.customTitle')),
        h('p', { className: 'dsh-pa-note' }, t('settings.customHint')),
        h(
          'div',
          { className: 'dsh-pa-action-row' },
          h(
            'button',
            {
              ref: addTemplateButtonRef,
              type: 'button',
              className: 'dsh-pa-btn dsh-pa-btn-primary',
              disabled: controlsDisabled,
              onClick: openAddTemplateDialog,
            },
            t('settings.addTemplate'),
          ),
        ),
        templates.length > 0
          ? h(
              'div',
              {
                className: 'dsh-pa-bulk-row',
                role: 'group',
                'aria-label': t('settings.bulkActions'),
              },
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-pa-btn dsh-pa-btn-quiet',
                  disabled: controlsDisabled || formSaving,
                  onClick: handleToggleAllTemplates,
                },
                allTemplatesSelected
                  ? t('settings.deselectAll')
                  : t('settings.selectAll'),
              ),
              h(
                'span',
                {
                  className: 'dsh-pa-bulk-count',
                  'aria-live': 'polite',
                },
                t('settings.selectedCount', { count: selectedTemplateCount }),
              ),
              h(
                'button',
                {
                  ref: bulkDeleteButtonRef,
                  type: 'button',
                  className: 'dsh-pa-btn dsh-pa-btn-danger',
                  disabled: controlsDisabled || formSaving || selectedTemplateCount === 0,
                  onClick: handleBulkDelete,
                },
                bulkDeleteConfirm
                  ? t('settings.confirmDeleteSelected', { count: selectedTemplateCount })
                  : t('settings.deleteSelected'),
              ),
              bulkDeleteConfirm && selectedTemplateCount > 0
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'dsh-pa-btn dsh-pa-btn-quiet',
                      disabled: controlsDisabled || formSaving,
                      onClick: handleCancelBulkDelete,
                    },
                    t('settings.bulkCancel'),
                  )
                : null,
            )
          : null,
        templates.length === 0
          ? h('p', { className: 'dsh-pa-note' }, t('settings.noCustomTemplates'))
          : null,
        templates.map((template) => h(
          'div',
          { key: template.id, className: 'dsh-pa-template-row' },
          h(
            'label',
            {
              className: 'dsh-pa-pick',
              title: t('settings.selectTemplateAria', { title: template.title }),
            },
            h('input', {
              type: 'checkbox',
              checked: selectedTemplateIdSet.has(template.id),
              disabled: controlsDisabled || formSaving,
              'aria-label': t('settings.selectTemplateAria', { title: template.title }),
              onChange: (event) => {
                handleSelectTemplate(template.id, event.target.checked);
              },
            }),
          ),
          h(
            'label',
            { className: 'dsh-pa-check' },
            h('input', {
              type: 'checkbox',
              checked: template.enabled !== false,
              disabled: controlsDisabled || formSaving,
              'aria-label': t('settings.enableTemplateAria', { title: template.title }),
              onChange: (event) => {
                setPromptAutofillTemplateEnabled(template.id, event.target.checked);
              },
            }),
            h(
              'span',
              { className: 'dsh-pa-check-text' },
              h('span', { className: 'dsh-pa-check-title' }, template.title),
              h(
                'span',
                { className: 'dsh-pa-check-sub' },
                t('settings.triggers', { triggers: template.triggers.join(' / ') }),
              ),
            ),
          ),
          h(
            'div',
            { className: 'dsh-pa-template-actions' },
            h(
              'button',
              {
                ref: (node) => {
                  if (node) editTemplateButtonsRef.current.set(template.id, node);
                  else editTemplateButtonsRef.current.delete(template.id);
                },
                type: 'button',
                className: 'dsh-pa-btn dsh-pa-btn-quiet',
                disabled: controlsDisabled || formSaving,
                'aria-label': t('settings.editAria', { title: template.title }),
                onClick: () => openEditTemplateDialog(template),
              },
              t('settings.edit'),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'dsh-pa-btn dsh-pa-btn-quiet dsh-pa-btn-danger',
                disabled: controlsDisabled || formSaving,
                'aria-label': deleteConfirmId === template.id
                  ? t('settings.confirmDeleteAria', { title: template.title })
                  : t('settings.deleteAria', { title: template.title }),
                onClick: () => handleDeleteTemplate(template.id),
              },
              deleteConfirmId === template.id
                ? t('settings.confirmDelete')
                : t('settings.delete'),
            ),
          ),
        )),
      ),
    );
  }

  const saveErrorNote = store.ready && !store.loadError && store.saveError
    ? h(
        'p',
        { className: 'dsh-pa-note dsh-pa-note-error', role: 'alert' },
        store.saveError === 'conflict'
          ? t('settings.conflict')
          : t('settings.saveFailed'),
      )
    : null;

  return h(
    React.Fragment,
    null,
    h(PromptAutofillStyle),
    h(
      'button',
      {
        ref: buttonRef,
        type: 'button',
        className: 'dsh-pa-toggle',
        title: t('toolbar.label'),
        'aria-label': t('toolbar.openAria'),
        'aria-haspopup': 'dialog',
        'aria-expanded': open,
        onClick: () => {
          setOpen((current) => !current);
          setPosition(null);
        },
      },
      t('brand.mark'),
    ),
    open && Portal && popoverStyle
      ? h(
          Portal,
          null,
          h(
            'div',
            {
              ref: popoverRef,
              className: 'dsh-pa-popover',
              role: 'dialog',
              tabIndex: -1,
              'aria-label': t('settings.title'),
              style: popoverStyle,
            },
            h(
              'div',
              { className: 'dsh-pa-pop-head' },
              h('span', { className: 'dsh-pa-pop-title' }, t('settings.title')),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-pa-btn dsh-pa-btn-quiet',
                  'aria-label': t('settings.closeAria'),
                  onClick: () => {
                    setOpen(false);
                    promptAutofillReturnFocus(
                      lastComposerRef.current,
                      buttonRef.current,
                    );
                  },
                },
                t('settings.close'),
              ),
            ),
            h(
              'div',
              { className: 'dsh-pa-pop-body' },
              body,
              saveErrorNote,
              store.ready && !store.loadError
                ? h('p', { className: 'dsh-pa-note' }, t('settings.storageNote'))
                : null,
            ),
          ),
        )
      : null,
    templateDialogOpen
      ? h(
          'dialog',
          {
            ref: templateDialogRef,
            className: 'dsh-pa-dialog',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': templateDialogTitle,
            onCancel: (event) => {
              if (formSaving) event.preventDefault();
            },
            onClose: () => {
              closeTemplateDialog();
            },
            onClick: (event) => {
              if (event.target !== event.currentTarget) return;
              const rect = event.currentTarget.getBoundingClientRect();
              if (
                event.clientX < rect.left
                || event.clientX > rect.right
                || event.clientY < rect.top
                || event.clientY > rect.bottom
              ) {
                closeTemplateDialog();
              }
            },
          },
          h(
            'form',
            { className: 'dsh-pa-dialog-form', onSubmit: handleSaveTemplate },
            h(
              'div',
              { className: 'dsh-pa-modal-header' },
              h('h2', { className: 'dsh-pa-modal-title' }, templateDialogTitle),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-pa-modal-close',
                  title: t('settings.close'),
                  'aria-label': t('settings.closeDialogAria'),
                  disabled: formSaving,
                  onClick: () => closeTemplateDialog(),
                },
                h(PromptAutofillCloseIcon),
              ),
            ),
            h(
              'div',
              { className: 'dsh-pa-modal-body' },
              h(
                'p',
                { className: 'dsh-pa-modal-description' },
                templateDialogIntro,
              ),
              h(
                'div',
                { className: 'dsh-pa-form-grid' },
                h(
                  'label',
                  { className: 'dsh-pa-field' },
                  h('span', { className: 'dsh-pa-field-label' }, t('settings.formTitle')),
                  h('input', {
                    ref: formTitleRef,
                    className: 'dsh-pa-input',
                    type: 'text',
                    value: formTitle,
                    maxLength: 24,
                    disabled: formSaving,
                    placeholder: t('settings.formTitlePlaceholder'),
                    onChange: (event) => {
                      setFormTitle(event.target.value);
                      setFormError(null);
                    },
                  }),
                ),
                h(
                  'label',
                  { className: 'dsh-pa-field' },
                  h('span', { className: 'dsh-pa-field-label' }, t('settings.formTriggers')),
                  h('input', {
                    className: 'dsh-pa-input',
                    type: 'text',
                    value: formTriggers,
                    disabled: formSaving,
                    placeholder: t('settings.formTriggersPlaceholder'),
                    onChange: (event) => {
                      setFormTriggers(event.target.value);
                      setFormError(null);
                    },
                  }),
                  h('span', { className: 'dsh-pa-hint' }, t('settings.formTriggersHint')),
                ),
              ),
              h(
                'label',
                { className: 'dsh-pa-field' },
                h('span', { className: 'dsh-pa-field-label' }, t('settings.formContent')),
                h('textarea', {
                  className: 'dsh-pa-textarea',
                  rows: 6,
                  value: formContent,
                  maxLength: 12000,
                  disabled: formSaving,
                  placeholder: t('settings.formContentPlaceholder'),
                  onChange: (event) => {
                    setFormContent(event.target.value);
                    setFormError(null);
                  },
                }),
                h('span', { className: 'dsh-pa-hint' }, t('settings.formContentHint')),
              ),
              formError
                ? h(
                    'p',
                    { className: 'dsh-pa-modal-error', role: 'alert' },
                    t(formError),
                  )
                : null,
            ),
            h(
              'div',
              { className: 'dsh-pa-modal-footer' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-pa-btn dsh-pa-btn-quiet',
                  disabled: formSaving,
                  onClick: () => closeTemplateDialog(),
                },
                t('settings.formCancel'),
              ),
              h(
                'button',
                {
                  type: 'submit',
                  className: 'dsh-pa-btn dsh-pa-btn-solid',
                  disabled: formSaving,
                },
                formSaving
                  ? t('settings.formSaving')
                  : (editingTemplateId ? t('settings.formSaveEdit') : t('settings.formSave')),
              ),
            ),
          ),
        )
      : null,
  );
}

function apply(ctx) {
  ctx.effect(() => ctx.locale.register(PROMPT_AUTOFILL_NS, {
    zh: UI_ZH,
    en: UI_EN,
  }));
  promptAutofillTranslate = ctx.locale.bind(PROMPT_AUTOFILL_NS);
  ctx.effect(() => ctx.locale.subscribe(() => {
    for (const listener of promptAutofillLocaleListeners) {
      try {
        listener();
      } catch (error) {
        console.error('[prompt-autofill] locale listener failed:', error);
      }
    }
  }));
  ctx.effect(() => () => stopPromptAutofillSync());
  void ensurePromptAutofillLoaded();
  ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock',
    id: 'prompt-autofill-candidates',
    order: 30,
  }, PromptAutofillCandidates));
  ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
    name: 'conversation.input.right',
    id: 'prompt-autofill-settings',
    order: 60,
  }, PromptAutofillSettingsButton));
}
