# Org Viewer

English | [简体中文](README.zh-CN.md)

A Chrome extension (Manifest V3) that renders org-mode documents as
formatted HTML — org-html-export quality, right in the browser.

## Why

Existing Chrome extensions render TODO keywords, priorities and tags as
plain text. Org Viewer renders the full document model: TODO state colors,
`[#A]` priorities, tags, numbered collapsible headings, tables with
alignment, definition lists, checkboxes, source blocks with syntax
highlighting, timestamps and more.

## Install (developer mode)

1. Clone or download this repository.
2. Open `chrome://extensions`, enable **Developer mode**.
3. Click **Load unpacked** and select the repository root.
4. For local files: in the extension's **Details** page, enable
   **Allow access to file URLs**.
5. Open any `.org` file — e.g. `test/fixtures/sample.org` from this repo.

## What it renders

| Feature | Rendering |
| --- | --- |
| Headings | numbered, collapsible sections, TOC |
| TODO / DONE states | custom `#+TODO:` sets, red/green coloring |
| Priorities `[#A]` | colored badges (A red, B yellow, C blue) |
| Tags `:tag:` | pill badges |
| Emphasis | `*bold*` `/italic/` `_underline_` `+strike+` `=code=` `~verb~` `_sub_` `^sup^` |
| Links / images | safe protocols only (`javascript:` downgraded), inline images |
| Lists | ordered/unordered/nested, `- [ ]` checkboxes, `term :: def` definition lists |
| Tables | header row detection, `<l>/<c>/<r>` column alignment |
| Blocks | `SRC` (highlight.js), `EXAMPLE`, `QUOTE`, `CENTER`, `VERSE` |
| Planning | `DEADLINE:` / `SCHEDULED:` timestamps highlighted |
| Document header | `#+TITLE` / `#+AUTHOR` / `#+DATE` / `#+EMAIL` |
| Drawers | `:PROPERTIES:` etc. hidden (preprocessed away) |

### The three entry points

- **Local files** — any `file:///*.org` page renders full-window.
- **Raw URLs** — `raw.githubusercontent.com/*.org` text pages render
  full-window.
- **GitHub blob pages** — a Preview/Code tabbed panel appears above the
  source view on `github.com/*/**.org` files. If GitHub's internal payload
  shape changes, the panel falls back to an "Open raw version" link.

### Viewer controls

- **Raw / Rendered** toggle — switch without losing state.
- **Dark / Light** — follows system preference, persisted via
  `chrome.storage.local`.
- **TOC** — collapsible table of contents sidebar.
- Print (`Ctrl+P`) outputs a clean document: no toolbar, no sidebar.

## Permissions

- `file:///*` — render local `.org` files (opt-in, see install step 4).
- `https://raw.githubusercontent.com/*` — render raw org files.
- `https://github.com/*` — inject the preview panel on blob pages.
- `storage` — remember your dark/light theme choice.

## Privacy

Org Viewer runs entirely in your browser. **Zero network requests, zero
analytics, zero tracking.** All libraries are vendored; your documents
never leave your machine.

## Development

No build step. Plain scripts + vendored dependencies.

```bash
npm test        # node --test "test/*.test.js"
```

Load `test/fixtures/sample.org` in Chrome after loading the extension to
see every feature rendered.

### Packaging for the Chrome Web Store

```powershell
git archive --format=zip --prefix=org-viewer/ -o org-viewer.zip HEAD
```

Upload the zip in the [developer dashboard](https://chrome.google.com/webstore/devconsole).
Everything ships: `manifest.json`, `vendor/`, `src/`.

## Project layout

```
manifest.json          MV3 manifest (content scripts + popup)
vendor/org.js          vendored org.js parser (with local patches)
vendor/hljs.min.js     vendored highlight.js 11.11.1
src/preprocess.js      CRLF/drawer/keyword normalization
src/converter.js       AST → HTML conversion core
src/toc.js             table-of-contents rendering
src/toolbar.js         toolbar + viewer assembly (mountViewer)
src/render-page.js     full-page entry (file:// + raw URLs)
src/render-github.js   GitHub blob panel entry
src/viewer.css         themes, typography, print styles
src/popup.html         extension popup (install guidance)
test/                  node:test suites + fixtures
```
