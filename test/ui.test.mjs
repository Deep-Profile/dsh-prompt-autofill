import assert from 'node:assert/strict';
import test from 'node:test';
import { UI_CSS } from '../src/styles.mjs';
import { UI_EN, UI_ZH } from '../src/ui-copy.mjs';
import { comparableComposerText } from '../src/editor-text.mjs';

test('client dictionaries have the same keys and no empty strings', () => {
  assert.deepEqual(Object.keys(UI_ZH).sort(), Object.keys(UI_EN).sort());
  for (const dictionary of [UI_ZH, UI_EN]) {
    for (const [key, value] of Object.entries(dictionary)) {
      assert.equal(typeof value, 'string', key);
      assert.ok(value.trim().length > 0, key);
    }
  }
});

test('client styles use no literal colors or external resources', () => {
  assert.equal(/(?:^|[\s:,(])(?:#[0-9a-f]{3,8}|rgba?\(|hsla?\()/i.test(UI_CSS), false);
  assert.equal(/\b(?:url|@import)\b/i.test(UI_CSS), false);
});

test('composer comparison ignores block and line-break projection differences', () => {
  assert.equal(
    comparableComposerText('第一行\n第二行'),
    comparableComposerText('第一行第二行'),
  );
  assert.equal(
    comparableComposerText('第一行\r\n第二行'),
    comparableComposerText('第一行第二行'),
  );
  assert.equal(comparableComposerText('a b'), comparableComposerText('ab'));
  assert.notEqual(
    comparableComposerText('第一行'),
    comparableComposerText('第二行'),
  );
});
