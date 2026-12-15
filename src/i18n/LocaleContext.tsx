import { createContext, useContext, useMemo } from 'react';
import type { Locale } from './locale';
import { translate } from './translate';

export const LocaleContext = createContext<Locale>('he');

export function useLocale() {
  return useContext(LocaleContext);
}

export function useTranslation() {
  const locale = useLocale();
  return useMemo(() => translate.bind(null, locale), [locale]);
}
