/**
 * A comparison key for the composer's published draft and its contenteditable
 * text. Lexical projects block gaps as newlines while browser textContent can
 * omit them, so whitespace and invisible formatting marks are ignored here.
 */

export function comparableComposerText(value) {
  return String(value || '').replace(/[\s\u00ad\u200b-\u200d\u2060\ufeff]/g, '');
}
