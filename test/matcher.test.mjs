import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_TEMPLATES,
} from '../src/templates.mjs';
import {
  collectActiveTemplates,
  matchTemplates,
  normalizeTemplate,
  renderTemplate,
} from '../src/matcher.mjs';

test('default templates are valid and keep one input placeholder', () => {
  assert.equal(DEFAULT_TEMPLATES.length, 1);
  assert.equal(DEFAULT_TEMPLATES[0].id, 'learn-new-term');
  assert.equal(DEFAULT_TEMPLATES[0].title, '学习新名词');
  assert.equal(DEFAULT_TEMPLATES[0].category, '学习');
  assert.equal(DEFAULT_TEMPLATES[0].source, 'user');
  assert.ok(DEFAULT_TEMPLATES[0].triggers.includes('是什么意思'));
  assert.match(DEFAULT_TEMPLATES[0].content, /解释一下/);
  assert.equal(
    matchTemplates('解释一下闭包是什么意思', DEFAULT_TEMPLATES)[0]?.template.id,
    'learn-new-term',
  );
  const ids = new Set();
  const titles = new Set();
  for (const template of DEFAULT_TEMPLATES) {
    assert.equal(normalizeTemplate(template, { source: 'user' })?.id, template.id);
    assert.equal(template.content.split('{{input}}').length - 1, 1, template.id);
    assert.ok(template.content.length >= 150 && template.content.length <= 600, template.id);
    assert.ok(!ids.has(template.id), `duplicate id ${template.id}`);
    assert.ok(!titles.has(template.title), `duplicate title ${template.title}`);
    ids.add(template.id);
    titles.add(template.title);
    assert.ok(template.triggers.length >= 1 && template.triggers.length <= 8);
  }
});

test('matching returns every matching template instead of a fixed top three', () => {
  const templates = [
    ['one', '甲', '周报'],
    ['two', '乙', '总结'],
    ['three', '丙', '会议'],
    ['four', '丁', '纪要'],
  ].map(([id, title, trigger]) => normalizeTemplate({
    id,
    title,
    category: '测试',
    triggers: [trigger],
    content: '处理：{{input}}',
  }, { source: 'user' }));
  const result = matchTemplates('帮我写周报，总结会议纪要', templates);
  const ids = result.map((entry) => entry.template.id);
  assert.deepEqual(ids, ['one', 'two', 'three', 'four']);
});

test('matching sorts exact, prefix, and contained phrase hits by tier', () => {
  const templates = [
    normalizeTemplate({
      id: 'exact',
      title: '甲',
      category: '测试',
      triggers: ['复盘一下'],
      content: 'A {{input}}',
    }, { source: 'user' }),
    normalizeTemplate({
      id: 'prefix',
      title: '乙',
      category: '测试',
      triggers: ['复盘'],
      content: 'B {{input}}',
    }, { source: 'user' }),
    normalizeTemplate({
      id: 'contains',
      title: '丙',
      category: '测试',
      triggers: ['盘一'],
      content: 'C {{input}}',
    }, { source: 'user' }),
  ];
  const result = matchTemplates('复盘一下', templates);
  assert.deepEqual(result.map((entry) => entry.template.id), ['exact', 'prefix', 'contains']);
  assert.deepEqual(result.map((entry) => entry.tier), [3, 2, 1]);
});

test('Latin triggers use word boundaries and match case-insensitively', () => {
  const codeReview = normalizeTemplate({
    id: 'review',
    title: '甲',
    category: '测试',
    triggers: ['review'],
    content: 'A {{input}}',
  }, { source: 'user' });
  const bugTriage = normalizeTemplate({
    id: 'bug',
    title: '乙',
    category: '测试',
    triggers: ['bug'],
    content: 'B {{input}}',
  }, { source: 'user' });
  assert.equal(matchTemplates('preview this patch', [codeReview]).length, 0);
  assert.equal(matchTemplates('debug this failure', [bugTriage]).length, 0);
  assert.equal(matchTemplates('Please Review this code', [codeReview]).length, 1);
  assert.equal(matchTemplates('this Bug breaks login', [bugTriage]).length, 1);
});

test('rendering preserves the draft byte-for-byte and appends templates without a placeholder', () => {
  const draft = '第一行 $& $1\n第二行 {{input}}';
  const result = renderTemplate('开头\n{{input}}\n结尾', draft);
  assert.equal(result, `开头\n${draft}\n结尾`);
  assert.equal(
    renderTemplate('没有占位符的模板', draft),
    `${draft}\n\n没有占位符的模板`,
  );
  assert.equal(renderTemplate('{{input}} 和 {{input}}', draft), null);
});

test('template validation rejects malformed entries', () => {
  const valid = {
    id: 'custom-one',
    title: '自定义',
    category: '其他',
    triggers: ['自定义'],
    content: '请处理：{{input}}',
  };
  assert.equal(normalizeTemplate(valid, { source: 'user' })?.id, 'custom-one');
  assert.equal(normalizeTemplate({ ...valid, id: 'bad id' }, { source: 'user' }), null);
  assert.equal(normalizeTemplate({ ...valid, triggers: ['a'] }, { source: 'user' }), null);
  assert.equal(
    normalizeTemplate({ ...valid, content: '没有占位符' }, { source: 'user' })?.content,
    '没有占位符',
  );
  assert.equal(normalizeTemplate({ ...valid, content: '{{input}} 和 {{input}}' }, { source: 'user' }), null);
});

test('active templates skip disabled entries', () => {
  const userTemplate = normalizeTemplate({
    id: 'user-one',
    title: '我的模板',
    category: '其他',
    triggers: ['我的模板'],
    content: '处理：{{input}}',
    enabled: false,
  }, { source: 'user' });
  const enabledTemplate = normalizeTemplate({
    id: 'user-two',
    title: '我的模板二',
    category: '其他',
    triggers: ['我的模板二'],
    content: '处理：{{input}}',
  }, { source: 'user' });
  const active = collectActiveTemplates([
    DEFAULT_TEMPLATES[0],
    userTemplate,
    enabledTemplate,
  ]);
  assert.ok(!active.some((template) => template.id === 'user-one'));
  assert.ok(active.some((template) => template.id === 'learn-new-term'));
  assert.ok(active.some((template) => template.id === 'user-two'));
});
