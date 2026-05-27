import { describe, expect, it } from 'vitest';
import { sortJsonText } from './sortJson';

const baseOptions = {
  indentSize: 2,
  finalNewline: true,
  caseSensitive: false,
  numeric: true
};

describe('sortJsonText', () => {
  it('sorts root keys alphabetically', () => {
    const source = '{"z":"Z","a":"A","m":"M"}\n';

    expect(sortJsonText(source, baseOptions).formattedText).toBe(`{
  "a": "A",
  "m": "M",
  "z": "Z"
}\n`);
  });

  it('sorts nested namespaces recursively', () => {
    const source = JSON.stringify({
      Common: {
        save: 'Save',
        cancel: 'Cancel'
      },
      Account: {
        profile: {
          update: 'Update',
          delete: 'Delete'
        },
        billing: 'Billing'
      }
    });

    expect(sortJsonText(source, baseOptions).formattedText).toBe(`{
  "Account": {
    "billing": "Billing",
    "profile": {
      "delete": "Delete",
      "update": "Update"
    }
  },
  "Common": {
    "cancel": "Cancel",
    "save": "Save"
  }
}\n`);
  });

  it('keeps array order but sorts objects inside arrays', () => {
    const source = JSON.stringify({
      list: [
        { z: 'Z', a: 'A' },
        { b: 'B', a: 'A' }
      ]
    });

    expect(sortJsonText(source, baseOptions).formattedText).toBe(`{
  "list": [
    {
      "a": "A",
      "z": "Z"
    },
    {
      "a": "A",
      "b": "B"
    }
  ]
}\n`);
  });

  it('uses natural numeric ordering when enabled', () => {
    const source = '{"item10":"10","item2":"2","item1":"1"}';

    expect(sortJsonText(source, baseOptions).formattedText).toBe(`{
  "item1": "1",
  "item2": "2",
  "item10": "10"
}\n`);
  });
});
