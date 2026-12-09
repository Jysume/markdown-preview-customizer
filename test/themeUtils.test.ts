import { describe, expect, test } from 'bun:test';
import { DRACULA_PRESET, PRESET_IDS, isBuiltInPresetId } from '../src/shared/presets';
import {
  computeOverrides,
  countOverrides,
  createCustomPresetId,
  getNestedValue,
  parseImportedJson,
  parseImportedThemeJson,
  presetIdToFileName,
  resolveTheme,
  sanitizeCustomPresets,
  sanitizeThemeConfig,
  serializeCustomPresetFile,
  serializeCustomPresetsBundle,
  serializeThemeExport,
  setNestedValue,
} from '../src/shared/themeUtils';
import type { CustomPresetMap } from '../src/shared/types';

describe('themeUtils', () => {
  test('resolveTheme returns Dracula 1:1 values when overrides are empty', () => {
    const resolved = resolveTheme('dracula', {});
    expect(resolved.typography?.fontFamily).toBe(
      "'Maple Mono', 'Resource Han Rounded CN'"
    );
    expect(resolved.colors?.background).toBe('#282a36');
    expect(resolved.headings?.h1).toBe('#bd93f9');
    expect(resolved.headings?.hideBorderBottom).toBe(true);
    expect(resolved.blockquote?.background).toBe('rgba(68, 71, 90, 0.2)');
    expect(resolved.syntax?.typeItalic).toBe(true);
  });

  test('resolveTheme allows explicit empty string and false to unset preset rules', () => {
    const resolved = resolveTheme('dracula', {
      headings: {
        h1: '',
        hideBorderBottom: false,
      },
      blockquote: {
        background: '',
      },
    });
    expect(resolved.headings?.h1).toBeUndefined();
    expect(resolved.headings?.hideBorderBottom).toBeUndefined();
    expect(resolved.headings?.h2).toBe('#ffb86c');
    expect(resolved.blockquote?.background).toBeUndefined();
    expect(resolved.blockquote?.color).toBe('#f1fa8c');
  });

  test('computeOverrides produces minimal sparse diff against preset', () => {
    const edited = setNestedValue(
      DRACULA_PRESET,
      'headings.h1',
      '#ff79c6'
    );
    const edited2 = setNestedValue(edited, 'headings.hideBorderBottom', false);
    const overrides = computeOverrides('dracula', edited2);

    expect(overrides).toEqual({
      headings: {
        hideBorderBottom: false,
        h1: '#ff79c6',
      },
    });
    expect(countOverrides(overrides)).toBe(2);
  });

  test('computeOverrides resets to empty object when matching preset', () => {
    const overrides = computeOverrides('dracula', DRACULA_PRESET);
    expect(overrides).toEqual({});
    expect(countOverrides(overrides)).toBe(0);
  });

  test('vscode-default preset stays empty without overrides', () => {
    const resolved = resolveTheme('vscode-default', {});
    expect(resolved).toEqual({});
  });

  test('getNestedValue and setNestedValue handle valid and invalid paths safely', () => {
    const updated = setNestedValue({}, 'colors.background', '#111111');
    expect(getNestedValue(updated, 'colors.background')).toBe('#111111');

    const ignored = setNestedValue(updated, 'unknownSection.foo', 'bar');
    expect(ignored).toEqual(updated);
  });

  test('sanitizeThemeConfig strips unknown properties and wrong types', () => {
    const sanitized = sanitizeThemeConfig({
      colors: {
        background: '#000000',
        foreground: 123,
        injected: 'evil',
      },
      __proto__: { polluted: true },
      extra: { a: 1 },
    });
    expect(sanitized).toEqual({
      colors: {
        background: '#000000',
      },
    });
  });

  test('serializeThemeExport and parseImportedThemeJson round-trip cleanly', () => {
    const raw = serializeThemeExport({
      preset: 'dracula',
      overrides: {
        headings: { h1: '#ff00ff' },
      },
      customCss: 'h1 { letter-spacing: 1px; }',
    });

    const parsed = parseImportedThemeJson(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.preset).toBe('dracula');
      expect(parsed.data.overrides).toEqual({ headings: { h1: '#ff00ff' } });
      expect(parsed.data.customCss).toBe('h1 { letter-spacing: 1px; }');
    }
  });

  test('parseImportedThemeJson rejects invalid JSON and non-objects', () => {
    expect(parseImportedThemeJson('{bad json').ok).toBe(false);
    expect(parseImportedThemeJson('[1, 2, 3]').ok).toBe(false);
  });

  test('createCustomPresetId handles ASCII, duplicates, and non-ASCII names', () => {
    const existing: CustomPresetMap = {};
    const id1 = createCustomPresetId('My Nord Theme', existing);
    expect(id1).toBe('custom:my-nord-theme');

    existing[id1] = { name: 'My Nord Theme', styles: {} };
    const id2 = createCustomPresetId('My Nord Theme', existing);
    expect(id2).toBe('custom:my-nord-theme-2');

    const idZh = createCustomPresetId('暗夜紫风格', existing);
    expect(idZh).toBe('custom:preset');
    existing[idZh] = { name: '暗夜紫风格', styles: {} };
    expect(createCustomPresetId('纯中文预设', existing)).toBe('custom:preset-2');
  });

  test('sanitizeCustomPresets filters built-in IDs and invalid entries', () => {
    const sanitized = sanitizeCustomPresets({
      dracula: { name: 'Hack', styles: {} },
      'custom:ok': {
        name: '  Custom Dark  ',
        styles: {
          mermaid: { nodeBackground: '#222222', unknownProp: 'x' },
        },
        customCss: '.mermaid { opacity: 0.95; }',
      },
      'custom:empty-name': { name: '   ', styles: {} },
      badEntry: 'not-an-object',
    });

    expect(Object.keys(sanitized)).toEqual(['custom:ok']);
    expect(sanitized['custom:ok']).toEqual({
      name: 'Custom Dark',
      styles: {
        mermaid: { nodeBackground: '#222222' },
      },
      customCss: '.mermaid { opacity: 0.95; }',
    });
  });

  test('resolveTheme and computeOverrides work seamlessly with custom presets and mermaid overrides', () => {
    const customPresets: CustomPresetMap = {
      'custom:ocean': {
        name: 'Ocean',
        styles: {
          mermaid: {
            nodeBackground: '#102030',
            center: true,
          },
        },
      },
    };

    const resolved = resolveTheme(
      'custom:ocean',
      { mermaid: { edgeColor: '#00ffff' } },
      customPresets
    );
    expect(resolved.mermaid).toEqual({
      nodeBackground: '#102030',
      center: true,
      edgeColor: '#00ffff',
    });

    const diff = computeOverrides('custom:ocean', resolved, customPresets);
    expect(diff).toEqual({
      mermaid: { edgeColor: '#00ffff' },
    });
  });

  test('all built-in presets are registered and non-default presets resolve complete theme sections', () => {
    expect(PRESET_IDS.length).toBe(10);

    for (const id of PRESET_IDS) {
      expect(isBuiltInPresetId(id)).toBe(true);
      const resolved = resolveTheme(id, {});
      if (id === 'vscode-default') {
        expect(resolved).toEqual({});
      } else {
        expect(resolved.colors?.background).toBeTruthy();
        expect(resolved.colors?.foreground).toBeTruthy();
        expect(resolved.headings?.h1).toBeTruthy();
        expect(resolved.code?.blockBackground).toBeTruthy();
        expect(resolved.syntax?.keyword).toBeTruthy();
        expect(resolved.mermaid?.nodeBackground).toBeTruthy();
      }
    }
  });

  test('presetIdToFileName produces safe lowercase json filenames', () => {
    expect(presetIdToFileName('custom:my-nord-theme')).toBe('my-nord-theme.json');
    expect(presetIdToFileName('custom:My Theme!!')).toBe('my-theme.json');
    expect(presetIdToFileName('custom:---')).toBe('preset.json');
  });

  test('serializeCustomPresetFile, serializeCustomPresetsBundle, and parseImportedJson handle all formats', () => {
    const singleRaw = serializeCustomPresetFile('custom:emerald', {
      name: 'Emerald Night',
      styles: {
        colors: { background: '#0f172a', foreground: '#e2e8f0' },
        mermaid: { scale: '115%' },
      },
      customCss: 'h1 { font-weight: 700; }',
    });

    const singleParsed = parseImportedJson(singleRaw);
    expect(singleParsed.ok).toBe(true);
    if (singleParsed.ok && singleParsed.kind === 'custom-preset') {
      expect(singleParsed.suggestedId).toBe('custom:emerald');
      expect(singleParsed.entry).toEqual({
        name: 'Emerald Night',
        styles: {
          colors: { background: '#0f172a', foreground: '#e2e8f0' },
          mermaid: { scale: '115%' },
        },
        customCss: 'h1 { font-weight: 700; }',
      });
    } else {
      throw new Error('Expected custom-preset parse result');
    }

    const bundleRaw = serializeCustomPresetsBundle({
      'custom:one': { name: 'One', styles: { colors: { background: '#111111' } } },
      'custom:two': { name: 'Two', styles: { colors: { background: '#222222' } } },
    });

    const bundleParsed = parseImportedJson(bundleRaw);
    expect(bundleParsed.ok).toBe(true);
    if (bundleParsed.ok && bundleParsed.kind === 'custom-presets-bundle') {
      expect(Object.keys(bundleParsed.presets)).toEqual(['custom:one', 'custom:two']);
    } else {
      throw new Error('Expected custom-presets-bundle parse result');
    }

    const themeRaw = serializeThemeExport({
      preset: 'nord',
      overrides: { headings: { h1: '#88c0d0' } },
      customCss: '',
    });
    const themeParsed = parseImportedJson(themeRaw);
    expect(themeParsed.ok).toBe(true);
    if (themeParsed.ok && themeParsed.kind === 'theme-config') {
      expect(themeParsed.preset).toBe('nord');
      expect(themeParsed.overrides).toEqual({ headings: { h1: '#88c0d0' } });
    } else {
      throw new Error('Expected theme-config parse result');
    }

    expect(parseImportedJson('{invalid').ok).toBe(false);
    expect(
      parseImportedJson(
        JSON.stringify({ schemaVersion: 1, kind: 'custom-presets-bundle', presets: {} })
      ).ok
    ).toBe(false);
  });
});
