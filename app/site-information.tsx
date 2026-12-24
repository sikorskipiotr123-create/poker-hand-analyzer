'use client';

import Link from 'next/link';
import { useLanguage } from './providers';

const controller = 'Piotr Sikorski';
const email = 'sikorskupiotr@gmail.com';

const labels = {
  pl: { privacy: 'Polityka prywatności', contact: 'Kontakt', nav: 'Informacje o serwisie', home: 'Wróć do analizatora' },
  en: { privacy: 'Privacy policy', contact: 'Contact', nav: 'Site information', home: 'Back to the analyzer' },
};

export function SiteFooter() {
  const { language } = useLanguage();
  const t = labels[language];
  return <footer className="site-info-footer">
    <nav aria-label={t.nav}><Link href="/privacy">{t.privacy}</Link><Link href="/contact">{t.contact}</Link></nav>
  </footer>;
}

export function SiteInformation({ page }: { page: 'privacy' | 'contact' }) {
  const { language, setLanguage } = useLanguage();
  const t = labels[language];
  const mail = <a href={`mailto:${email}`}>{email}</a>;
  return <main className="site-info">
    <div className="site-info-top">
      <Link href="/">{t.home}</Link>
      <div className="site-info-language" role="group" aria-label={language === 'pl' ? 'Język' : 'Language'}>
        <button type="button" lang="pl" aria-pressed={language === 'pl'} onClick={() => setLanguage('pl')}>PL</button>
        <button type="button" lang="en" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>EN</button>
      </div>
    </div>
    <article className="surface site-info-copy">
      <h1>{t[page]}</h1>
      {page === 'contact' ? (language === 'pl' ? <>
        <p>Za Poker Hand Analyzer odpowiada {controller}. Pytania o działanie serwisu i prywatność możesz przesłać na adres {mail}.</p>
        <p>Do zgłoszenia błędu dołącz opis i przykład bez danych osobowych innych osób. Nie wysyłaj haseł ani kluczy API.</p>
      </> : <>
        <p>{controller} runs Poker Hand Analyzer. For questions about the site or your privacy, email {mail}.</p>
        <p>If you report a bug, include a description and an example without other people’s personal data. Please do not send passwords or API keys.</p>
      </>) : language === 'pl' ? <>
        <section><h2>Administrator i kontakt</h2><p>Administratorem danych związanych z serwisem Poker Hand Analyzer jest {controller}. W sprawach prywatności skontaktuj się przez {mail}.</p></section>
        <section><h2>Jakie dane są używane i w jakim celu</h2>
          <ul>
            <li><strong>Analiza matematyczna:</strong> obliczenia są wykonywane w przeglądarce. Dane rozdania używane wyłącznie w tym trybie nie są wysyłane do serwera analizatora.</li>
            <li><strong>Analiza AI:</strong> po wybraniu analizy serwer otrzymuje dane rozdania, takie jak karty, przebieg akcji, zakresy, stosy żetonów i ustawienia. Przekazuje dane potrzebne do wygenerowania odpowiedzi do OpenAI. Nie wpisuj danych osobowych ani poufnych informacji. Serwis nie prowadzi kont użytkowników ani archiwum przekazanych do AI rozdań.</li>
            <li><strong>Utrzymanie i bezpieczeństwo:</strong> ruch obsługuje Vercel. Adres IP jest używany do ograniczania liczby analiz, a liczniki w Upstash Redis używają kluczy wyliczanych z adresu IP, bez przechowywania surowego adresu w kluczu. Dane techniczne mogą pojawiać się w logach infrastruktury.</li>
            <li><strong>Kontakt:</strong> gdy napiszesz e-mail, używam Twojego adresu i treści wiadomości, by odpowiedzieć i obsłużyć zgłoszenie.</li>
          </ul>
        </section>
        <section><h2>Podstawy i okres przechowywania</h2>
          <p>Przetwarzanie danych potrzebnych do wykonania analizy odbywa się w celu świadczenia usługi na Twoje żądanie (art. 6 ust. 1 lit. b RODO). Bezpieczeństwo, zapobieganie nadużyciom i obsługa ogólnej korespondencji opierają się na prawnie uzasadnionych interesach administratora (art. 6 ust. 1 lit. f RODO).</p>
          <p>Liczniki prób wygasają automatycznie po krótkim okresie, a dzienne liczniki analiz resetują się o północy UTC. Korespondencja jest przechowywana w zakresie potrzebnym do obsługi sprawy lub ustalenia, dochodzenia albo obrony roszczeń. Dostawcy infrastruktury mogą przechowywać dane techniczne zgodnie ze swoimi warunkami i ustawieniami; brak archiwum rozdań w aplikacji nie oznacza zerowej retencji po stronie dostawców.</p>
        </section>
        <section><h2>Przeglądarka, dostawcy i przekazywanie danych</h2>
          <p>Wybór języka jest zapisywany w pamięci lokalnej przeglądarki do czasu zmiany lub usunięcia danych witryny. Kod analizatora nie zawiera skryptów reklamowych ani analitycznych. Czcionki pobierane są z Google Fonts, co powoduje połączenie przeglądarki z Google. Import rozdań, jeżeli zostanie włączony, korzysta z ciasteczka sesji i zaszyfrowanego kontekstu wygasającego po 30 minutach.</p>
          <p>W zależności od działania z aplikacji korzystają dostawcy hostingu, magazynu liczników, analizy AI, czcionek lub poczty. Niektórzy z nich mogą przetwarzać dane poza EOG. Informacje o kraju przetwarzania i stosowanych zabezpieczeniach uzyskasz pod adresem kontaktowym.</p>
        </section>
        <section><h2>Twoje prawa</h2>
          <p>W zależności od podstawy i okoliczności przetwarzania możesz żądać dostępu, sprostowania, usunięcia, ograniczenia lub przeniesienia danych oraz wnieść sprzeciw. Masz też prawo złożyć skargę do Prezesa Urzędu Ochrony Danych Osobowych. Możesz używać trybu matematycznego bez przesyłania rozdania do AI.</p>
        </section>
      </> : <>
        <section><h2>Controller and contact</h2><p>{controller} is the controller for personal data related to Poker Hand Analyzer. For privacy questions, email {mail}.</p></section>
        <section><h2>What data is used and why</h2>
          <ul>
            <li><strong>Mathematical analysis:</strong> calculations run in your browser. Hand data used only in this mode is not sent to the Analyzer server.</li>
            <li><strong>AI analysis:</strong> when you request it, the server receives hand data such as cards, actions, ranges, stacks and settings. It sends the data needed to generate a response to OpenAI. Do not enter personal or confidential information. The site does not maintain user accounts or an archive of hands submitted for AI review.</li>
            <li><strong>Operations and security:</strong> Vercel serves the site. Your IP address is used to enforce analysis limits. Upstash Redis uses keys derived from the IP address rather than storing the raw address in the counter key. Infrastructure logs may contain technical data.</li>
            <li><strong>Contact:</strong> if you email me, I use your address and message to reply and handle your inquiry.</li>
          </ul>
        </section>
        <section><h2>Legal bases and retention</h2>
          <p>Data needed to perform an analysis is processed to provide the service you request (GDPR Article 6(1)(b)). Security, abuse prevention and managing general correspondence are based on the controller’s legitimate interests (GDPR Article 6(1)(f)).</p>
          <p>Attempt counters expire automatically after a short period. Daily analysis counters reset at midnight UTC. Correspondence is kept as needed to handle the inquiry or establish, exercise or defend legal claims. Infrastructure providers may retain technical data according to their terms and settings. The absence of a hand archive in the app does not mean providers have zero retention.</p>
        </section>
        <section><h2>Browser storage, providers and transfers</h2>
          <p>Your language choice is kept in browser local storage until you change it or clear site data. The Analyzer code contains no advertising or analytics scripts. Your browser connects to Google Fonts to load fonts. If hand import is enabled, it uses a session cookie and encrypted context that expires after 30 minutes.</p>
          <p>Depending on what you do, hosting, quota storage, AI analysis, font and email providers may be involved. Some may process data outside the EEA. Contact me for information about processing locations and safeguards.</p>
        </section>
        <section><h2>Your rights</h2>
          <p>Depending on the basis and circumstances of processing, you can request access, correction, erasure, restriction or portability, and object to processing. You can also lodge a complaint with the Polish Personal Data Protection Office. You can use mathematical analysis without submitting a hand to AI.</p>
        </section>
      </>}
    </article>
  </main>;
}
