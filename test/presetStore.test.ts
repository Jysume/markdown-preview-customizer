import { afterEach, describe, expect, test } from 'bun:test';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PresetStore } from '../src/extension/presetStore';

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'mpc-preset-store-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('PresetStore', () => {
  test('saves each preset as its own .json file and reloads accurately', () => {
    const dir = join(createTempDir(), 'presets');
    const store = new PresetStore(dir);

    const file1 = store.savePreset('custom:my-nord', {
      name: 'My Nord',
      styles: {
        colors: { background: '#2e3440', foreground: '#eceff4' },
        mermaid: { scale: '120%' },
      },
      customCss: 'h1 { letter-spacing: 0.02em; }',
    });

    const file2 = store.savePreset('custom:warm-paper', {
      name: 'Warm Paper',
      styles: {
        colors: { background: '#fdf6e3' },
      },
    });

    expect(file1.endsWith('my-nord.json')).toBe(true);
    expect(file2.endsWith('warm-paper.json')).toBe(true);
    expect(readdirSync(dir).sort()).toEqual(['my-nord.json', 'warm-paper.json']);

    const raw = JSON.parse(readFileSync(file1, 'utf8')) as Record<string, unknown>;
    expect(raw.schemaVersion).toBe(1);
    expect(raw.kind).toBe('custom-preset');
    expect(raw.id).toBe('custom:my-nord');
    expect(raw.name).toBe('My Nord');

    const reloadedStore = new PresetStore(dir);
    expect(reloadedStore.get('custom:my-nord')).toEqual({
      name: 'My Nord',
      styles: {
        colors: { background: '#2e3440', foreground: '#eceff4' },
        mermaid: { scale: '120%' },
      },
      customCss: 'h1 { letter-spacing: 0.02em; }',
    });
    expect(reloadedStore.get('custom:warm-paper')).toEqual({
      name: 'Warm Paper',
      styles: {
        colors: { background: '#fdf6e3' },
      },
    });

    store.dispose();
    reloadedStore.dispose();
  });

  test('updating and renaming reuse the tracked file without leaving orphan files', () => {
    const dir = createTempDir();
    const store = new PresetStore(dir);

    const file = store.savePreset('custom:ocean', {
      name: 'Ocean V1',
      styles: { colors: { background: '#102030' } },
    });

    const updatedPath = store.savePreset('custom:ocean', {
      name: 'Ocean V2',
      styles: { colors: { background: '#112233' }, headings: { h1: '#66d9ef' } },
      customCss: 'blockquote { border-radius: 6px; }',
    });

    expect(updatedPath).toBe(file);
    expect(readdirSync(dir)).toEqual(['ocean.json']);
    expect(store.get('custom:ocean')?.name).toBe('Ocean V2');
    expect(store.get('custom:ocean')?.styles.colors?.background).toBe('#112233');
    expect(store.get('custom:ocean')?.styles.headings?.h1).toBe('#66d9ef');

    store.dispose();
  });

  test('deleting removes the backing .json file from disk', () => {
    const dir = createTempDir();
    const store = new PresetStore(dir);

    store.savePreset('custom:temp', {
      name: 'Temporary',
      styles: { colors: { background: '#000000' } },
    });
    expect(readdirSync(dir)).toEqual(['temp.json']);

    expect(store.deletePreset('custom:temp')).toBe(true);
    expect(store.has('custom:temp')).toBe(false);
    expect(readdirSync(dir)).toEqual([]);
    expect(store.deletePreset('custom:temp')).toBe(false);

    store.dispose();
  });

  test('loads externally dropped .json files (with or without id) and ignores malformed files', () => {
    const dir = createTempDir();

    writeFileSync(
      join(dir, 'full-format.json'),
      JSON.stringify({
        schemaVersion: 1,
        kind: 'custom-preset',
        id: 'custom:shared-dark',
        name: 'Shared Dark',
        styles: { colors: { background: '#181825' } },
      }),
      'utf8'
    );

    writeFileSync(
      join(dir, 'minimal-sunset.json'),
      JSON.stringify({
        name: 'Minimal Sunset',
        styles: { headings: { h1: '#ff9e64', unknownKey: 'ignored' } },
      }),
      'utf8'
    );

    writeFileSync(join(dir, 'corrupted.json'), '{ not valid json', 'utf8');
    writeFileSync(join(dir, 'notes.txt'), 'not a preset', 'utf8');

    const store = new PresetStore(dir);
    const all = store.getAll();

    expect(all['custom:shared-dark']).toEqual({
      name: 'Shared Dark',
      styles: { colors: { background: '#181825' } },
    });
    expect(all['custom:minimal-sunset']).toEqual({
      name: 'Minimal Sunset',
      styles: { headings: { h1: '#ff9e64' } },
    });
    expect(Object.keys(all)).toHaveLength(2);

    store.dispose();
  });

  test('avoids filename collision for distinct preset IDs mapping to the same slug', () => {
    const dir = createTempDir();
    const store = new PresetStore(dir);

    const f1 = store.savePreset('custom:preset', {
      name: '预设一',
      styles: { colors: { background: '#111111' } },
    });
    const f2 = store.savePreset('custom:Preset', {
      name: '预设二',
      styles: { colors: { background: '#222222' } },
    });

    expect(f1).not.toBe(f2);
    expect(readdirSync(dir).sort()).toEqual(['preset-2.json', 'preset.json']);
    expect(store.get('custom:preset')?.name).toBe('预设一');
    expect(store.get('custom:Preset')?.name).toBe('预设二');

    store.dispose();
  });
});
