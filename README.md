# Markdown Preview Customizer

[![Visual Studio Marketplace Version](https://img.shields.io/visual-studio-marketplace/v/Jysume.markdown-preview-customizer)](https://marketplace.visualstudio.com/items?itemName=Jysume.markdown-preview-customizer)
[![Visual Studio Marketplace Installs](https://img.shields.io/visual-studio-marketplace/i/Jysume.markdown-preview-customizer)](https://marketplace.visualstudio.com/items?itemName=Jysume.markdown-preview-customizer)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/Jysume/markdown-preview-customizer/blob/master/LICENSE.txt)

Visually customize VS Code's built-in Markdown preview appearance (colors, typography, headings, blockquotes, tables, nested list guides, `highlight.js` syntax highlighting, and custom raw CSS) with instant Shadow DOM live preview and two-way `settings.json` synchronization.

可视化自定义 VS Code 内置 Markdown 预览界面外观（全局配色、字体排版、H1–H6 标题、引用块、表格、嵌套列表参考线、`highlight.js` 语法高亮与自定义 CSS），支持 Shadow DOM 0ms 实时沙盒预览、点选定位与 `settings.json` 双向同步。

---

## Features / 核心特性

- **10 Built-in Presets (内置 10 套主流预设)**: Includes **Dracula**, **One Dark Pro**, **GitHub Dark**, **GitHub Light**, **Catppuccin Mocha**, **Catppuccin Latte**, **Tokyo Night**, **Nord**, **Solarized Light**, and **VS Code Default**.
- **Visual Theme Cover Gallery (可视化主题封面画廊)**: Browse miniature live-styled preview covers for Dark, Light, and Custom presets and switch themes with one click.
- **Visual Customizer Panel**: Split-pane editor with search filter, modified-only filter, Color + Alpha opacity picker, unit sliders, and font preset chips.
- **Custom Presets Stored as Individual `.json` Files (自定义预设独立文件存储)**: Create named presets from your current appearance, built-in themes, or blank; manage, rename, delete, and switch via the toolbar or Command Palette. Each custom preset is saved as its own `.json` file inside VS Code's extension global storage (`<globalStorageUri>/presets/<slug>.json`) to keep `settings.json` clean, with automatic migration from legacy `markdownPreviewCustomizer.customPresets`.
- **Mermaid Diagram Styling (Mermaid 图表自定义)**: Customize `.mermaid` containers, flowchart nodes, edges/arrows/labels, subgraphs, and sequence actors/notes with live SVG Click-to-Inspect in the sandbox.
- **Click-to-Inspect (点哪改哪)**: Click any element inside the live preview sandbox (heading, blockquote, table header, code comment, Mermaid node/edge/note, etc.) to jump straight to its style control.
- **Native VS Code Integration**: Injects styles cleanly via `markdown.markdownItPlugins` (`md.renderer.render`) — preserves scroll sync, diff gutters, code copy button, Frontmatter rendering, and Strict CSP compatibility.
- **Sparse `settings.json` Sync**: Only differences from the active preset (`dracula` or `vscode-default`) are written to User or Workspace `settings.json`. Use `""` to explicitly clear a preset rule back to VS Code's default.
- **Import / Export & Presets Folder (自由导出/导入与目录直达)**: Export individual custom presets, export all custom presets as a bundle, import single/bundle/override JSON files (multi-select supported), open the extension presets folder directly in your OS file explorer, or export a standalone `.css` stylesheet.
- **EN / 简体中文**: Follows VS Code display language automatically.

---

## Commands / 命令列表

- `Markdown Preview: Open Appearance Customizer` (`markdownPreviewCustomizer.openCustomizer`)
- `Markdown Preview: Switch Appearance Preset` (`markdownPreviewCustomizer.switchPreset`)
- `Markdown Preview: Save Current Style as New Preset` (`markdownPreviewCustomizer.createPreset`)
- `Markdown Preview: Delete Custom Preset` (`markdownPreviewCustomizer.deletePreset`)
- `Markdown Preview: Toggle Custom Appearance` (`markdownPreviewCustomizer.toggleEnabled`)
- `Markdown Preview: Export Active CSS` (`markdownPreviewCustomizer.exportCss`)
- `Markdown Preview: Export Custom Presets JSON` (`markdownPreviewCustomizer.exportPreset`)
- `Markdown Preview: Import Theme or Custom Presets JSON` (`markdownPreviewCustomizer.importPresets`)
- `Markdown Preview: Open Custom Presets Folder` (`markdownPreviewCustomizer.openPresetsFolder`)
- `Markdown Preview: Reset Custom Overrides` (`markdownPreviewCustomizer.resetOverrides`)

> **Tip / 提示**: If you previously installed a static CSS injection extension (such as `local-md-dracula`), disable or uninstall it first so its `!important` rules do not override your dynamic customizations.

---

## Development & Packaging / 开发与打包

```powershell
bun install
bun run typecheck
bun test
bun run build
bun run package
```

Install the generated `.vsix` package:

```powershell
code --install-extension markdown-preview-customizer-0.3.2.vsix
```
