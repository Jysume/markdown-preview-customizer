import { generatePreviewCss, sanitizeStyleContent } from '../shared/cssGenerator';
import type { MarkdownThemeConfig } from '../shared/types';

/**
 * Baseline Markdown CSS approximating VS Code's built-in `markdown.css` + `highlight.css`
 * inside the isolated Shadow DOM sandbox so `vscode-default` looks authentic.
 */
const SANDBOX_BASELINE_CSS = `
:host {
  display: block;
  width: 100%;
  min-height: 100%;
  box-sizing: border-box;
}
.mpc-preview-doc {
  box-sizing: border-box;
  min-height: 100%;
  padding: 20px 26px 40px 26px;
  font-family: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif);
  font-size: 14px;
  line-height: 22px;
  color: var(--vscode-editor-foreground, #cccccc);
  background-color: var(--vscode-editor-background, #1e1e1e);
  word-wrap: break-word;
}
.mpc-preview-doc h1, .mpc-preview-doc h2, .mpc-preview-doc h3,
.mpc-preview-doc h4, .mpc-preview-doc h5, .mpc-preview-doc h6 {
  font-weight: 600;
  margin-top: 22px;
  margin-bottom: 12px;
  line-height: 1.25;
}
.mpc-preview-doc h1 { font-size: 2em; margin-top: 0; padding-bottom: 0.3em; border-bottom: 1px solid rgba(128,128,128,0.28); }
.mpc-preview-doc h2 { font-size: 1.5em; padding-bottom: 0.3em; border-bottom: 1px solid rgba(128,128,128,0.28); }
.mpc-preview-doc h3 { font-size: 1.25em; }
.mpc-preview-doc h4 { font-size: 1em; }
.mpc-preview-doc h5 { font-size: 0.875em; }
.mpc-preview-doc h6 { font-size: 0.85em; }
.mpc-preview-doc p { margin: 0 0 14px 0; }
.mpc-preview-doc a { color: var(--vscode-textLink-foreground, #3794ff); text-decoration: none; }
.mpc-preview-doc a:hover { text-decoration: underline; }
.mpc-preview-doc blockquote {
  margin: 0 0 14px 0;
  padding: 4px 16px 4px 12px;
  border-left: 5px solid var(--vscode-textBlockQuote-border, #007acc);
  background: var(--vscode-textBlockQuote-background, rgba(127, 127, 127, 0.1));
  border-radius: 2px;
}
.mpc-preview-doc blockquote p:last-child { margin-bottom: 0; }
.mpc-preview-doc hr { border: 0; height: 1px; background-color: rgba(128,128,128,0.3); margin: 18px 0; }
.mpc-preview-doc img { max-width: 100%; }
.mpc-preview-doc table { border-collapse: collapse; margin-bottom: 14px; }
.mpc-preview-doc th, .mpc-preview-doc td { padding: 6px 12px; border: 1px solid rgba(128,128,128,0.3); text-align: left; }
.mpc-preview-doc th { font-weight: 600; }
.mpc-preview-doc ul, .mpc-preview-doc ol { margin: 0 0 12px 0; padding-left: 26px; }
.mpc-preview-doc code {
  font-family: var(--vscode-editor-font-family, Consolas, monospace);
  font-size: 0.92em;
  padding: 2px 5px;
  border-radius: 3px;
  background-color: var(--vscode-textCodeBlock-background, rgba(128,128,128,0.18));
}
.mpc-preview-doc pre, .mpc-preview-doc pre.hljs {
  padding: 14px 16px;
  border-radius: 4px;
  overflow-x: auto;
  background-color: var(--vscode-textCodeBlock-background, rgba(128,128,128,0.15));
  border: 1px solid var(--vscode-widget-border, rgba(128,128,128,0.25));
  margin: 0 0 14px 0;
}
.mpc-preview-doc pre code { padding: 0; background: none; }
.mpc-preview-doc .hljs-comment { color: #6a9955; }
.mpc-preview-doc .hljs-keyword, .mpc-preview-doc .hljs-operator { color: #569cd6; }
.mpc-preview-doc .hljs-title.function_ { color: #dcdcaa; }
.mpc-preview-doc .hljs-title.class_, .mpc-preview-doc .hljs-type, .mpc-preview-doc .hljs-built_in { color: #4ec9b0; }
.mpc-preview-doc .hljs-number, .mpc-preview-doc .hljs-literal { color: #b5cea8; }
.mpc-preview-doc .hljs-string { color: #ce9178; }
.mpc-preview-doc .hljs-attr, .mpc-preview-doc .hljs-attribute { color: #9cdcfe; }
.mpc-preview-doc .hljs-params { color: #9cdcfe; }
.mpc-preview-doc .hljs-addition { color: #89d185; }
.mpc-preview-doc .hljs-deletion { color: #f48771; }

/* Baseline Mermaid defaults */
.mpc-preview-doc .mermaid {
  margin: 0 0 14px 0;
  padding: 12px;
  border-radius: 4px;
  border: 1px solid rgba(128, 128, 128, 0.25);
  background: rgba(128, 128, 128, 0.06);
  overflow-x: auto;
}
.mpc-preview-doc .mermaid svg {
  max-width: 100%;
  height: auto;
  font-family: inherit;
  font-size: 14px;
}
.mpc-preview-doc .mermaid .node rect {
  fill: rgba(128, 128, 128, 0.16);
  stroke: rgba(128, 128, 128, 0.65);
  stroke-width: 1.5px;
}
.mpc-preview-doc .mermaid .nodeLabel {
  fill: var(--vscode-editor-foreground, #cccccc);
}
.mpc-preview-doc .mermaid .edgePath .path,
.mpc-preview-doc .mermaid .actor-line {
  stroke: rgba(128, 128, 128, 0.85);
  stroke-width: 1.5px;
  fill: none;
}
.mpc-preview-doc .mermaid .arrowheadPath {
  fill: rgba(128, 128, 128, 0.85);
  stroke: rgba(128, 128, 128, 0.85);
}
.mpc-preview-doc .mermaid .labelBkg {
  fill: var(--vscode-editor-background, #1e1e1e);
}
.mpc-preview-doc .mermaid .edgeLabel text {
  fill: var(--vscode-editor-foreground, #cccccc);
  font-size: 11px;
}
.mpc-preview-doc .mermaid .cluster rect {
  fill: rgba(128, 128, 128, 0.08);
  stroke: rgba(128, 128, 128, 0.45);
  stroke-dasharray: 4 3;
}
.mpc-preview-doc .mermaid .cluster-label {
  fill: var(--vscode-editor-foreground, #cccccc);
  font-weight: 600;
  font-size: 12px;
}
.mpc-preview-doc .mermaid rect.actor {
  fill: rgba(128, 128, 128, 0.16);
  stroke: rgba(128, 128, 128, 0.65);
  stroke-width: 1.5px;
}
.mpc-preview-doc .mermaid text.actor {
  fill: var(--vscode-editor-foreground, #cccccc);
  font-weight: 600;
}
.mpc-preview-doc .mermaid rect.note {
  fill: rgba(255, 220, 120, 0.15);
  stroke: rgba(255, 220, 120, 0.6);
  stroke-width: 1px;
}
.mpc-preview-doc .mermaid text.noteText {
  fill: var(--vscode-editor-foreground, #cccccc);
  font-size: 11.5px;
}

/* Click-to-Inspect hover highlight */
.mpc-preview-doc.inspect-active [data-inspect] {
  cursor: crosshair;
  transition: outline-color 0.1s ease;
}
.mpc-preview-doc.inspect-active [data-inspect].mpc-inspect-hover {
  outline: 2px dashed #3794ff !important;
  outline-offset: 2px;
}
`;

const SAMPLE_SVG_DATA_URI =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="72" viewBox="0 0 280 72">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#bd93f9"/>
          <stop offset="50%" stop-color="#ff79c6"/>
          <stop offset="100%" stop-color="#8be9fd"/>
        </linearGradient>
      </defs>
      <rect width="280" height="72" rx="10" fill="#21222c" stroke="#6272a4" stroke-width="1.5"/>
      <circle cx="38" cy="36" r="16" fill="url(#g)"/>
      <text x="66" y="33" fill="#f8f8f2" font-family="sans-serif" font-size="13" font-weight="bold">Markdown Preview</text>
      <text x="66" y="50" fill="#8be9fd" font-family="monospace" font-size="11">Image Alignment &amp; Radius</text>
    </svg>`
  );

const SAMPLE_HTML = `
<h1 data-inspect="headings.h1">H1: Markdown Preview Customizer</h1>
<p data-inspect="colors.foreground">
  Live preview of <strong data-inspect="inline.strongColor">bold text</strong>,
  <em data-inspect="inline.emColor">italic emphasis</em>,
  <mark data-inspect="inline.markBackground">highlighted mark</mark>,
  <code data-inspect="code.inlineColor">inlineCode()</code>, and a
  <a href="javascript:void(0)" data-inspect="inline.linkColor">styled hyperlink</a>.
</p>

<h2 data-inspect="headings.h2">H2: Headings &amp; Divider</h2>
<h3 data-inspect="headings.h3">H3: Subheading Accent</h3>
<h4 data-inspect="headings.h4">H4: Detail Section</h4>
<h5 data-inspect="headings.h5">H5: Note Heading</h5>
<h6 data-inspect="headings.h6">H6: Footnote Heading</h6>

<blockquote data-inspect="blockquote.background">
  <p data-inspect="blockquote.color">Blockquote: Click me or any element to locate its style control immediately.</p>
</blockquote>

<hr data-inspect="elements.hrColor" />

<img src="${SAMPLE_SVG_DATA_URI}" alt="Sample Diagram" data-inspect="elements.imageBorderRadius" />

<h3 data-inspect="headings.h3">Tables &amp; Nested Lists</h3>
<table data-inspect="table.background">
  <thead>
    <tr>
      <th data-inspect="table.headerBackground">Element</th>
      <th data-inspect="table.headerColor">Category</th>
      <th data-inspect="table.borderColor">Status</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td data-inspect="table.cellBackground">Typography</td>
      <td data-inspect="table.cellColor">Global</td>
      <td data-inspect="table.cellColor">Active</td>
    </tr>
    <tr>
      <td data-inspect="table.stripedBackground">Even Row</td>
      <td data-inspect="table.cellColor">Table</td>
      <td data-inspect="table.cellColor">Custom</td>
    </tr>
  </tbody>
</table>

<ol>
  <li>Ordered step one</li>
  <li>Ordered step two
    <ul>
      <li>Nested item level 1
        <ul data-inspect="elements.listNestedGuideColor">
          <li>Nested indent guide level 2</li>
        </ul>
      </li>
    </ul>
  </li>
</ol>

<pre class="hljs" data-inspect="code.blockBackground"><code data-inspect="code.blockFontSize"><span class="hljs-comment" data-inspect="syntax.comment">// TypeScript syntax highlighting sample</span>
<span class="hljs-keyword" data-inspect="syntax.keyword">export</span> <span class="hljs-keyword" data-inspect="syntax.keyword">class</span> <span class="hljs-title class_" data-inspect="syntax.type">ThemePreview</span> <span class="hljs-punctuation" data-inspect="syntax.variable">{</span>
  <span class="hljs-keyword" data-inspect="syntax.keyword">private</span> <span class="hljs-attr" data-inspect="syntax.attribute">version</span><span class="hljs-punctuation" data-inspect="syntax.variable">:</span> <span class="hljs-built_in" data-inspect="syntax.builtin">number</span> <span class="hljs-operator" data-inspect="syntax.keyword">=</span> <span class="hljs-number" data-inspect="syntax.number">2.0</span><span class="hljs-punctuation" data-inspect="syntax.variable">;</span>

  <span class="hljs-title function_" data-inspect="syntax.function">applyTheme</span><span class="hljs-punctuation" data-inspect="syntax.variable">(</span><span class="hljs-params" data-inspect="syntax.params">name: string</span><span class="hljs-punctuation" data-inspect="syntax.variable">)</span> <span class="hljs-punctuation" data-inspect="syntax.variable">{</span>
    <span class="hljs-built_in" data-inspect="syntax.builtin">console</span>.<span class="hljs-title function_" data-inspect="syntax.function">log</span>(<span class="hljs-string" data-inspect="syntax.string">"Applied:"</span>, <span class="hljs-variable" data-inspect="syntax.variable">name</span>);
  <span class="hljs-punctuation" data-inspect="syntax.variable">}</span>
<span class="hljs-punctuation" data-inspect="syntax.variable">}</span>
<span class="hljs-addition" data-inspect="syntax.addition">+ Added line in diff preview</span>
<span class="hljs-deletion" data-inspect="syntax.deletion">- Removed line in diff preview</span></code></pre>

<h3 data-inspect="headings.h3">Mermaid Diagram</h3>
<div class="mermaid" data-inspect="mermaid.background">
  <svg width="460" height="178" viewBox="0 0 460 178" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <marker id="mpc-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" class="arrowheadPath" />
      </marker>
    </defs>
    <!-- Subgraph Cluster -->
    <g class="cluster">
      <rect x="10" y="10" width="265" height="156" rx="6" data-inspect="mermaid.clusterBackground" />
      <text x="22" y="29" class="cluster-label" data-inspect="mermaid.clusterTitleColor">Flowchart Subgraph</text>
    </g>
    <!-- Nodes -->
    <g class="node">
      <rect x="24" y="48" width="94" height="40" rx="5" data-inspect="mermaid.nodeBackground" />
      <text x="71" y="73" text-anchor="middle" class="nodeLabel" data-inspect="mermaid.nodeTextColor">Markdown</text>
    </g>
    <g class="node">
      <rect x="166" y="48" width="94" height="40" rx="5" data-inspect="mermaid.nodeBackground" />
      <text x="213" y="73" text-anchor="middle" class="nodeLabel" data-inspect="mermaid.nodeTextColor">Preview</text>
    </g>
    <!-- Edge & Label -->
    <g class="edgePath">
      <path d="M 118 68 L 163 68" class="path" marker-end="url(#mpc-arrow)" data-inspect="mermaid.edgeColor" />
    </g>
    <g class="edgeLabel">
      <rect x="122" y="96" width="46" height="20" rx="4" class="labelBkg" data-inspect="mermaid.edgeLabelBackground" />
      <text x="145" y="110" text-anchor="middle" data-inspect="mermaid.edgeLabelColor">render</text>
    </g>
    <!-- Sequence Actor & Note -->
    <g>
      <line x1="365" y1="54" x2="365" y2="162" class="actor-line" stroke-dasharray="4 3" data-inspect="mermaid.edgeColor" />
      <rect x="315" y="18" width="100" height="36" rx="4" class="actor" data-inspect="mermaid.actorBackground" />
      <text x="365" y="41" text-anchor="middle" class="actor" data-inspect="mermaid.actorTextColor">Actor: User</text>
      <rect x="302" y="92" width="126" height="42" rx="4" class="note" data-inspect="mermaid.noteBackground" />
      <text x="365" y="117" text-anchor="middle" class="noteText" data-inspect="mermaid.noteTextColor">Sequence Note</text>
    </g>
  </svg>
</div>
`;

export class PreviewSandbox {
  private readonly shadow: ShadowRoot;
  private readonly baseStyleEl: HTMLStyleElement;
  private readonly customStyleEl: HTMLStyleElement;
  private readonly docEl: HTMLDivElement;
  private inspectEnabled = true;
  private hoveredEl: Element | null = null;

  constructor(
    container: HTMLElement,
    private readonly onInspectField: (fieldPath: string) => void,
    private readonly onHoverInspect: (fieldPath: string | null) => void
  ) {
    this.shadow = container.attachShadow({ mode: 'open' });

    this.baseStyleEl = document.createElement('style');
    this.baseStyleEl.textContent = SANDBOX_BASELINE_CSS;

    this.customStyleEl = document.createElement('style');
    this.customStyleEl.id = 'mpc-sandbox-style';

    this.docEl = document.createElement('div');
    this.docEl.className = 'mpc-preview-doc inspect-active';
    this.docEl.innerHTML = SAMPLE_HTML;

    this.shadow.appendChild(this.baseStyleEl);
    this.shadow.appendChild(this.customStyleEl);
    this.shadow.appendChild(this.docEl);

    this.bindInspectEvents();
  }

  public setInspectEnabled(enabled: boolean): void {
    this.inspectEnabled = enabled;
    this.docEl.classList.toggle('inspect-active', enabled);
    if (!enabled) {
      this.clearHover();
      this.onHoverInspect(null);
    }
  }

  public update(enabled: boolean, resolved: MarkdownThemeConfig, customCss: string): void {
    if (!enabled) {
      this.customStyleEl.textContent = '';
      return;
    }
    const css = generatePreviewCss(resolved, customCss, { sandboxMode: true });
    this.customStyleEl.textContent = sanitizeStyleContent(css);
  }

  private clearHover(): void {
    if (this.hoveredEl) {
      this.hoveredEl.classList.remove('mpc-inspect-hover');
      this.hoveredEl = null;
    }
  }

  private findInspectTarget(target: EventTarget | null): Element | null {
    if (!(target instanceof Element)) return null;
    return target.closest('[data-inspect]');
  }

  private bindInspectEvents(): void {
    this.docEl.addEventListener('mousemove', (e) => {
      if (!this.inspectEnabled) return;
      const el = this.findInspectTarget(e.target);
      if (el !== this.hoveredEl) {
        this.clearHover();
        this.hoveredEl = el;
        if (el) {
          el.classList.add('mpc-inspect-hover');
          this.onHoverInspect(el.getAttribute('data-inspect'));
        } else {
          this.onHoverInspect(null);
        }
      }
    });

    this.docEl.addEventListener('mouseleave', () => {
      this.clearHover();
      this.onHoverInspect(null);
    });

    this.docEl.addEventListener('click', (e) => {
      if (!this.inspectEnabled) return;
      const el = this.findInspectTarget(e.target);
      const fieldPath = el?.getAttribute('data-inspect');
      if (!fieldPath) return;
      e.preventDefault();
      e.stopPropagation();
      this.onInspectField(fieldPath);
    });
  }
}
