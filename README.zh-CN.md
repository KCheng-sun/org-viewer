# Org Viewer

[English](README.md) | 简体中文

一款 Chrome 扩展(Manifest V3),把 org-mode 文档渲染成排版级别的
HTML——媲美 org-html-export,直接在浏览器里完成。

## 为什么做它

现有的 Chrome 扩展把 TODO 关键词、优先级和标签渲染成纯文本。Org Viewer
渲染完整的文档模型:TODO 状态着色、`[#A]` 优先级、标签、带编号可折叠的
标题、对齐表格、定义列表、复选框、带语法高亮的源码块、时间戳等等。

## 安装(开发者模式)

1. 克隆或下载本仓库。
2. 打开 `chrome://extensions`,开启**开发者模式**。
3. 点**加载已解压的扩展程序**,选择仓库根目录。
4. 本地文件:在扩展的**详情**页里,开启**允许访问文件网址**。
5. 打开任意 `.org` 文件——比如本仓库的 `test/fixtures/sample.org`。

## 渲染能力

| 特性 | 渲染效果 |
| --- | --- |
| 标题 | 带编号、可折叠的 section,目录 |
| TODO / DONE 状态 | 支持自定义 `#+TODO:` 集,红/绿着色 |
| 优先级 `[#A]` | 彩色徽标(A 红、B 黄、C 蓝) |
| 标签 `:tag:` | 胶囊徽标 |
| 强调 | `*bold*` `/italic/` `_underline_` `+strike+` `=code=` `~verb~` `_sub_` `^sup^` |
| 链接 / 图片 | 仅安全协议(`javascript:` 降级为纯文本),内嵌图片 |
| 列表 | 有序/无序/嵌套、`- [ ]` 复选框、`term :: def` 定义列表 |
| 表格 | 表头行检测、`<l>/<c>/<r>` 列对齐 |
| 块 | `SRC`(highlight.js 高亮)、`EXAMPLE`、`QUOTE`、`CENTER`、`VERSE` |
| 计划时间 | `DEADLINE:` / `SCHEDULED:` 时间戳高亮 |
| 文档头 | `#+TITLE` / `#+AUTHOR` / `#+DATE` / `#+EMAIL` |
| Drawer | `:PROPERTIES:` 等隐藏(预处理时剥离) |

### 三个入口

- **本地文件**——任意 `file:///*.org` 页面全窗口渲染。
- **Raw 地址**——`raw.githubusercontent.com/*.org` 纯文本页全窗口渲染。
- **GitHub blob 页**——`github.com/*/**.org` 文件的源码视图上方出现
  Preview/Code 切换面板。若 GitHub 内部数据结构变化,面板降级为
  "打开 raw 版本"链接。

### 查看器控制

- **Raw / Rendered** 切换——不丢失状态。
- **Dark / Light**——跟随系统偏好,通过 `chrome.storage.local` 持久化。
- **TOC**——可折叠的目录侧栏。
- 打印(`Ctrl+P`)输出干净的文档:无工具栏、无侧栏。

## 权限说明

- `file:///*`——渲染本地 `.org` 文件(需手动开启,见安装第 4 步)。
- `https://raw.githubusercontent.com/*`——渲染 raw org 文件。
- `https://github.com/*`——在 blob 页注入预览面板。
- `storage`——记住你的深色/浅色主题选择。

## 隐私

Org Viewer 完全在浏览器内运行。**零网络请求、零统计、零跟踪。**
所有依赖均本地内嵌(vendored);你的文档永远不会离开你的机器。

## 开发

无构建步骤。纯脚本 + 本地内嵌依赖。

```bash
npm test        # node --test "test/*.test.js"
```

加载扩展后,在 Chrome 里打开 `test/fixtures/sample.org` 即可看到全部
特性的渲染效果。

### 打包上架 Chrome Web Store

```powershell
git archive --format=zip --prefix=org-viewer/ -o org-viewer.zip HEAD
```

在[开发者后台](https://chrome.google.com/webstore/devconsole)上传 zip。
打包内容:`manifest.json`、`vendor/`、`src/`。

## 项目结构

```
manifest.json          MV3 manifest(content scripts + popup)
vendor/org.js          内嵌的 org.js 解析器(含本地补丁)
vendor/hljs.min.js     内嵌的 highlight.js 11.11.1
src/preprocess.js      CRLF/drawer/关键词归一化
src/converter.js       AST → HTML 转换核心
src/toc.js             目录渲染
src/toolbar.js         工具栏 + 查看器组装(mountViewer)
src/render-page.js     全页入口(file:// + raw 地址)
src/render-github.js   GitHub blob 面板入口
src/viewer.css         主题、排版、打印样式
src/popup.html         扩展 popup(安装指引)
test/                  node:test 测试套件 + fixtures
```
