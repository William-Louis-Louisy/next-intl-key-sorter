import * as vscode from "vscode";
import { sortJsonText } from "./sortJson";
import { getExtensionConfig } from "./config";
import { isTranslationDocument } from "./isTranslationDocument";

type SortFileResult = "changed" | "unchanged" | "failed";

type DocumentSortResult =
  | {
      status: "changed";
      formattedText: string;
    }
  | {
      status: "unchanged";
    }
  | {
      status: "failed";
    };

const textDecoder = new TextDecoder("utf-8");
const textEncoder = new TextEncoder();

const getFullDocumentRange = (document: vscode.TextDocument): vscode.Range => {
  const sourceText = document.getText();

  return new vscode.Range(
    document.positionAt(0),
    document.positionAt(sourceText.length),
  );
};

const getSortedDocumentText = (
  document: vscode.TextDocument,
  options: { silent?: boolean } = {},
): DocumentSortResult => {
  const config = getExtensionConfig();

  try {
    const sourceText = document.getText();
    const result = sortJsonText(sourceText, config);

    if (!result.changed) {
      return { status: "unchanged" };
    }

    return {
      status: "changed",
      formattedText: result.formattedText,
    };
  } catch (error) {
    if (!options.silent) {
      const message = error instanceof Error ? error.message : String(error);

      vscode.window.showErrorMessage(
        `next-intl Key Sorter: invalid JSON in ${document.fileName}. ${message}`,
      );
    }

    return { status: "failed" };
  }
};

const applyTextToOpenDocument = async (
  document: vscode.TextDocument,
  formattedText: string,
): Promise<boolean> => {
  const edit = new vscode.WorkspaceEdit();

  edit.replace(document.uri, getFullDocumentRange(document), formattedText);

  return vscode.workspace.applyEdit(edit);
};

const sortOpenDocument = async (
  document: vscode.TextDocument,
): Promise<SortFileResult> => {
  const result = getSortedDocumentText(document);

  if (result.status !== "changed") {
    return result.status;
  }

  const applied = await applyTextToOpenDocument(document, result.formattedText);

  return applied ? "changed" : "failed";
};

const sortUri = async (uri: vscode.Uri): Promise<SortFileResult> => {
  const openDocument = vscode.workspace.textDocuments.find(
    (document) => document.uri.toString() === uri.toString(),
  );

  if (openDocument) {
    return sortOpenDocument(openDocument);
  }

  const config = getExtensionConfig();

  try {
    const fileContent = await vscode.workspace.fs.readFile(uri);
    const sourceText = textDecoder.decode(fileContent);
    const result = sortJsonText(sourceText, config);

    if (!result.changed) {
      return "unchanged";
    }

    await vscode.workspace.fs.writeFile(
      uri,
      textEncoder.encode(result.formattedText),
    );

    return "changed";
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    vscode.window.showErrorMessage(
      `next-intl Key Sorter: failed to sort ${uri.fsPath}. ${message}`,
    );

    return "failed";
  }
};

const getActiveJsonDocument = (): vscode.TextDocument | undefined => {
  const activeEditor = vscode.window.activeTextEditor;

  if (!activeEditor) {
    vscode.window.showWarningMessage("next-intl Key Sorter: no active editor.");
    return undefined;
  }

  return activeEditor.document;
};

const showSingleFileResult = (result: SortFileResult): void => {
  if (result === "changed") {
    vscode.window.showInformationMessage(
      "next-intl Key Sorter: translation file sorted.",
    );
  }

  if (result === "unchanged") {
    vscode.window.showInformationMessage(
      "next-intl Key Sorter: translation file was already sorted.",
    );
  }
};

const sortCurrentFile = async (resource?: vscode.Uri): Promise<void> => {
  if (resource) {
    if (!resource.fsPath.endsWith(".json")) {
      vscode.window.showWarningMessage(
        "next-intl Key Sorter: selected file is not a JSON file.",
      );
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

  if (document.languageId !== "json" && !document.fileName.endsWith(".json")) {
    vscode.window.showWarningMessage(
      "next-intl Key Sorter: the current file is not a JSON file.",
    );
    return;
  }

  const result = await sortOpenDocument(document);

  showSingleFileResult(result);
};

const sortAllTranslationFiles = async (): Promise<void> => {
  const config = getExtensionConfig();
  const files = await vscode.workspace.findFiles(
    config.localesGlob,
    config.excludeGlob,
  );

  if (files.length === 0) {
    vscode.window.showWarningMessage(
      `next-intl Key Sorter: no files found with glob "${config.localesGlob}".`,
    );
    return;
  }

  let changed = 0;
  let unchanged = 0;
  let failed = 0;

  await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: "Sorting next-intl translation files",
      cancellable: false,
    },
    async (progress) => {
      for (const [index, uri] of files.entries()) {
        progress.report({
          message: `${index + 1}/${files.length}: ${vscode.workspace.asRelativePath(uri)}`,
          increment: 100 / files.length,
        });

        const result = await sortUri(uri);

        if (result === "changed") changed += 1;
        if (result === "unchanged") unchanged += 1;
        if (result === "failed") failed += 1;
      }
    },
  );

  const summary = `next-intl Key Sorter: ${changed} changed, ${unchanged} unchanged, ${failed} failed.`;

  if (failed > 0) {
    vscode.window.showWarningMessage(summary);
    return;
  }

  vscode.window.showInformationMessage(summary);
};

const createDocumentFormattingProvider =
  (): vscode.DocumentFormattingEditProvider => ({
    provideDocumentFormattingEdits(document): vscode.TextEdit[] {
      const config = getExtensionConfig();

      if (!config.formatterEnabled) {
        return [];
      }

      if (!isTranslationDocument(document, config)) {
        return [];
      }

      const result = getSortedDocumentText(document, { silent: true });

      if (result.status !== "changed") {
        return [];
      }

      return [
        vscode.TextEdit.replace(
          getFullDocumentRange(document),
          result.formattedText,
        ),
      ];
    },
  });

export const activate = (context: vscode.ExtensionContext): void => {
  context.subscriptions.push(
    vscode.commands.registerCommand(
      "nextIntlKeySorter.sortCurrentFile",
      sortCurrentFile,
    ),
    vscode.commands.registerCommand(
      "nextIntlKeySorter.sortAllTranslationFiles",
      sortAllTranslationFiles,
    ),
    vscode.languages.registerDocumentFormattingEditProvider(
      {
        language: "json",
        scheme: "file",
      },
      createDocumentFormattingProvider(),
    ),
  );
};

export const deactivate = (): void => undefined;
