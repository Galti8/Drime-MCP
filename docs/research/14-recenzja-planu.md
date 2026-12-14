# 14. Recenzje planu 1.1

Recenzje niezależnych krytyków (comm-delegate, rola reviewer, tylko odczyt). Każda uwaga ma decyzję Opusa
i miejsce poprawki. Uwagi sprawdzone w źródłach przed decyzją.

## Krytyk 1: `minimaxai/minimax-m3` (2026-12-14)

Przebieg: pierwsza próba przekroczyła limit 40 min (37 wywołań narzędzi, pusty raport: za długa lista lektur);
druga, z listą 10 plików i budżetem 20 wywołań, skończyła w 5 min. Werdykt krytyka: WARNING (2 × HIGH, 16 × MEDIUM).

### Błędy i pominięcia
| # | Waga | Uwaga (skrót) | Decyzja | Poprawka |
|---|---|---|---|---|
| 1 | HIGH | „Gotowe” liczy tylko 66 operacji OpenAPI, a token sięga dalej (research/02 §3); brak macierzy pokrycia | przyjęte | PLAN §1 pkt 2: macierz pokrycia w research/12; README mówi „wszystkie funkcje” dopiero bez pozycji bez statusu |
| 2 | HIGH | Akceptacja F6 tautologiczna, wejście z niepełnego crawla (318/1230) | przyjęte | F6: crawl kompletny jako warunek, każda trasa kandydacka ma status w macierzy |
| 3 | MED | Lista zakazana bez `~/.config/gh`, historii powłok, `~/.password-store`, keyringów | przyjęte (+ `rclone.conf`, historia PowerShell) | ADR-0004 pkt 2 |
| 4 | MED | Credential Manager także w `%LOCALAPPDATA%` | przyjęte (obie lokalizacje, Roaming i Local) | ADR-0004 pkt 2 |
| 5 | MED | Nie rozstrzygnięto, czy `confirm: true` omija elicitation | przyjęte: przy obsłudze elicitation `confirm` jest ignorowane | ADR-0004 pkt 1, PLAN §3.7, test w F4 |
| 6 | MED | README zaleca blokować na stałe tylko upload i run | przyjęte: lista wszystkich narzędzi zapisu/niszczących | ADR-0004 konsekwencje, F7 |
| 7 | MED | `drime_run` bez `verify` → `passed: null` | przyjęte: każda operacja zapisu ma `verify` albo jawny powód braku; ogólny odczyt wpisu, gdy odpowiedź zwraca wpis | ADR-0009 pkt 2, PLAN §3.3, F3 |
| 8 | MED | `all: true` ucina na 2000 bez ostrzeżenia | przyjęte: `truncated` + liczba wszystkich wpisów | ADR-0005 pkt 6 |
| 9 | MED | `deleted_at` niepotwierdzone | częściowo: pole jest w typach rclone (research/06:218); i tak: fallback przez listing `deletedOnly=1` + pozycja w sondzie | ADR-0009, F2 sonda |
| 10 | MED | `verify-integrity` spoza 66 operacji, brak w F5 | częściowo: trasa **jest** w OpenAPI (research/03:43, scope `files.write`); brak w liście weryfikacji to trafna uwaga | PLAN §3.10, sonda F2 |
| 11 | MED | ADR-0003: sprzeczność override „domyślnie” vs „per trasa”, brak wariantu `?_method=` | przyjęte: transport z wariantem `header`/`query`, domyślny nagłówek do czasu sondy | ADR-0003 pkt 2, PLAN §3.3 |
| 12 | MED | Weryfikacja transportu dopiero w F5, po rejestrze i przepisach | przyjęte: sonda transportu na żywo na końcu F2, przed F3 | PLAN F2, ADR-0003 |
| 13 | MED | F0 sprawdza tylko importy; elicitation, progress, anulowanie w SDK v2 niesprawdzone | przyjęte | PLAN F0 |
| 14 | MED | `structuredContent` nie jest negocjowaną możliwością | przyjęte: zawsze `content` (tekst JSON) + `structuredContent` przy `outputSchema`; bez „wykrywania” | ADR-0005 pkt 4, PLAN §3.1/F0/F7 |
| 15 | MED | Limity czasu wywołania w Claude Code / Desktop nieznane | przyjęte | F0 (pomiar), §3.8 (progress, dziennik rozstrzyga wynik po przerwaniu), ryzyka |
| 16 | MED | Brak `files` w package.json; `test/live` trafiłby do npm | przyjęte | §3.1, F9 |
| 17 | MED | `Accept: application/json` dla pobierania binarnego | przyjęte: nagłówki i kształtowanie wg `response.kind` | ADR-0003 pkt 1, §3.11 |
| 18 | MED | Linux bez Secret Service: tylko zmienna środowiskowa | przyjęte: jawny opt-in `--store file` (plik 0600, ostrzeżenie w `status`) + instrukcja instalacji keyringu | ADR-0007 pkt 1 |
| 19 | MED | `onConflict: replace` bez mechanizmu API | przyjęte: `replace` poza v1; v1 = `fail`/`skip`/`rename`; zachowanie duplikatu nazwy w sondzie | §3.10, §7 |
| 20 | LOW | `denyExtra` vs „wyjątki od listy zakazanej” niejednoznaczne | przyjęte: brak wyjątków; `denyExtra` tylko zawęża | ADR-0004 pkt 3, ADR-0008 |
| 21 | LOW | TOCTOU przy zapisie lokalnym | przyjęte: realpath pliku tymczasowego po utworzeniu i przed zmianą nazwy | ADR-0004 pkt 4, §3.11 |
| 22 | LOW | `text`/`base64` bez nazwy | przyjęte: `name` wymagane | §3.4, §3.10 |
| 23 | LOW | Brak weryfikacji dla ZIP i `to: {text}` | przyjęte | ADR-0009 tabela |
| 24 | LOW | OpenCode bez `protocol` | przyjęte warunkowo: `protocol: "legacy"` w przykładzie nowego formatu, do sprawdzenia w F7 | F7 |
| 25 | LOW | privacy-check: lista wzorców nieśledzona, brak historii git | przyjęte: wzorce ogólne śledzone, prywatne lokalnie; skan `git log -p --all` | ADR-0010 pkt 5 |
| 26 | LOW | Rejestr i docs/ parafrazują zastrzeżony OpenAPI | przyjęte jako decyzja użytkownika P8 przed F9; opisy w rejestrze pisane własnymi słowami | ADR-0010 pkt 4, PLAN §2 |

### Propozycje cięć
| Propozycja | Decyzja |
|---|---|
| Odłożyć `drime_copy` | odrzucone: częste polecenie użytkownika, a narzędzie daje ścieżki i weryfikację; usunięty za to fallback „pobierz i wyślij” |
| `settle` w rejestrze dubluje ADR-0003 | odrzucone: `trash-first` to dana per operacja, potrzebna także w `drime_run` |
| `gen-registry --diff` + `check-contract` | przyjęte: jeden `check-contract` raportuje też różnice ze snapshotem |
| Trzy skrypty setup | częściowo: zostają `setup.cmd` (kliknięcie na Windows, wymóg użytkownika) i `setup.sh`; bez `.ps1` |
| `server.ts` zapisuje możliwości klienta do docs | nieporozumienie: to krok ręczny dewelopera; doprecyzowane (serwer tylko loguje na stderr) |
| Produkcyjny backend `memory` | przyjęte w zmienionej formie: jeden backend `file` (opt-in) dla Linuksa bez keyringu i testów |
| `verbose: true` | przyjęte: usunięte |
| `drime-mcp config` z autoedycją plików klientów i reguł odmowy | przyjęte: `config` tylko wypisuje; reguły odmowy jako fragmenty w README |
| `prefs edit`, `probe-live --sandbox` | przyjęte: usunięte |
| Publikacja `docs/` | → decyzja P8 |

## Krytyk 2: `gpt-6-luna` (2026-12-14)

Przebieg: 141 s, plan 1.2. Sprawdzenie poprawek: #1–17 i #19–26 naniesione poprawnie; #18 niepełna (PLAN §3.2 pomijał
plik `secret` w kolejności szukania tokenu). Bez wiersza werdyktu w raporcie; najwyższa waga MEDIUM, czyli WARNING.

| # | Waga | Uwaga (skrót) | Decyzja | Poprawka |
|---|---|---|---|---|
| 27 | MED | §3.2 pomija plik `secret` przy szukaniu tokenu | przyjęte; dodatkowo token czytany przy każdym wywołaniu (wymiana tokenu bez restartu) | PLAN §3.2 |
| 28 | MED | Limiter nie koordynuje kilku procesów z tym samym tokenem | przyjęte jako udokumentowana decyzja: nagłówki `X-Ratelimit-*` i 429 z `Retry-After` są wspólne dla procesów; bez blokady między procesami | ADR-0003 pkt 4 |
| 29 | MED | Dziennik ujawnia nazwy prywatnych plików | przyjęte: 30 dni przechowywania, `journal: false`, `history --clear`, katalog stanu na liście zakazanej | ADR-0009 pkt 5, ADR-0008, ADR-0004 |
| 30 | MED | Równoczesny zapis i rotacja dziennika | przyjęte: linia w trybie append, rotacja pod blokadą `wx` | ADR-0009 pkt 5, test w F4 |
| 31 | LOW | Brak normalizacji Unicode (NFC/NFD na macOS) | przyjęte: NFC obu stron; dodatkowo id z cache → 404 → ponowne rozwiązanie (zmiany z innej sesji) | PLAN §3.5, ADR-0005 pkt 2, test w F4 |

Efekt: plan 1.3.
