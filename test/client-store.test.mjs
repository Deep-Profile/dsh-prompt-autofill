import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addPromptAutofillTemplate,
  ensurePromptAutofillLoaded,
  getPromptAutofillStore,
  removePromptAutofillTemplate,
  removePromptAutofillTemplates,
  setPromptAutofillEnabled,
  setPromptAutofillTemplateEnabled,
  stopPromptAutofillSync,
  updatePromptAutofillTemplate,
} from '../src/client-store.mjs';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function jsonResponse(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

test('client store loads, saves with debounce, rolls back on failure, and handles conflicts', async () => {
  const originalFetch = globalThis.fetch;
  let serverState = {
    schemaVersion: 2,
    revision: 0,
    settings: { enabled: true },
    templates: [],
  };
  const postBodies = [];
  let failPost = false;
  let conflict = false;

  globalThis.fetch = async (url, options = {}) => {
    if (options.method === 'POST') {
      const body = JSON.parse(options.body);
      postBodies.push(body);
      if (conflict) {
        return jsonResponse({ error: 'revision_conflict', state: serverState }, 409);
      }
      if (failPost) return jsonResponse({ error: 'storage_error' }, 500);
      if (body.baseRevision !== serverState.revision) {
        return jsonResponse({ error: 'revision_conflict', state: serverState }, 409);
      }
      serverState = {
        ...body.state,
        schemaVersion: 2,
        revision: serverState.revision + 1,
      };
      return jsonResponse(serverState, 200);
    }
    return jsonResponse(serverState, 200);
  };

  try {
    await ensurePromptAutofillLoaded();
    assert.equal(getPromptAutofillStore().ready, true);
    assert.equal(getPromptAutofillStore().state.revision, 0);

    setPromptAutofillEnabled(false);
    await sleep(300);
    assert.equal(getPromptAutofillStore().state.settings.enabled, false);
    assert.equal(getPromptAutofillStore().state.revision, 1);
    assert.equal(serverState.settings.enabled, false);
    assert.equal(postBodies.at(-1).baseRevision, 0);

    failPost = true;
    setPromptAutofillEnabled(false);
    await sleep(300);
    const failed = getPromptAutofillStore();
    assert.equal(failed.saveError, 'save_failed');
    assert.equal(failed.state.settings.enabled, false);

    failPost = false;
    conflict = true;
    setPromptAutofillEnabled(true);
    await sleep(300);
    const conflicted = getPromptAutofillStore();
    assert.equal(conflicted.saveError, 'conflict');
    assert.equal(conflicted.state.settings.enabled, false);
    assert.equal(serverState.settings.enabled, false);

    conflict = false;
    setPromptAutofillEnabled(true);
    stopPromptAutofillSync();
    await sleep(50);
    assert.equal(serverState.settings.enabled, true);
    assert.equal(getPromptAutofillStore().saveError, null);

    const added = await addPromptAutofillTemplate({
      id: 'user-test',
      title: '我的模板',
      category: '自定义',
      triggers: ['我的模板'],
      content: '处理：{{input}}',
      enabled: true,
    });
    assert.equal(added.ok, true);
    assert.equal(getPromptAutofillStore().state.templates.length, 1);
    assert.equal(serverState.templates[0].id, 'user-test');

    const duplicate = await addPromptAutofillTemplate({
      id: 'user-test-2',
      title: '我的模板',
      category: '自定义',
      triggers: ['我的模板二'],
      content: '处理：{{input}}',
      enabled: true,
    });
    assert.equal(duplicate.ok, false);
    assert.equal(duplicate.error, 'duplicate_title');
    assert.equal(getPromptAutofillStore().state.templates.length, 1);

    const second = await addPromptAutofillTemplate({
      id: 'user-other',
      title: '另一个模板',
      category: '自定义',
      triggers: ['另一个模板'],
      content: '处理：{{input}}',
      enabled: true,
    });
    assert.equal(second.ok, true);
    assert.equal(getPromptAutofillStore().state.templates.length, 2);

    const updated = await updatePromptAutofillTemplate('user-test', {
      title: '我的模板',
      triggers: ['我的模板', '编辑后的触发词'],
      content: '更新后的内容：{{input}}',
    });
    assert.equal(updated.ok, true);
    assert.deepEqual(serverState.templates[0].triggers, ['我的模板', '编辑后的触发词']);
    assert.equal(serverState.templates[0].content, '更新后的内容：{{input}}');
    assert.equal(serverState.templates[0].category, '自定义');
    assert.equal(serverState.templates[0].enabled, true);
    assert.equal(serverState.templates[0].priority, 0);
    assert.equal(serverState.templates[0].source, 'user');

    const duplicateTitleUpdate = await updatePromptAutofillTemplate('user-test', {
      title: '另一个模板',
      triggers: ['我的模板'],
      content: '处理：{{input}}',
    });
    assert.equal(duplicateTitleUpdate.ok, false);
    assert.equal(duplicateTitleUpdate.error, 'duplicate_title');

    const missingTemplate = await updatePromptAutofillTemplate('user-missing', {
      title: '不存在',
      triggers: ['不存在'],
      content: '处理：{{input}}',
    });
    assert.equal(missingTemplate.ok, false);
    assert.equal(missingTemplate.error, 'not_found');

    assert.equal(removePromptAutofillTemplates(['user-missing']), 0);
    assert.equal(removePromptAutofillTemplates(['user-other', 'user-missing']), 1);
    await sleep(300);
    assert.equal(getPromptAutofillStore().state.templates.length, 1);
    assert.equal(serverState.templates.length, 1);

    setPromptAutofillTemplateEnabled('user-test', false);
    await sleep(300);
    assert.equal(serverState.templates[0].enabled, false);

    const disabledUpdate = await updatePromptAutofillTemplate('user-test', {
      title: '我的模板（已编辑）',
      triggers: ['编辑后的触发词'],
      content: '禁用状态下更新：{{input}}',
    });
    assert.equal(disabledUpdate.ok, true);
    assert.equal(serverState.templates[0].title, '我的模板（已编辑）');
    assert.equal(serverState.templates[0].enabled, false);

    removePromptAutofillTemplate('user-test');
    await sleep(300);
    assert.equal(serverState.templates.length, 0);

    const bulkA = await addPromptAutofillTemplate({
      id: 'user-bulk-a',
      title: '批量模板甲',
      category: '自定义',
      triggers: ['批量模板甲'],
      content: '处理甲：{{input}}',
      enabled: true,
    });
    const bulkB = await addPromptAutofillTemplate({
      id: 'user-bulk-b',
      title: '批量模板乙',
      category: '自定义',
      triggers: ['批量模板乙'],
      content: '处理乙：{{input}}',
      enabled: true,
    });
    assert.equal(bulkA.ok, true);
    assert.equal(bulkB.ok, true);
    assert.equal(getPromptAutofillStore().state.templates.length, 2);
    assert.equal(removePromptAutofillTemplates(['user-bulk-a', 'user-bulk-b']), 2);
    await sleep(300);
    assert.equal(getPromptAutofillStore().state.templates.length, 0);
    assert.equal(serverState.templates.length, 0);
  } finally {
    stopPromptAutofillSync();
    globalThis.fetch = originalFetch;
  }
});
