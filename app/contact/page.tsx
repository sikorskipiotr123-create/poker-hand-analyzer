import type { Metadata } from 'next';
import { SiteInformation } from '../site-information';

export const metadata: Metadata = { title: 'Kontakt / Contact · Poker Hand Analyzer', alternates: { canonical: '/contact' } };
export default function ContactPage() { return <SiteInformation page="contact" />; }
