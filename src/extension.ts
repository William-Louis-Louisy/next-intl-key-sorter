import * as vscode from 'vscode';
import { getExtensionConfig } from './config';
import { sortJsonText } from './sortJson';

type SortFileResult = 'changed' | 'unchanged' | 'failed';

const textDecoder = new TextDecoder('utf-8');
const textEncoder = new TextEncoder();

const getFullDocumentRange = (document: vscode.TextDocument): vscode.Range => {
  const firstLine = document.lineAt(0);
  const lastLine = document.lineAt(document.lineCount - 1);

  return new vscode.Range(firstLine.range.start, lastLine.range.end);
};

const applyTextToOpenDocument = async (
  document: vscode.TextDocument,
  formattedText: string
): Promise<boolean> => {
  const edit = new vscode.WorkspaceEdit();
  edit.replace(document.uri, getFullDocumentRange(document), formattedText);
  return vscode.workspace.applyEdit(edit);
};

const sortOpenDocument = async (document: vscode.TextDocument): Promise<SortFileResult> => {
  const config = getExtensionConfig();

  try {
    const sourceText = document.getText();
    const result = sortJsonText(sourceText, config);

    if (!result.changed) {
      return 'unchanged';
    }

    const applied = await applyTextToOpenDocument(document, result.formattedText);
    return applied ? 'changed' : 'failed';
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    vscode.window.showErrorMessage(`next-intl Key Sorter: invalid JSON in ${document.fileName}. ${message}`);
    return 'failed';
  }
};

const sortUri = async (uri: vscode.Uri): Promise<SortFileResult> => {
  const openDocument = vscode.workspace.textDocuments.find((document) => document.uri.toString() === uri.toString());

  if (openDocument) {
    return sortOpenDocument(openDocument);
  }

  const config = getExtensionConfig();

  try {
    const fileContent = await vscode.workspace.fs.readFile(uri);
    const sourceText = textDecoder.decode(fileContent);
    const result = sortJsonText(sourceText, config);

    if (!result.changed) {
      return 'unchanged';
    }

    await vscode.workspace.fs.writeFile(uri, textEncoder.encode(result.formattedText));
    return 'changed';
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    vscode.window.showErrorMessage(`next-intl Key Sorter: failed to sort ${uri.fsPath}. ${message}`);
    return 'failed';
  }
};

const getActiveJsonDocument = (): vscode.TextDocument | undefined => {
  const activeEditor = vscode.window.activeTextEditor;

  if (!activeEditor) {
    vscode.window.showWarningMessage('next-intl Key Sorter: no active editor.');
    return undefined;
  }

  return activeEditor.document;
};

const showSingleFileResult = (result: SortFileResult): void => {
  if (result === 'changed') {
    vscode.window.showInformationMessage('next-intl Key Sorter: translation file sorted.');
  }

  if (result === 'unchanged') {
    vscode.window.showInformationMessage('next-intl Key Sorter: translation file was already sorted.');
  }
};

const sortCurrentFile = async (resource?: vscode.Uri): Promise<void> => {
  if (resource) {
    if (!resource.fsPath.endsWith('.json')) {
      vscode.window.showWarningMessage('next-intl Key Sorter: selected file is not a JSON file.');
      return;
    }

    const result = await sortUri(resource);
    showSingleFileResult(result);
    return;
  }

  const document = getActiveJsonDocument();

  if (!document) {
    return;
  }

  if (document.languageId !== 'json' && !document.fileName.endsWith('.json')) {
    vscode.window.showWarningMessage('next-intl Key Sorter: the current file is not a JSON file.');
    return;
  }

  const result = await sortOpenDocument(document);
  showSingleFileResult(result);
};

const sortAllTranslationFiles = async (): Promise<void> => {
  const config = getExtensionConfig();
  const files = await vscode.workspace.findFiles(config.localesGlob, config.excludeGlob);

  if (files.length === 0) {
    vscode.window.showWarningMessage(`next-intl Key Sorter: no files found with glob "${config.localesGlob}".`);
    return;
  }

  let changed = 0;
  let unchanged = 0;
  let failed = 0;

  await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: 'Sorting next-intl translation files',
      cancellable: false
    },
    async (progress) => {
      for (const [index, uri] of files.entries()) {
        progress.report({
          message: `${index + 1}/${files.length}: ${vscode.workspace.asRelativePath(uri)}`,
          increment: 100 / files.length
        });

        const result = await sortUri(uri);

        if (result === 'changed') changed += 1;
        if (result === 'unchanged') unchanged += 1;
        if (result === 'failed') failed += 1;
      }
    }
  );

  const summary = `next-intl Key Sorter: ${changed} changed, ${unchanged} unchanged, ${failed} failed.`;

  if (failed > 0) {
    vscode.window.showWarningMessage(summary);
    return;
  }

  vscode.window.showInformationMessage(summary);
};

export const activate = (context: vscode.ExtensionContext): void => {
  context.subscriptions.push(
    vscode.commands.registerCommand('nextIntlKeySorter.sortCurrentFile', sortCurrentFile),
    vscode.commands.registerCommand('nextIntlKeySorter.sortAllTranslationFiles', sortAllTranslationFiles)
  );
};

export const deactivate = (): void => undefined;
