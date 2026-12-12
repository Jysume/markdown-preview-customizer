import * as vscode from 'vscode';
import { generatePreviewCss } from '../shared/cssGenerator';
import { resolveLocale } from '../shared/i18n';
import {
  PRESETS,
  getPresetDefinition,
  isBuiltInPresetId,
  isPresetId,
} from '../shared/presets';
import {
  createCustomPresetId,
  resolveTheme,
  sanitizeCustomPresets,
  sanitizeThemeConfig,
} from '../shared/themeUtils';
import type {
  ConfigTargetScope,
  CreatePresetSource,
  CustomPresetEntry,
  CustomPresetMap,
  CustomizerState,
  MarkdownThemeConfig,
  PresetId,
  StateUpdatePatch,
} from '../shared/types';
import type { PresetStore } from './presetStore';
import { SerialTaskQueue } from './serialQueue';

const SECTION = 'markdownPreviewCustomizer';
type ConfigKey = 'enabled' | 'preset' | 'customPresets' | 'styles' | 'customCss';

interface ConfigWriteItem {
  key: ConfigKey;
  value: unknown;
  target?: vscode.ConfigurationTarget;
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === undefined || b === undefined) return false;
  if (typeof a !== typeof b) return false;
  if (typeof a === 'object' && a !== null && b !== null) {
    try {
      return JSON.stringify(a) === JSON.stringify(b);
    } catch {
      return false;
    }
  }
  return false;
}

export class ConfigService implements vscode.Disposable {
  private readonly _onDidChangeState = new vscode.EventEmitter<CustomizerState>();
  public readonly onDidChangeState = this._onDidChangeState.event;

  private readonly disposables: vscode.Disposable[] = [];
  private scope: ConfigTargetScope;
  private revision = 0;
  private readonly writeQueue = new SerialTaskQueue();
  private cachedActiveCss: string | undefined;
  private refreshTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly presetStore: PresetStore) {
    this.scope = this.detectInitialScope();

    this.disposables.push(
      this.presetStore.onDidChange(() => {
        this.invalidateCssCache();
        this.revision++;
        this.schedulePreviewRefresh();
        this._onDidChangeState.fire(this.getState());
      }),
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (!e.affectsConfiguration(SECTION)) {
          return;
        }
        this.invalidateCssCache();
        if (this.writeQueue.pending > 0) {
          return;
        }
        if (e.affectsConfiguration(`${SECTION}.customPresets`)) {
          const cfg = vscode.workspace.getConfiguration(SECTION);
          const inspected = cfg.inspect<unknown>('customPresets');
          const hasLegacy =
            Object.keys(sanitizeCustomPresets(inspected?.globalValue)).length > 0 ||
            (this.hasWorkspace() &&
              Object.keys(sanitizeCustomPresets(inspected?.workspaceValue)).length > 0);
          if (hasLegacy) {
            void this.migrateLegacySettingsIfNeeded();
            return;
          }
        }
        this.revision++;
        this.schedulePreviewRefresh();
        this._onDidChangeState.fire(this.getState());
      }),
      vscode.workspace.onDidChangeWorkspaceFolders(() => {
        if (!this.hasWorkspace() && this.scope === 'workspace') {
          this.scope = 'global';
        }
        this.invalidateCssCache();
        this._onDidChangeState.fire(this.getState());
      })
    );
  }

  private invalidateCssCache(): void {
    this.cachedActiveCss = undefined;
  }

  public dispose(): void {
    if (this.refreshTimer) {
      clearTimeout(this.refreshTimer);
      this.refreshTimer = undefined;
    }
    this._onDidChangeState.dispose();
    for (const d of this.disposables) {
      d.dispose();
    }
  }

  public hasWorkspace(): boolean {
    return Boolean(vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0);
  }

  public getPresetsDirectory(): string {
    return this.presetStore.getDirectory();
  }

  public ensurePresetsDirectory(): string {
    this.presetStore.ensureDirectory();
    return this.presetStore.getDirectory();
  }

  public getShowStatusBarItem(): boolean {
    return vscode.workspace.getConfiguration(SECTION).get<boolean>('showStatusBarItem', true);
  }

  private detectInitialScope(): ConfigTargetScope {
    if (!this.hasWorkspace()) {
      return 'global';
    }
    const cfg = vscode.workspace.getConfiguration(SECTION);
    const keys: readonly Exclude<ConfigKey, 'customPresets'>[] = [
      'enabled',
      'preset',
      'styles',
      'customCss',
    ];
    for (const key of keys) {
      const inspected = cfg.inspect(key);
      if (inspected?.workspaceValue !== undefined) {
        return 'workspace';
      }
    }
    return 'global';
  }

  public getState(): CustomizerState {
    const cfg = vscode.workspace.getConfiguration(SECTION);
    const enabled = cfg.get<boolean>('enabled', true);
    const customPresets = this.presetStore.getAll();
    const rawPreset = cfg.get<string>('preset', 'dracula');
    const preset: PresetId = isPresetId(rawPreset, customPresets) ? rawPreset : 'dracula';
    const overrides = sanitizeThemeConfig(cfg.get<unknown>('styles', {}));
    const customCss = cfg.get<string>('customCss', '') ?? '';
    const resolved = resolveTheme(preset, overrides, customPresets);
    const hasWorkspace = this.hasWorkspace();
    const effectiveScope: ConfigTargetScope =
      this.scope === 'workspace' && hasWorkspace ? 'workspace' : 'global';

    return {
      enabled,
      preset,
      customPresets,
      overrides,
      resolved,
      customCss,
      scope: effectiveScope,
      hasWorkspace,
      locale: resolveLocale(vscode.env.language),
      revision: this.revision,
    };
  }

  public getActiveCss(): string {
    if (this.cachedActiveCss !== undefined) {
      return this.cachedActiveCss;
    }
    const cfg = vscode.workspace.getConfiguration(SECTION);
    const enabled = cfg.get<boolean>('enabled', true);
    if (!enabled) {
      this.cachedActiveCss = '';
      return '';
    }
    const rawPreset = cfg.get<string>('preset', 'dracula');
    let preset: PresetId = 'dracula';
    let customPresets: CustomPresetMap | undefined;
    if (isBuiltInPresetId(rawPreset)) {
      preset = rawPreset;
    } else {
      const customEntry = this.presetStore.get(rawPreset);
      if (customEntry) {
        preset = rawPreset;
        customPresets = { [rawPreset]: customEntry };
      }
    }
    const overrides = sanitizeThemeConfig(cfg.get<unknown>('styles', {}));
    const customCss = cfg.get<string>('customCss', '') ?? '';
    const resolved = resolveTheme(preset, overrides, customPresets);
    const css = generatePreviewCss(resolved, customCss);
    this.cachedActiveCss = css;
    return css;
  }

  public setScope(scope: ConfigTargetScope): void {
    if (scope === 'workspace' && !this.hasWorkspace()) {
      this.scope = 'global';
    } else {
      this.scope = scope;
    }
    this._onDidChangeState.fire(this.getState());
  }

  private getTarget(): vscode.ConfigurationTarget {
    return this.scope === 'workspace' && this.hasWorkspace()
      ? vscode.ConfigurationTarget.Workspace
      : vscode.ConfigurationTarget.Global;
  }

  private writeUpdates(updates: ConfigWriteItem[]): Promise<void> {
    if (updates.length === 0) return Promise.resolve();
    const defaultTarget = this.getTarget();
    const resolvedUpdates = updates.map((item) => ({
      key: item.key,
      value: item.value,
      target: item.target ?? defaultTarget,
    }));

    return this.writeQueue.enqueue(async () => {
      for (const item of resolvedUpdates) {
        const cfg = vscode.workspace.getConfiguration(SECTION);
        const inspected = cfg.inspect(item.key);
        const existing =
          item.target === vscode.ConfigurationTarget.Workspace
            ? inspected?.workspaceValue
            : inspected?.globalValue;

        if (valuesEqual(existing, item.value)) {
          continue;
        }
        await cfg.update(item.key, item.value, item.target);
        this.invalidateCssCache();
      }
    });
  }

  private collectGlobalShadowClearUpdates(
    keys: ReadonlyArray<Exclude<ConfigKey, 'enabled' | 'customPresets'>>
  ): ConfigWriteItem[] {
    if (this.scope !== 'global' || !this.hasWorkspace()) {
      return [];
    }
    const cfg = vscode.workspace.getConfiguration(SECTION);
    const clearUpdates: ConfigWriteItem[] = [];
    for (const key of keys) {
      if (cfg.inspect(key)?.workspaceValue !== undefined) {
        clearUpdates.push({
          key,
          value: undefined,
          target: vscode.ConfigurationTarget.Workspace,
        });
      }
    }
    return clearUpdates;
  }

  public async migrateLegacySettingsIfNeeded(): Promise<number> {
    const cfg = vscode.workspace.getConfiguration(SECTION);
    const inspected = cfg.inspect<unknown>('customPresets');
    const globalLegacy = sanitizeCustomPresets(inspected?.globalValue);
    const wsLegacy = this.hasWorkspace()
      ? sanitizeCustomPresets(inspected?.workspaceValue)
      : {};

    const mergedLegacy: CustomPresetMap = {
      ...globalLegacy,
      ...wsLegacy,
    };

    let migratedCount = 0;
    for (const [id, entry] of Object.entries(mergedLegacy)) {
      if (!this.presetStore.has(id)) {
        this.presetStore.savePreset(id, entry);
        this.invalidateCssCache();
        migratedCount++;
      }
    }

    const cleanupUpdates: ConfigWriteItem[] = [];
    if (inspected?.globalValue !== undefined) {
      cleanupUpdates.push({
        key: 'customPresets',
        value: undefined,
        target: vscode.ConfigurationTarget.Global,
      });
    }
    if (this.hasWorkspace() && inspected?.workspaceValue !== undefined) {
      cleanupUpdates.push({
        key: 'customPresets',
        value: undefined,
        target: vscode.ConfigurationTarget.Workspace,
      });
    }

    if (cleanupUpdates.length > 0) {
      await this.writeUpdates(cleanupUpdates);
    }

    if (migratedCount > 0) {
      this.revision++;
      this.schedulePreviewRefresh();
      this._onDidChangeState.fire(this.getState());
    }

    return migratedCount;
  }

  public async applyPatch(patch: StateUpdatePatch, clientRevision?: number): Promise<void> {
    if (clientRevision !== undefined) {
      this.revision = Math.max(this.revision, clientRevision);
    }

    const state = this.getState();
    const updates: ConfigWriteItem[] = [];

    if (patch.enabled !== undefined) {
      updates.push({ key: 'enabled', value: patch.enabled });
    }
    if (patch.preset !== undefined && isPresetId(patch.preset, state.customPresets)) {
      updates.push({ key: 'preset', value: patch.preset });
    }
    if (patch.overrides !== undefined) {
      const clean = sanitizeThemeConfig(patch.overrides);
      const valueToWrite = Object.keys(clean).length > 0 ? clean : undefined;
      updates.push({ key: 'styles', value: valueToWrite });
    }
    if (patch.customCss !== undefined) {
      const valueToWrite = patch.customCss.length > 0 ? patch.customCss : undefined;
      updates.push({ key: 'customCss', value: valueToWrite });
    }

    if (updates.length > 0) {
      await this.writeUpdates(updates);
      this.schedulePreviewRefresh();
    }
  }

  public async switchPreset(preset: PresetId): Promise<void> {
    const state = this.getState();
    if (!isPresetId(preset, state.customPresets)) {
      return;
    }
    const def = getPresetDefinition(preset, state.customPresets);
    const updates: ConfigWriteItem[] = [
      { key: 'preset', value: preset },
      { key: 'styles', value: undefined },
      { key: 'customCss', value: def.customCss.length > 0 ? def.customCss : undefined },
      ...this.collectGlobalShadowClearUpdates(['preset', 'styles', 'customCss']),
    ];

    this.revision++;
    await this.writeUpdates(updates);
    this.schedulePreviewRefresh();
    this._onDidChangeState.fire(this.getState());
  }

  public async createCustomPreset(
    name: string,
    source: CreatePresetSource
  ): Promise<{ id: string; name: string }> {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new Error('Preset name cannot be empty');
    }

    const state = this.getState();
    let styles: MarkdownThemeConfig = {};
    let customCss = '';

    if (source === 'current') {
      styles = sanitizeThemeConfig(state.resolved);
      customCss = state.customCss ?? '';
    } else if (source !== 'blank' && isBuiltInPresetId(source)) {
      styles = sanitizeThemeConfig(PRESETS[source]);
    }

    const id = createCustomPresetId(trimmed, state.customPresets);
    const entry: CustomPresetEntry = {
      name: trimmed,
      styles,
    };
    if (customCss.trim().length > 0) {
      entry.customCss = customCss;
    }

    this.presetStore.savePreset(id, entry);
    this.invalidateCssCache();

    this.revision++;
    await this.writeUpdates([
      { key: 'preset', value: id },
      { key: 'styles', value: undefined },
      { key: 'customCss', value: entry.customCss ? entry.customCss : undefined },
      ...this.collectGlobalShadowClearUpdates(['preset', 'styles', 'customCss']),
    ]);
    this.schedulePreviewRefresh();
    this._onDidChangeState.fire(this.getState());
    return { id, name: trimmed };
  }

  public async updateCustomPreset(id: string): Promise<string | undefined> {
    const state = this.getState();
    const existing = this.presetStore.get(id);
    if (isBuiltInPresetId(id) || !existing) {
      return undefined;
    }

    const updatedEntry: CustomPresetEntry = {
      name: existing.name,
      styles: sanitizeThemeConfig(state.resolved),
    };
    if (state.customCss.trim().length > 0) {
      updatedEntry.customCss = state.customCss;
    }

    this.presetStore.savePreset(id, updatedEntry);
    this.invalidateCssCache();

    const cfg = vscode.workspace.getConfiguration(SECTION);
    const updates: ConfigWriteItem[] = [{ key: 'styles', value: undefined }];
    if (this.hasWorkspace() && cfg.inspect('styles')?.workspaceValue !== undefined) {
      updates.push({
        key: 'styles',
        value: undefined,
        target: vscode.ConfigurationTarget.Workspace,
      });
    }

    this.revision++;
    await this.writeUpdates(updates);
    this.schedulePreviewRefresh();
    this._onDidChangeState.fire(this.getState());
    return existing.name;
  }

  public async renameCustomPreset(id: string, newName: string): Promise<string | undefined> {
    const trimmed = newName.trim();
    if (!trimmed) {
      throw new Error('Preset name cannot be empty');
    }
    const existing = this.presetStore.get(id);
    if (isBuiltInPresetId(id) || !existing) {
      return undefined;
    }

    this.presetStore.savePreset(id, {
      ...existing,
      name: trimmed,
    });
    this.invalidateCssCache();

    this.revision++;
    this._onDidChangeState.fire(this.getState());
    return trimmed;
  }

  public async deleteCustomPreset(id: string): Promise<string | undefined> {
    const existing = this.presetStore.get(id);
    if (isBuiltInPresetId(id) || !existing) {
      return undefined;
    }
    const deletedName = existing.name;
    this.presetStore.deletePreset(id);
    this.invalidateCssCache();

    const cfg = vscode.workspace.getConfiguration(SECTION);
    const inspectedPreset = cfg.inspect<string>('preset');
    const updates: ConfigWriteItem[] = [];

    if (inspectedPreset?.globalValue === id) {
      updates.push(
        { key: 'preset', value: 'dracula', target: vscode.ConfigurationTarget.Global },
        { key: 'styles', value: undefined, target: vscode.ConfigurationTarget.Global },
        { key: 'customCss', value: undefined, target: vscode.ConfigurationTarget.Global }
      );
    }
    if (this.hasWorkspace() && inspectedPreset?.workspaceValue === id) {
      updates.push(
        { key: 'preset', value: 'dracula', target: vscode.ConfigurationTarget.Workspace },
        { key: 'styles', value: undefined, target: vscode.ConfigurationTarget.Workspace },
        { key: 'customCss', value: undefined, target: vscode.ConfigurationTarget.Workspace }
      );
    }

    this.revision++;
    await this.writeUpdates(updates);
    this.schedulePreviewRefresh();
    this._onDidChangeState.fire(this.getState());
    return deletedName;
  }

  public async toggleEnabled(): Promise<boolean> {
    const next = !this.getState().enabled;
    this.revision++;
    await this.writeUpdates([{ key: 'enabled', value: next }]);
    this.schedulePreviewRefresh();
    this._onDidChangeState.fire(this.getState());
    return next;
  }

  public async resetOverrides(): Promise<void> {
    const state = this.getState();
    const def = getPresetDefinition(state.preset, state.customPresets);
    this.revision++;
    await this.writeUpdates([
      { key: 'styles', value: undefined },
      { key: 'customCss', value: def.customCss.length > 0 ? def.customCss : undefined },
    ]);
    this.schedulePreviewRefresh();
    this._onDidChangeState.fire(this.getState());
  }

  public async importTheme(
    preset: PresetId,
    overrides: MarkdownThemeConfig,
    customCss: string
  ): Promise<void> {
    this.revision++;
    const clean = sanitizeThemeConfig(overrides);
    await this.writeUpdates([
      { key: 'enabled', value: true },
      { key: 'preset', value: preset },
      { key: 'styles', value: Object.keys(clean).length > 0 ? clean : undefined },
      { key: 'customCss', value: customCss.length > 0 ? customCss : undefined },
    ]);
    this.schedulePreviewRefresh();
    this._onDidChangeState.fire(this.getState());
  }

  public async importCustomPreset(
    entry: CustomPresetEntry,
    preferredId?: string,
    activate = true
  ): Promise<{ id: string; name: string }> {
    const trimmedName = entry.name.trim();
    if (!trimmedName) {
      throw new Error('Preset name cannot be empty');
    }

    const existing = this.presetStore.getAll();
    const id =
      preferredId &&
      !isBuiltInPresetId(preferredId) &&
      !Object.prototype.hasOwnProperty.call(existing, preferredId)
        ? preferredId
        : createCustomPresetId(trimmedName, existing);

    const cleanEntry: CustomPresetEntry = {
      name: trimmedName,
      styles: sanitizeThemeConfig(entry.styles),
    };
    if (typeof entry.customCss === 'string' && entry.customCss.length > 0) {
      cleanEntry.customCss = entry.customCss;
    }

    this.presetStore.savePreset(id, cleanEntry);
    this.invalidateCssCache();
    this.revision++;

    if (activate) {
      await this.writeUpdates([
        { key: 'enabled', value: true },
        { key: 'preset', value: id },
        { key: 'styles', value: undefined },
        { key: 'customCss', value: cleanEntry.customCss ? cleanEntry.customCss : undefined },
        ...this.collectGlobalShadowClearUpdates(['preset', 'styles', 'customCss']),
      ]);
    }

    this.schedulePreviewRefresh();
    this._onDidChangeState.fire(this.getState());
    return { id, name: trimmedName };
  }

  public async importCustomPresetsBundle(
    presets: CustomPresetMap
  ): Promise<{ count: number; firstId?: string }> {
    const cleanMap = sanitizeCustomPresets(presets);
    const entries = Object.entries(cleanMap);
    for (const [id, entry] of entries) {
      this.presetStore.savePreset(id, entry);
    }

    if (entries.length > 0) {
      this.invalidateCssCache();
      this.revision++;
      this.schedulePreviewRefresh();
      this._onDidChangeState.fire(this.getState());
    }

    return {
      count: entries.length,
      firstId: entries[0]?.[0],
    };
  }

  public schedulePreviewRefresh(): void {
    this.invalidateCssCache();
    if (this.refreshTimer) {
      clearTimeout(this.refreshTimer);
    }
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = undefined;
      void vscode.commands.executeCommand('markdown.preview.refresh');
    }, 80);
  }
}
