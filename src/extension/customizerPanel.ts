import * as os from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { randomBytes } from 'node:crypto';
import { isBuiltInPresetId } from '../shared/presets';
import { t } from '../shared/i18n';
import {
  parseImportedJson,
  presetIdToFileName,
  serializeCustomPresetFile,
  serializeCustomPresetsBundle,
  serializeThemeExport,
} from '../shared/themeUtils';
import type {
  ExtensionToWebviewMessage,
  WebviewToExtensionMessage,
} from '../shared/types';
import type { ConfigService } from './configService';

const SAMPLE_MARKDOWN = `# Markdown Preview Customizer

Welcome! Edit styles in the **Markdown Preview Customizer** panel and watch this native VS Code preview update live.

## Inline & Headings

Here is **bold text**, *italic text*, <mark>highlighted text</mark>, \`inlineCode()\`, and a [hyperlink](https://code.visualstudio.com).

> "Great typography makes technical notes effortless to read."

---

### Nested Lists & Tables

1. First ordered item
2. Second ordered item
   - Nested bullet level 1
     - Nested bullet level 2

| Token | Role | Value |
| :--- | :--- | :--- |
| Background | Base Canvas | \`#282a36\` |
| Heading 1 | Primary Accent | \`#bd93f9\` |

### Syntax Highlighting

\`\`\`ts
// TypeScript sample
export class ThemeEngine<T extends object> {
  private readonly count: number = 42;

  constructor(public readonly name: string) {}

  public render(active: boolean): string {
    return active ? \`Theme: \${this.name}\` : 'default';
  }
}
\`\`\`

### Mermaid Diagram

\`\`\`mermaid
flowchart LR
  subgraph Theme["Theme Engine"]
    A[Markdown] -->|render| B(Custom CSS)
  end
  B --> C{VS Code Preview}
\`\`\`
`;

export class CustomizerPanel implements vscode.Disposable {
  public static readonly viewType = 'markdownPreviewCustomizer.panel';

  private panel: vscode.WebviewPanel | undefined;
  private readonly disposables: vscode.Disposable[] = [];
  private readonly onVisibilityChangeCallback?: () => void;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly configService: ConfigService,
    onVisibilityChange?: () => void
  ) {
    this.onVisibilityChangeCallback = onVisibilityChange;
    this.disposables.push(
      this.configService.onDidChangeState((state) => {
        this.postMessage({ type: 'syncState', state });
      })
    );
  }

  public isOpen(): boolean {
    return this.panel !== undefined;
  }

  public show(): void {
    const state = this.configService.getState();
    const title = t(state.locale, 'appTitle');

    if (this.panel) {
      this.panel.title = title;
      this.panel.reveal(vscode.ViewColumn.Beside);
      return;
    }

    const distUri = vscode.Uri.joinPath(this.extensionUri, 'dist');
    this.panel = vscode.window.createWebviewPanel(
      CustomizerPanel.viewType,
      title,
      vscode.ViewColumn.Active,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [distUri],
      }
    );

    this.panel.webview.html = this.getHtml(this.panel.webview);

    this.panel.onDidDispose(
      () => {
        this.panel = undefined;
        this.onVisibilityChangeCallback?.();
      },
      null,
      this.disposables
    );

    this.panel.webview.onDidReceiveMessage(
      (msg: WebviewToExtensionMessage) => {
        void this.handleMessage(msg);
      },
      null,
      this.disposables
    );

    this.onVisibilityChangeCallback?.();
  }

  public dispose(): void {
    this.panel?.dispose();
    this.panel = undefined;
    for (const d of this.disposables) {
      d.dispose();
    }
  }

  private postMessage(message: ExtensionToWebviewMessage): void {
    if (this.panel) {
      void this.panel.webview.postMessage(message);
    }
  }

  private async handleMessage(msg: WebviewToExtensionMessage): Promise<void> {
    const state = this.configService.getState();
    try {
      switch (msg.type) {
        case 'ready': {
          this.postMessage({ type: 'syncState', state: this.configService.getState() });
          break;
        }
        case 'updateState': {
          await this.configService.applyPatch(msg.patch, msg.revision);
          break;
        }
        case 'switchPreset': {
          await this.configService.switchPreset(msg.preset);
          break;
        }
        case 'createCustomPreset': {
          if (!msg.name.trim()) {
            this.postMessage({
              type: 'toast',
              level: 'error',
              message: t(state.locale, 'msgPresetNameRequired'),
            });
            break;
          }
          const created = await this.configService.createCustomPreset(msg.name, msg.source);
          this.postMessage({
            type: 'toast',
            level: 'info',
            message: t(state.locale, 'msgPresetCreated', { name: created.name }),
          });
          break;
        }
        case 'updateCustomPreset': {
          const updatedName = await this.configService.updateCustomPreset(msg.id);
          if (updatedName) {
            this.postMessage({
              type: 'toast',
              level: 'info',
              message: t(state.locale, 'msgPresetUpdated', { name: updatedName }),
            });
          }
          break;
        }
        case 'renameCustomPreset': {
          if (!msg.name.trim()) {
            this.postMessage({
              type: 'toast',
              level: 'error',
              message: t(state.locale, 'msgPresetNameRequired'),
            });
            break;
          }
          const renamed = await this.configService.renameCustomPreset(msg.id, msg.name);
          if (renamed) {
            this.postMessage({
              type: 'toast',
              level: 'info',
              message: t(state.locale, 'msgPresetRenamed', { name: renamed }),
            });
          }
          break;
        }
        case 'deleteCustomPreset': {
          const targetName = state.customPresets[msg.id]?.name;
          if (!targetName) break;
          if (!msg.confirmed) {
            const confirmLabel = t(state.locale, 'btnConfirmDelete');
            const confirmed = await vscode.window.showWarningMessage(
              t(state.locale, 'msgConfirmDeletePreset', { name: targetName }),
              { modal: true },
              confirmLabel
            );
            if (confirmed !== confirmLabel) break;
          }
          const deletedName = await this.configService.deleteCustomPreset(msg.id);
          if (deletedName) {
            this.postMessage({
              type: 'toast',
              level: 'info',
              message: t(state.locale, 'msgPresetDeleted', { name: deletedName }),
            });
          }
          break;
        }
        case 'resetOverrides': {
          await this.configService.resetOverrides();
          this.postMessage({
            type: 'toast',
            level: 'info',
            message: t(state.locale, 'msgResetSuccess'),
          });
          break;
        }
        case 'setScope': {
          this.configService.setScope(msg.scope);
          break;
        }
        case 'exportJson': {
          await this.handleExportJson();
          break;
        }
        case 'exportPreset': {
          await this.handleExportPreset(msg.id);
          break;
        }
        case 'exportAllPresets': {
          await this.handleExportAllPresets();
          break;
        }
        case 'exportCss': {
          await this.handleExportCss();
          break;
        }
        case 'importJson': {
          await this.handleImportJson();
          break;
        }
        case 'openPresetsFolder': {
          await this.handleOpenPresetsFolder();
          break;
        }
        case 'openSettingsJson': {
          const targetCmd =
            state.scope === 'workspace' && state.hasWorkspace
              ? 'workbench.action.openWorkspaceSettingsFile'
              : 'workbench.action.openSettingsJson';
          await vscode.commands.executeCommand(targetCmd);
          break;
        }
        case 'openMarkdownPreview': {
          await this.handleOpenMarkdownPreview();
          break;
        }
      }
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      this.postMessage({ type: 'toast', level: 'error', message: errorMsg });
    }
  }

  private notify(level: 'info' | 'error', message: string): void {
    if (this.panel) {
      this.postMessage({ type: 'toast', level, message });
    } else if (level === 'error') {
      void vscode.window.showErrorMessage(message);
    } else {
      void vscode.window.showInformationMessage(message);
    }
  }

  private getDefaultSaveUri(fileName: string): vscode.Uri {
    const workspaceFolder = vscode.workspace.workspaceFolders?.[0];
    if (workspaceFolder) {
      return vscode.Uri.joinPath(workspaceFolder.uri, fileName);
    }
    return vscode.Uri.file(path.join(os.homedir(), fileName));
  }

  public async handleExportJson(): Promise<void> {
    const state = this.configService.getState();
    const customEntry =
      !isBuiltInPresetId(state.preset) ? state.customPresets[state.preset] : undefined;

    if (customEntry) {
      const defaultFile = presetIdToFileName(state.preset);
      const uri = await vscode.window.showSaveDialog({
        defaultUri: this.getDefaultSaveUri(defaultFile),
        filters: { JSON: ['json'] },
      });
      if (!uri) return;

      const json = serializeCustomPresetFile(state.preset, {
        name: customEntry.name,
        styles: state.resolved,
        customCss: state.customCss.length > 0 ? state.customCss : undefined,
      });
      await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(`${json}\n`));
      this.notify(
        'info',
        t(state.locale, 'msgExportPresetSuccess', {
          name: customEntry.name,
          path: uri.fsPath,
        })
      );
      return;
    }

    const uri = await vscode.window.showSaveDialog({
      defaultUri: this.getDefaultSaveUri(`markdown-preview-${state.preset}.json`),
      filters: { JSON: ['json'] },
    });
    if (!uri) return;

    const json = serializeThemeExport(state);
    await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(json));
    this.notify(
      'info',
      t(state.locale, 'msgExportJsonSuccess', { path: uri.fsPath })
    );
  }

  public async handleExportPreset(id: string): Promise<void> {
    const state = this.configService.getState();
    const entry = state.customPresets[id];
    if (!entry) return;

    const entryToExport =
      state.preset === id
        ? {
            name: entry.name,
            styles: state.resolved,
            customCss: state.customCss.length > 0 ? state.customCss : undefined,
          }
        : entry;

    const uri = await vscode.window.showSaveDialog({
      defaultUri: this.getDefaultSaveUri(presetIdToFileName(id)),
      filters: { JSON: ['json'] },
    });
    if (!uri) return;

    const json = serializeCustomPresetFile(id, entryToExport);
    await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(`${json}\n`));
    this.notify(
      'info',
      t(state.locale, 'msgExportPresetSuccess', {
        name: entry.name,
        path: uri.fsPath,
      })
    );
  }

  public async handleExportAllPresets(): Promise<void> {
    const state = this.configService.getState();
    const count = Object.keys(state.customPresets).length;
    if (count === 0) {
      this.notify('info', t(state.locale, 'msgNoCustomPresets'));
      return;
    }

    const uri = await vscode.window.showSaveDialog({
      defaultUri: this.getDefaultSaveUri('markdown-preview-custom-presets.json'),
      filters: { JSON: ['json'] },
    });
    if (!uri) return;

    const json = serializeCustomPresetsBundle(state.customPresets);
    await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(`${json}\n`));
    this.notify(
      'info',
      t(state.locale, 'msgExportAllPresetsSuccess', {
        count,
        path: uri.fsPath,
      })
    );
  }

  public async handleExportCss(): Promise<void> {
    const state = this.configService.getState();
    const css = this.configService.getActiveCss();
    if (!css.trim()) {
      void vscode.window.showInformationMessage(t(state.locale, 'msgNoActiveCssToExport'));
      return;
    }
    const presetSlug = presetIdToFileName(state.preset).replace(/\.json$/i, '');
    const uri = await vscode.window.showSaveDialog({
      defaultUri: this.getDefaultSaveUri(`markdown-preview-${presetSlug}.css`),
      filters: { CSS: ['css'] },
    });
    if (!uri) return;

    await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(css));
    const message = t(state.locale, 'msgExportCssSuccess', { path: uri.fsPath });
    this.notify('info', message);
  }

  public async handleImportJson(): Promise<void> {
    const state = this.configService.getState();
    const uris = await vscode.window.showOpenDialog({
      canSelectMany: true,
      filters: { JSON: ['json'] },
    });
    if (!uris || uris.length === 0) return;

    let importedPresetsCount = 0;
    let lastImportedPresetName = '';
    let importedThemeConfig = false;

    for (const uri of uris) {
      const currentState = this.configService.getState();
      const bytes = await vscode.workspace.fs.readFile(uri);
      const text = new TextDecoder().decode(bytes);
      const parsed = parseImportedJson(text, currentState.customPresets);
      if (!parsed.ok) {
        this.notify(
          'error',
          t(currentState.locale, 'msgImportFailed', { error: parsed.error })
        );
        return;
      }

      if (parsed.kind === 'custom-preset') {
        const shouldActivate = uris.length === 1;
        const created = await this.configService.importCustomPreset(
          parsed.entry,
          parsed.suggestedId,
          shouldActivate
        );
        importedPresetsCount++;
        lastImportedPresetName = created.name;
      } else if (parsed.kind === 'custom-presets-bundle') {
        const res = await this.configService.importCustomPresetsBundle(parsed.presets);
        importedPresetsCount += res.count;
      } else {
        await this.configService.importTheme(
          parsed.preset,
          parsed.overrides,
          parsed.customCss
        );
        importedThemeConfig = true;
      }
    }

    const latestLocale = this.configService.getState().locale;
    if (importedPresetsCount === 1 && lastImportedPresetName) {
      this.notify(
        'info',
        t(latestLocale, 'msgImportPresetSuccess', { name: lastImportedPresetName })
      );
    } else if (importedPresetsCount > 1) {
      this.notify(
        'info',
        t(latestLocale, 'msgImportBundleSuccess', { count: importedPresetsCount })
      );
    } else if (importedThemeConfig) {
      this.notify('info', t(latestLocale, 'msgImportSuccess'));
    }
  }

  public async handleOpenPresetsFolder(): Promise<void> {
    const dir = this.configService.ensurePresetsDirectory();
    const dirUri = vscode.Uri.file(dir);
    const opened = await vscode.env.openExternal(dirUri);
    if (!opened) {
      await vscode.commands.executeCommand('revealFileInOS', dirUri);
    }
  }

  private async handleOpenMarkdownPreview(): Promise<void> {
    const mdEditor =
      vscode.window.visibleTextEditors.find(
        (ed) => ed.document.languageId === 'markdown'
      ) ??
      vscode.workspace.textDocuments.find((doc) => doc.languageId === 'markdown');

    if (mdEditor) {
      const doc = 'document' in mdEditor ? mdEditor.document : mdEditor;
      await vscode.window.showTextDocument(doc, vscode.ViewColumn.One, false);
      await vscode.commands.executeCommand('markdown.showPreviewToSide', doc.uri);
      return;
    }

    const doc = await vscode.workspace.openTextDocument({
      language: 'markdown',
      content: SAMPLE_MARKDOWN,
    });
    await vscode.window.showTextDocument(doc, vscode.ViewColumn.One, false);
    await vscode.commands.executeCommand('markdown.showPreviewToSide', doc.uri);
  }

  private getHtml(webview: vscode.Webview): string {
    const nonce = randomBytes(16).toString('hex');
    const styleUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview.css')
    );
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview.js')
    );

    const csp = [
      "default-src 'none'",
      `style-src ${webview.cspSource} 'unsafe-inline'`,
      `script-src 'nonce-${nonce}'`,
      `img-src ${webview.cspSource} data:`,
    ].join('; ');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="${csp}" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="stylesheet" href="${styleUri.toString()}" />
  <title>Markdown Preview Customizer</title>
</head>
<body>
  <div id="app"></div>
  <script nonce="${nonce}" src="${scriptUri.toString()}"></script>
</body>
</html>`;
  }
}
