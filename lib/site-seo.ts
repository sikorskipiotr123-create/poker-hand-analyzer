import type { Metadata } from 'next';
import type { AppLanguage } from './i18n';
import { getApplicationAccessMode } from './deployment-policy';

export const SITE_URL = 'https://poker-analyzer.com';
export const REQUEST_LANGUAGE_HEADER = 'x-pha-document-language';
export const HOME_PATH = { pl: '/', en: '/en' } as const;

const homeContent = {
  pl: {
    title: 'Kalkulator equity i analiza rozdań Texas Hold’em',
    description: 'Oblicz equity, pot odds i EV sprawdzenia w Texas Hold’em. Porównaj konkretne ręce lub zakresy i przeanalizuj przebieg rozdania z AI.',
    locale: 'pl_PL',
  },
  en: {
    title: 'Poker Equity Calculator and Hand Analyzer | Texas Hold’em',
    description: 'Calculate poker equity, pot odds, and call EV for Texas Hold’em. Compare known hands or ranges and review the full hand with AI.',
    locale: 'en_US',
  },
};

export function homeMetadata(language: AppLanguage): Metadata {
  const { title, description, locale } = homeContent[language];
  const canonical = HOME_PATH[language];
  return {
    title, description,
    alternates: { canonical, languages: { pl: '/', en: '/en', 'x-default': '/' } },
    openGraph: {
      type: 'website', siteName: 'Poker Hand Analyzer', title, description,
      url: canonical, locale, alternateLocale: [homeContent[language === 'en' ? 'pl' : 'en'].locale],
    },
  };
}

/** A public Preview does not become an indexing target. Invalid access configuration fails closed. */
export function isPublicSearchEnvironment(): boolean {
  try {
    return getApplicationAccessMode() === 'public' &&
      (process.env.VERCEL !== '1' || process.env.VERCEL_ENV === 'production');
  } catch { return false; }
}
