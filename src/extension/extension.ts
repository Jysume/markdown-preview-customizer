import * as path from 'node:path';
import * as vscode from 'vscode';
import { sanitizeStyleContent } from '../shared/cssGenerator';
import {
  getBuiltInPresetLabel,
  getBuiltInPresetShortName,
  t,
} from '../shared/i18n';
import { PRESET_IDS, isBuiltInPresetId } from '../shared/presets';
import { countOverrides } from '../shared/themeUtils';
import type { PresetId } from '../shared/types';
import { ConfigService } from './configService';
import { CustomizerPanel } from './customizerPanel';
import { PresetStore } from './presetStore';

interface MarkdownItLike {
  renderer: {
    render: (tokens: unknown[], options: unknown, env: unknown) => string;
  };
}

export function activate(context: vscode.ExtensionContext) {
  const presetStore = new PresetStore(
    path.join(context.globalStorageUri.fsPath, 'presets')
  );
  presetStore.startWatching();
  const configService = new ConfigService(presetStore);
  let statusBarItem: vscode.StatusBarItem | undefined;

  const getPresetDisplayName = (
    state: ReturnType<ConfigService['getState']>
  ): string => {
    if (isBuiltInPresetId(state.preset)) {
      return getBuiltInPresetShortName(state.locale, state.preset);
    }
    return state.customPresets[state.preset]?.name ?? state.preset;
  };

  const getActiveBadge = (
    locale: ReturnType<ConfigService['getState']>['locale']
  ): string => `✓ ${t(locale, 'badgeActive')}`;

  const updateStatusBar = (): void => {
    if (!statusBarItem) return;
    const showSetting = configService.getShowStatusBarItem();
    const activeEditor = vscode.window.activeTextEditor;
    const isMarkdownEditor = activeEditor?.document.languageId === 'markdown';

    if (!showSetting || (!isMarkdownEditor && !panel.isOpen())) {
      statusBarItem.hide();
      return;
    }

    const state = configService.getState();
    const presetName = getPresetDisplayName(state);
    const overrideCount = countOverrides(state.overrides);
    const suffix = overrideCount > 0 ? ` +${overrideCount}` : '';
    const statusLabel = state.enabled
      ? `${presetName}${suffix}`
      : t(state.locale, 'statusDisabled');

    statusBarItem.text = `$(paintcan) MD: ${statusLabel}`;
    statusBarItem.tooltip = t(state.locale, 'statusTooltip', {
      preset: presetName,
      status: state.enabled ? 'ON' : t(state.locale, 'statusDisabled'),
    });
    statusBarItem.show();
  };

  const panel = new CustomizerPanel(
    context.extensionUri,
    configService,
    updateStatusBar
  );

  statusBarItem = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Right,
    100
  );
  statusBarItem.command = 'markdownPreviewCustomizer.openCustomizer';

  context.subscriptions.push(
    presetStore,
    configService,
    panel,
    statusBarItem,
    configService.onDidChangeState(() => updateStatusBar()),
    vscode.window.onDidChangeActiveTextEditor(() => updateStatusBar()),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('markdownPreviewCustomizer.showStatusBarItem')) {
        updateStatusBar();
      }
    }),
    vscode.commands.registerCommand('markdownPreviewCustomizer.openCustomizer', () => {
      panel.show();
    }),
    vscode.commands.registerCommand('markdownPreviewCustomizer.switchPreset', async () => {
      const state = configService.getState();
      type PresetPickItem = vscode.QuickPickItem & { preset?: PresetId };
      const items: PresetPickItem[] = PRESET_IDS.map((id) => ({
        label: getBuiltInPresetLabel(state.locale, id),
        description: id === state.preset ? getActiveBadge(state.locale) : undefined,
        preset: id,
      }));

      const customEntries = Object.entries(state.customPresets);
      if (customEntries.length > 0) {
        items.push({
          label: t(state.locale, 'presetGroupCustom'),
          kind: vscode.QuickPickItemKind.Separator,
        });
        for (const [id, entry] of customEntries) {
          items.push({
            label: entry.name,
            description: id === state.preset ? getActiveBadge(state.locale) : id,
            preset: id,
          });
        }
      }

      const picked = await vscode.window.showQuickPick(items, {
        placeHolder: t(state.locale, 'msgPresetPlaceholder'),
      });
      if (picked?.preset) {
        await configService.switchPreset(picked.preset);
      }
    }),
    vscode.commands.registerCommand('markdownPreviewCustomizer.createPreset', async () => {
      const state = configService.getState();
      const name = await vscode.window.showInputBox({
        prompt: t(state.locale, 'msgCreatePresetPrompt'),
        placeHolder: t(state.locale, 'modalPresetNamePlaceholder'),
        validateInput: (val) =>
          val.trim().length === 0 ? t(state.locale, 'msgPresetNameRequired') : undefined,
      });
      if (!name) return;
      const created = await configService.createCustomPreset(name, 'current');
      void vscode.window.showInformationMessage(
        t(state.locale, 'msgPresetCreated', { name: created.name })
      );
    }),
    vscode.commands.registerCommand('markdownPreviewCustomizer.deletePreset', async () => {
      const state = configService.getState();
      const customEntries = Object.entries(state.customPresets);
      if (customEntries.length === 0) {
        void vscode.window.showInformationMessage(t(state.locale, 'msgNoCustomPresets'));
        return;
      }
      const items = customEntries.map(([id, entry]) => ({
        label: entry.name,
        description: id === state.preset ? getActiveBadge(state.locale) : id,
        id,
      }));
      const picked = await vscode.window.showQuickPick(items, {
        placeHolder: t(state.locale, 'msgSelectPresetToDelete'),
      });
      if (!picked) return;

      const confirmLabel = t(state.locale, 'btnConfirmDelete');
      const confirmed = await vscode.window.showWarningMessage(
        t(state.locale, 'msgConfirmDeletePreset', { name: picked.label }),
        { modal: true },
        confirmLabel
      );
      if (confirmed !== confirmLabel) return;

      const deletedName = await configService.deleteCustomPreset(picked.id);
      if (deletedName) {
        void vscode.window.showInformationMessage(
          t(state.locale, 'msgPresetDeleted', { name: deletedName })
        );
      }
    }),
    vscode.commands.registerCommand('markdownPreviewCustomizer.toggleEnabled', async () => {
      await configService.toggleEnabled();
    }),
    vscode.commands.registerCommand('markdownPreviewCustomizer.exportCss', async () => {
      await panel.handleExportCss();
    }),
    vscode.commands.registerCommand('markdownPreviewCustomizer.exportPreset', async () => {
      const state = configService.getState();
      const customEntries = Object.entries(state.customPresets);
      if (customEntries.length === 0) {
        void vscode.window.showInformationMessage(t(state.locale, 'msgNoCustomPresets'));
        return;
      }

      const exportAllId = '__ALL__';
      const items = [
        {
          label: t(state.locale, 'msgExportAllOption', { count: customEntries.length }),
          description: 'markdown-preview-custom-presets.json',
          id: exportAllId,
        },
        ...customEntries.map(([id, entry]) => ({
          label: entry.name,
          description: id === state.preset ? getActiveBadge(state.locale) : id,
          id,
        })),
      ];

      const picked = await vscode.window.showQuickPick(items, {
        placeHolder: t(state.locale, 'msgSelectPresetToExport'),
      });
      if (!picked) return;

      if (picked.id === exportAllId) {
        await panel.handleExportAllPresets();
      } else {
        await panel.handleExportPreset(picked.id);
      }
    }),
    vscode.commands.registerCommand('markdownPreviewCustomizer.importPresets', async () => {
      await panel.handleImportJson();
    }),
    vscode.commands.registerCommand('markdownPreviewCustomizer.openPresetsFolder', async () => {
      await panel.handleOpenPresetsFolder();
    }),
    vscode.commands.registerCommand('markdownPreviewCustomizer.resetOverrides', async () => {
      const state = configService.getState();
      await configService.resetOverrides();
      void vscode.window.showInformationMessage(t(state.locale, 'msgResetSuccess'));
    })
  );

  void configService.migrateLegacySettingsIfNeeded().then((count) => {
    if (count > 0) {
      const st = configService.getState();
      void vscode.window.showInformationMessage(
        t(st.locale, 'msgMigratedPresets', { count })
      );
    }
  });

  updateStatusBar();

  return {
    extendMarkdownIt(md: MarkdownItLike) {
      const originalRender = md.renderer.render.bind(md.renderer);
      md.renderer.render = (tokens: unknown[], options: unknown, env: unknown) => {
        const html = originalRender(tokens, options, env);
        // Only inject styles when rendering an actual VS Code Markdown document preview
        if (
          !env ||
          typeof env !== 'object' ||
          !('currentDocument' in env) ||
          !(env as { currentDocument?: unknown }).currentDocument
        ) {
          return html;
        }
        const css = configService.getActiveCss();
        if (!css) {
          return html;
        }
        return `<style id="mpc-custom-style">${sanitizeStyleContent(css)}</style>\n${html}`;
      };
      return md;
    },
  };
}

export function deactivate(): void {
  // All disposables are tracked via context.subscriptions
}
