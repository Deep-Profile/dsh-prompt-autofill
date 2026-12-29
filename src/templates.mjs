/**
 * Default prompt templates shipped with the plugin. They seed the user's
 * template list on first use and are ordinary, editable templates after that.
 */

import { normalizeTemplate } from './matcher.mjs';

const rawTemplates = [
  {
    id: 'learn-new-term',
    title: '学习新名词',
    category: '学习',
    triggers: ['学习新名词', '解释一下', '是什么意思', '新名词'],
    content: `你是一名善于把陌生概念讲清楚的老师。请解释一下下面这个词或说法是什么意思，并让我能够用自己的话复述。

要了解的名词或原话：
{{input}}

解释要求：
1. 先用一句通俗的话说明它是什么意思，再说明它通常用在什么场景。
2. 给出一个生活化或工作中的具体例子，帮助我建立直觉。
3. 如果有必要，补充它的来源、容易混淆的近义概念和常见误解。
4. 如果这个词有多个含义，或者我的上下文不足以确定指哪个含义，请先列出可能的不同理解，并告诉我需要补充什么信息。
5. 最后用一句话总结，并给出一个我马上能用来检验自己是否理解的小问题。`,
  },
];

export const DEFAULT_TEMPLATES = rawTemplates.map((raw) => {
  const template = normalizeTemplate(raw, { source: 'user' });
  if (template === null) {
    throw new Error(`Invalid default prompt template: ${String(raw?.id || 'unknown')}`);
  }
  return Object.freeze(template);
});
