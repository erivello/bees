import it from './it.json';

type TranslationNode = string | { [key: string]: TranslationNode };

const translations = it as TranslationNode;

function lookup(path: string): string {
  let value: TranslationNode | undefined = translations;

  for (const key of path.split('.')) {
    if (value === undefined || typeof value === 'string') {
      value = undefined;
      break;
    }
    value = Object.hasOwn(value, key) ? value[key] : undefined;
  }

  if (typeof value !== 'string') {
    throw new Error(`Missing translation for "${path}".`);
  }

  return value;
}

/** Translate a dotted key from the Italian translation file. */
export function t(path: string): string {
  return lookup(path);
}

/** Apply translations that live outside the DOM tree, such as the page title. */
export function applyDocumentTranslations(document: Document = window.document): void {
  document.title = t('app.title');
}
