import { describe, expect, test } from 'bun:test';
import {
  generatePreviewCss,
  sanitizeStyleContent,
} from '../src/shared/cssGenerator';
import { DRACULA_PRESET, PRESET_IDS } from '../src/shared/presets';
import { resolveTheme } from '../src/shared/themeUtils';

describe('cssGenerator', () => {
  test('generates 1:1 Dracula selectors and values', () => {
    const resolved = resolveTheme('dracula', {});
    const css = generatePreviewCss(resolved, '');

    expect(css).toContain("font-family: 'Maple Mono', 'Resource Han Rounded CN' !important;");
    expect(css).toContain('background-color: #282a36 !important;');
    expect(css).toContain('color: #f8f8f2 !important;');
    expect(css).toContain('padding-left: 8% !important;');
    expect(css).toContain('padding-right: 4% !important;');
    expect(css).toContain('border-bottom: none !important;');
    expect(css).toContain('h1 {\n  color: #bd93f9 !important;\n}');
    expect(css).toContain('h2 {\n  color: #ffb86c !important;\n}');
    expect(css).toContain('h3 {\n  color: #50fa7b !important;\n}');
    expect(css).toContain('h4 {\n  color: #ff5555 !important;\n}');
    expect(css).toContain('h5 {\n  color: #f1fa8c !important;\n}');
    expect(css).toContain('h6 {\n  color: #bd93f9 !important;\n}');
    expect(css).toContain('background-color: rgba(68, 71, 90, 0.2) !important;');
    expect(css).toContain('ul ul::before');
    expect(css).toContain('.hljs-comment, .hljs-quote, .hljs-meta, .hljs-doctag');
    expect(css).toContain('.hljs-keyword, .hljs-operator');
    expect(css).toContain('.hljs-title.function_, .hljs-section');
    expect(css).toContain('.hljs-params');
    expect(css).toContain('.hljs-addition');
    expect(css).toContain('.hljs-deletion');
  });

  test('returns empty string for vscode-default with no overrides and no customCss', () => {
    const resolved = resolveTheme('vscode-default', {});
    expect(generatePreviewCss(resolved, '')).toBe('');
  });

  test('appends customCss and scopes html/body in sandboxMode', () => {
    const css = generatePreviewCss(
      DRACULA_PRESET,
      'body { letter-spacing: 0.5px; } :root { --x: 1; }',
      { sandboxMode: true }
    );

    expect(css).toContain('.mpc-preview-doc {');
    expect(css).not.toMatch(/^html,\s*body\s*\{/m);
    expect(css).toContain('.mpc-preview-doc { letter-spacing: 0.5px; }');
    expect(css).toContain(':host { --x: 1; }');
  });

  test('sanitizeStyleContent escapes closing style tags case-insensitively', () => {
    const raw = 'body { color: red; } </style><script>alert(1)</script> </STYLE>';
    const safe = sanitizeStyleContent(raw);
    expect(safe).not.toMatch(/<\/style/i);
    expect(safe).toContain('<\\/style>');
  });

  test('generates VS Code .mermaid-wrapper rules without zoom or double centering', () => {
    const resolved = resolveTheme('dracula', {
      mermaid: {
        fontFamily: "'Maple Mono', sans-serif",
        fontSize: '21px',
      },
    });
    const css = generatePreviewCss(resolved, '');

    expect(css).not.toContain('zoom:');
    expect(css).toContain(':root {');
    expect(css).toContain('--vscode-font-size: 21px !important;');
    expect(css).toContain("--vscode-font-family: 'Maple Mono', sans-serif !important;");
    expect(css).toContain('.mermaid-wrapper {');
    expect(css).toContain('background-color: #21222c !important;');
    expect(css).toContain('padding: 0 !important;');
    expect(css).toContain('.mermaid-wrapper .mermaid {');
    expect(css).toContain('.mermaid-wrapper .mermaid svg {');
    expect(css).toContain('margin: 0 !important;');
    expect(css).toContain('padding-top: 16px !important;');
    expect(css).toContain('padding-bottom: 16px !important;');
    expect(css).toContain('box-sizing: content-box !important;');
    expect(css).toContain('.mermaid .node rect');
    expect(css).toContain('fill: #44475a !important;');
    expect(css).toContain('.mermaid .edgePath .path');
    expect(css).toContain('.mermaid marker path');
    expect(css).toContain('.mermaid .cluster rect');
    expect(css).toContain('.mermaid .actor, .mermaid rect.actor');
    expect(css).toContain('.mermaid .note, .mermaid rect.note');
  });

  test('scales Mermaid SVG by width percentage in VS Code preview and sandboxMode without zoom', () => {
    const resolved = resolveTheme('vscode-default', {
      mermaid: {
        scale: '135%',
        fontSize: '21px',
      },
    });
    const previewCss = generatePreviewCss(resolved, '');
    expect(previewCss).not.toContain('zoom:');
    expect(previewCss).toContain('--vscode-font-size: 21px !important;');
    expect(previewCss).toContain('.mermaid-wrapper .mermaid svg {');
    expect(previewCss).toContain('width: 135% !important;');
    expect(previewCss).toContain('max-width: none !important;');
    expect(previewCss).toContain('height: auto !important;');

    const sandboxCss = generatePreviewCss(resolved, '', { sandboxMode: true });
    expect(sandboxCss).not.toContain('zoom:');
    expect(sandboxCss).toContain('.mermaid svg {');
    expect(sandboxCss).toContain('width: 202.5% !important;');
  });

  test('generates isolated inline code and block code size/padding rules', () => {
    const resolved = resolveTheme('dracula', {
      code: {
        inlineFontSize: '13px',
        blockFontSize: '16px',
        blockLineHeight: '1.65',
        blockPadding: '22px',
      },
    });

    const previewCss = generatePreviewCss(resolved, '');
    expect(previewCss).toContain(':not(pre) > code {');
    expect(previewCss).toContain('font-size: 13px !important;');
    expect(previewCss).toContain('pre:not(.hljs), pre.hljs code > div {\n  padding: 22px !important;\n}');
    expect(previewCss).toContain('display: block !important;');
    expect(previewCss).toContain('width: 100% !important;');
    expect(previewCss).toContain('font-size: 16px !important;');
    expect(previewCss).toContain('line-height: 1.65 !important;');

    const sandboxCss = generatePreviewCss(resolved, '', { sandboxMode: true });
    expect(sandboxCss).toContain('pre, pre.hljs {');
    expect(sandboxCss).toContain('padding: 22px !important;');
    expect(sandboxCss).not.toContain('pre:not(.hljs), pre.hljs code > div');
  });

  test('Mermaid CSS in sandboxMode preserves .mermaid rules without rewriting to .mpc-preview-doc', () => {
    const resolved = resolveTheme('dracula', {});
    const css = generatePreviewCss(resolved, '', { sandboxMode: true });
    expect(css).toContain('.mermaid {');
    expect(css).toContain('.mermaid .node rect');
  });

  test('every non-default built-in preset generates distinct CSS with official backgrounds and light-theme polish', () => {
    const expectedBg: Record<string, string> = {
      dracula: '#282a36',
      'one-dark-pro': '#282c34',
      'github-dark': '#0d1117',
      'github-light': '#ffffff',
      'catppuccin-mocha': '#1e1e2e',
      'catppuccin-latte': '#eff1f5',
      'tokyo-night': '#1a1b26',
      nord: '#2e3440',
      'solarized-light': '#fdf6e3',
    };

    for (const id of PRESET_IDS) {
      const resolved = resolveTheme(id, {});
      const css = generatePreviewCss(resolved, '');
      if (id === 'vscode-default') {
        expect(css).toBe('');
      } else {
        expect(css.length).toBeGreaterThan(200);
        expect(css).not.toContain('zoom:');
        expect(css).toContain('.mermaid-wrapper');
        expect(css).toContain(`background-color: ${expectedBg[id]} !important;`);
        expect(css).toContain('.code-block-copy-button {');
      }
    }

    const ghLightCss = generatePreviewCss(resolveTheme('github-light', {}), '');
    expect(ghLightCss).toContain('border-bottom-color: #d0d7de !important;');

    const solarizedCss = generatePreviewCss(resolveTheme('solarized-light', {}), '');
    expect(solarizedCss).toContain('border-bottom-color: #d9d2be !important;');
  });
});
