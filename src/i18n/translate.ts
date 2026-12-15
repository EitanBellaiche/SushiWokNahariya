import { interpolate, type Translation } from './format';
import type { Locale } from './locale';
import en from './en.json';
import ru from './ru.json';

const translations: Record<Exclude<Locale, 'he'>, Record<string, string>> = { en, ru };

export function translate(locale: Locale, source: string, ...values: (string | number | undefined)[]): string {
  const dictionary = locale === 'he' ? undefined : translations[locale];
  const text = dictionary && Object.prototype.hasOwnProperty.call(dictionary, source.trim()) ? dictionary[source.trim()] : source;
  return interpolate(text, ...values);
}

// Menu combinations store multiple descriptions in a single text block.
export function translateLines(t: Translation, source: string) {
  return source.split('\n').map((line) => t(line)).join('\n');
}

// These strings are assembled in the shared menu catalog for the order API.
export function translateRollDetails(t: Translation, source: string) {
  return source
    .replace(/^(.+) \(הרכבה אישית\)$/, (_, roll) => t('{0} (הרכבה אישית)', t(roll)))
    .replace(/^דג ₪(\d+) · צמחוני ₪(\d+)$/, (_, fish, veggie) => t('דג ₪{0} · צמחוני ₪{1}', fish, veggie));
}

export function translateCartOption(t: Translation, source: string) {
  if (source.startsWith('ללא ')) return t('ללא {0}', t(source.slice(4)));
  const separator = source.indexOf(': ');
  if (separator === -1) return t(source);
  const label = source.slice(0, separator);
  const roll = /^רול (\d+)$/.exec(label);
  const values = source.slice(separator + 2).split(', ').map((value) => {
    const withQuantityOrPrice = /^(.+?) (×\d+|\(\+₪[\d.]+\))$/.exec(value);
    return withQuantityOrPrice ? `${t(withQuantityOrPrice[1])} ${withQuantityOrPrice[2]}` : t(value);
  });
  return `${roll ? t('רול {0}', roll[1]) : t(label)}: ${values.join(', ')}`;
}

// The order API uses Hebrew for its messages, including for translated pages.
export function translateOrderError(t: Translation, locale: Locale, message: string, fallback: string) {
  if (locale === 'he' || !message) return message || fallback;
  const exact = t(message);
  if (exact !== message) return exact;

  const dynamicMessages = [
    [/^מינימום להזמנה הוא ₪(\d+)$/, 'מינימום להזמנה הוא ₪{0}'],
    [/^יש לבחור (\d+) תוספות$/, 'יש לבחור {0} תוספות'],
    [/^יש לבחור בדיוק (\d+) רולים$/, 'יש לבחור בדיוק {0} רולים'],
    [/^יש לבחור (.+) לכל (\d+) היחידות$/, 'יש לבחור {0} לכל {1} היחידות'],
    [/^נא לבחור (.+)$/, 'נא לבחור {0}'],
    [/^הערות מוגבלות ל-(\d+) תווים$/, 'הערות מוגבלות ל-{0} תווים'],
  ] as const;
  for (const [pattern, key] of dynamicMessages) {
    const match = pattern.exec(message);
    if (match) return t(key, ...match.slice(1).map((value) => t(value)));
  }
  return t(fallback);
}
