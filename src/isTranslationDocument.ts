import * as vscode from "vscode";
import * as path from "node:path";
import { minimatch } from "minimatch";

type TranslationDocumentConfig = {
  localesGlob: string;
  excludeGlob: string;
};

const toPosixPath = (value: string): string => value.replace(/\\/g, "/");

const getRelativeWorkspacePath = (uri: vscode.Uri): string | undefined => {
  const workspaceFolder = vscode.workspace.getWorkspaceFolder(uri);

  if (!workspaceFolder) {
    return undefined;
  }

  return toPosixPath(path.relative(workspaceFolder.uri.fsPath, uri.fsPath));
};

export const isTranslationDocument = (
  document: vscode.TextDocument,
  config: TranslationDocumentConfig,
): boolean => {
  if (document.uri.scheme !== "file") {
    return false;
  }

  if (document.languageId !== "json" && !document.fileName.endsWith(".json")) {
    return false;
  }

  const relativePath = getRelativeWorkspacePath(document.uri);

  if (!relativePath) {
    return false;
  }

  const minimatchOptions = {
    dot: true,
    nocase: process.platform === "win32",
  };

  if (
    config.excludeGlob &&
    minimatch(relativePath, config.excludeGlob, minimatchOptions)
  ) {
    return false;
  }

  return minimatch(relativePath, config.localesGlob, minimatchOptions);
};
