# Org Viewer — Chrome 扩展设计文档

日期:2026-12-01
状态:待合作者批准

## 意图与动机

org-mode 用户在 Chrome 里无法预览 org 文档:打开本地 `.org` 文件只会显示原始文本,
网页上的 org 内容(如 GitHub 上的 `.org` 文件)也没有合适的渲染方式。Chrome 应用商店
里现有的 org 渲染扩展质量不佳(TODO 状态、标签、优先级等核心元素都不渲染)。

本扩展提供高质量的 org→HTML 渲染,覆盖两个入口:

1. **本地文件**:在 Chrome 中打开的 `file:///*.org` 文件
2. **网页内容**:GitHub 上的 `.org` blob 页、`raw.githubusercontent.com` 等以纯文本
   形式提供 org 内容的 URL

「高质量」的标准:org 用户期望的 `org-html-export` 级渲染——TODO 着色、标签、优先级、
drawer 折叠、可折叠标题、大纲目录。

## 目标(v1)

- 打开本地 `.org` 文件 → 全页渲染视图
- 打开 GitHub `.org` blob 页 → 注入预览面板(可在「预览/代码」间切换)
- 打开 `raw.githubusercontent.com/*.org` → 全页渲染视图
- 工具栏:渲染↔原文切换、明/暗主题、目录(TOC)侧栏
- 渲染能力清单:
  - `#+TITLE/AUTHOR/DATE/EMAIL` 文档头
  - 标题:编号、可折叠(点击标题折叠其子树)
  - TODO 状态:内置 TODO/DOING/DONE 等着色,支持 `#+TODO`/`#+SEQ_TODO` 自定义关键词集
  - 优先级 `[#A]`、行尾标签 `:tag:tag:`、时间戳 `<...>`/`[...]`、`DEADLINE:`/`SCHEDULED:` 特殊样式
  - 强调:`*bold* /italic/ =code= ~verbatim= +strike+ _underline_`
  - 链接:`[[url][desc]]`、`[[url]]`;图片链接(文件名以图片扩展名结尾)内嵌显示
  - 列表:有序/无序、嵌套、checkbox(渲染当前勾选状态,只读)、定义列表
  - 表格:表头行、对齐(`<l> <c> <r>` 标记)、单元格内联格式
  - 块:`#+BEGIN_SRC`(语法高亮,highlight.js)、`EXAMPLE`、`QUOTE`、`CENTER`、`VERSE`
  - 水平规则 `-----`、脚注行内样式(v1 仅高亮,不做脚注跳转)
  - drawer(`:PROPERTIES:` 等)默认隐藏,可点击展开
  - 自动生成 TOC 侧栏,点击跳转

## 非目标(v1)

- 编辑/保存文档
- LaTeX 公式(v2 计划接入 KaTeX)
- org-babel 代码执行
- 导出 HTML 文件下载
- 修改 org 源(切换回原文永远无损)

## 反目标(即使技术上可行也算失败)

- 慢:普通文档(数千行)渲染应 < 100ms,不阻塞页面
- 隐私/合规:不加载任何远程代码(MV3 CSP 要求),全部资源本地打包;不发任何网络请求(渲染所需数据除外,如 GitHub blob 的原始内容)
- 破坏用户浏览:扩展只对「org 形态的内容」激活;原文视图永远一键可达;注入 GitHub 页面的 DOM 不得破坏原页面功能

## 约束

- **Manifest V3**(商店上架要求),无构建步骤:纯 ES modules + 本地打包的依赖,便于审计与过审
- **file:// 权限**:用户需在扩展详情页手动开启「允许访问文件网址」;首次使用时给出引导提示
- **GitHub blob 页**:从页面内嵌的 JSON payload 读取原始内容(只读 DOM,零额外权限、零网络请求);若 payload 结构变化,优雅降级(提示用户改用 raw URL 路径)
- **内容安全**:所有高亮/渲染在本地完成;`javascript:` 链接转纯文本;图片仅允许 http(s)/data/file 协议
- 测试环境:Node 单测覆盖解析/转换层(org.js 在 Node 可用,已验证);浏览器行为用固定测试页人工核对

## 方案选型(合作者已批准:方案 A)

| 方案 | 取舍 |
|------|------|
| **A(选定)org.js 解析 + 自写转换层** | 用 org.js(vendored)解析行级结构(标题/列表/表格/块/强调),自己写 AST→HTML 转换器,正确处理 TODO/优先级/标签/checkbox/drawer/时间戳。解析的脏活白拿,输出质量完全可控。 |
| B. 从零写解析器 | 控制力最强,但 org 语法庞大,v1 周期约两倍;放弃 |
| C. WASM 编译 Emacs 导出器 | 原生保真但二进制巨大、维护成本高;放弃 |

**已验证的关键事实**(2026-12-01,node 环境实测):
- org.js AST:标题是 `header` 节点,其文本为原始字符串(如 `"TODO [#A] Head :tag:"`)→
  转换层用正则拆出 TODO/优先级/标签,可行
- `#+BEGIN_SRC js` → `directive` 节点,`directiveName="src"`,`directiveRawValue="js"`
  (语言标记可直接喂给 highlight.js)
- 链接解析为 `link` 节点(有 children 装 description)
- **drawer 不被解析**,会变成普通文本行 → 需在解析前的预处理阶段从源码剥离
- checkbox `[ ]` 混在 listElement 文本里 → 转换层正则识别
- 表格单元格带尾部空格 → 转换层 trim
- `org` npm 包最后更新 2015 年,故 vendored 整包入库,发现问题就地修补

## 架构

```
org-viewer/
  manifest.json          MV3
  vendor/                org.js(整包)、highlight.js(常用语言子集)
  src/
    preprocess.js        源码预处理:剥离 drawer、提取 #+ 关键词、拆行级规则
    converter.js         AST → 语义化 HTML(核心)
    toc.js               由 AST 构建目录侧栏
    toolbar.js           共享工具栏 UI(切换/主题/目录)
    viewer.css           org-html-export 风格排版,明/暗主题
    render-page.js       内容脚本:file:// 与 raw URL 的全页渲染
    render-github.js     内容脚本:github.com blob 页预览面板
    popup/               action 弹窗:状态、手动渲染、file:// 权限引导
  test/
    fixtures/*.org       覆盖渲染清单各特性
    converter.test.js    node 单测(快照断言)
```

**全页渲染流程**(file:// 与 raw URL 共用):
读页面纯文本(Chrome 对 file:// 纯文本呈现为单个 `<pre>`)→ `preprocess` →
`Org.Parser.parse` → `converter` → 替换 document 内容为查看器(原文缓存于内存供切换)。

**GitHub blob 流程**:内容脚本在 blob 页(`github.com/*/*.org`)启动 → 从页面内嵌
payload 读取原始文本 → 渲染面板插到代码视图上方,提供「预览 | 代码」切换,**默认
展示渲染视图**,payload 读不到时显示降级提示。

**主题**:`prefers-color-scheme` 跟随系统 + 工具栏手动覆盖(存 `chrome.storage.local`)。

## 测试策略

- Node 单测:fixtures org 文件 → converter 输出快照,覆盖渲染清单全部特性
- 人工核对清单:`chrome://extensions` 加载未打包扩展,核对 file://、GitHub blob、
  raw URL 三条路径 + 明暗主题 + 切换无损
- 性能基准:>3000 行文档渲染 <100ms(node 侧跑 converter 计时)

## 风险与缓解

- **org.js 深层缺陷**:预处理层可改写源码再喂解析器;个别节点类型烂就绕过(改为
  B 方案局部实现该节点)
- **GitHub DOM/payload 变更**:面板注入做防御性读取,失败即降级提示,raw 路径不受影响
- **file:// 权限摩擦**:首次激活时展示带截图位置说明的引导

## 遗留给实现者的问题

- 扩展暂名 **Org Viewer**(上架前可改)
- `link` 节点的 URL 属性具体在 AST 哪个字段(实现时一次探查即可)
- GitHub blob payload 的确切 JSON 路径(实现时从真实页面探查,防御性编码)
- highlight.js 语言子集的具体取舍(默认带常用 ~30 种,控制包体)
- 时间戳高亮的具体配色(实现时对齐 org-html-export 观感)
