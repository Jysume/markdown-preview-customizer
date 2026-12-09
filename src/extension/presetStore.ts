import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  watch,
  writeFileSync,
  type FSWatcher,
} from 'node:fs';
import { basename, join } from 'node:path';
import { isBuiltInPresetId } from '../shared/presets';
import {
  createCustomPresetId,
  parseCustomPresetFile,
  presetIdToFileName,
  sanitizeThemeConfig,
  serializeCustomPresetFile,
} from '../shared/themeUtils';
import type { CustomPresetEntry, CustomPresetMap } from '../shared/types';

/**
 * Persists user custom presets as individual `.json` files inside a dedicated directory.
 */
export class PresetStore {
  private presets: CustomPresetMap = {};
  private filePaths = new Map<string, string>();
  private readonly listeners = new Set<() => void>();
  private watcher: FSWatcher | undefined;
  private watchTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly presetsDir: string) {
    this.loadFromDisk();
  }

  public getDirectory(): string {
    return this.presetsDir;
  }

  public ensureDirectory(): void {
    if (!existsSync(this.presetsDir)) {
      mkdirSync(this.presetsDir, { recursive: true });
    }
  }

  public onDidChange(listener: () => void): { dispose: () => void } {
    this.listeners.add(listener);
    return {
      dispose: () => {
        this.listeners.delete(listener);
      },
    };
  }

  public loadFromDisk(): CustomPresetMap {
    const loaded: CustomPresetMap = {};
    const loadedPaths = new Map<string, string>();

    if (!existsSync(this.presetsDir)) {
      this.presets = loaded;
      this.filePaths = loadedPaths;
      return this.getAll();
    }

    let entries: string[] = [];
    try {
      entries = readdirSync(this.presetsDir)
        .filter((file) => file.toLowerCase().endsWith('.json'))
        .sort((a, b) => a.localeCompare(b));
    } catch {
      this.presets = loaded;
      this.filePaths = loadedPaths;
      return this.getAll();
    }

    for (const fileName of entries) {
      const fullPath = join(this.presetsDir, fileName);
      let raw: string;
      try {
        raw = readFileSync(fullPath, 'utf8');
      } catch {
        continue;
      }

      const stem = basename(fileName, '.json');
      const parsed = parseCustomPresetFile(raw, stem);
      if (!parsed.ok) {
        continue;
      }

      const id =
        parsed.id && !Object.prototype.hasOwnProperty.call(loaded, parsed.id)
          ? parsed.id
          : createCustomPresetId(stem || parsed.entry.name, loaded);

      loaded[id] = parsed.entry;
      loadedPaths.set(id, fullPath);
    }

    this.presets = loaded;
    this.filePaths = loadedPaths;
    return this.getAll();
  }

  public getAll(): CustomPresetMap {
    const copy: CustomPresetMap = {};
    for (const [id, entry] of Object.entries(this.presets)) {
      copy[id] = {
        name: entry.name,
        styles: sanitizeThemeConfig(entry.styles),
        ...(entry.customCss !== undefined ? { customCss: entry.customCss } : {}),
      };
    }
    return copy;
  }

  public get(id: string): CustomPresetEntry | undefined {
    const entry = this.presets[id];
    if (!entry) return undefined;
    return {
      name: entry.name,
      styles: sanitizeThemeConfig(entry.styles),
      ...(entry.customCss !== undefined ? { customCss: entry.customCss } : {}),
    };
  }

  public has(id: string): boolean {
    return Object.prototype.hasOwnProperty.call(this.presets, id);
  }

  public getFilePath(id: string): string | undefined {
    return this.filePaths.get(id);
  }

  public savePreset(id: string, entry: CustomPresetEntry): string {
    if (!id || isBuiltInPresetId(id)) {
      throw new Error(`Invalid custom preset ID: ${id}`);
    }
    const trimmedName = entry.name.trim();
    if (!trimmedName) {
      throw new Error('Preset name cannot be empty');
    }

    const cleanEntry: CustomPresetEntry = {
      name: trimmedName,
      styles: sanitizeThemeConfig(entry.styles),
    };
    if (typeof entry.customCss === 'string' && entry.customCss.length > 0) {
      cleanEntry.customCss = entry.customCss;
    }

    this.ensureDirectory();

    const filePath = this.resolveTargetFilePath(id);
    const content = `${serializeCustomPresetFile(id, cleanEntry)}\n`;
    writeFileSync(filePath, content, 'utf8');

    this.presets[id] = cleanEntry;
    this.filePaths.set(id, filePath);
    return filePath;
  }

  public deletePreset(id: string): boolean {
    const existed = this.has(id);
    const filePath = this.filePaths.get(id);
    if (filePath) {
      try {
        rmSync(filePath, { force: true });
      } catch {
        // Best-effort removal
      }
    }
    delete this.presets[id];
    this.filePaths.delete(id);
    return existed;
  }

  public startWatching(): void {
    if (this.watcher) return;
    this.ensureDirectory();
    try {
      this.watcher = watch(this.presetsDir, () => {
        if (this.watchTimer) {
          clearTimeout(this.watchTimer);
        }
        this.watchTimer = setTimeout(() => {
          this.watchTimer = undefined;
          this.reloadIfChanged();
        }, 200);
      });
    } catch {
      // Ignore platforms/environments where fs.watch is unavailable
      this.watcher = undefined;
    }
  }

  public dispose(): void {
    if (this.watchTimer) {
      clearTimeout(this.watchTimer);
      this.watchTimer = undefined;
    }
    if (this.watcher) {
      this.watcher.close();
      this.watcher = undefined;
    }
    this.listeners.clear();
  }

  private reloadIfChanged(): void {
    const prevSnapshot = JSON.stringify(this.presets);
    this.loadFromDisk();
    const nextSnapshot = JSON.stringify(this.presets);
    if (prevSnapshot !== nextSnapshot) {
      for (const listener of this.listeners) {
        listener();
      }
    }
  }

  private resolveTargetFilePath(id: string): string {
    const existing = this.filePaths.get(id);
    if (existing) {
      return existing;
    }

    const baseFileName = presetIdToFileName(id);
    const stem = basename(baseFileName, '.json');
    const usedByOthers = new Set<string>();
    for (const [otherId, path] of this.filePaths.entries()) {
      if (otherId !== id) {
        usedByOthers.add(path.toLowerCase());
      }
    }

    let candidate = join(this.presetsDir, baseFileName);
    let suffix = 2;
    while (usedByOthers.has(candidate.toLowerCase()) || existsSync(candidate)) {
      // If an unowned file exists on disk with the exact same ID, still avoid clobbering unknown user files
      candidate = join(this.presetsDir, `${stem}-${suffix}.json`);
      suffix++;
    }
    return candidate;
  }
}
