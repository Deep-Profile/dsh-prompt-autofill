# 提示词补全（dsh-prompt-autofill）

DSH 客户端插件：在输入框中根据草稿自动匹配提示词模板，列出所有命中模板，点击候选行后按模板重写输入框。支持撤销、忽略、总开关，以及模板的新增、编辑、启停、删除和批量删除。

## 功能

- 输入停顿约 300ms 后自动匹配，展示所有命中模板，由用户选择
- 候选显示模板标题。整条候选都是可点击的按钮，右侧的「填入」只是视觉提示，不用单独点击；只有点击候选后才修改输入框，不自动发送
- 模板包含 `{{input}}` 时把当前原话放入该位置；不含时把模板正文追加在原输入之后，原输入始终保留；填入后显示「撤销」
- 「忽略」后当前草稿不再提示，清空草稿或切换会话后恢复
- 工具栏「词」按钮打开设置：启用/停用自动匹配；首次使用会把「学习新名词」默认模板写入「我的模板」
- 所有模板都支持新增、编辑、启停和二次确认删除；在「我的模板」中可勾选多个模板，带二次确认地批量删除；标题不能重复，内容可包含 0 或 1 个 `{{input}}`
- 纯本地运行：不联网、不调用模型、不读取会话历史、不上传草稿

## 使用

1. 在 DSH 中正常输入，例如 `解释一下闭包是什么意思`。
2. 输入停顿后，输入框上方出现候选列表。
3. 点击某个模板候选（整行可点）。模板包含 `{{input}}` 时，原话会插入该位置；不含 `{{input}}` 时，模板正文会追加在原输入之后，原输入不会被删除，仍可撤销。
4. 可继续编辑；10 秒内点「撤销」可恢复原草稿。草稿一旦继续修改，撤销入口消失。
5. 点击工具栏的「词」按钮打开设置，在「我的模板」中点击「添加模板」；会打开独立弹窗，填写标题、触发词和正文。正文可以不包含 `{{input}}`，也可以包含一个；保存后模板会立即参与匹配。
6. 在「我的模板」列表中点击任意模板的「编辑」可修改标题、触发词和正文；也可以启停或删除。勾选多个模板后，点击「删除所选」并再次确认，可一次删除多条。

点击输入框工具栏右侧的「词」按钮可以在设置中暂时关闭自动匹配，或管理全部模板。

当前未实现候选的键盘快捷键、模板复制和导入导出；这些功能记录在需求文档的 V0.2 / V0.3 路线中。

## 安装

- 本地目录安装：在 DSH 插件管理中选择本仓库根目录。
- 发布到 npm 后，可按包名 `dsh-prompt-autofill` 安装。
- 当前版本要求 DSH `^0.3.0-rc.2`。

## 数据与隐私

- 「学习新名词」默认模板会在首次使用或从旧版本升级时作为普通模板写入「我的模板」，之后可编辑或删除。
- 用户设置和全部模板（含启停状态）保存在 `$DSH_HOME/data/prompt-autofill/state.json`；旧版状态文件会在载入时迁移并写回。
- 文件写入采用临时文件替换，保存时带版本号；其他页面修改过时会提示并重新载入。
- 草稿只在浏览器内存和 DSH 输入框状态中处理，不写入磁盘。
- 插件没有遥测，也不发起外部网络请求。卸载插件不会自动删除数据文件；如需彻底清空，请手动删除该文件。

## 已知限制

- 只支持纯文本草稿；草稿中含有文件/会话引用 chip 或引用块（quote）时不显示候选，避免整段替换丢失结构化内容。
- 输入法组词、`/` 命令菜单或 `@` 引用菜单展开时不计算、不显示候选。
- 匹配是本地确定性字符串匹配（支持中英文触发词，英文按单词边界匹配）；不做语义、拼音或错别字推断。
- 模板正文最多包含一个 `{{input}}`；不含 `{{input}}` 的模板会保留原输入，并把模板正文追加在原输入之后。模板标题必须唯一。
- 填入和撤销使用宿主 `setDraft`，光标会落在文本末尾，无法恢复填入前的光标位置。
- 当前只支持 DSH Desktop / Web GUI。

## 开发与测试

```bash
node scripts/build.mjs
node test/matcher.test.mjs
node test/storage.test.mjs
node test/client-store.test.mjs
node test/ui.test.mjs
```

`client.js` 是构建产物；修改 `src/` 后需要重新构建。

## English

Prompt autofill is a DSH client plugin that watches the composer draft, matches every prompt template whose title or triggers appear in the draft, and shows the matches above the composer. Clicking any part of a candidate row applies that template: if it contains `{{input}}`, the original text is inserted there; otherwise the template is appended after the original input, which is always kept. It never sends automatically, supports undo and ignore, and lets you add, edit, enable, disable, or remove every template from settings. Settings and templates are stored under `$DSH_HOME/data/prompt-autofill/state.json`. It runs entirely locally with no model calls or external network requests.

This first version seeds one editable default template (learning a new term) into My templates on first use, and lets you add more with a title, triggers, and a prompt body that may contain zero or one `{{input}}`. Templates without `{{input}}` keep the original input and append their body after it. Import/export and keyboard shortcuts are not implemented yet. See [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) for the full V0.1 scope and later roadmap.
