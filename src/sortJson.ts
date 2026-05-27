export type SortJsonOptions = {
  indentSize: number;
  finalNewline: boolean;
  caseSensitive: boolean;
  numeric: boolean;
};

export type SortJsonResult = {
  formattedText: string;
  changed: boolean;
};

const isPlainObject = (value: unknown): value is Record<string, unknown> => {
  return Object.prototype.toString.call(value) === '[object Object]';
};

const createKeyComparator = (options: SortJsonOptions): ((a: string, b: string) => number) => {
  const collator = new Intl.Collator('en', {
    numeric: options.numeric,
    sensitivity: options.caseSensitive ? 'variant' : 'base'
  });

  return (a, b) => collator.compare(a, b);
};

export const sortTranslationValue = (
  value: unknown,
  compareKeys: (a: string, b: string) => number
): unknown => {
  if (Array.isArray(value)) {
    return value.map((item) => sortTranslationValue(item, compareKeys));
  }

  if (!isPlainObject(value)) {
    return value;
  }

  return Object.keys(value)
    .sort(compareKeys)
    .reduce<Record<string, unknown>>((acc, key) => {
      acc[key] = sortTranslationValue(value[key], compareKeys);
      return acc;
    }, {});
};

export const sortJsonText = (sourceText: string, options: SortJsonOptions): SortJsonResult => {
  const parsedJson: unknown = JSON.parse(sourceText);
  const compareKeys = createKeyComparator(options);
  const sortedJson = sortTranslationValue(parsedJson, compareKeys);

  const indent = options.indentSize === 0 ? 0 : options.indentSize;
  const formattedJson = JSON.stringify(sortedJson, null, indent);
  const formattedText = options.finalNewline ? `${formattedJson}\n` : formattedJson;

  return {
    formattedText,
    changed: sourceText !== formattedText
  };
};
