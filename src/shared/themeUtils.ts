import { getPresetDefinition, isBuiltInPresetId, isPresetId } from './presets';
import type {
  CustomPresetEntry,
  CustomPresetMap,
  CustomizerState,
  MarkdownThemeConfig,
  PresetId,
  ThemeSectionKey,
} from './types';

export const THEME_SCHEMA_KEYS: Record<
  ThemeSectionKey,
  Record<string, 'string' | 'boolean'>
> = {
  typography: {
    fontFamily: 'string',
    codeFontFamily: 'string',
    fontSize: 'string',
    lineHeight: 'string',
    maxWidth: 'string',
    paddingLeft: 'string',
    paddingRight: 'string',
  },
  colors: {
    background: 'string',
    foreground: 'string',
    selectionBackground: 'string',
    selectionForeground: 'string',
  },
  headings: {
    hideBorderBottom: 'boolean',
    h1: 'string',
    h2: 'string',
    h3: 'string',
    h4: 'string',
    h5: 'string',
    h6: 'string',
    h1Size: 'string',
    h2Size: 'string',
    h3Size: 'string',
    h4Size: 'string',
    h5Size: 'string',
    h6Size: 'string',
  },
  inline: {
    strongColor: 'string',
    emColor: 'string',
    markColor: 'string',
    markBackground: 'string',
    linkColor: 'string',
    linkHoverColor: 'string',
    linkItalic: 'boolean',
  },
  blockquote: {
    color: 'string',
    borderColor: 'string',
    borderWidth: 'string',
    background: 'string',
    italic: 'boolean',
  },
  elements: {
    hrColor: 'string',
    hrHeight: 'string',
    imageCenter: 'boolean',
    imageBorderRadius: 'string',
    listNestedGuide: 'boolean',
    listNestedGuideColor: 'string',
  },
  table: {
    background: 'string',
    borderColor: 'string',
    headerBackground: 'string',
    headerColor: 'string',
    cellBackground: 'string',
    cellColor: 'string',
    stripedBackground: 'string',
  },
  code: {
    inlineColor: 'string',
    inlineBackground: 'string',
    inlineBorderRadius: 'string',
    inlineFontSize: 'string',
    blockBackground: 'string',
    blockBorderColor: 'string',
    blockColor: 'string',
    blockBorderRadius: 'string',
    blockFontSize: 'string',
    blockLineHeight: 'string',
    blockPadding: 'string',
  },
  syntax: {
    comment: 'string',
    keyword: 'string',
    function: 'string',
    type: 'string',
    typeItalic: 'boolean',
    builtin: 'string',
    builtinItalic: 'boolean',
    number: 'string',
    string: 'string',
    variable: 'string',
    attribute: 'string',
    attributeItalic: 'boolean',
    params: 'string',
    paramsItalic: 'boolean',
    link: 'string',
    addition: 'string',
    deletion: 'string',
  },
  mermaid: {
    scale: 'string',
    background: 'string',
    borderColor: 'string',
    borderRadius: 'string',
    padding: 'string',
    maxWidth: 'string',
    center: 'boolean',
    fontFamily: 'string',
    fontSize: 'string',
    nodeBackground: 'string',
    nodeBorderColor: 'string',
    nodeTextColor: 'string',
    nodeBorderWidth: 'string',
    edgeColor: 'string',
    edgeLabelBackground: 'string',
    edgeLabelColor: 'string',
    clusterBackground: 'string',
    clusterBorderColor: 'string',
    clusterTitleColor: 'string',
    actorBackground: 'string',
    actorBorderColor: 'string',
    actorTextColor: 'string',
    noteBackground: 'string',
    noteBorderColor: 'string',
    noteTextColor: 'string',
  },
};

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function sanitizeThemeConfig(input: unknown): MarkdownThemeConfig {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {};
  }
  const source = input as Record<string, unknown>;
  const result: Record<string, Record<string, string | boolean>> = {};

  for (const section of Object.keys(THEME_SCHEMA_KEYS) as ThemeSectionKey[]) {
    const rawSection = source[section];
    if (!rawSection || typeof rawSection !== 'object' || Array.isArray(rawSection)) {
      continue;
    }
    const allowedProps = THEME_SCHEMA_KEYS[section];
    const cleanSection: Record<string, string | boolean> = {};
    const rawSectionObj = rawSection as Record<string, unknown>;

    for (const [prop, expectedType] of Object.entries(allowedProps)) {
      const value = rawSectionObj[prop];
      if (expectedType === 'string' && typeof value === 'string') {
        cleanSection[prop] = value;
      } else if (expectedType === 'boolean' && typeof value === 'boolean') {
        cleanSection[prop] = value;
      }
    }

    if (Object.keys(cleanSection).length > 0) {
      result[section] = cleanSection;
    }
  }

  return result as MarkdownThemeConfig;
}

export function sanitizeCustomPresets(input: unknown): CustomPresetMap {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {};
  }

  const source = input as Record<string, unknown>;
  const result: CustomPresetMap = {};

  for (const [id, rawEntry] of Object.entries(source)) {
    if (!id || FORBIDDEN_KEYS.has(id) || isBuiltInPresetId(id)) {
      continue;
    }
    if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
      continue;
    }
    const entryObj = rawEntry as Record<string, unknown>;
    const name = typeof entryObj.name === 'string' ? entryObj.name.trim() : '';
    if (!name) {
      continue;
    }
    const styles = sanitizeThemeConfig(entryObj.styles);
    const customCss =
      typeof entryObj.customCss === 'string' && entryObj.customCss.length > 0
        ? entryObj.customCss
        : undefined;

    const cleanEntry: CustomPresetEntry = { name, styles };
    if (customCss !== undefined) {
      cleanEntry.customCss = customCss;
    }
    result[id] = cleanEntry;
  }

  return result;
}

export function createCustomPresetId(
  name: string,
  existing: CustomPresetMap
): string {
  const asciiSlug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const baseId = `custom:${asciiSlug || 'preset'}`;
  if (
    !isBuiltInPresetId(baseId) &&
    !Object.prototype.hasOwnProperty.call(existing, baseId)
  ) {
    return baseId;
  }

  let index = 2;
  while (
    isBuiltInPresetId(`${baseId}-${index}`) ||
    Object.prototype.hasOwnProperty.call(existing, `${baseId}-${index}`)
  ) {
    index++;
  }
  return `${baseId}-${index}`;
}

/**
 * Resolves the final active theme by layering sparse overrides on top of a preset.
 * - `undefined` in overrides inherits from the preset.
 * - `""` (empty string) in overrides explicitly unsets the property (falls back to VS Code default).
 * - `false` in overrides explicitly overrides a `true` boolean preset property.
 */
export function resolveTheme(
  presetId: PresetId,
  overrides?: MarkdownThemeConfig,
  customPresets: CustomPresetMap = {}
): MarkdownThemeConfig {
  const base = getPresetDefinition(presetId, customPresets).styles;
  const cleanOverrides = sanitizeThemeConfig(overrides);
  const resolved: Record<string, Record<string, string | boolean>> = {};

  for (const section of Object.keys(THEME_SCHEMA_KEYS) as ThemeSectionKey[]) {
    const baseSection = (base[section] ?? {}) as Record<string, string | boolean | undefined>;
    const overSection = (cleanOverrides[section] ?? {}) as Record<
      string,
      string | boolean | undefined
    >;
    const mergedSection: Record<string, string | boolean> = {};

    for (const prop of Object.keys(THEME_SCHEMA_KEYS[section])) {
      if (Object.prototype.hasOwnProperty.call(overSection, prop)) {
        const val = overSection[prop];
        if (typeof val === 'string') {
          const trimmed = val.trim();
          if (trimmed !== '') {
            mergedSection[prop] = val;
          }
          // Empty string explicitly clears the preset value -> omit from resolved output
        } else if (typeof val === 'boolean') {
          if (val) {
            mergedSection[prop] = true;
          }
          // `false` explicitly clears a boolean `true` preset -> omit from resolved output
        }
      } else if (Object.prototype.hasOwnProperty.call(baseSection, prop)) {
        const baseVal = baseSection[prop];
        if (typeof baseVal === 'string' && baseVal.trim() !== '') {
          mergedSection[prop] = baseVal;
        } else if (baseVal === true) {
          mergedSection[prop] = true;
        }
      }
    }

    if (Object.keys(mergedSection).length > 0) {
      resolved[section] = mergedSection;
    }
  }

  return resolved as MarkdownThemeConfig;
}

/**
 * Computes the minimal sparse overrides object given an effective theme and a base preset.
 * - If effective matches preset, the property is omitted.
 * - If preset has a non-empty string or `true` and effective cleared it, emits `""` or `false`.
 */
export function computeOverrides(
  presetId: PresetId,
  effective: MarkdownThemeConfig,
  customPresets: CustomPresetMap = {}
): MarkdownThemeConfig {
  const base = getPresetDefinition(presetId, customPresets).styles;
  const cleanEffective = sanitizeThemeConfig(effective);
  const overrides: Record<string, Record<string, string | boolean>> = {};

  for (const section of Object.keys(THEME_SCHEMA_KEYS) as ThemeSectionKey[]) {
    const baseSection = (base[section] ?? {}) as Record<string, string | boolean | undefined>;
    const effSection = (cleanEffective[section] ?? {}) as Record<
      string,
      string | boolean | undefined
    >;
    const diffSection: Record<string, string | boolean> = {};

    for (const [prop, expectedType] of Object.entries(THEME_SCHEMA_KEYS[section])) {
      const baseVal = baseSection[prop];
      const effVal = effSection[prop];

      if (expectedType === 'string') {
        const baseStr = typeof baseVal === 'string' ? baseVal : '';
        const effStr = typeof effVal === 'string' ? effVal : '';
        if (effStr !== baseStr) {
          diffSection[prop] = effStr;
        }
      } else {
        const baseBool = baseVal === true;
        const effBool = effVal === true;
        if (effBool !== baseBool) {
          diffSection[prop] = effBool;
        }
      }
    }

    if (Object.keys(diffSection).length > 0) {
      overrides[section] = diffSection;
    }
  }

  return overrides as MarkdownThemeConfig;
}

export function countOverrides(overrides?: MarkdownThemeConfig): number {
  const clean = sanitizeThemeConfig(overrides);
  let count = 0;
  for (const section of Object.values(clean)) {
    if (section && typeof section === 'object') {
      count += Object.keys(section).length;
    }
  }
  return count;
}

export function getNestedValue(
  obj: MarkdownThemeConfig | undefined,
  path: string
): string | boolean | undefined {
  if (!obj) return undefined;
  const [section, prop] = path.split('.') as [ThemeSectionKey, string];
  const secObj = obj[section] as Record<string, string | boolean | undefined> | undefined;
  return secObj?.[prop];
}

export function setNestedValue(
  obj: MarkdownThemeConfig,
  path: string,
  value: string | boolean | undefined
): MarkdownThemeConfig {
  const [section, prop] = path.split('.') as [ThemeSectionKey, string];
  if (!section || !prop || !THEME_SCHEMA_KEYS[section]?.[prop]) {
    return obj;
  }

  const next: Record<string, Record<string, string | boolean>> = {};
  for (const key of Object.keys(obj) as ThemeSectionKey[]) {
    const existing = obj[key];
    if (existing && typeof existing === 'object') {
      next[key] = { ...(existing as Record<string, string | boolean>) };
    }
  }

  const secObj = next[section] ? { ...next[section] } : {};
  if (value === undefined) {
    delete secObj[prop];
  } else {
    secObj[prop] = value;
  }

  if (Object.keys(secObj).length === 0) {
    delete next[section];
  } else {
    next[section] = secObj;
  }

  return next as MarkdownThemeConfig;
}

export interface ExportedThemeFile {
  schemaVersion: 1;
  preset: PresetId;
  styles: MarkdownThemeConfig;
  customCss: string;
}

export interface ExportedCustomPresetFile {
  schemaVersion: 1;
  kind: 'custom-preset';
  id: string;
  name: string;
  styles: MarkdownThemeConfig;
  customCss?: string;
}

export interface ExportedCustomPresetsBundle {
  schemaVersion: 1;
  kind: 'custom-presets-bundle';
  presets: CustomPresetMap;
}

export type ParsedImportResult =
  | {
      ok: true;
      kind: 'custom-preset';
      suggestedId?: string;
      entry: CustomPresetEntry;
    }
  | {
      ok: true;
      kind: 'custom-presets-bundle';
      presets: CustomPresetMap;
    }
  | {
      ok: true;
      kind: 'theme-config';
      preset: PresetId;
      overrides: MarkdownThemeConfig;
      customCss: string;
    }
  | {
      ok: false;
      error: string;
    };

export function presetIdToFileName(id: string): string {
  const withoutPrefix = id.startsWith('custom:') ? id.slice('custom:'.length) : id;
  const slug = withoutPrefix
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
  return `${slug || 'preset'}.json`;
}

export function serializeCustomPresetFile(id: string, entry: CustomPresetEntry): string {
  const payload: ExportedCustomPresetFile = {
    schemaVersion: 1,
    kind: 'custom-preset',
    id,
    name: entry.name.trim(),
    styles: sanitizeThemeConfig(entry.styles),
  };
  if (typeof entry.customCss === 'string' && entry.customCss.length > 0) {
    payload.customCss = entry.customCss;
  }
  return JSON.stringify(payload, null, 2);
}

export function serializeCustomPresetsBundle(customPresets: CustomPresetMap): string {
  const payload: ExportedCustomPresetsBundle = {
    schemaVersion: 1,
    kind: 'custom-presets-bundle',
    presets: sanitizeCustomPresets(customPresets),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseCustomPresetFile(
  raw: string,
  fallbackName?: string
): { ok: true; id?: string; entry: CustomPresetEntry } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Root JSON value must be an object' };
  }

  const obj = parsed as Record<string, unknown>;
  if (!obj.styles || typeof obj.styles !== 'object' || Array.isArray(obj.styles)) {
    return { ok: false, error: 'Custom preset file must contain a styles object' };
  }

  const rawName = typeof obj.name === 'string' ? obj.name.trim() : '';
  const name = rawName || (obj.kind === 'custom-preset' && fallbackName ? fallbackName.trim() : '');
  if (!name) {
    return { ok: false, error: 'Custom preset name cannot be empty' };
  }

  const styles = sanitizeThemeConfig(obj.styles);
  const customCss =
    typeof obj.customCss === 'string' && obj.customCss.length > 0 ? obj.customCss : undefined;

  const entry: CustomPresetEntry = { name, styles };
  if (customCss !== undefined) {
    entry.customCss = customCss;
  }

  const rawId = typeof obj.id === 'string' ? obj.id.trim() : '';
  const id =
    rawId && !FORBIDDEN_KEYS.has(rawId) && !isBuiltInPresetId(rawId) ? rawId : undefined;

  return { ok: true, id, entry };
}

export function serializeThemeExport(
  state: Pick<CustomizerState, 'preset' | 'overrides' | 'customCss'>
): string {
  const payload: ExportedThemeFile = {
    schemaVersion: 1,
    preset: state.preset,
    styles: sanitizeThemeConfig(state.overrides),
    customCss: state.customCss ?? '',
  };
  return JSON.stringify(payload, null, 2);
}

export function parseImportedThemeJson(
  raw: string,
  customPresets: CustomPresetMap = {}
):
  | { ok: true; data: { preset: PresetId; overrides: MarkdownThemeConfig; customCss: string } }
  | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Root JSON value must be an object' };
  }

  const obj = parsed as Record<string, unknown>;
  const preset: PresetId = isPresetId(obj.preset, customPresets)
    ? obj.preset
    : 'vscode-default';

  const rawStyles =
    obj.styles !== undefined
      ? obj.styles
      : obj.overrides !== undefined
        ? obj.overrides
        : obj;

  const overrides = sanitizeThemeConfig(rawStyles);
  const customCss = typeof obj.customCss === 'string' ? obj.customCss : '';

  return {
    ok: true,
    data: {
      preset,
      overrides,
      customCss,
    },
  };
}

export function parseImportedJson(
  raw: string,
  customPresets: CustomPresetMap = {}
): ParsedImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid JSON' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Root JSON value must be an object' };
  }

  const obj = parsed as Record<string, unknown>;

  const isExplicitBundle = obj.kind === 'custom-presets-bundle';
  const hasPresetsObj =
    obj.presets !== undefined &&
    typeof obj.presets === 'object' &&
    obj.presets !== null &&
    !Array.isArray(obj.presets);

  if (isExplicitBundle || hasPresetsObj) {
    const cleanPresets = sanitizeCustomPresets(obj.presets);
    if (Object.keys(cleanPresets).length === 0) {
      return { ok: false, error: 'Custom presets bundle contains no valid presets' };
    }
    return {
      ok: true,
      kind: 'custom-presets-bundle',
      presets: cleanPresets,
    };
  }

  const isCustomPresetShape =
    obj.kind === 'custom-preset' ||
    (typeof obj.name === 'string' &&
      obj.name.trim().length > 0 &&
      typeof obj.styles === 'object' &&
      obj.styles !== null &&
      !Array.isArray(obj.styles) &&
      obj.preset === undefined);

  if (isCustomPresetShape) {
    const single = parseCustomPresetFile(raw);
    if (!single.ok) {
      return single;
    }
    return {
      ok: true,
      kind: 'custom-preset',
      suggestedId: single.id,
      entry: single.entry,
    };
  }

  const themeResult = parseImportedThemeJson(raw, customPresets);
  if (!themeResult.ok) {
    return themeResult;
  }

  return {
    ok: true,
    kind: 'theme-config',
    ...themeResult.data,
  };
}
