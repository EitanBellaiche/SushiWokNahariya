export const locales = ['he', 'en', 'ru'] as const;
export type Locale = (typeof locales)[number];

export const languageNames: Record<Locale, string> = { he: 'עברית', en: 'English', ru: 'Русский' };

export function getLocale(pathname: string): Locale {
  const segment = pathname.split('/')[1];
  return segment === 'en' || segment === 'ru' ? segment : 'he';
}

export function localeBase(locale: Locale) {
  return locale === 'he' ? '' : `/${locale}`;
}

export function localizedPath(locale: Locale, path = '/') {
  return localeBase(locale) + path;
}

export function direction(locale: Locale) {
  return locale === 'he' ? 'rtl' : 'ltr';
}
