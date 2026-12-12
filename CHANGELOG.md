# Changelog

All notable changes to **Markdown Preview Customizer** will be documented in this file.

## [0.3.2] - 2026-12-11

### Fixed
- Marketplace page now shows Repository / Issues / Homepage links: the VSIX packager writes `repository`, `bugs`, `homepage`, `ExecutesCode`, and `ExtensionKind` into `extension.vsixmanifest`, and rewrites relative README image links to GitHub raw URLs when packaging.
- Serialized `ConfigService` configuration writes via a FIFO `SerialTaskQueue` to eliminate concurrent write races and premature flag resets.
- Anchored export save dialogs to the active workspace folder (or user home directory) and sanitized `custom:*` preset slugs in exported `.css` filenames.
- Localized the `'✓ Active'` QuickPick badge via `i18n.ts` and removed dangling `sourceMappingURL` comments from production builds.

### Added
- Cached active Markdown preview CSS in `ConfigService` with automatic invalidation on configuration, preset store, and workspace folder changes.
- Declared `capabilities.untrustedWorkspaces` in `package.json` to restrict workspace-level `customCss`, `styles`, and `preset` overrides in untrusted workspaces.
- Expanded Marketplace `keywords`, added Marketplace/License badges in `README.md`, pinned `@types/bun`, updated `.vscodeignore`, and added a GitHub Actions CI workflow (`.github/workflows/ci.yml`).

## [0.3.1] - 2026-12-09

### Changed
- Added GitHub repository metadata to `package.json`.

## [0.3.0] - 2026-12-09

### Added
- **Per-Preset JSON File Storage**: Moved custom presets out of `settings.json` into individual `.json` files inside VS Code's extension global storage (`<globalStorageUri>/presets/<slug>.json`) with live directory watching.
- **Automatic Legacy Migration**: Automatically migrates existing `markdownPreviewCustomizer.customPresets` from Global/Workspace `settings.json` into individual `.json` preset files and cleans up legacy entries.
- **Flexible Export & Import**: Added single-preset JSON export, Export All custom presets bundle (`markdown-preview-custom-presets.json`), multi-file JSON import (auto-detecting single preset, preset bundle, and theme override configs), and one-click **Open Custom Presets Folder**.
- **Marketplace Metadata**: Configured publisher `Jysume`, `galleryBanner`, `LICENSE.txt`, and `CHANGELOG.md`.

## [0.2.0] - 2026-12-09

### Added
- **Visual Theme Cover Gallery (`Themes` Tab)**: Miniature live-styled preview covers for all 10 built-in themes and custom presets, with `All / Dark / Light / Custom` filters, search, inline Rename/Delete, and a Create Custom Preset card.
- **Extension Marketplace Icon**: Added the Dracula Neon Emblem icon (`assets/icon.png`).

### Fixed
- Sequential `settings.json` write serialization to eliminate preset-switching races and workspace shadowing under Global scope.
- Light-theme polish for H1/H2 heading dividers and `.code-block-copy-button` when VS Code itself uses a dark workbench theme.
- Single-row Webview tab bar layout.

## [0.1.0] - 2026-12-08

### Added
- Initial release with visual customizer panel, Shadow DOM live preview sandbox, Click-to-Inspect, Dracula 1:1 preset + 9 popular built-in themes, Mermaid diagram styling (`scale`, layout font size, nodes, edges, clusters, sequence actors/notes), custom preset CRUD, raw CSS injection, and JSON/CSS export.
