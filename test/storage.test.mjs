import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import {
  createStateHandler,
  resolveDataDir,
  stateFilePath,
} from '../src/storage.mjs';
import { defaultState, normalizeState, SCHEMA_VERSION } from '../src/state.mjs';

async function withServer(run) {
  const dataDir = await mkdtemp(join(tmpdir(), 'dsh-prompt-autofill-'));
  const server = createServer(createStateHandler({ dataDir }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const url = `http://127.0.0.1:${address.port}/prompt-autofill/state`;
  try {
    await run({ dataDir, url });
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    await rm(dataDir, { recursive: true, force: true });
  }
}

test('state route returns defaults and persists settings with revision checks', async () => {
  await withServer(async ({ dataDir, url }) => {
    const initialResponse = await fetch(url);
    assert.equal(initialResponse.status, 200);
    const initial = await initialResponse.json();
    assert.deepEqual(initial, defaultState());
    assert.deepEqual(
      JSON.parse(await readFile(stateFilePath(dataDir), 'utf8')),
      defaultState(),
    );

    const savedResponse = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        baseRevision: 0,
        state: {
          schemaVersion: SCHEMA_VERSION,
          settings: { enabled: false },
          templates: [],
        },
      }),
    });
    assert.equal(savedResponse.status, 200);
    const saved = await savedResponse.json();
    assert.equal(saved.revision, 1);
    assert.equal(saved.settings.enabled, false);
    assert.deepEqual(saved.templates, []);

    const file = stateFilePath(dataDir);
    const onDisk = JSON.parse(await readFile(file, 'utf8'));
    assert.equal(onDisk.schemaVersion, SCHEMA_VERSION);
    assert.equal(onDisk.revision, 1);
    assert.deepEqual(onDisk.settings, { enabled: false });
    assert.deepEqual(onDisk.templates, []);

    const reloaded = await (await fetch(url)).json();
    assert.equal(reloaded.settings.enabled, false);
    assert.equal(reloaded.revision, 1);
    assert.deepEqual(reloaded.templates, []);

    const conflictResponse = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        baseRevision: 0,
        state: {
          schemaVersion: SCHEMA_VERSION,
          settings: { enabled: true },
        },
      }),
    });
    assert.equal(conflictResponse.status, 409);
    const conflict = await conflictResponse.json();
    assert.equal(conflict.error, 'revision_conflict');
    assert.equal(conflict.state.revision, 1);
    assert.equal(conflict.state.settings.enabled, false);
  });
});

test('state route migrates and persists a legacy v1 file on read', async () => {
  await withServer(async ({ dataDir, url }) => {
    const file = stateFilePath(dataDir);
    await writeFile(file, JSON.stringify({
      schemaVersion: 1,
      revision: 4,
      settings: { enabled: true },
      disabledBuiltinIds: [],
      templates: [
        {
          id: 'user-review',
          title: '代码审查',
          category: '自定义',
          triggers: ['review'],
          content: '审查：{{input}}',
        },
      ],
    }), 'utf8');

    const response = await fetch(url);
    assert.equal(response.status, 200);
    const state = await response.json();
    assert.equal(state.schemaVersion, SCHEMA_VERSION);
    assert.equal(state.revision, 4);
    assert.deepEqual(
      state.templates.map((template) => template.id),
      ['learn-new-term', 'user-review'],
    );

    const onDisk = JSON.parse(await readFile(file, 'utf8'));
    assert.equal(onDisk.schemaVersion, SCHEMA_VERSION);
    assert.deepEqual(
      onDisk.templates.map((template) => template.id),
      ['learn-new-term', 'user-review'],
    );
    assert.equal('disabledBuiltinIds' in onDisk, false);
  });
});

test('state route rejects malformed input without damaging the file', async () => {
  await withServer(async ({ dataDir, url }) => {
    const file = stateFilePath(dataDir);
    const invalidJson = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{not-json',
    });
    assert.equal(invalidJson.status, 400);
    const invalidRequest = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ state: {} }),
    });
    assert.equal(invalidRequest.status, 400);
    const wrongMethod = await fetch(url, { method: 'DELETE' });
    assert.equal(wrongMethod.status, 405);
    assert.equal(wrongMethod.headers.get('allow'), 'GET, POST');

    await writeFile(file, '{broken', 'utf8');
    const recovered = await (await fetch(url)).json();
    assert.equal(recovered.revision, 0);
    const files = await readdir(dirname(file));
    assert.ok(files.some((name) => name.startsWith('state.json.corrupt-')));
  });
});

test('default state seeds the editable default template', () => {
  const state = defaultState();
  assert.equal(state.schemaVersion, SCHEMA_VERSION);
  assert.equal('disabledBuiltinIds' in state, false);
  assert.equal(state.templates.length, 1);
  assert.equal(state.templates[0].id, 'learn-new-term');
  assert.equal(state.templates[0].title, '学习新名词');
  assert.equal(state.templates[0].enabled, true);
  assert.equal(state.templates[0].source, 'user');
});

test('state normalization migrates legacy state into schema v2', () => {
  const state = normalizeState({
    schemaVersion: 1,
    revision: 3,
    settings: { enabled: 'no' },
    disabledBuiltinIds: ['weekly-report', 'learn-new-term', 'unknown'],
    templates: [
      {
        id: 'user-ok',
        title: '我的模板',
        category: '其他',
        triggers: ['我的模板'],
        content: '处理：{{input}}',
      },
      {
        id: 'user-plain',
        title: '无占位符模板',
        category: '其他',
        triggers: ['无占位符模板'],
        content: '直接处理，不需要占位符',
      },
      {
        id: 'user-bad',
        title: '坏模板',
        category: '其他',
        triggers: ['坏模板'],
        content: '{{input}} 和 {{input}}',
      },
      {
        id: 'user-duplicate-title',
        title: '我的模板',
        category: '其他',
        triggers: ['另一个触发词'],
        content: '处理：{{input}}',
      },
      {
        id: 'user-builtin-title',
        title: '学习新名词',
        category: '其他',
        triggers: ['另一个新名词'],
        content: '处理：{{input}}',
      },
      {
        id: 'user-builtin-suffix',
        title: '学习新名词（自定义）',
        category: '其他',
        triggers: ['另一个新名词二'],
        content: '处理：{{input}}',
      },
    ],
  });
  assert.equal(state.schemaVersion, SCHEMA_VERSION);
  assert.equal(state.settings.enabled, true);
  assert.equal('disabledBuiltinIds' in state, false);
  assert.deepEqual(
    state.templates.map((template) => template.id),
    [
      'learn-new-term',
      'user-ok',
      'user-plain',
      'user-duplicate-title',
      'user-builtin-title',
      'user-builtin-suffix',
    ],
  );
  assert.equal(state.templates[0].source, 'user');
  assert.equal(state.templates[0].enabled, false);
  assert.equal(
    state.templates.find((template) => template.id === 'user-duplicate-title').title,
    '我的模板（自定义）',
  );
  assert.equal(
    state.templates.find((template) => template.id === 'user-builtin-title').title,
    '学习新名词（自定义）',
  );
  assert.equal(
    state.templates.find((template) => template.id === 'user-builtin-suffix').title,
    '学习新名词（自定义 2）',
  );
});

test('legacy migration keeps 200 templates and still inserts the default seed', () => {
  const templates = Array.from({ length: 200 }, (_, index) => ({
    id: `user-many-${index}`,
    title: `模板 ${index}`,
    category: '其他',
    triggers: [`触发 ${index}`],
    content: '处理：{{input}}',
  }));
  const state = normalizeState({
    schemaVersion: 1,
    revision: 1,
    settings: { enabled: true },
    templates,
  });
  assert.equal(state.templates.length, 201);
  assert.equal(state.templates[0].id, 'learn-new-term');
  assert.equal(state.templates[state.templates.length - 1].id, 'user-many-199');
});

test('schema v2 allows the default template to be deleted or its title reused', () => {
  const deleted = normalizeState({
    schemaVersion: 2,
    revision: 5,
    settings: { enabled: true },
    disabledBuiltinIds: ['learn-new-term'],
    templates: [],
  });
  assert.deepEqual(deleted.templates, []);
  assert.equal('disabledBuiltinIds' in deleted, false);

  const reusedTitle = normalizeState({
    schemaVersion: 2,
    revision: 6,
    settings: { enabled: true },
    templates: [
      {
        id: 'user-term',
        title: '学习新名词',
        category: '学习',
        triggers: ['新名词'],
        content: '处理：{{input}}',
      },
    ],
  });
  assert.equal(reusedTitle.templates.length, 1);
  assert.equal(reusedTitle.templates[0].title, '学习新名词');
});

test('data directory follows DSH_HOME and defaults to ~/.dsh', () => {
  assert.match(resolveDataDir({ DSH_HOME: 'D:\\custom-dsh' }), /custom-dsh[\\/]data[\\/]prompt-autofill$/);
  assert.match(resolveDataDir({}), /\.dsh[\\/]data[\\/]prompt-autofill$/);
});
