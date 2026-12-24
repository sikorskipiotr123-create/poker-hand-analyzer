import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { REQUEST_LANGUAGE_HEADER, SITE_URL } from '../lib/site-seo';
import './globals.css';
import { LanguageProvider } from './providers';
import { SiteFooter } from './site-information';
// Per-request CSP nonces must never be captured in static HTML or shared caches.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { metadataBase: new URL(SITE_URL), title: 'Analizator Pokera', description: 'Texas Hold’em poker hand, equity, pot odds, and EV analysis.' };
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const initialLanguage = (await headers()).get(REQUEST_LANGUAGE_HEADER) === 'en' ? 'en' : 'pl';
  return <html lang={initialLanguage}><body><LanguageProvider initialLanguage={initialLanguage}>{children}<SiteFooter /></LanguageProvider></body></html>;
}
