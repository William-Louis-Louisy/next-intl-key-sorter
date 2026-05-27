import * as vscode from 'vscode';
import type { SortJsonOptions } from './sortJson';

export type ExtensionConfig = SortJsonOptions & {
  localesGlob: string;
  excludeGlob: string;
};

export const getExtensionConfig = (): ExtensionConfig => {
  const config = vscode.workspace.getConfiguration('nextIntlKeySorter');

  return {
    localesGlob: config.get<string>('localesGlob', '{messages,locales,src/messages,src/locales,src/i18n}/**/*.json'),
    excludeGlob: config.get<string>('excludeGlob', '**/{node_modules,.next,out,dist,build,coverage}/**'),
    indentSize: config.get<number>('indentSize', 2),
    finalNewline: config.get<boolean>('finalNewline', true),
    caseSensitive: config.get<boolean>('caseSensitive', false),
    numeric: config.get<boolean>('numeric', true)
  };
};
