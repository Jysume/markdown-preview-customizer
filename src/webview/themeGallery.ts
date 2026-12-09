import { getBuiltInPresetLabel, t } from '../shared/i18n';
import { PRESETS, PRESET_IDS } from '../shared/presets';
import type {
  BuiltInPresetId,
  CustomPresetMap,
  Locale,
  MarkdownThemeConfig,
  PresetId,
} from '../shared/types';

export type GalleryFilter = 'all' | 'dark' | 'light' | 'custom';

export const BUILT_IN_PRESET_MODE: Record<BuiltInPresetId, 'dark' | 'light' | 'auto'> = {
  dracula: 'dark',
  'one-dark-pro': 'dark',
  'github-dark': 'dark',
  'github-light': 'light',
  'catppuccin-mocha': 'dark',
  'catppuccin-latte': 'light',
  'tokyo-night': 'dark',
  nord: 'dark',
  'solarized-light': 'light',
  'vscode-default': 'auto',
};

export interface RenderThemeGalleryOptions {
  locale: Locale;
  activePreset: PresetId;
  customPresets: CustomPresetMap;
  filter: GalleryFilter;
  searchQuery: string;
  onChangeFilter: (filter: GalleryFilter) => void;
  onSelectPreset: (presetId: PresetId) => void;
  onCreatePreset: () => void;
  onRenamePreset: (presetId: string) => void;
  onDeletePreset: (presetId: string, name: string) => void;
  onExportPreset: (presetId: string) => void;
  onExportAllPresets: () => void;
  onOpenPresetsFolder: () => void;
}

function createEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function buildMiniCover(
  id: PresetId,
  theme: MarkdownThemeConfig,
  isAuto: boolean
): HTMLElement {
  const cover = createEl('div', 'mpc-theme-cover');

  if (isAuto) {
    cover.classList.add('mpc-theme-cover-auto');
    const split = createEl('div', 'mpc-cover-split');

    const darkHalf = createEl('div', 'mpc-cover-half mpc-cover-half-dark');
    darkHalf.appendChild(createEl('span', 'mpc-cover-half-h1', '# Dark'));
    darkHalf.appendChild(createEl('span', 'mpc-cover-half-line'));
    darkHalf.appendChild(createEl('span', 'mpc-cover-half-code', 'code()'));

    const lightHalf = createEl('div', 'mpc-cover-half mpc-cover-half-light');
    lightHalf.appendChild(createEl('span', 'mpc-cover-half-h1', '# Light'));
    lightHalf.appendChild(createEl('span', 'mpc-cover-half-line'));
    lightHalf.appendChild(createEl('span', 'mpc-cover-half-code', 'code()'));

    split.appendChild(darkHalf);
    split.appendChild(lightHalf);
    cover.appendChild(split);
    return cover;
  }

  const bg = theme.colors?.background ?? '#1e1e1e';
  const fg = theme.colors?.foreground ?? '#cccccc';
  const h1 = theme.headings?.h1 ?? fg;
  const h2 = theme.headings?.h2 ?? h1;
  const hideBorder = theme.headings?.hideBorderBottom === true;
  const borderCol = theme.table?.borderColor ?? theme.elements?.hrColor ?? 'rgba(128,128,128,0.3)';
  const strongCol = theme.inline?.strongColor ?? fg;
  const linkCol = theme.inline?.linkColor ?? h1;
  const inlineBg = theme.code?.inlineBackground ?? 'rgba(128,128,128,0.22)';
  const inlineFg = theme.code?.inlineColor ?? fg;
  const bqBorder = theme.blockquote?.borderColor ?? h1;
  const bqBg = theme.blockquote?.background ?? 'rgba(128,128,128,0.12)';
  const codeBg = theme.code?.blockBackground ?? 'rgba(0,0,0,0.25)';
  const kwCol = theme.syntax?.keyword ?? h1;
  const fnCol = theme.syntax?.function ?? h2;
  const strCol = theme.syntax?.string ?? strongCol;
  const cmtCol = theme.syntax?.comment ?? borderCol;
  const mmdBg = theme.mermaid?.nodeBackground ?? inlineBg;
  const mmdBorder = theme.mermaid?.nodeBorderColor ?? h1;
  const mmdEdge = theme.mermaid?.edgeColor ?? linkCol;

  cover.style.backgroundColor = bg;
  cover.style.color = fg;
  cover.style.borderBottomColor = borderCol;
  cover.dataset.presetId = id;

  // Top miniature markdown document
  const doc = createEl('div', 'mpc-cover-doc');

  const h1El = createEl('div', 'mpc-cover-h1', '# Heading 1');
  h1El.style.color = h1;
  if (!hideBorder) {
    h1El.style.borderBottom = `1px solid ${borderCol}`;
  }
  doc.appendChild(h1El);

  const h2El = createEl('div', 'mpc-cover-h2', '## Subheading');
  h2El.style.color = h2;
  doc.appendChild(h2El);

  const textRow = createEl('div', 'mpc-cover-text-row');
  const boldChip = createEl('span', 'mpc-cover-pill', 'bold');
  boldChip.style.color = strongCol;
  const linkChip = createEl('span', 'mpc-cover-pill', 'link');
  linkChip.style.color = linkCol;
  const codeChip = createEl('span', 'mpc-cover-inline-code', 'fn()');
  codeChip.style.backgroundColor = inlineBg;
  codeChip.style.color = inlineFg;
  textRow.append(boldChip, linkChip, codeChip);
  doc.appendChild(textRow);

  const bqEl = createEl('div', 'mpc-cover-bq');
  bqEl.style.borderLeftColor = bqBorder;
  bqEl.style.backgroundColor = bqBg;
  const bqBar = createEl('span', 'mpc-cover-bar');
  bqBar.style.backgroundColor = theme.blockquote?.color ?? fg;
  bqEl.appendChild(bqBar);
  doc.appendChild(bqEl);

  // Bottom mini code + mermaid preview row
  const bottomRow = createEl('div', 'mpc-cover-bottom-row');

  const codeBox = createEl('div', 'mpc-cover-codebox');
  codeBox.style.backgroundColor = codeBg;
  codeBox.style.borderColor = theme.code?.blockBorderColor ?? borderCol;

  const lines: Array<[string, string]> = [
    ['65%', cmtCol],
    ['85%', kwCol],
    ['70%', fnCol],
    ['55%', strCol],
  ];
  for (const [w, col] of lines) {
    const ln = createEl('span', 'mpc-cover-codeline');
    ln.style.width = w;
    ln.style.backgroundColor = col;
    codeBox.appendChild(ln);
  }

  const mmdBox = createEl('div', 'mpc-cover-mmd');
  mmdBox.style.backgroundColor = theme.mermaid?.background ?? codeBg;
  mmdBox.style.borderColor = theme.mermaid?.borderColor ?? borderCol;

  const n1 = createEl('span', 'mpc-cover-mmd-node', 'A');
  n1.style.backgroundColor = mmdBg;
  n1.style.borderColor = mmdBorder;
  n1.style.color = theme.mermaid?.nodeTextColor ?? fg;

  const arrow = createEl('span', 'mpc-cover-mmd-arrow', '→');
  arrow.style.color = mmdEdge;

  const n2 = createEl('span', 'mpc-cover-mmd-node', 'B');
  n2.style.backgroundColor = mmdBg;
  n2.style.borderColor = mmdBorder;
  n2.style.color = theme.mermaid?.nodeTextColor ?? fg;

  mmdBox.append(n1, arrow, n2);

  bottomRow.append(codeBox, mmdBox);
  doc.appendChild(bottomRow);
  cover.appendChild(doc);

  return cover;
}

function buildPaletteDots(theme: MarkdownThemeConfig): HTMLElement {
  const wrap = createEl('div', 'mpc-palette-dots');
  const swatches = [
    theme.colors?.background,
    theme.headings?.h1,
    theme.headings?.h2,
    theme.syntax?.keyword,
    theme.syntax?.string,
  ].filter((c): c is string => typeof c === 'string' && c.trim().length > 0);

  for (const color of swatches) {
    const dot = createEl('span', 'mpc-palette-dot');
    dot.style.backgroundColor = color;
    dot.title = color;
    wrap.appendChild(dot);
  }
  return wrap;
}

export function renderThemeGallery(
  container: HTMLElement,
  opts: RenderThemeGalleryOptions
): void {
  const loc = opts.locale;
  const header = createEl('div', 'mpc-gallery-header');
  header.appendChild(createEl('p', 'mpc-hint-text', t(loc, 'gallerySubtitle')));

  const controlsRow = createEl('div', 'mpc-gallery-controls-row');
  const filterRow = createEl('div', 'mpc-gallery-filters');
  const filters: Array<{ id: GalleryFilter; label: string }> = [
    { id: 'all', label: t(loc, 'galleryFilterAll') },
    { id: 'dark', label: t(loc, 'galleryFilterDark') },
    { id: 'light', label: t(loc, 'galleryFilterLight') },
    { id: 'custom', label: t(loc, 'galleryFilterCustom') },
  ];
  for (const f of filters) {
    const btn = createEl('button', `mpc-pill-btn ${opts.filter === f.id ? 'active' : ''}`, f.label);
    btn.type = 'button';
    btn.addEventListener('click', () => opts.onChangeFilter(f.id));
    filterRow.appendChild(btn);
  }

  const actionsRow = createEl('div', 'mpc-gallery-actions');
  const folderBtn = createEl('button', 'mpc-btn', `📂 ${t(loc, 'btnOpenPresetsFolder')}`);
  folderBtn.type = 'button';
  folderBtn.title = t(loc, 'hintPresetsStoredInFolder');
  folderBtn.addEventListener('click', opts.onOpenPresetsFolder);
  actionsRow.appendChild(folderBtn);

  if (Object.keys(opts.customPresets).length > 0) {
    const exportAllBtn = createEl('button', 'mpc-btn', `⬇ ${t(loc, 'btnExportAllPresets')}`);
    exportAllBtn.type = 'button';
    exportAllBtn.addEventListener('click', opts.onExportAllPresets);
    actionsRow.appendChild(exportAllBtn);
  }

  controlsRow.append(filterRow, actionsRow);
  header.appendChild(controlsRow);
  container.appendChild(header);

  const grid = createEl('div', 'mpc-gallery-grid');
  const q = opts.searchQuery.trim().toLowerCase();

  interface GalleryItem {
    id: PresetId;
    name: string;
    mode: 'dark' | 'light' | 'auto' | 'custom';
    theme: MarkdownThemeConfig;
    isCustom: boolean;
  }

  const items: GalleryItem[] = [];

  for (const id of PRESET_IDS) {
    const mode = BUILT_IN_PRESET_MODE[id];
    if (opts.filter === 'custom') continue;
    if (opts.filter === 'dark' && mode !== 'dark') continue;
    if (opts.filter === 'light' && mode !== 'light') continue;

    const name = getBuiltInPresetLabel(loc, id);
    if (q && !`${id} ${name} ${mode}`.toLowerCase().includes(q)) continue;

    items.push({
      id,
      name,
      mode,
      theme: PRESETS[id],
      isCustom: false,
    });
  }

  for (const [id, entry] of Object.entries(opts.customPresets)) {
    if (opts.filter === 'dark' || opts.filter === 'light') continue;
    if (q && !`${id} ${entry.name} custom`.toLowerCase().includes(q)) continue;

    items.push({
      id,
      name: entry.name,
      mode: 'custom',
      theme: entry.styles,
      isCustom: true,
    });
  }

  for (const item of items) {
    const isActive = opts.activePreset === item.id;
    const card = createEl('div', `mpc-theme-card ${isActive ? 'active' : ''}`);
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.addEventListener('click', () => opts.onSelectPreset(item.id));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        opts.onSelectPreset(item.id);
      }
    });

    card.appendChild(
      buildMiniCover(item.id, item.theme, item.id === 'vscode-default')
    );

    const footer = createEl('div', 'mpc-theme-card-footer');
    const titleRow = createEl('div', 'mpc-theme-card-title-row');
    titleRow.appendChild(createEl('span', 'mpc-theme-card-name', item.name));

    const badgeKey =
      item.mode === 'dark'
        ? 'badgeDark'
        : item.mode === 'light'
          ? 'badgeLight'
          : item.mode === 'custom'
            ? 'badgeCustom'
            : 'badgeAuto';
    titleRow.appendChild(
      createEl('span', `mpc-mode-badge mode-${item.mode}`, t(loc, badgeKey))
    );
    footer.appendChild(titleRow);

    const metaRow = createEl('div', 'mpc-theme-card-meta-row');
    metaRow.appendChild(buildPaletteDots(item.theme));

    const rightActions = createEl('div', 'mpc-theme-card-actions');
    if (isActive) {
      rightActions.appendChild(
        createEl('span', 'mpc-active-chip', `✓ ${t(loc, 'badgeActive')}`)
      );
    }
    if (item.isCustom) {
      const exportBtn = createEl('button', 'mpc-icon-btn', '⬇');
      exportBtn.type = 'button';
      exportBtn.title = t(loc, 'btnExportPreset');
      exportBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        opts.onExportPreset(item.id);
      });

      const renameBtn = createEl('button', 'mpc-icon-btn', '✎');
      renameBtn.type = 'button';
      renameBtn.title = t(loc, 'btnRenamePreset');
      renameBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        opts.onRenamePreset(item.id);
      });

      const delBtn = createEl('button', 'mpc-icon-btn mpc-danger-btn', '🗑');
      delBtn.type = 'button';
      delBtn.title = t(loc, 'btnDeletePreset');
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        opts.onDeletePreset(item.id, item.name);
      });

      rightActions.append(exportBtn, renameBtn, delBtn);
    }

    metaRow.appendChild(rightActions);
    footer.appendChild(metaRow);
    card.appendChild(footer);
    grid.appendChild(card);
  }

  if (opts.filter === 'all' || opts.filter === 'custom') {
    const createCard = createEl('button', 'mpc-theme-card mpc-theme-card-create');
    createCard.type = 'button';
    createCard.addEventListener('click', opts.onCreatePreset);
    createCard.appendChild(createEl('span', 'mpc-create-plus', '+'));
    createCard.appendChild(createEl('span', 'mpc-create-title', t(loc, 'cardCreateNewTitle')));
    createCard.appendChild(createEl('span', 'mpc-create-desc', t(loc, 'cardCreateNewDesc')));
    grid.appendChild(createCard);
  }

  if (grid.children.length === 0) {
    container.appendChild(createEl('div', 'mpc-empty-state', t(loc, 'emptySearchResult')));
  } else {
    container.appendChild(grid);
  }
}
