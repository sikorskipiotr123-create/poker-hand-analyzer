import type { Metadata } from 'next';
import { SiteInformation } from '../site-information';

export const metadata: Metadata = { title: 'Polityka prywatności / Privacy policy · Poker Hand Analyzer', alternates: { canonical: '/privacy' } };
export default function PrivacyPage() { return <SiteInformation page="privacy" />; }
