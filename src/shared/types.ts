export type BuiltInPresetId =
  | 'dracula'
  | 'one-dark-pro'
  | 'github-dark'
  | 'github-light'
  | 'catppuccin-mocha'
  | 'catppuccin-latte'
  | 'tokyo-night'
  | 'nord'
  | 'solarized-light'
  | 'vscode-default';
export type PresetId = string;
export type ConfigTargetScope = 'global' | 'workspace';
export type Locale = 'en' | 'zh-cn';
export type CreatePresetSource = 'current' | 'blank' | BuiltInPresetId;

export interface TypographyConfig {
  fontFamily?: string;
  codeFontFamily?: string;
  fontSize?: string;
  lineHeight?: string;
  maxWidth?: string;
  paddingLeft?: string;
  paddingRight?: string;
}

export interface ColorsConfig {
  background?: string;
  foreground?: string;
  selectionBackground?: string;
  selectionForeground?: string;
}

export interface HeadingsConfig {
  hideBorderBottom?: boolean;
  h1?: string;
  h2?: string;
  h3?: string;
  h4?: string;
  h5?: string;
  h6?: string;
  h1Size?: string;
  h2Size?: string;
  h3Size?: string;
  h4Size?: string;
  h5Size?: string;
  h6Size?: string;
}

export interface InlineConfig {
  strongColor?: string;
  emColor?: string;
  markColor?: string;
  markBackground?: string;
  linkColor?: string;
  linkHoverColor?: string;
  linkItalic?: boolean;
}

export interface BlockquoteConfig {
  color?: string;
  borderColor?: string;
  borderWidth?: string;
  background?: string;
  italic?: boolean;
}

export interface ElementsConfig {
  hrColor?: string;
  hrHeight?: string;
  imageCenter?: boolean;
  imageBorderRadius?: string;
  listNestedGuide?: boolean;
  listNestedGuideColor?: string;
}

export interface TableConfig {
  background?: string;
  borderColor?: string;
  headerBackground?: string;
  headerColor?: string;
  cellBackground?: string;
  cellColor?: string;
  stripedBackground?: string;
}

export interface CodeConfig {
  inlineColor?: string;
  inlineBackground?: string;
  inlineBorderRadius?: string;
  inlineFontSize?: string;
  blockBackground?: string;
  blockBorderColor?: string;
  blockColor?: string;
  blockBorderRadius?: string;
  blockFontSize?: string;
  blockLineHeight?: string;
  blockPadding?: string;
}

export interface SyntaxConfig {
  comment?: string;
  keyword?: string;
  function?: string;
  type?: string;
  typeItalic?: boolean;
  builtin?: string;
  builtinItalic?: boolean;
  number?: string;
  string?: string;
  variable?: string;
  attribute?: string;
  attributeItalic?: boolean;
  params?: string;
  paramsItalic?: boolean;
  link?: string;
  addition?: string;
  deletion?: string;
}

export interface MermaidConfig {
  scale?: string;
  background?: string;
  borderColor?: string;
  borderRadius?: string;
  padding?: string;
  maxWidth?: string;
  center?: boolean;
  fontFamily?: string;
  fontSize?: string;
  nodeBackground?: string;
  nodeBorderColor?: string;
  nodeTextColor?: string;
  nodeBorderWidth?: string;
  edgeColor?: string;
  edgeLabelBackground?: string;
  edgeLabelColor?: string;
  clusterBackground?: string;
  clusterBorderColor?: string;
  clusterTitleColor?: string;
  actorBackground?: string;
  actorBorderColor?: string;
  actorTextColor?: string;
  noteBackground?: string;
  noteBorderColor?: string;
  noteTextColor?: string;
}

export interface MarkdownThemeConfig {
  typography?: TypographyConfig;
  colors?: ColorsConfig;
  headings?: HeadingsConfig;
  inline?: InlineConfig;
  blockquote?: BlockquoteConfig;
  elements?: ElementsConfig;
  table?: TableConfig;
  code?: CodeConfig;
  syntax?: SyntaxConfig;
  mermaid?: MermaidConfig;
}

export type ThemeSectionKey = keyof MarkdownThemeConfig;

export interface CustomPresetEntry {
  name: string;
  styles: MarkdownThemeConfig;
  customCss?: string;
}

export type CustomPresetMap = Record<string, CustomPresetEntry>;

export interface CustomizerState {
  enabled: boolean;
  preset: PresetId;
  customPresets: CustomPresetMap;
  overrides: MarkdownThemeConfig;
  resolved: MarkdownThemeConfig;
  customCss: string;
  scope: ConfigTargetScope;
  hasWorkspace: boolean;
  locale: Locale;
  revision: number;
}

export interface StateUpdatePatch {
  enabled?: boolean;
  preset?: PresetId;
  overrides?: MarkdownThemeConfig;
  customCss?: string;
}

export type WebviewToExtensionMessage =
  | { type: 'ready' }
  | { type: 'updateState'; patch: StateUpdatePatch; revision: number }
  | { type: 'switchPreset'; preset: PresetId }
  | { type: 'createCustomPreset'; name: string; source: CreatePresetSource }
  | { type: 'updateCustomPreset'; id: string }
  | { type: 'renameCustomPreset'; id: string; name: string }
  | { type: 'deleteCustomPreset'; id: string; confirmed?: boolean }
  | { type: 'resetOverrides' }
  | { type: 'setScope'; scope: ConfigTargetScope }
  | { type: 'exportJson' }
  | { type: 'exportPreset'; id: string }
  | { type: 'exportAllPresets' }
  | { type: 'exportCss' }
  | { type: 'importJson' }
  | { type: 'openPresetsFolder' }
  | { type: 'openSettingsJson' }
  | { type: 'openMarkdownPreview' };

export type ExtensionToWebviewMessage =
  | { type: 'syncState'; state: CustomizerState }
  | { type: 'toast'; level: 'info' | 'error'; message: string };
