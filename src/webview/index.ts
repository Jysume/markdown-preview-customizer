import { generatePreviewCss } from '../shared/cssGenerator';
import { getBuiltInPresetLabel, t } from '../shared/i18n';
import {
  PRESET_IDS,
  getPresetDefinition,
  isBuiltInPresetId,
} from '../shared/presets';
import {
  computeOverrides,
  countOverrides,
  getNestedValue,
  resolveTheme,
  setNestedValue,
} from '../shared/themeUtils';
import type {
  ConfigTargetScope,
  CreatePresetSource,
  CustomizerState,
  ExtensionToWebviewMessage,
  Locale,
  MarkdownThemeConfig,
  PresetId,
  WebviewToExtensionMessage,
} from '../shared/types';
import { createFieldElement } from './controls';
import { FIELD_SCHEMAS, TABS, type FieldSchema, type TabId } from './schema';
import { PreviewSandbox } from './previewSandbox';
import { renderThemeGallery, type GalleryFilter } from './themeGallery';

declare function acquireVsCodeApi(): {
  postMessage: (msg: WebviewToExtensionMessage) => void;
};

const vscode = acquireVsCodeApi();

class CustomizerApp {
  private state: CustomizerState | null = null;
  private activeTab: TabId = 'themes';
  private galleryFilter: GalleryFilter = 'all';
  private searchQuery = '';
  private modifiedOnly = false;
  private inspectMode = true;
  private syncTimer: ReturnType<typeof setTimeout> | undefined;
  private pendingPatch: {
    enabled?: boolean;
    preset?: PresetId;
    overrides?: MarkdownThemeConfig;
    customCss?: string;
  } = {};
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  private localRevision = 0;

  private readonly root: HTMLElement;
  private toolbarEl!: HTMLElement;
  private tabsEl!: HTMLElement;
  private controlsScrollEl!: HTMLElement;
  private inspectBadgeEl!: HTMLElement;
  private disabledBannerEl!: HTMLElement;
  private toastEl!: HTMLElement;
  private sandbox!: PreviewSandbox;

  constructor(root: HTMLElement) {
    this.root = root;
    this.buildShell();
    this.bindGlobalMessages();
    vscode.postMessage({ type: 'ready' });
  }

  private buildShell(): void {
    this.root.innerHTML = '';

    const app = document.createElement('div');
    app.className = 'mpc-app';

    this.toolbarEl = document.createElement('header');
    this.toolbarEl.className = 'mpc-toolbar';

    const main = document.createElement('div');
    main.className = 'mpc-main';

    // Left panel
    const leftPane = document.createElement('section');
    leftPane.className = 'mpc-left-pane';

    const filterBar = document.createElement('div');
    filterBar.className = 'mpc-filter-bar';

    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'mpc-input mpc-search-input';
    searchInput.id = 'mpc-search-input';
    searchInput.addEventListener('input', () => {
      this.searchQuery = searchInput.value.trim().toLowerCase();
      this.renderControls();
    });

    const modifiedPill = document.createElement('button');
    modifiedPill.type = 'button';
    modifiedPill.className = 'mpc-pill-btn';
    modifiedPill.id = 'mpc-modified-filter';
    modifiedPill.addEventListener('click', () => {
      this.modifiedOnly = !this.modifiedOnly;
      modifiedPill.classList.toggle('active', this.modifiedOnly);
      this.renderControls();
    });

    filterBar.appendChild(searchInput);
    filterBar.appendChild(modifiedPill);

    this.tabsEl = document.createElement('nav');
    this.tabsEl.className = 'mpc-tabs';
    this.tabsEl.addEventListener(
      'wheel',
      (e) => {
        if (
          Math.abs(e.deltaY) > Math.abs(e.deltaX) &&
          this.tabsEl.scrollWidth > this.tabsEl.clientWidth
        ) {
          e.preventDefault();
          this.tabsEl.scrollLeft += e.deltaY;
        }
      },
      { passive: false }
    );

    this.controlsScrollEl = document.createElement('div');
    this.controlsScrollEl.className = 'mpc-controls-scroll';

    leftPane.appendChild(filterBar);
    leftPane.appendChild(this.tabsEl);
    leftPane.appendChild(this.controlsScrollEl);

    // Right panel (Live Sandbox)
    const rightPane = document.createElement('section');
    rightPane.className = 'mpc-right-pane';

    const previewHeader = document.createElement('div');
    previewHeader.className = 'mpc-preview-header';

    const previewTitleWrap = document.createElement('div');
    previewTitleWrap.className = 'mpc-preview-title-wrap';
    const previewTitle = document.createElement('span');
    previewTitle.className = 'mpc-preview-title';
    previewTitle.id = 'mpc-preview-title';
    this.inspectBadgeEl = document.createElement('span');
    this.inspectBadgeEl.className = 'mpc-inspect-badge';
    previewTitleWrap.appendChild(previewTitle);
    previewTitleWrap.appendChild(this.inspectBadgeEl);

    const inspectToggleBtn = document.createElement('button');
    inspectToggleBtn.type = 'button';
    inspectToggleBtn.className = 'mpc-pill-btn active';
    inspectToggleBtn.id = 'mpc-inspect-toggle';
    inspectToggleBtn.addEventListener('click', () => {
      this.inspectMode = !this.inspectMode;
      inspectToggleBtn.classList.toggle('active', this.inspectMode);
      this.sandbox.setInspectEnabled(this.inspectMode);
    });

    previewHeader.appendChild(previewTitleWrap);
    previewHeader.appendChild(inspectToggleBtn);

    this.disabledBannerEl = document.createElement('div');
    this.disabledBannerEl.className = 'mpc-disabled-banner hidden';

    const sandboxHost = document.createElement('div');
    sandboxHost.className = 'mpc-sandbox-host';

    rightPane.appendChild(previewHeader);
    rightPane.appendChild(this.disabledBannerEl);
    rightPane.appendChild(sandboxHost);

    main.appendChild(leftPane);
    main.appendChild(rightPane);

    this.toastEl = document.createElement('div');
    this.toastEl.className = 'mpc-toast hidden';

    app.appendChild(this.toolbarEl);
    app.appendChild(main);
    app.appendChild(this.toastEl);
    this.root.appendChild(app);

    this.sandbox = new PreviewSandbox(
      sandboxHost,
      (fieldPath) => this.handleInspectSelect(fieldPath),
      (fieldPath) => this.handleInspectHover(fieldPath)
    );
  }

  private bindGlobalMessages(): void {
    window.addEventListener('message', (event: MessageEvent<ExtensionToWebviewMessage>) => {
      const msg = event.data;
      if (!msg) return;
      if (msg.type === 'syncState') {
        this.state = msg.state;
        this.localRevision = Math.max(this.localRevision, msg.state.revision);
        this.renderAll();
      } else if (msg.type === 'toast') {
        this.showToast(msg.level, msg.message);
      }
    });
  }

  private renderAll(): void {
    if (!this.state) return;
    const loc = this.state.locale;

    const searchInput = document.getElementById('mpc-search-input') as HTMLInputElement | null;
    if (searchInput) {
      searchInput.placeholder = t(loc, 'searchPlaceholder');
    }
    const modBtn = document.getElementById('mpc-modified-filter');
    if (modBtn) {
      modBtn.textContent = t(loc, 'filterModifiedOnly');
      modBtn.classList.toggle('active', this.modifiedOnly);
    }
    const previewTitle = document.getElementById('mpc-preview-title');
    if (previewTitle) {
      previewTitle.textContent = t(loc, 'previewHeaderTitle');
    }
    const inspectBtn = document.getElementById('mpc-inspect-toggle');
    if (inspectBtn) {
      inspectBtn.textContent = t(loc, 'inspectModeLabel');
      inspectBtn.title = t(loc, 'inspectModeHint');
    }
    this.disabledBannerEl.textContent = t(loc, 'previewDisabledHint');
    this.disabledBannerEl.classList.toggle('hidden', this.state.enabled);

    this.renderToolbar();
    this.renderTabs();
    this.renderControls();
    this.updateSandbox();
  }

  private renderToolbar(): void {
    if (!this.state) return;
    const st = this.state;
    const loc = st.locale;
    this.toolbarEl.innerHTML = '';

    // Left group: Enable toggle, Preset selector, Scope selector, Override badge
    const left = document.createElement('div');
    left.className = 'mpc-toolbar-group';

    const enableWrap = document.createElement('label');
    enableWrap.className = 'mpc-enable-toggle';
    const enableCb = document.createElement('input');
    enableCb.type = 'checkbox';
    enableCb.checked = st.enabled;
    enableCb.addEventListener('change', () => {
      this.mutateState((s) => ({ ...s, enabled: enableCb.checked }), true);
    });
    const enableSpan = document.createElement('span');
    enableSpan.textContent = t(loc, 'enabledLabel');
    enableWrap.appendChild(enableCb);
    enableWrap.appendChild(enableSpan);
    left.appendChild(enableWrap);

    const presetSelect = document.createElement('select');
    presetSelect.className = 'mpc-select';
    presetSelect.title = t(loc, 'presetLabel');

    const builtInGroup = document.createElement('optgroup');
    builtInGroup.label = t(loc, 'presetGroupBuiltIn');
    for (const id of PRESET_IDS) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = getBuiltInPresetLabel(loc, id);
      opt.selected = id === st.preset;
      builtInGroup.appendChild(opt);
    }
    presetSelect.appendChild(builtInGroup);

    const customEntries = Object.entries(st.customPresets);
    if (customEntries.length > 0) {
      const customGroup = document.createElement('optgroup');
      customGroup.label = t(loc, 'presetGroupCustom');
      for (const [id, entry] of customEntries) {
        const opt = document.createElement('option');
        opt.value = id;
        opt.textContent = entry.name;
        opt.selected = id === st.preset;
        customGroup.appendChild(opt);
      }
      presetSelect.appendChild(customGroup);
    }

    presetSelect.addEventListener('change', () => {
      const nextPreset = presetSelect.value as PresetId;
      this.selectPreset(nextPreset);
    });
    left.appendChild(presetSelect);

    const newPresetBtn = document.createElement('button');
    newPresetBtn.type = 'button';
    newPresetBtn.className = 'mpc-btn';
    newPresetBtn.textContent = t(loc, 'btnNewPreset');
    newPresetBtn.addEventListener('click', () => this.openPresetModal('create'));
    left.appendChild(newPresetBtn);

    if (customEntries.length > 0) {
      const manageBtn = document.createElement('button');
      manageBtn.type = 'button';
      manageBtn.className = 'mpc-btn';
      manageBtn.textContent = t(loc, 'btnManagePresets');
      manageBtn.addEventListener('click', () => this.openManagePresetsModal());
      left.appendChild(manageBtn);
    }

    if (!isBuiltInPresetId(st.preset) && st.customPresets[st.preset]) {
      const savedEntry = st.customPresets[st.preset];
      const hasUnsaved =
        countOverrides(st.overrides) > 0 ||
        st.customCss !== (savedEntry.customCss ?? '');

      const savePresetBtn = document.createElement('button');
      savePresetBtn.type = 'button';
      savePresetBtn.className = `mpc-btn ${hasUnsaved ? 'mpc-btn-primary' : ''}`;
      savePresetBtn.textContent = t(loc, 'btnSaveToPreset');
      savePresetBtn.addEventListener('click', () => {
        vscode.postMessage({ type: 'updateCustomPreset', id: st.preset });
      });
      left.appendChild(savePresetBtn);

      const renameBtn = document.createElement('button');
      renameBtn.type = 'button';
      renameBtn.className = 'mpc-btn';
      renameBtn.textContent = `✎ ${t(loc, 'btnRenamePreset')}`;
      renameBtn.title = t(loc, 'btnRenamePreset');
      renameBtn.addEventListener('click', () => this.openPresetModal('rename', st.preset));
      left.appendChild(renameBtn);

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'mpc-btn mpc-btn-danger';
      deleteBtn.textContent = `🗑 ${t(loc, 'btnDeletePreset')}`;
      deleteBtn.title = t(loc, 'btnDeletePreset');
      deleteBtn.addEventListener('click', () => {
        this.openDeleteConfirmModal(st.preset, savedEntry.name);
      });
      left.appendChild(deleteBtn);
    }

    // Scope switcher
    const scopeSelect = document.createElement('select');
    scopeSelect.className = 'mpc-select';
    scopeSelect.title = st.hasWorkspace
      ? t(loc, 'scopeLabel')
      : t(loc, 'scopeNoWorkspaceTitle');

    const globalOpt = document.createElement('option');
    globalOpt.value = 'global';
    globalOpt.textContent = t(loc, 'scopeGlobal');
    globalOpt.selected = st.scope === 'global';
    scopeSelect.appendChild(globalOpt);

    const wsOpt = document.createElement('option');
    wsOpt.value = 'workspace';
    wsOpt.textContent = t(loc, 'scopeWorkspace');
    wsOpt.disabled = !st.hasWorkspace;
    wsOpt.selected = st.scope === 'workspace';
    scopeSelect.appendChild(wsOpt);

    scopeSelect.addEventListener('change', () => {
      vscode.postMessage({
        type: 'setScope',
        scope: scopeSelect.value as ConfigTargetScope,
      });
    });
    left.appendChild(scopeSelect);

    const overrideCount = countOverrides(st.overrides);
    const badge = document.createElement('span');
    badge.className = `mpc-count-badge ${overrideCount > 0 ? 'has-overrides' : ''}`;
    badge.textContent =
      overrideCount > 0
        ? t(loc, 'overridesBadge', { count: overrideCount })
        : t(loc, 'overridesNone');
    left.appendChild(badge);

    // Right group: action buttons
    const right = document.createElement('div');
    right.className = 'mpc-toolbar-group';

    const addBtn = (
      label: string,
      onClick: () => void,
      variant: 'secondary' | 'primary' = 'secondary'
    ) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mpc-btn ${variant === 'primary' ? 'mpc-btn-primary' : ''}`;
      btn.textContent = label;
      btn.addEventListener('click', onClick);
      right.appendChild(btn);
    };

    addBtn(t(loc, 'btnResetOverrides'), () => vscode.postMessage({ type: 'resetOverrides' }));
    addBtn(t(loc, 'btnImportJson'), () => vscode.postMessage({ type: 'importJson' }));
    addBtn(t(loc, 'btnExportJson'), () => vscode.postMessage({ type: 'exportJson' }));
    addBtn(t(loc, 'btnExportCss'), () => vscode.postMessage({ type: 'exportCss' }));
    addBtn(t(loc, 'btnOpenSettings'), () => vscode.postMessage({ type: 'openSettingsJson' }));
    addBtn(
      t(loc, 'btnOpenPreview'),
      () => vscode.postMessage({ type: 'openMarkdownPreview' }),
      'primary'
    );

    this.toolbarEl.appendChild(left);
    this.toolbarEl.appendChild(right);
  }

  private renderTabs(): void {
    if (!this.state) return;
    const loc = this.state.locale;
    this.tabsEl.innerHTML = '';

    for (const tab of TABS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mpc-tab ${this.activeTab === tab.id ? 'active' : ''}`;
      btn.textContent = t(loc, tab.labelKey);
      btn.addEventListener('click', () => {
        this.activeTab = tab.id;
        this.renderTabs();
        this.renderControls();
      });
      this.tabsEl.appendChild(btn);
    }
  }

  private renderControls(): void {
    if (!this.state) return;
    const st = this.state;
    const loc = st.locale;
    this.controlsScrollEl.innerHTML = '';

    if (this.activeTab === 'themes' && !this.modifiedOnly) {
      renderThemeGallery(this.controlsScrollEl, {
        locale: loc,
        activePreset: st.preset,
        customPresets: st.customPresets,
        filter: this.galleryFilter,
        searchQuery: this.searchQuery,
        onChangeFilter: (filter) => {
          this.galleryFilter = filter;
          this.renderControls();
        },
        onSelectPreset: (id) => this.selectPreset(id),
        onCreatePreset: () => this.openPresetModal('create'),
        onRenamePreset: (id) => this.openPresetModal('rename', id),
        onDeletePreset: (id, name) => this.openDeleteConfirmModal(id, name),
        onExportPreset: (id) => vscode.postMessage({ type: 'exportPreset', id }),
        onExportAllPresets: () => vscode.postMessage({ type: 'exportAllPresets' }),
        onOpenPresetsFolder: () => vscode.postMessage({ type: 'openPresetsFolder' }),
      });
      return;
    }

    if (this.activeTab === 'customCss' && !this.searchQuery && !this.modifiedOnly) {
      this.renderCustomCssTab(st, loc);
      return;
    }

    const presetBase = resolveTheme(st.preset, {}, st.customPresets);
    const isFiltering = this.searchQuery.length > 0 || this.modifiedOnly;

    const matchingFields = FIELD_SCHEMAS.filter((field) => {
      if (!isFiltering && field.tab !== this.activeTab) {
        return false;
      }

      const isOverridden = getNestedValue(st.overrides, field.path) !== undefined;
      if (this.modifiedOnly && !isOverridden) {
        return false;
      }

      if (this.searchQuery) {
        const label = t(loc, field.labelKey).toLowerCase();
        const desc = t(loc, field.descKey).toLowerCase();
        const hay = `${field.path} ${label} ${desc} ${field.keywords.join(' ')}`.toLowerCase();
        if (!hay.includes(this.searchQuery)) {
          return false;
        }
      }

      return true;
    });

    if (matchingFields.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mpc-empty-state';
      empty.textContent = this.modifiedOnly
        ? t(loc, 'emptyModifiedResult')
        : t(loc, 'emptySearchResult');
      this.controlsScrollEl.appendChild(empty);
      return;
    }

    // Group by sectionKey preserving declaration order
    const sections = new Map<string, FieldSchema[]>();
    for (const field of matchingFields) {
      const list = sections.get(field.sectionKey) ?? [];
      list.push(field);
      sections.set(field.sectionKey, list);
    }

    for (const [sectionKey, fields] of sections.entries()) {
      const sectionEl = document.createElement('div');
      sectionEl.className = 'mpc-section';

      const heading = document.createElement('h3');
      heading.className = 'mpc-section-title';
      heading.textContent = t(loc, sectionKey as FieldSchema['sectionKey']);
      sectionEl.appendChild(heading);

      const grid = document.createElement('div');
      grid.className = 'mpc-fields-grid';

      for (const field of fields) {
        const effectiveValue = getNestedValue(st.resolved, field.path);
        const presetValue = getNestedValue(presetBase, field.path);
        const isOverridden = getNestedValue(st.overrides, field.path) !== undefined;

        const fieldEl = createFieldElement(field, {
          locale: loc,
          effectiveValue,
          presetValue,
          isOverridden,
          onChange: (newVal) => {
            this.handleFieldChange(field, newVal);
          },
          onResetToPreset: () => {
            this.handleFieldReset(field.path);
          },
          onClearToDefault: () => {
            this.handleFieldChange(field, '');
          },
        });
        grid.appendChild(fieldEl);
      }

      sectionEl.appendChild(grid);
      this.controlsScrollEl.appendChild(sectionEl);
    }
  }

  private renderCustomCssTab(st: CustomizerState, loc: Locale): void {
    const editorSec = document.createElement('div');
    editorSec.className = 'mpc-section';

    const editorTitle = document.createElement('h3');
    editorTitle.className = 'mpc-section-title';
    editorTitle.textContent = t(loc, 'secCustomCssEditor');
    editorSec.appendChild(editorTitle);

    const hint = document.createElement('p');
    hint.className = 'mpc-hint-text';
    hint.textContent = t(loc, 'customCssHint');
    editorSec.appendChild(hint);

    const textarea = document.createElement('textarea');
    textarea.className = 'mpc-css-textarea';
    textarea.rows = 10;
    textarea.spellcheck = false;
    textarea.placeholder = t(loc, 'customCssPlaceholder');
    textarea.value = st.customCss;

    const previewSec = document.createElement('div');
    previewSec.className = 'mpc-section';

    const previewHeader = document.createElement('div');
    previewHeader.className = 'mpc-section-row';
    const previewTitle = document.createElement('h3');
    previewTitle.className = 'mpc-section-title';
    previewTitle.textContent = t(loc, 'secGeneratedCss');

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'mpc-btn';
    copyBtn.textContent = t(loc, 'btnCopyCss');

    const generatedPre = document.createElement('pre');
    generatedPre.className = 'mpc-generated-css';
    generatedPre.textContent =
      generatePreviewCss(st.resolved, st.customCss) || '/* (empty) */';

    copyBtn.addEventListener('click', () => {
      const css = generatePreviewCss(
        this.state?.resolved ?? st.resolved,
        this.state?.customCss ?? st.customCss
      );
      void navigator.clipboard.writeText(css).then(() => {
        this.showToast('info', t(loc, 'copiedCssToast'));
      });
    });

    textarea.addEventListener('input', () => {
      const val = textarea.value;
      this.mutateState((s) => ({ ...s, customCss: val }), false);
      if (this.state) {
        generatedPre.textContent =
          generatePreviewCss(this.state.resolved, this.state.customCss) || '/* (empty) */';
      }
    });

    previewHeader.appendChild(previewTitle);
    previewHeader.appendChild(copyBtn);
    previewSec.appendChild(previewHeader);
    previewSec.appendChild(generatedPre);

    editorSec.appendChild(textarea);
    this.controlsScrollEl.appendChild(editorSec);
    this.controlsScrollEl.appendChild(previewSec);
  }

  private handleFieldChange(field: FieldSchema, newValue: string | boolean | undefined): void {
    if (!this.state) return;

    const nextEffective = setNestedValue(this.state.resolved, field.path, newValue);
    const nextOverrides = computeOverrides(
      this.state.preset,
      nextEffective,
      this.state.customPresets
    );
    const nextResolved = resolveTheme(
      this.state.preset,
      nextOverrides,
      this.state.customPresets
    );

    this.state = {
      ...this.state,
      overrides: nextOverrides,
      resolved: nextResolved,
    };

    // Update sandbox immediately (0ms), update badge/action buttons lightly without destroying focused input
    this.updateSandbox();
    this.updateOverrideBadge();
    this.scheduleSyncToExtension({ overrides: nextOverrides });

    // If cleared to default or toggled, re-render controls so reset/clear buttons reflect latest state
    if (newValue === '' || field.type === 'toggle') {
      this.renderControls();
    } else {
      const row = this.controlsScrollEl.querySelector(
        `.mpc-field[data-field-path="${CSS.escape(field.path)}"]`
      );
      if (row) {
        const isOverridden = getNestedValue(nextOverrides, field.path) !== undefined;
        const titleWrap = row.querySelector('.mpc-field-title-wrap');
        if (titleWrap) {
          const existingDot = titleWrap.querySelector('.mpc-modified-dot');
          if (isOverridden && !existingDot) {
            const badge = document.createElement('span');
            badge.className = 'mpc-modified-dot';
            badge.title = t(this.state.locale, 'badgeModified');
            titleWrap.appendChild(badge);
          } else if (!isOverridden && existingDot) {
            existingDot.remove();
          }
        }
      }
    }
  }

  private handleFieldReset(path: string): void {
    if (!this.state) return;
    const nextOverrides = setNestedValue(this.state.overrides, path, undefined);
    const nextResolved = resolveTheme(
      this.state.preset,
      nextOverrides,
      this.state.customPresets
    );
    this.state = {
      ...this.state,
      overrides: nextOverrides,
      resolved: nextResolved,
    };
    this.updateSandbox();
    this.updateOverrideBadge();
    this.renderControls();
    this.scheduleSyncToExtension({ overrides: nextOverrides });
  }

  private mutateState(
    updater: (state: CustomizerState) => CustomizerState,
    reRenderAll: boolean
  ): void {
    if (!this.state) return;
    this.state = updater(this.state);
    this.updateSandbox();
    if (reRenderAll) {
      this.renderAll();
    }
    this.scheduleSyncToExtension({
      enabled: this.state.enabled,
      customCss: this.state.customCss,
    });
  }

  private updateOverrideBadge(): void {
    if (!this.state) return;
    const badge = this.toolbarEl.querySelector('.mpc-count-badge');
    if (!badge) return;
    const count = countOverrides(this.state.overrides);
    badge.className = `mpc-count-badge ${count > 0 ? 'has-overrides' : ''}`;
    badge.textContent =
      count > 0
        ? t(this.state.locale, 'overridesBadge', { count })
        : t(this.state.locale, 'overridesNone');
  }

  private updateSandbox(): void {
    if (!this.state) return;
    this.sandbox.update(this.state.enabled, this.state.resolved, this.state.customCss);
  }

  private scheduleSyncToExtension(patch: {
    enabled?: boolean;
    preset?: PresetId;
    overrides?: MarkdownThemeConfig;
    customCss?: string;
  }): void {
    this.pendingPatch = { ...this.pendingPatch, ...patch };
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
    }
    this.syncTimer = setTimeout(() => {
      this.syncTimer = undefined;
      const merged = this.pendingPatch;
      this.pendingPatch = {};
      this.localRevision++;
      vscode.postMessage({
        type: 'updateState',
        patch: merged,
        revision: this.localRevision,
      });
    }, 120);
  }

  private handleInspectHover(fieldPath: string | null): void {
    if (!this.state) return;
    if (!fieldPath) {
      this.inspectBadgeEl.textContent = '';
      return;
    }
    const schema = FIELD_SCHEMAS.find((f) => f.path === fieldPath);
    this.inspectBadgeEl.textContent = schema
      ? `→ ${t(this.state.locale, schema.labelKey)}`
      : fieldPath;
  }

  private handleInspectSelect(fieldPath: string): void {
    const schema = FIELD_SCHEMAS.find((f) => f.path === fieldPath);
    if (!schema) return;

    // Clear active search filter if the target is filtered out
    if (this.searchQuery || this.modifiedOnly) {
      this.searchQuery = '';
      this.modifiedOnly = false;
      const searchInput = document.getElementById('mpc-search-input') as HTMLInputElement | null;
      if (searchInput) searchInput.value = '';
      const modBtn = document.getElementById('mpc-modified-filter');
      if (modBtn) modBtn.classList.remove('active');
    }

    this.activeTab = schema.tab;
    this.renderTabs();
    this.renderControls();

    const targetEl = this.controlsScrollEl.querySelector(
      `.mpc-field[data-field-path="${CSS.escape(fieldPath)}"]`
    ) as HTMLElement | null;
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      targetEl.classList.remove('mpc-pulse');
      void targetEl.offsetWidth;
      targetEl.classList.add('mpc-pulse');
    }
  }

  private openPresetModal(mode: 'create' | 'rename', targetId?: string): void {
    if (!this.state) return;
    const st = this.state;
    const loc = st.locale;
    const editId = targetId ?? st.preset;

    const existing = document.querySelector('.mpc-modal-backdrop');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.className = 'mpc-modal-backdrop';

    const modal = document.createElement('div');
    modal.className = 'mpc-modal';

    const title = document.createElement('h3');
    title.className = 'mpc-modal-title';
    title.textContent =
      mode === 'create'
        ? t(loc, 'modalCreatePresetTitle')
        : t(loc, 'modalRenamePresetTitle');
    modal.appendChild(title);

    const nameField = document.createElement('div');
    nameField.className = 'mpc-modal-field';
    const nameLabel = document.createElement('label');
    nameLabel.className = 'mpc-modal-label';
    nameLabel.textContent = t(loc, 'modalPresetNameLabel');
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'mpc-input';
    nameInput.placeholder = t(loc, 'modalPresetNamePlaceholder');
    if (mode === 'rename' && st.customPresets[editId]) {
      nameInput.value = st.customPresets[editId].name;
    }
    nameField.appendChild(nameLabel);
    nameField.appendChild(nameInput);
    modal.appendChild(nameField);

    let sourceSelect: HTMLSelectElement | undefined;
    if (mode === 'create') {
      const sourceField = document.createElement('div');
      sourceField.className = 'mpc-modal-field';
      const sourceLabel = document.createElement('label');
      sourceLabel.className = 'mpc-modal-label';
      sourceLabel.textContent = t(loc, 'modalPresetSourceLabel');
      sourceSelect = document.createElement('select');
      sourceSelect.className = 'mpc-select';

      const sources: Array<{ value: CreatePresetSource; label: string }> = [
        { value: 'current', label: t(loc, 'modalSourceCurrent') },
        ...PRESET_IDS.filter((id) => id !== 'vscode-default').map((id) => ({
          value: id as CreatePresetSource,
          label: getBuiltInPresetLabel(loc, id),
        })),
        { value: 'blank', label: t(loc, 'modalSourceBlank') },
      ];
      for (const item of sources) {
        const opt = document.createElement('option');
        opt.value = item.value;
        opt.textContent = item.label;
        sourceSelect.appendChild(opt);
      }

      sourceField.appendChild(sourceLabel);
      sourceField.appendChild(sourceSelect);
      modal.appendChild(sourceField);
    }

    const actions = document.createElement('div');
    actions.className = 'mpc-modal-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'mpc-btn';
    cancelBtn.textContent = t(loc, 'btnCancel');

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'mpc-btn mpc-btn-primary';
    confirmBtn.textContent = t(loc, 'btnConfirm');

    const closeModal = () => {
      window.removeEventListener('keydown', onKeyDown);
      backdrop.remove();
    };

    const submit = () => {
      const trimmed = nameInput.value.trim();
      if (!trimmed) {
        this.showToast('error', t(loc, 'msgPresetNameRequired'));
        nameInput.focus();
        return;
      }
      if (mode === 'create') {
        vscode.postMessage({
          type: 'createCustomPreset',
          name: trimmed,
          source: (sourceSelect?.value as CreatePresetSource) ?? 'current',
        });
      } else {
        vscode.postMessage({
          type: 'renameCustomPreset',
          id: editId,
          name: trimmed,
        });
      }
      closeModal();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeModal();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        submit();
      }
    };

    cancelBtn.addEventListener('click', closeModal);
    confirmBtn.addEventListener('click', submit);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });
    window.addEventListener('keydown', onKeyDown);

    actions.appendChild(cancelBtn);
    actions.appendChild(confirmBtn);
    modal.appendChild(actions);

    backdrop.appendChild(modal);
    this.root.appendChild(backdrop);
    nameInput.focus();
    nameInput.select();
  }

  private openManagePresetsModal(): void {
    if (!this.state) return;
    const st = this.state;
    const loc = st.locale;

    const existing = document.querySelector('.mpc-modal-backdrop');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.className = 'mpc-modal-backdrop';

    const modal = document.createElement('div');
    modal.className = 'mpc-modal mpc-modal-wide';

    const title = document.createElement('h3');
    title.className = 'mpc-modal-title';
    title.textContent = t(loc, 'modalManagePresetsTitle');
    modal.appendChild(title);

    const storageHint = document.createElement('p');
    storageHint.className = 'mpc-hint-text';
    storageHint.textContent = t(loc, 'hintPresetsStoredInFolder');
    modal.appendChild(storageHint);

    const list = document.createElement('div');
    list.className = 'mpc-preset-list';

    const entries = Object.entries(st.customPresets);
    if (entries.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mpc-empty-state';
      empty.textContent = t(loc, 'msgNoCustomPresets');
      list.appendChild(empty);
    } else {
      for (const [id, entry] of entries) {
        const row = document.createElement('div');
        row.className = `mpc-preset-row ${id === st.preset ? 'active' : ''}`;

        const info = document.createElement('div');
        info.className = 'mpc-preset-info';
        const nameEl = document.createElement('div');
        nameEl.className = 'mpc-preset-name';
        nameEl.textContent = entry.name;
        const idEl = document.createElement('div');
        idEl.className = 'mpc-preset-id';
        idEl.textContent = id;
        info.appendChild(nameEl);
        info.appendChild(idEl);

        const rowActions = document.createElement('div');
        rowActions.className = 'mpc-preset-actions';

        if (id !== st.preset) {
          const switchBtn = document.createElement('button');
          switchBtn.type = 'button';
          switchBtn.className = 'mpc-btn mpc-btn-primary';
          switchBtn.textContent = t(loc, 'btnSwitchToPreset');
          switchBtn.addEventListener('click', () => {
            this.selectPreset(id);
            closeModal();
          });
          rowActions.appendChild(switchBtn);
        }

        const exportBtn = document.createElement('button');
        exportBtn.type = 'button';
        exportBtn.className = 'mpc-btn';
        exportBtn.textContent = t(loc, 'btnExportPreset');
        exportBtn.addEventListener('click', () => {
          vscode.postMessage({ type: 'exportPreset', id });
        });
        rowActions.appendChild(exportBtn);

        const renameBtn = document.createElement('button');
        renameBtn.type = 'button';
        renameBtn.className = 'mpc-btn';
        renameBtn.textContent = t(loc, 'btnRenamePreset');
        renameBtn.addEventListener('click', () => {
          closeModal();
          this.openPresetModal('rename', id);
        });
        rowActions.appendChild(renameBtn);

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'mpc-btn mpc-btn-danger';
        deleteBtn.textContent = t(loc, 'btnConfirmDelete');
        deleteBtn.addEventListener('click', () => {
          closeModal();
          this.openDeleteConfirmModal(id, entry.name);
        });
        rowActions.appendChild(deleteBtn);

        row.appendChild(info);
        row.appendChild(rowActions);
        list.appendChild(row);
      }
    }
    modal.appendChild(list);

    const actions = document.createElement('div');
    actions.className = 'mpc-modal-actions mpc-modal-actions-spread';

    const leftActions = document.createElement('div');
    leftActions.className = 'mpc-preset-actions';

    const folderBtn = document.createElement('button');
    folderBtn.type = 'button';
    folderBtn.className = 'mpc-btn';
    folderBtn.textContent = `📂 ${t(loc, 'btnOpenPresetsFolder')}`;
    folderBtn.addEventListener('click', () => {
      vscode.postMessage({ type: 'openPresetsFolder' });
    });
    leftActions.appendChild(folderBtn);

    if (entries.length > 0) {
      const exportAllBtn = document.createElement('button');
      exportAllBtn.type = 'button';
      exportAllBtn.className = 'mpc-btn';
      exportAllBtn.textContent = `⬇ ${t(loc, 'btnExportAllPresets')}`;
      exportAllBtn.addEventListener('click', () => {
        vscode.postMessage({ type: 'exportAllPresets' });
      });
      leftActions.appendChild(exportAllBtn);
    }

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'mpc-btn';
    closeBtn.textContent = t(loc, 'btnClose');

    const closeModal = () => {
      window.removeEventListener('keydown', onKeyDown);
      backdrop.remove();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeModal();
    };

    closeBtn.addEventListener('click', closeModal);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });
    window.addEventListener('keydown', onKeyDown);

    actions.appendChild(leftActions);
    actions.appendChild(closeBtn);
    modal.appendChild(actions);
    backdrop.appendChild(modal);
    this.root.appendChild(backdrop);
  }

  private openDeleteConfirmModal(id: string, name: string): void {
    if (!this.state) return;
    const loc = this.state.locale;

    const existing = document.querySelector('.mpc-modal-backdrop');
    if (existing) existing.remove();

    const backdrop = document.createElement('div');
    backdrop.className = 'mpc-modal-backdrop';

    const modal = document.createElement('div');
    modal.className = 'mpc-modal';

    const title = document.createElement('h3');
    title.className = 'mpc-modal-title';
    title.textContent = t(loc, 'btnDeletePreset');
    modal.appendChild(title);

    const msg = document.createElement('p');
    msg.className = 'mpc-hint-text';
    msg.textContent = t(loc, 'msgConfirmDeletePreset', { name });
    modal.appendChild(msg);

    const actions = document.createElement('div');
    actions.className = 'mpc-modal-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'mpc-btn';
    cancelBtn.textContent = t(loc, 'btnCancel');

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'mpc-btn mpc-btn-danger';
    confirmBtn.textContent = t(loc, 'btnConfirmDelete');

    const closeModal = () => {
      window.removeEventListener('keydown', onKeyDown);
      backdrop.remove();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeModal();
    };

    cancelBtn.addEventListener('click', closeModal);
    confirmBtn.addEventListener('click', () => {
      vscode.postMessage({ type: 'deleteCustomPreset', id, confirmed: true });
      closeModal();
    });
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal();
    });
    window.addEventListener('keydown', onKeyDown);

    actions.appendChild(cancelBtn);
    actions.appendChild(confirmBtn);
    modal.appendChild(actions);
    backdrop.appendChild(modal);
    this.root.appendChild(backdrop);
  }

  private selectPreset(nextPreset: PresetId): void {
    if (!this.state) return;
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = undefined;
    }
    this.pendingPatch = {};

    const def = getPresetDefinition(nextPreset, this.state.customPresets);
    const nextResolved = resolveTheme(nextPreset, {}, this.state.customPresets);
    this.state = {
      ...this.state,
      preset: nextPreset,
      overrides: {},
      resolved: nextResolved,
      customCss: def.customCss,
    };
    this.renderAll();
    vscode.postMessage({ type: 'switchPreset', preset: nextPreset });
  }

  private showToast(level: 'info' | 'error', message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.className = `mpc-toast ${level === 'error' ? 'error' : 'info'}`;
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }
    this.toastTimer = setTimeout(() => {
      this.toastEl.classList.add('hidden');
    }, 3400);
  }
}

const mount = document.getElementById('app');
if (mount) {
  new CustomizerApp(mount);
}
