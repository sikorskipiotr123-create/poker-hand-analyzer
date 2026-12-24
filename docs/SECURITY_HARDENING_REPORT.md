# Raport lokalnego utwardzenia bezpieczeństwa

Data: 24 grudnia 2026. Baza audytu: czysta kopia kodu wydania `6faecfa` Poker Hand Analyzer. Raport dotyczy lokalnej wersji z opisanymi poprawkami. Nie wdrażano jej, nie wysyłano zmian do repozytorium i nie zmieniano oryginalnego drzewa roboczego z osobnymi zmianami. Nie znaleziono obowiązującego `AGENTS.md` w kopii repozytorium ani na sprawdzonych ścieżkach nadrzędnych. Przegląd uwzględnił README, SECURITY.md i wcześniejszą dokumentację ochrony żądań, matematyki, limitów, ingressu, prywatnego stagingu i CI.

## Zakres i statusy

| Obszar | Status | Dowód i zakres |
| --- | --- | --- |
| 1. Walidacja serwerowa | PASS | Dwa wejścia HTTP: POST `/api/analyze` oraz GET/POST `/api/poker-game/import`. Dokładne kształty JSON, limity rzeczywistych bajtów, parametry selektora, dozwolone wartości i kontrola kontekstu przed obliczeniami lub użyciem usług. Nadmiarowe query odrzucane. Brak publicznych webhooków, dynamicznych parametrów ścieżki i formularzy serwerowych. |
| 2. Obsługa błędów | PASS | Błędy aplikacyjne mają kontrolowane kody, komunikaty i identyfikatory żądania. Testy izolują błędy transportu, odpowiedzi dostawcy i wyjątki wewnętrzne. Nie zmieniano odpowiedzi frameworka dla tras nieobsługiwanych przez aplikację. |
| 3. Uwierzytelnienie i dostęp | PASS | Brak kont jest celowy. Tryb private domyślnie wymaga Basic również w obu handlerach. Nieprawidłowa konfiguracja blokuje dostęp. Import w public korzysta z uprawnienia wynikającego z posiadania ważnego ciasteczka do konkretnego kontekstu. Zweryfikowano izolację dwóch sesji dla selektora AI. |
| RBAC, operacje administratora, organizacje, Supabase/RLS | NOT APPLICABLE | Brak endpointów administracyjnych, ról, kont, organizacji i integracji Supabase w Analyzerze. Osobny backend Poker Game nie jest tym repozytorium. |
| 4. Logi i monitoring | PARTIAL | Zdarzenia odmowy, błędów, limitów i nieudanej autoryzacji mają stały schemat i korelację z odpowiedzią. Brak kont oznacza brak identyfikatora użytkownika. Nie zweryfikowano dostępu, retencji, integralności ani alertów u hostera. |
| 5. Debugowanie produkcyjne | PASS | Lokalny build: brak map w `.next/static` i brak ścieżki diagnostycznej; próba pobrania typowej mapy, pliku środowiska i wejście na trasę diagnostyczną zwróciły 404. Brak sprawdzenia platformy produkcyjnej. |
| 6. Testy bezpieczeństwa | PASS | Testy jednostkowe, izolowane testy integracyjne (w tym osobne procesy i Redis na loopback) oraz test HTTP gotowej aplikacji w dwóch trybach. W testach nie użyto cudzych danych ani rzeczywistych kont. |
| 7. Implementacja i weryfikacja | PASS | Testy, ESLint, TypeScript i build produkcyjny. Brak zmian silnika pokera, limitów AI, protokołu współdzielonego magazynu i lockfile. |
| Produkcyjny Vercel, Upstash, OpenAI, przeglądarkowy E2E | NOT TESTED | Odtworzono lokalną konfigurację, nie odpytano produkcji, płatnych usług ani zewnętrznego Redis. Test HTTP nie zastępuje testu interakcji przeglądarkowych ani testu wiarygodności nagłówków Vercela. |

## Ustalenia i poprawki

Nie potwierdzono ryzyka krytycznego ani wysokiego w przejrzanym kodzie, w granicach tych testów. Nie oznacza to certyfikacji produkcji ani przeglądu wszystkich usług zależnych.

| Ryzyko | Ustalenie i skutki | Zmiana |
| --- | --- | --- |
| Średnie | Import używał wyłącznie bramki prywatnej z middleware; sam handler nie egzekwował jej w razie bezpośredniego wywołania. | [Handler importu](../lib/game-import-route.ts) stosuje istniejącą politykę `checkAnalyzeAccess` przed odczytem wejścia i dostępem do magazynu. Public zachowuje dostęp bez konta; nie zastępuje warunku posiadania biletu i sesji. |
| Średnie | Import odczytywał całą odpowiedź drugiej usługi przed sprawdzeniem rozmiaru. Limit 2048 wejścia sprawdzał liczbę znaków po odczycie, nie liczbę bajtów w trakcie. | [Wspólny czytnik](../lib/analyze-request-body.ts) ogranicza rzeczywiste bajty i wymaga poprawnego UTF-8. Import: 2048 B, 5 s na wejście, 2 000 000 B i 5 s na usługę, 12 s łącznie. AI: istniejący limit wejścia i deadline bez zmian; limit odpowiedzi 2 000 000 B, błędów dostawcy 16 384 B. |
| Średnie | Zagnieżdżone dane importu mogły zawierać dodatkowe atrybuty przy odpowiedzi przeglądarkowej i danych wejściowych AI. Nieprawidłowy selektor mógł wykonać odczyt Redis przed sprawdzeniem. | [Walidator payloadu](../lib/game-import-store.ts) sprawdza dokładne schematy obiektów wewnętrznych, referencje, limity, enumy i wybrane niezmienniki księgowe bez powielania silnika. [Walidacja selektora](../lib/game-import-analysis.ts) poprzedza sprawdzenie magazynu. Brak, wygaśnięcie, wadliwy lub niejednoznaczny cookie nie uprawniają do odczytu. |
| Średnie | Diagnostyka OpenAI logowała dowolne wartości wybranych pól błędu dostawcy. Nieobsłużony wyjątek w analizie wracał do frameworka. | [Adapter AI](../lib/ai-provider.ts) pomija surowe pola, ogranicza metadane do typów/liczb/ustalonych wartości i nie podąża za przekierowaniami. [Handler analizy](../lib/analyze-handler.ts) zwraca ogólną odpowiedź 500 dla nieoczekiwanych błędów. Import nie przekazuje treści błędu drugiej usługi. |
| Niskie | Brak identyfikatora do korelacji błędów API i logów; niespójny poziom szczegółowości. | [Telemetria API](../lib/api-observability.ts) generuje własny UUID i zwraca go w `X-Request-Id`. Zdarzenia JSON: timestamp, typ, poziom, trasa, status, rezultat i request ID. Nie używa nagłówka od klienta. Pojedynczy błąd danych jest informacją, nie rozpoznaniem ataku. Bez IP, payloadów, tokenów, identyfikatorów kart i danych kontaktowych. |
| Niskie | Jawny zakaz publikowania map klienta nie był zapisany w konfiguracji. | [Next config](../next.config.ts) jawnie wyłącza publiczne mapy klienta. Prywatne artefakty serwerowe pozostają poza tym ustawieniem. |

Oddzielnie [transport limitera AI](../lib/analyze-rate-limit.ts) nie podąża za przekierowaniami i odrzuca URL z danymi uwierzytelnienia lub fragmentem. Nie zmieniono Lua, zaufania do ingressu, limitów 5/IP/UTC i 100/UTC, warunków przyjęcia, limitów prób, równoległości, CSP, awaryjnego wyłącznika ani zachowania nieudanej analizy po przyjęciu. Import wciąż ufa kanonicznej, zaufanej usłudze Poker Game w zakresie faktów, których Analyzer nie odtwarza z własnego, niezależnego źródła.

## Wyniki weryfikacji

- Node.js 22.14.0, lockfile bez zmian, kopia bez plików środowiska i metadanych wdrożeniowych.
- `npm test`: 573 testy, zero błędów i pominięć. Osiem testów granic API; dodatkowa asercja izolacji dwóch sesji została również potwierdzona w osobnym przebiegu tych ośmiu testów.
- `npm run lint`, `npm run typecheck`, `npm run build` i `git diff --check`: PASS.
- `node scripts/security-http-smoke.cjs` po buildzie: PASS. Test w production na localhost: prywatny Basic, publiczna strona, nonce CSP, brak mapy i trasy diagnostycznej, odrzucenie niewłaściwego typu i żądania cross-site, wyłączony provider i kontrolowany błąd niezintegrowanego importu. W katalogu statycznym builda 0 plików `.map` i brak dopasowań dla sprawdzonych nazw kluczy serwerowych.
- Podstawowe testy integracyjne uruchamiają własny lokalny Redis na osobnym porcie z losowym hasłem i wyłączoną trwałością. Testy dostawcy używają fikcyjnych danych i mocków. Nie uruchomiono ponownego audytu zależności ani testu rzeczywistego płatnego wywołania.

## Zalecenia według priorytetu

1. **Przed włączeniem importu w produkcji:** sprawdzić w chronionym stagingu dokładny format z bieżącej wersji Poker Game i działanie sesji w przeglądarce. Zachować osobne hosty, HTTPS i dedykowany magazyn testowy. Tryb public importu nie ma własnego limitu prób; przed uruchomieniem skonfigurować i zweryfikować osobne ograniczenie ruchu na tej trasie, bez ingerencji w istniejące limity AI. Zweryfikować zachowanie przy przerwaniu żądania w fazie zapisu: operacja już wysłana do magazynu może się zakończyć pod jego własnym timeoutem.
2. **Monitoring:** ograniczyć dostęp do logów do operatorów, wymusić MFA oraz kontrolowaną retencję. Przy eksporcie użyć odbiorcy z dostępem tylko do dopisywania i rozdzielić uprawnienia odczytu i usuwania. Stan tych ustawień nie był weryfikowany. Alertować o wzroście liczby 401/403, powtarzających się 429 lub serii 5xx i potwierdzać kontekst przed etykietowaniem ruchu jako ataku. Sygnały dziennych limitów i wyłączenia AI odróżniać od awarii w regułach operatora. Starsze bezpieczne diagnostyki adapterów i Redis mogą nie mieć request ID; główne zdarzenie odpowiedzi ma korelację.
3. **Przed kolejną publikacją:** ponowić audyt zależności w CI, sprawdzić prywatny Preview i przejść rzeczywisty scenariusz UI w obu językach bez płatnych wywołań. Osobno potwierdzić retencję i kontrolę dostępu na platformie. Publiczna analiza AI nadal nie identyfikuje użytkowników ani botów; prawidłowe działanie zaufanego IP zależy od konfiguracji ingressu.
4. **Dalsze odseparowanie cookie importu:** przy uzgodnionym przejściu rozważyć nazwę z prefiksem `__Host-` dla HTTPS, unieważniając stare sesje. Obecny cookie jest HttpOnly, SameSite=Strict, przy HTTPS Secure i bez atrybutu Domain. Sam brak atrybutu Domain nie wyklucza ustawiania kolidujących cookies przez zaufane domeny siostrzane; odrzucanie duplikatów jest dodatkową barierą, nie pełnym zastępstwem prefiksu.
