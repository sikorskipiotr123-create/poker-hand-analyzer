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
      <Link href={language === 'en' ? '/en' : '/'}>{t.home}</Link>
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
            <li><strong>Analiza AI:</strong> dopiero po kliknięciu przycisku uruchamiającego analizę AI serwer otrzymuje dane rozdania, takie jak karty, przebieg akcji, zakresy, stosy żetonów i ustawienia. Przekazuje dane potrzebne do wygenerowania odpowiedzi do OpenAI. Nie wpisuj danych osobowych ani poufnych informacji. Serwis nie prowadzi kont użytkowników ani archiwum przekazanych do AI rozdań.</li>
            <li><strong>Utrzymanie i bezpieczeństwo:</strong> ruch obsługuje Vercel. Adres IP jest używany do ograniczania liczby analiz, a liczniki w Upstash Redis używają kluczy wyliczanych z adresu IP, bez przechowywania surowego adresu w kluczu. Dane techniczne mogą pojawiać się w logach infrastruktury.</li>
            <li><strong>Kontakt:</strong> gdy napiszesz e-mail, używam Twojego adresu i treści wiadomości, by odpowiedzieć i obsłużyć zgłoszenie.</li>
          </ul>
        </section>
        <section><h2>Podstawy i okres przechowywania</h2>
          <p>Przetwarzanie danych potrzebnych do wykonania analizy odbywa się w celu świadczenia usługi na Twoje żądanie (art. 6 ust. 1 lit. b RODO). Bezpieczeństwo, zapobieganie nadużyciom i obsługa ogólnej korespondencji opierają się na prawnie uzasadnionych interesach administratora (art. 6 ust. 1 lit. f RODO).</p>
          <p>Redis zlicza próby przesłania analizy w oknach 10-minutowych. Dzienne limity przyjętych analiz resetują się o północy UTC. Osobno Vercel udostępnia <a href="https://vercel.com/docs/logs/runtime">logi wykonania z ostatniej godziny na planie Hobby</a>. Ta godzina nie określa czasu przechowywania wszystkich danych przez Vercel.</p>
          <p>W analizach aplikacja używa ustawienia <code>store: false</code>, aby nie zapisywać odpowiedzi w API OpenAI do późniejszego pobrania. Nie wyłącza to logów monitorowania nadużyć. <a href="https://developers.openai.com/api/docs/guides/your-data">Domyślnie OpenAI może przechowywać te logi do 30 dni</a>; mogą one zawierać treść zapytań lub odpowiedzi. Dokumentacja OpenAI wskazuje wyjątki, m.in. wymagania prawne.</p>
          <p>Okres przechowywania korespondencji zależy od czasu potrzebnego na obsługę i zamknięcie sprawy. Jeżeli wiadomości są potrzebne do ustalenia, dochodzenia lub obrony roszczeń, mogą być przechowywane dłużej w tym celu.</p>
        </section>
        <section><h2>Przeglądarka, dostawcy i przekazywanie danych</h2>
          <p>Wybór języka jest zapisywany w pamięci lokalnej przeglądarki do czasu zmiany lub usunięcia danych witryny. Kod analizatora nie zawiera skryptów reklamowych ani analitycznych. Czcionki pobierane są z Google Fonts, co powoduje połączenie przeglądarki z Google. Import rozdań, jeżeli zostanie włączony, korzysta z ciasteczka sesji i zaszyfrowanego kontekstu wygasającego po 30 minutach.</p>
          <p>Funkcje Vercela i główny region bazy Upstash są skonfigurowane we Frankfurcie. Nie oznacza to, że wszystkie dane pozostają w Europejskim Obszarze Gospodarczym (EOG). <a href="https://vercel.com/legal/dpa">Vercel</a>, <a href="https://upstash.com/static/trust/dpa.pdf">Upstash</a> i <a href="https://openai.com/policies/data-processing-addendum/">OpenAI</a> opisują w warunkach przetwarzania zabezpieczenia transferów poza EOG, w tym standardowe klauzule umowne, tam gdzie mają zastosowanie. Google opisuje zasady transferów dla swoich usług, w tym używanych tutaj czcionek i poczty, w <a href="https://policies.google.com/privacy/frameworks?hl=pl">informacji o zasadach przekazywania danych</a>. O informacje o konkretnym transferze i o kopię stosowanych zabezpieczeń możesz poprosić pod adresem kontaktowym.</p>
        </section>
        <section><h2>Twoje prawa</h2>
          <p>W zależności od podstawy i okoliczności przetwarzania możesz żądać dostępu, sprostowania, usunięcia, ograniczenia lub przeniesienia danych oraz wnieść sprzeciw. Masz też prawo złożyć skargę do Prezesa Urzędu Ochrony Danych Osobowych. Możesz używać trybu matematycznego bez przesyłania rozdania do AI.</p>
        </section>
      </> : <>
        <section><h2>Controller and contact</h2><p>{controller} is the controller for personal data related to Poker Hand Analyzer. For privacy questions, email {mail}.</p></section>
        <section><h2>What data is used and why</h2>
          <ul>
            <li><strong>Mathematical analysis:</strong> calculations run in your browser. Hand data used only in this mode is not sent to the Analyzer server.</li>
            <li><strong>AI analysis:</strong> only after you click the button to start AI analysis, the server receives hand data such as cards, actions, ranges, stacks and settings. It sends the data needed to generate a response to OpenAI. Do not enter personal or confidential information. The site does not maintain user accounts or an archive of hands submitted for AI review.</li>
            <li><strong>Operations and security:</strong> Vercel serves the site. Your IP address is used to enforce analysis limits. Upstash Redis uses keys derived from the IP address rather than storing the raw address in the counter key. Infrastructure logs may contain technical data.</li>
            <li><strong>Contact:</strong> if you email me, I use your address and message to reply and handle your inquiry.</li>
          </ul>
        </section>
        <section><h2>Legal bases and retention</h2>
          <p>Data needed to perform an analysis is processed to provide the service you request (GDPR Article 6(1)(b)). Security, abuse prevention and managing general correspondence are based on the controller’s legitimate interests (GDPR Article 6(1)(f)).</p>
          <p>Redis counts attempts to submit an analysis in 10-minute windows. Daily limits on admitted analyses reset at midnight UTC. Separately, Vercel makes <a href="https://vercel.com/docs/logs/runtime">runtime logs from the last hour available on the Hobby plan</a>. This hour does not describe retention of all data by Vercel.</p>
          <p>The app sets <code>store: false</code> so OpenAI does not save Responses API results for later retrieval. This does not disable abuse monitoring logs. <a href="https://developers.openai.com/api/docs/guides/your-data">By default, OpenAI may keep these logs for up to 30 days</a>, and they may contain request or response content. OpenAI documents exceptions, including legal requirements.</p>
          <p>How long correspondence is kept depends on how long it takes to handle and close the inquiry. Messages may be kept longer when needed to establish, exercise or defend legal claims.</p>
        </section>
        <section><h2>Browser storage, providers and transfers</h2>
          <p>Your language choice is kept in browser local storage until you change it or clear site data. The Analyzer code contains no advertising or analytics scripts. Your browser connects to Google Fonts to load fonts. If hand import is enabled, it uses a session cookie and encrypted context that expires after 30 minutes.</p>
          <p>Vercel functions and the primary Upstash database region are configured in Frankfurt. This does not mean that all data stays in the European Economic Area (EEA). <a href="https://vercel.com/legal/dpa">Vercel</a>, <a href="https://upstash.com/static/trust/dpa.pdf">Upstash</a> and <a href="https://openai.com/policies/data-processing-addendum/">OpenAI</a> describe safeguards for transfers outside the EEA in their data processing terms, including Standard Contractual Clauses where applicable. Google describes transfers for its services, including the fonts and email used here, in its <a href="https://policies.google.com/privacy/frameworks?hl=en">data transfer frameworks notice</a>. Email me for details of a specific transfer or a copy of the applicable safeguards.</p>
        </section>
        <section><h2>Your rights</h2>
          <p>Depending on the basis and circumstances of processing, you can request access, correction, erasure, restriction or portability, and object to processing. You can also lodge a complaint with the Polish Personal Data Protection Office. You can use mathematical analysis without submitting a hand to AI.</p>
        </section>
      </>}
    </article>
  </main>;
}
