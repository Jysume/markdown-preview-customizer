import type { MarkdownThemeConfig } from './types';

export interface GenerateCssOptions {
  /**
   * When true, targets Shadow DOM preview container (`.mpc-preview-doc` / `:host`)
   * instead of `html, body` so custom styles never leak outside the sandbox.
   */
  sandboxMode?: boolean;
}

/**
 * Prevents breaking out of `<style>...</style>` when injecting inline CSS into HTML.
 */
export function sanitizeStyleContent(css: string): string {
  return css.replace(/<\/style/gi, '<\\/style');
}

function val(input: string | undefined): string | undefined {
  if (typeof input !== 'string') return undefined;
  const trimmed = input.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function parseScalePercent(scale?: string): number | undefined {
  const s = val(scale);
  if (!s) return undefined;
  const raw = parseFloat(s);
  if (!Number.isFinite(raw) || raw <= 0) return undefined;
  const pct = s.endsWith('%') ? raw : raw * 100;
  return Number(clamp(pct, 20, 300).toFixed(2));
}

function parseFontSizeRatio(fontSize?: string): number | undefined {
  const f = val(fontSize);
  if (!f) return undefined;
  const raw = parseFloat(f);
  if (!Number.isFinite(raw) || raw <= 0) return undefined;
  let ratio: number;
  if (f.endsWith('%')) {
    ratio = raw / 100;
  } else if (f.endsWith('em') || f.endsWith('rem')) {
    ratio = raw;
  } else {
    ratio = raw / 14;
  }
  return Number(clamp(ratio, 0.5, 3.0).toFixed(3));
}

function pushRule(blocks: string[], selector: string, declarations: string[]): void {
  if (declarations.length === 0) return;
  blocks.push(`${selector} {\n${declarations.map((d) => `  ${d}`).join('\n')}\n}`);
}

function scopeCustomCssForSandbox(css: string): string {
  return css
    .replace(/:root\b/gi, ':host')
    .replace(/\bhtml\s*,\s*body\b/gi, '.mpc-preview-doc')
    .replace(/(^|[},;\s])html(?=[\s,{:])/gi, '$1.mpc-preview-doc')
    .replace(/(^|[},;\s])body(?=[\s,{:])/gi, '$1.mpc-preview-doc');
}

export function generatePreviewCss(
  resolved: MarkdownThemeConfig,
  customCss = '',
  options: GenerateCssOptions = {}
): string {
  const sandbox = options.sandboxMode === true;
  const rootTarget = sandbox ? '.mpc-preview-doc' : 'html, body';
  const bodyTarget = sandbox ? '.mpc-preview-doc' : 'body';
  const containerTarget = sandbox ? '.mpc-preview-doc' : '.markdown-body';

  const blocks: string[] = [];

  // 1. Global typography & page colors
  const typo = resolved.typography ?? {};
  const colors = resolved.colors ?? {};

  const rootDecls: string[] = [];
  if (val(typo.fontFamily)) rootDecls.push(`font-family: ${val(typo.fontFamily)} !important;`);
  if (val(typo.fontSize)) rootDecls.push(`font-size: ${val(typo.fontSize)} !important;`);
  if (val(typo.lineHeight)) rootDecls.push(`line-height: ${val(typo.lineHeight)} !important;`);
  if (val(colors.background)) rootDecls.push(`background-color: ${val(colors.background)} !important;`);
  if (val(colors.foreground)) rootDecls.push(`color: ${val(colors.foreground)} !important;`);
  pushRule(blocks, rootTarget, rootDecls);

  const bodyDecls: string[] = [];
  if (val(typo.paddingLeft)) bodyDecls.push(`padding-left: ${val(typo.paddingLeft)} !important;`);
  if (val(typo.paddingRight)) bodyDecls.push(`padding-right: ${val(typo.paddingRight)} !important;`);
  pushRule(blocks, bodyTarget, bodyDecls);

  if (val(typo.maxWidth)) {
    pushRule(blocks, containerTarget, [
      `max-width: ${val(typo.maxWidth)} !important;`,
      'margin-left: auto !important;',
      'margin-right: auto !important;',
    ]);
  }

  const selectionDecls: string[] = [];
  if (val(colors.selectionBackground)) {
    selectionDecls.push(`background-color: ${val(colors.selectionBackground)} !important;`);
  }
  if (val(colors.selectionForeground)) {
    selectionDecls.push(`color: ${val(colors.selectionForeground)} !important;`);
  }
  pushRule(blocks, sandbox ? '.mpc-preview-doc ::selection' : '::selection', selectionDecls);

  if (val(colors.foreground)) {
    pushRule(blocks, 'p, li', [`color: ${val(colors.foreground)};`]);
  }

  // 2. Headings (H1 - H6)
  const headings = resolved.headings ?? {};
  const elems = resolved.elements ?? {};
  const table = resolved.table ?? {};
  if (headings.hideBorderBottom) {
    pushRule(
      blocks,
      'h1, h2, h3, h4, h5, h6, .vscode-dark h1, .vscode-dark h2, .vscode-light h1, .vscode-light h2',
      ['border-bottom: none !important;']
    );
  } else {
    const headingBorderColor = val(elems.hrColor) ?? val(table.borderColor);
    if (headingBorderColor) {
      pushRule(
        blocks,
        'h1, h2, .vscode-dark h1, .vscode-dark h2, .vscode-light h1, .vscode-light h2',
        [`border-bottom-color: ${headingBorderColor} !important;`]
      );
    }
  }

  const headingLevels = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const;
  for (const level of headingLevels) {
    const color = val(headings[level]);
    const sizeKey = `${level}Size` as const;
    const size = val(headings[sizeKey]);
    const decls: string[] = [];
    if (color) decls.push(`color: ${color} !important;`);
    if (size) decls.push(`font-size: ${size} !important;`);
    pushRule(blocks, level, decls);
  }

  // 3. Inline elements
  const inline = resolved.inline ?? {};
  if (val(inline.strongColor)) {
    pushRule(blocks, 'strong', [`color: ${val(inline.strongColor)} !important;`]);
  }
  if (val(inline.emColor)) {
    pushRule(blocks, 'em', [`color: ${val(inline.emColor)} !important;`]);
  }

  const markDecls: string[] = [];
  if (val(inline.markColor)) markDecls.push(`color: ${val(inline.markColor)} !important;`);
  if (val(inline.markBackground)) {
    markDecls.push(`background-color: ${val(inline.markBackground)} !important;`);
    markDecls.push('padding: 1px 3px;');
    markDecls.push('border-radius: 2px;');
  }
  pushRule(blocks, 'mark', markDecls);

  const linkDecls: string[] = [];
  if (val(inline.linkColor)) linkDecls.push(`color: ${val(inline.linkColor)} !important;`);
  if (inline.linkItalic) {
    linkDecls.push('font-style: italic;');
    linkDecls.push('text-decoration: none;');
  }
  pushRule(blocks, 'a', linkDecls);

  if (val(inline.linkHoverColor)) {
    pushRule(blocks, 'a:hover', [
      `color: ${val(inline.linkHoverColor)} !important;`,
      'text-decoration: underline;',
    ]);
  }

  // 4. Blockquote
  const bq = resolved.blockquote ?? {};
  const bqDecls: string[] = [];
  if (val(bq.color)) bqDecls.push(`color: ${val(bq.color)} !important;`);
  if (bq.italic) bqDecls.push('font-style: italic;');
  if (val(bq.borderColor) || val(bq.borderWidth)) {
    const width = val(bq.borderWidth) ?? '4px';
    const bColor = val(bq.borderColor) ?? 'currentColor';
    bqDecls.push(`border-left: ${width} solid ${bColor} !important;`);
  }
  if (val(bq.background)) bqDecls.push(`background-color: ${val(bq.background)} !important;`);
  if (bqDecls.length > 0) {
    bqDecls.push('padding: 4px 16px;');
  }
  pushRule(blocks, 'blockquote', bqDecls);
  if (val(bq.color)) {
    pushRule(blocks, 'blockquote p', [`color: ${val(bq.color)} !important;`]);
  }

  // 5. Elements (HR, Images, Nested Lists)
  const hrDecls: string[] = [];
  if (val(elems.hrColor)) {
    hrDecls.push('border: none !important;');
    hrDecls.push(`background-color: ${val(elems.hrColor)} !important;`);
  }
  if (val(elems.hrHeight)) {
    hrDecls.push(`height: ${val(elems.hrHeight)} !important;`);
  }
  pushRule(blocks, 'hr', hrDecls);

  const imgDecls: string[] = [];
  if (elems.imageCenter) {
    imgDecls.push('display: block;');
    imgDecls.push('margin-left: auto;');
    imgDecls.push('margin-right: auto;');
  }
  if (val(elems.imageBorderRadius)) {
    imgDecls.push(`border-radius: ${val(elems.imageBorderRadius)} !important;`);
  }
  pushRule(blocks, 'img', imgDecls);

  if (elems.listNestedGuide) {
    pushRule(blocks, 'ul ul', ['position: relative;']);
    const guideColor = val(elems.listNestedGuideColor) ?? 'rgba(128, 128, 128, 0.5)';
    pushRule(blocks, 'ul ul::before', [
      "content: '';",
      `border-left: 1px solid ${guideColor};`,
      'position: absolute;',
      'left: -12px;',
      'top: 0;',
      'bottom: 0;',
    ]);
  }

  // 6. Tables
  const tableDecls: string[] = [];
  if (val(table.background)) tableDecls.push(`background-color: ${val(table.background)};`);
  if (tableDecls.length > 0) {
    tableDecls.push('border-collapse: collapse;');
    tableDecls.push('border-radius: 4px;');
  }
  pushRule(blocks, 'table', tableDecls);

  const trDecls: string[] = [];
  if (val(table.background)) trDecls.push(`background-color: ${val(table.background)} !important;`);
  if (val(table.borderColor)) trDecls.push(`border-top: 1px solid ${val(table.borderColor)} !important;`);
  pushRule(blocks, 'table tr', trDecls);

  if (val(table.borderColor)) {
    pushRule(blocks, 'thead', [`border-bottom: 3px solid ${val(table.borderColor)} !important;`]);
  }

  const thDecls: string[] = [];
  if (val(table.borderColor)) thDecls.push(`border: 1px solid ${val(table.borderColor)} !important;`);
  if (val(table.headerBackground)) thDecls.push(`background-color: ${val(table.headerBackground)} !important;`);
  if (val(table.headerColor)) thDecls.push(`color: ${val(table.headerColor)} !important;`);
  if (thDecls.length > 0) thDecls.push('font-weight: bold;');
  pushRule(blocks, 'th', thDecls);

  const tdDecls: string[] = [];
  if (val(table.borderColor)) tdDecls.push(`border: 1px solid ${val(table.borderColor)} !important;`);
  if (val(table.cellBackground)) tdDecls.push(`background-color: ${val(table.cellBackground)} !important;`);
  if (val(table.cellColor)) tdDecls.push(`color: ${val(table.cellColor)} !important;`);
  pushRule(blocks, 'td, .vscode-light td, .vscode-dark td', tdDecls);

  if (val(table.stripedBackground)) {
    pushRule(blocks, 'table tbody tr:nth-child(even) td', [
      `background-color: ${val(table.stripedBackground)} !important;`,
    ]);
  }

  // 7. Inline code & code blocks
  const code = resolved.code ?? {};
  const inlineCodeDecls: string[] = [];
  if (val(typo.codeFontFamily)) inlineCodeDecls.push(`font-family: ${val(typo.codeFontFamily)} !important;`);
  if (val(code.inlineBackground)) inlineCodeDecls.push(`background-color: ${val(code.inlineBackground)} !important;`);
  if (val(code.inlineColor)) inlineCodeDecls.push(`color: ${val(code.inlineColor)} !important;`);
  if (val(code.inlineBorderRadius)) inlineCodeDecls.push(`border-radius: ${val(code.inlineBorderRadius)} !important;`);
  if (val(code.inlineFontSize)) inlineCodeDecls.push(`font-size: ${val(code.inlineFontSize)} !important;`);
  pushRule(blocks, ':not(pre) > code', inlineCodeDecls);

  const hasBlockStyling = Boolean(
    val(code.blockBackground) ||
      val(code.blockBorderColor) ||
      val(code.blockColor) ||
      val(code.blockBorderRadius) ||
      val(code.blockFontSize) ||
      val(code.blockLineHeight) ||
      val(code.blockPadding) ||
      val(typo.codeFontFamily)
  );

  const preDecls: string[] = [];
  if (val(code.blockBackground)) preDecls.push(`background-color: ${val(code.blockBackground)} !important;`);
  if (val(code.blockBorderColor)) preDecls.push(`border-color: ${val(code.blockBorderColor)} !important;`);
  if (val(code.blockBorderRadius)) preDecls.push(`border-radius: ${val(code.blockBorderRadius)} !important;`);
  if (val(code.blockFontSize)) preDecls.push(`font-size: ${val(code.blockFontSize)} !important;`);
  if (sandbox && val(code.blockPadding)) {
    preDecls.push(`padding: ${val(code.blockPadding)} !important;`);
  }
  if (hasBlockStyling) {
    preDecls.push('overflow-x: auto !important;');
    preDecls.push('box-sizing: border-box !important;');
  }
  pushRule(blocks, 'pre, pre.hljs', preDecls);

  if (!sandbox && val(code.blockPadding)) {
    pushRule(blocks, 'pre:not(.hljs), pre.hljs code > div', [
      `padding: ${val(code.blockPadding)} !important;`,
    ]);
  }

  const preCodeDecls: string[] = [];
  if (val(typo.codeFontFamily)) preCodeDecls.push(`font-family: ${val(typo.codeFontFamily)} !important;`);
  if (val(code.blockColor)) preCodeDecls.push(`color: ${val(code.blockColor)} !important;`);
  if (val(code.blockFontSize)) preCodeDecls.push(`font-size: ${val(code.blockFontSize)} !important;`);
  if (val(code.blockLineHeight)) preCodeDecls.push(`line-height: ${val(code.blockLineHeight)} !important;`);
  if (val(code.inlineBackground) || val(code.blockBackground)) {
    preCodeDecls.push('background-color: transparent !important;');
  }
  if (hasBlockStyling) {
    preCodeDecls.push('display: block !important;');
    preCodeDecls.push('width: 100% !important;');
    preCodeDecls.push('box-sizing: border-box !important;');
  }
  pushRule(blocks, 'pre code, pre.hljs code', preCodeDecls);

  const copyBtnDecls: string[] = [];
  if (val(code.blockBackground)) copyBtnDecls.push(`background-color: ${val(code.blockBackground)} !important;`);
  if (val(code.blockColor)) copyBtnDecls.push(`color: ${val(code.blockColor)} !important;`);
  if (val(code.blockBorderColor)) copyBtnDecls.push(`border-color: ${val(code.blockBorderColor)} !important;`);
  pushRule(blocks, '.code-block-copy-button', copyBtnDecls);

  // 8. highlight.js Syntax Highlighting
  const syn = resolved.syntax ?? {};
  if (val(syn.comment)) {
    pushRule(blocks, '.hljs-comment, .hljs-quote, .hljs-meta, .hljs-doctag', [
      `color: ${val(syn.comment)} !important;`,
    ]);
  }
  if (val(syn.keyword)) {
    pushRule(
      blocks,
      '.hljs-keyword, .hljs-operator, .hljs-tag, .hljs-name, .hljs-selector-tag, .hljs-selector-id, .hljs-selector-class, .hljs-selector-attr, .hljs-selector-pseudo, .hljs-meta .hljs-keyword',
      [`color: ${val(syn.keyword)} !important;`]
    );
  }
  if (val(syn.function)) {
    pushRule(blocks, '.hljs-title.function_, .hljs-section', [
      `color: ${val(syn.function)} !important;`,
    ]);
  }

  const typeDecls: string[] = [];
  if (val(syn.type)) typeDecls.push(`color: ${val(syn.type)} !important;`);
  if (syn.typeItalic) typeDecls.push('font-style: italic;');
  pushRule(blocks, '.hljs-title.class_, .hljs-class .hljs-title, .hljs-type', typeDecls);

  const builtinDecls: string[] = [];
  if (val(syn.builtin)) builtinDecls.push(`color: ${val(syn.builtin)} !important;`);
  if (syn.builtinItalic) builtinDecls.push('font-style: italic;');
  pushRule(blocks, '.hljs-built_in, .hljs-builtin-name', builtinDecls);

  if (val(syn.number)) {
    pushRule(
      blocks,
      '.hljs-number, .hljs-literal, .hljs-symbol, .hljs-bullet, .hljs-variable.constant_',
      [`color: ${val(syn.number)} !important;`]
    );
  }
  if (val(syn.string)) {
    pushRule(
      blocks,
      '.hljs-string, .hljs-regexp, .hljs-template-variable, .hljs-char.escape_',
      [`color: ${val(syn.string)} !important;`]
    );
  }
  if (val(syn.variable)) {
    pushRule(blocks, '.hljs-variable, .hljs-punctuation, .hljs-subst', [
      `color: ${val(syn.variable)} !important;`,
    ]);
  }

  const attrDecls: string[] = [];
  if (val(syn.attribute)) attrDecls.push(`color: ${val(syn.attribute)} !important;`);
  if (syn.attributeItalic) attrDecls.push('font-style: italic;');
  pushRule(blocks, '.hljs-attr, .hljs-attribute', attrDecls);

  const paramsDecls: string[] = [];
  if (val(syn.params)) paramsDecls.push(`color: ${val(syn.params)} !important;`);
  if (syn.paramsItalic) paramsDecls.push('font-style: italic;');
  pushRule(blocks, '.hljs-params', paramsDecls);

  if (val(syn.link)) {
    pushRule(blocks, '.hljs-link', [`color: ${val(syn.link)} !important;`]);
  }
  if (val(syn.addition)) {
    pushRule(blocks, '.hljs-addition', [`color: ${val(syn.addition)} !important;`]);
  }
  if (val(syn.deletion)) {
    pushRule(blocks, '.hljs-deletion', [`color: ${val(syn.deletion)} !important;`]);
  }

  const hasAnySyntax = Object.values(syn).some((v) => v === true || (typeof v === 'string' && v.trim() !== ''));
  if (hasAnySyntax) {
    pushRule(blocks, '.hljs-strong', ['font-weight: bold;']);
    pushRule(blocks, '.hljs-emphasis', ['font-style: italic;']);
  }

  // 9. Mermaid Diagrams
  const mmd = resolved.mermaid ?? {};
  const scalePct = parseScalePercent(mmd.scale);
  const fontRatio = parseFontSizeRatio(mmd.fontSize);

  const hasMmdContainerStyle = Boolean(
    val(mmd.background) ||
      val(mmd.borderColor) ||
      val(mmd.borderRadius) ||
      val(mmd.padding) ||
      val(mmd.maxWidth) ||
      mmd.center ||
      scalePct !== undefined
  );

  if (!sandbox) {
    const rootVarDecls: string[] = [];
    if (val(mmd.fontSize)) {
      rootVarDecls.push(`--vscode-font-size: ${val(mmd.fontSize)} !important;`);
    }
    if (val(mmd.fontFamily)) {
      rootVarDecls.push(`--vscode-font-family: ${val(mmd.fontFamily)} !important;`);
    }
    pushRule(blocks, ':root', rootVarDecls);

    const wrapperDecls: string[] = [];
    if (val(mmd.background)) wrapperDecls.push(`background-color: ${val(mmd.background)} !important;`);
    if (val(mmd.borderColor)) wrapperDecls.push(`border: 1px solid ${val(mmd.borderColor)} !important;`);
    if (val(mmd.borderRadius)) wrapperDecls.push(`border-radius: ${val(mmd.borderRadius)} !important;`);
    if (val(mmd.maxWidth)) {
      wrapperDecls.push(`max-width: ${val(mmd.maxWidth)} !important;`);
      wrapperDecls.push('margin-left: auto !important;');
      wrapperDecls.push('margin-right: auto !important;');
    }
    if (hasMmdContainerStyle) {
      wrapperDecls.push('padding: 0 !important;');
    }
    pushRule(blocks, '.mermaid-wrapper', wrapperDecls);

    if (hasMmdContainerStyle) {
      pushRule(blocks, '.mermaid-wrapper .mermaid', [
        'background: transparent !important;',
        'border: none !important;',
        'padding: 0 !important;',
        'margin: 0 !important;',
        'max-width: none !important;',
        'overflow: visible !important;',
      ]);
    }

    const wrapperSvgDecls: string[] = [];
    if (hasMmdContainerStyle) {
      wrapperSvgDecls.push('margin: 0 !important;');
    }
    if (val(mmd.padding)) {
      wrapperSvgDecls.push(`padding-top: ${val(mmd.padding)} !important;`);
      wrapperSvgDecls.push(`padding-bottom: ${val(mmd.padding)} !important;`);
      wrapperSvgDecls.push('box-sizing: content-box !important;');
    }
    if (scalePct !== undefined) {
      wrapperSvgDecls.push(`width: ${scalePct}% !important;`);
      wrapperSvgDecls.push('max-width: none !important;');
      wrapperSvgDecls.push('height: auto !important;');
    }
    pushRule(blocks, '.mermaid-wrapper .mermaid svg', wrapperSvgDecls);

    // Standalone .mermaid fallback (non-wrapped renderers)
    const standaloneDecls: string[] = [];
    if (val(mmd.background)) standaloneDecls.push(`background-color: ${val(mmd.background)} !important;`);
    if (val(mmd.borderColor)) standaloneDecls.push(`border: 1px solid ${val(mmd.borderColor)} !important;`);
    if (val(mmd.borderRadius)) standaloneDecls.push(`border-radius: ${val(mmd.borderRadius)} !important;`);
    if (val(mmd.padding)) standaloneDecls.push(`padding: ${val(mmd.padding)} !important;`);
    if (val(mmd.maxWidth)) {
      standaloneDecls.push(`max-width: ${val(mmd.maxWidth)} !important;`);
      standaloneDecls.push('margin-left: auto !important;');
      standaloneDecls.push('margin-right: auto !important;');
    }
    if (standaloneDecls.length > 0 || mmd.center || scalePct !== undefined) {
      standaloneDecls.push('display: block !important;');
      standaloneDecls.push('overflow-x: auto !important;');
      standaloneDecls.push('box-sizing: border-box !important;');
    }
    pushRule(blocks, ':not(.mermaid-content) > .mermaid', standaloneDecls);

    const standaloneSvgDecls: string[] = [];
    if (mmd.center) {
      standaloneSvgDecls.push('display: block !important;');
      standaloneSvgDecls.push('margin-left: auto !important;');
      standaloneSvgDecls.push('margin-right: auto !important;');
    }
    if (scalePct !== undefined) {
      standaloneSvgDecls.push(`width: ${scalePct}% !important;`);
      standaloneSvgDecls.push('max-width: none !important;');
      standaloneSvgDecls.push('height: auto !important;');
    } else if (mmd.center) {
      standaloneSvgDecls.push('max-width: 100%;');
      standaloneSvgDecls.push('height: auto;');
    }
    pushRule(blocks, ':not(.mermaid-content) > .mermaid svg', standaloneSvgDecls);
  } else {
    // Shadow DOM sandbox mode
    const mmdContainerDecls: string[] = [];
    if (val(mmd.background)) mmdContainerDecls.push(`background-color: ${val(mmd.background)} !important;`);
    if (val(mmd.borderColor)) mmdContainerDecls.push(`border: 1px solid ${val(mmd.borderColor)} !important;`);
    if (val(mmd.borderRadius)) mmdContainerDecls.push(`border-radius: ${val(mmd.borderRadius)} !important;`);
    if (val(mmd.padding)) mmdContainerDecls.push(`padding: ${val(mmd.padding)} !important;`);
    if (val(mmd.maxWidth)) {
      mmdContainerDecls.push(`max-width: ${val(mmd.maxWidth)} !important;`);
      mmdContainerDecls.push('margin-left: auto !important;');
      mmdContainerDecls.push('margin-right: auto !important;');
    }
    if (hasMmdContainerStyle || fontRatio !== undefined) {
      mmdContainerDecls.push('display: block !important;');
      mmdContainerDecls.push('overflow-x: auto !important;');
      mmdContainerDecls.push('box-sizing: border-box !important;');
    }
    pushRule(blocks, '.mermaid', mmdContainerDecls);

    const mmdSvgDecls: string[] = [];
    if (mmd.center) {
      mmdSvgDecls.push('display: block !important;');
      mmdSvgDecls.push('margin-left: auto !important;');
      mmdSvgDecls.push('margin-right: auto !important;');
    }
    if (scalePct !== undefined) {
      const effectivePct = Number((scalePct * (fontRatio ?? 1)).toFixed(2));
      mmdSvgDecls.push(`width: ${effectivePct}% !important;`);
      mmdSvgDecls.push('max-width: none !important;');
      mmdSvgDecls.push('height: auto !important;');
    } else if (fontRatio !== undefined) {
      const scaledPx = Math.round(460 * fontRatio);
      mmdSvgDecls.push(`width: ${scaledPx}px !important;`);
      mmdSvgDecls.push('max-width: none !important;');
      mmdSvgDecls.push('height: auto !important;');
    } else if (mmd.center) {
      mmdSvgDecls.push('max-width: 100%;');
      mmdSvgDecls.push('height: auto;');
    }
    pushRule(blocks, '.mermaid svg', mmdSvgDecls);
  }

  const mmdFontDecls: string[] = [];
  if (val(mmd.fontFamily)) mmdFontDecls.push(`font-family: ${val(mmd.fontFamily)} !important;`);
  pushRule(
    blocks,
    '.mermaid, .mermaid svg, .mermaid text, .mermaid tspan, .mermaid foreignObject, .mermaid .nodeLabel, .mermaid .edgeLabel, .mermaid .label',
    mmdFontDecls
  );

  const mmdNodeShapeDecls: string[] = [];
  if (val(mmd.nodeBackground)) mmdNodeShapeDecls.push(`fill: ${val(mmd.nodeBackground)} !important;`);
  if (val(mmd.nodeBorderColor)) mmdNodeShapeDecls.push(`stroke: ${val(mmd.nodeBorderColor)} !important;`);
  if (val(mmd.nodeBorderWidth)) mmdNodeShapeDecls.push(`stroke-width: ${val(mmd.nodeBorderWidth)} !important;`);
  pushRule(
    blocks,
    '.mermaid .node rect, .mermaid .node circle, .mermaid .node ellipse, .mermaid .node polygon, .mermaid .node path, .mermaid .basic.label-container, .mermaid .statediagram-state rect.basic',
    mmdNodeShapeDecls
  );

  if (val(mmd.nodeTextColor)) {
    pushRule(
      blocks,
      '.mermaid .nodeLabel, .mermaid .nodeLabel p, .mermaid .nodeLabel span, .mermaid .node text, .mermaid .label text, .mermaid .label span, .mermaid .label div',
      [
        `color: ${val(mmd.nodeTextColor)} !important;`,
        `fill: ${val(mmd.nodeTextColor)} !important;`,
      ]
    );
  }

  if (val(mmd.edgeColor)) {
    pushRule(
      blocks,
      '.mermaid .edgePath .path, .mermaid .flowchart-link, .mermaid path.transition, .mermaid .relation, .mermaid .messageLine0, .mermaid .messageLine1, .mermaid .actor-line',
      [`stroke: ${val(mmd.edgeColor)} !important;`]
    );
    pushRule(
      blocks,
      '.mermaid marker path, .mermaid .arrowheadPath, .mermaid #arrowhead path, .mermaid #crosshead path',
      [
        `fill: ${val(mmd.edgeColor)} !important;`,
        `stroke: ${val(mmd.edgeColor)} !important;`,
      ]
    );
  }

  const mmdEdgeLabelDecls: string[] = [];
  if (val(mmd.edgeLabelBackground)) {
    mmdEdgeLabelDecls.push(`background-color: ${val(mmd.edgeLabelBackground)} !important;`);
    mmdEdgeLabelDecls.push(`fill: ${val(mmd.edgeLabelBackground)} !important;`);
  }
  if (val(mmd.edgeLabelColor)) {
    mmdEdgeLabelDecls.push(`color: ${val(mmd.edgeLabelColor)} !important;`);
  }
  pushRule(
    blocks,
    '.mermaid .edgeLabel, .mermaid .edgeLabel rect, .mermaid .edgeLabel span, .mermaid .edgeLabel p, .mermaid .labelBkg',
    mmdEdgeLabelDecls
  );

  if (val(mmd.edgeLabelColor)) {
    pushRule(blocks, '.mermaid .edgeLabel text, .mermaid .messageText', [
      `fill: ${val(mmd.edgeLabelColor)} !important;`,
    ]);
  }

  const mmdClusterDecls: string[] = [];
  if (val(mmd.clusterBackground)) mmdClusterDecls.push(`fill: ${val(mmd.clusterBackground)} !important;`);
  if (val(mmd.clusterBorderColor)) mmdClusterDecls.push(`stroke: ${val(mmd.clusterBorderColor)} !important;`);
  pushRule(blocks, '.mermaid .cluster rect', mmdClusterDecls);

  if (val(mmd.clusterTitleColor)) {
    pushRule(
      blocks,
      '.mermaid .cluster-label, .mermaid .cluster-label span, .mermaid .cluster-label p, .mermaid .cluster text',
      [
        `color: ${val(mmd.clusterTitleColor)} !important;`,
        `fill: ${val(mmd.clusterTitleColor)} !important;`,
      ]
    );
  }

  const mmdActorDecls: string[] = [];
  if (val(mmd.actorBackground)) mmdActorDecls.push(`fill: ${val(mmd.actorBackground)} !important;`);
  if (val(mmd.actorBorderColor)) mmdActorDecls.push(`stroke: ${val(mmd.actorBorderColor)} !important;`);
  pushRule(blocks, '.mermaid .actor, .mermaid rect.actor', mmdActorDecls);

  if (val(mmd.actorTextColor)) {
    pushRule(blocks, '.mermaid text.actor, .mermaid text.actor > tspan', [
      `fill: ${val(mmd.actorTextColor)} !important;`,
    ]);
  }

  const mmdNoteDecls: string[] = [];
  if (val(mmd.noteBackground)) mmdNoteDecls.push(`fill: ${val(mmd.noteBackground)} !important;`);
  if (val(mmd.noteBorderColor)) mmdNoteDecls.push(`stroke: ${val(mmd.noteBorderColor)} !important;`);
  pushRule(blocks, '.mermaid .note, .mermaid rect.note', mmdNoteDecls);

  if (val(mmd.noteTextColor)) {
    pushRule(blocks, '.mermaid .noteText, .mermaid .noteText > tspan', [
      `fill: ${val(mmd.noteTextColor)} !important;`,
    ]);
  }

  // 10. Custom appended CSS
  const trimmedCustom = customCss.trim();
  if (trimmedCustom.length > 0) {
    const customBlock = sandbox ? scopeCustomCssForSandbox(trimmedCustom) : trimmedCustom;
    blocks.push(`/* Custom CSS */\n${customBlock}`);
  }

  return blocks.join('\n\n');
}
