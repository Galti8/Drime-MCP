# Dziennik prac

## 2026-12-07
- Założono strukturę dokumentacji (README, cel i zakres, research, decisions, plan).
- Przerwa (limit użycia), wznowienie tego samego dnia.
- Research: pobrano oficjalne `openapi.yaml` (66 operacji), `llms.txt`, `llms-full.txt` do `research/snapshots/`.
  Napisano research 01, 02, 03 (katalog wygenerowany skryptem), 10.
- 5 agentów równolegle: 06 rclone (Sonnet), 04+05 MCP i klienci, 07 docs vs OpenAPI, 08 klienty osób trzecich,
  09 trasy z JS aplikacji (Haiku). Wszystko zrecenzowane w research/11:
  - poprawiono: SDK obsługują protokół tylko do 2025-11-25 (spec 2026-07-28 istnieje, ale nie w SDK);
  - potwierdzono: nowy format OpenCode `mcp.servers` (stary płaski przestarzały, działa w 1.18.31 użytkownika);
    domyślny limit 5 s w formacie płaskim (pułapka);
  - rozstrzygnięto 3 sprzeczności 07 vs rclone na korzyść rclone (pobieranie, override PUT).
- Decyzje ADR 0001–0006 (status: proponowane).
- Plan 1.0 w `plan/PLAN.md`: architektura, 15 narzędzi, algorytmy (ścieżki, upload, download, podgląd), fazy F0–F7
  z komendami akceptacji i wykonawcami, testy, ryzyka.
- Następny krok (wtedy): odpowiedzi na P1–P6.

## 2026-12-14
- Odpowiedzi użytkownika: P1 katalogi na bieżąco, P2 token jest, P3–P5 wymagały wyjaśnienia, P6 tak.
  Nowe wymagania: publikacja na GitHubie bez stałych ścieżek, preferencje, sejf na sekrety, informacja zwrotna.
- `git init` (zastępcza tożsamość `drime-mcp-dev`), `.gitignore` (m.in. `docs/private/`, `docs/research/snapshots/`:
  dokumentacja Drime ma licencję „Proprietary”), `.gitattributes` (LF; `.cmd`/`.ps1` CRLF).
- Usunięto dane osobiste z dokumentacji (ścieżki domowe i projektu, ścieżki scratchpad, lokalna konfiguracja).
- Sprawdzono npm: `@napi-rs/keyring` 2.1.3 (aktywny), `keytar` 7.9.0 (archiwalny), nazwa `drime-mcp` wolna.
- ADR-0004 v2; nowe ADR-0007 (sekrety), 0008 (preferencje), 0009 (wynik i weryfikacja), 0010 (publikacja);
  uzupełnione 0001, 0002, 0005. Plan 1.1 (17 narzędzi, fazy F0–F9).
- Recenzja planu: krytyk 1 `minimaxai/minimax-m3`, krytyk 2 `gpt-6-luna` (comm-delegate, tylko odczyt);
  wyniki w research/14.
- Krytyk 1 (`minimaxai/minimax-m3`): pierwsza próba przekroczyła 40 min bez raportu (za długa lista lektur),
  druga z budżetem 20 wywołań: WARNING, 26 uwag (2 HIGH) i 10 propozycji cięć. 2 uwagi częściowo błędne
  (`verify-integrity` jest w OpenAPI; `deleted_at` jest w typach rclone). Decyzje w research/14 → plan 1.2.
- Krytyk 2 (`gpt-6-luna`): poprawki krytyka 1 naniesione (jedna niepełna), 5 nowych uwag (4 MEDIUM, 1 LOW),
  wszystkie przyjęte → plan 1.3 (research/14 #27–31).
- Odpowiedzi użytkownika po wyjaśnieniu: P3 tak (folder testowy tworzony i usuwany przez sondy), P4 Vault pominięty
  w v1, P5 trasy spoza OpenAPI dopiero po teście na koncie (ADR-0006 przyjęta).
- Następny krok (wtedy): F0.

### F0 (2026-12-14)
- Szkielet: `package.json` (Node ≥ 22, `files`), `tsconfig.json` (TS 7, NodeNext, strict, importy `.ts` przepisywane
  na `.js`), LICENSE MIT, `src/index.ts` (`serveStdio`), `src/server.ts` (`drime_status`), `src/config/dirs.ts`,
  `src/mcp/context.ts` (`clientView`, `confirmWithUser`). Bez `.env.example` (nic go nie potrzebuje).
- SDK v2 to już 2.5.0 z protokołem 2026-07-28; oba protokoły tylko przez `serveStdio`; pytanie o zgodę ma dwie postaci
  (research/15). Testy: 26/26 (`npm ci; npm run build; npm test`).
- OpenCode 1.18.31: protokół 2025-11-25, możliwości tylko `roots` (bez elicitation), także z `protocol: 2026-07-28`.
- Claude Code: CLI bez ważnego logowania, sprawdzenie zostaje dla użytkownika; limity czasu z dokumentacji.
- Zmiana planu: Node ≥ 22 i CI 22/24/26 (Node 20 bez wsparcia od 2026-04-30).
- **Następny krok:** ręczne sprawdzenie w Claude Code (pole `client` w `drime_status`), potem F1 (rdzeń HTTP).

### F1 (2026-12-22)
- `src/http/client.ts` (jeden klient, ponawianie, limiter, override PUT/DELETE), `errors.ts` (kody z planu §3.9),
  `paginate.ts` (oba kształty, limit 20 000), `src/format/shape.ts` (redakcja, limit znaków). Nowe kody poza tabelą §3.9:
  `SERVER_ERROR` (5xx i sieć przy odczycie) i `HTTP_ERROR` (nieoczekiwana odpowiedź, np. HTML ze statusem 200).
- `Retry-After` dłuższy niż 60 s kończy się od razu błędem `RATE_LIMITED`.
- Wyjątek „422 entry ids is invalid = już usunięte” należy do przepisu usuwania, nie do klienta; zostaje na jego fazę.
- Przyspieszona część F2: `src/config/secrets.ts` (sejf systemowy, potem `DRIME_API_TOKEN`) i `drime-mcp setup --stdin`.
  Token użytkownika przeniesiony z pliku do sejfu bez wyświetlania.
- Na żywo, tylko odczyt: `/users/me` i `/drive/file-entries` działają, fałszywy token daje 401 → `AUTH_INVALID`.
  `/users/me` zwraca `tokens` (metadane tokenów konta, bez wartości), a nie `access_token`; redakcja usuwa oba.
- Testy: 45/45.
- **Następny krok:** reszta F2.

### F2 (2026-12-22)
- `src/cli.ts` (`setup`, `status`, `prefs`, `config`, `doctor`, `logout`), `src/setup.ts` (niewidoczne wpisywanie, 3 próby,
  opcjonalne preferencje), `src/config/{secrets,prefs,atomic}.ts`, `src/local/guard.ts`, `src/tools/support.ts`
  (`drime_prefs`), `scripts/setup.{cmd,sh}`. `drime_status` pokazuje źródło tokenu, preferencje i ostrzeżenia.
- Odkrycie: Claude Desktop ze sklepu (MSIX) ma prywatną kopię `%APPDATA%`. Katalog na Windows zmieniony na
  `%USERPROFILE%\.drime-mcp` (ADR-0010); `%LOCALAPPDATA%\Packages` na liście zakazanej.
- Zmiany względem planu: `journal` chroniony tak jak `localAccess`; ścieżki sieciowe odrzucane (ADR-0004);
  `DRIME_BASE_URL` przyjmuje tylko 127.0.0.1.
- Guard sprawdza pojedyncze ścieżki: wysyłanie folderu (F4) musi sprawdzać każdy plik osobno. Nie wykrywa twardych dowiązań.
- `scripts/probe-live.mjs --transport` napisana i sprawdzona na atrapie.
- Prawdziwy sejf Windows sprawdzony przez `doctor` i `status`. Testy: 72/72 (Windows; macOS i Linux dopiero w CI).
- Sonda uruchomiona później tego samego dnia za zgodą użytkownika: wszystko działa, ale upload na zajętą nazwę po cichu
  zastępuje plik (research/12, plan §3.10). Redakcja rozszerzona o `*_token`.
- Następny krok (wtedy): F3.

### F3 (2026-12-22)
- `src/registry/` (48 operacji, `search.ts` po polsku i angielsku), `src/tools/catalog.ts` (`drime_find`, `drime_describe`,
  `drime_run`), `src/result/` (koperta i odczyt kontrolny, przeniesione z F4), `src/recipes/workspaces.ts` (plan §3.4a).
- Test kontraktowy (`test/registry.test.ts`): 66/66 tras z OpenAPI jest w rejestrze albo na liście wykluczeń z powodem.
  Wymaga snapshotu: `node scripts/fetch-snapshots.mjs`; bez niego test jest pomijany.
- Zmiany względem planu: bez generatora szkieletu i osobnego `check-contract.mjs` (rejestr pisany ręcznie, kontrola w teście);
  `POST /file-entries/delete` rozbite na `files.trash`, `files.deleteForever`, `trash.empty`, bo mają różne ryzyko;
  trwałe usunięcie tylko wpisów z kosza; kroki wysyłania i pobierania treści poza `drime_run` (będą w narzędziach F4).
- Udostępnianie osobom, konwersja, rozpakowanie i metadane nie mają odczytu kontrolnego (powód w rejestrze); do F5.
- Testy: 87/87. Odczyty na żywo: research/12.
- Następny krok (wtedy): F4 (narzędzia główne: ścieżki, wysyłanie, pobieranie).

### F4 (2026-12-22)
- 12 nowych narzędzi (razem 17) w `src/tools/core.ts`: list, search, info, mkdir, upload, download, move, copy, delete, trash, link, history.
  `drime_status` pokazuje też workspace'y i miejsce; CLI ma `drime-mcp history [--clear]`.
- `src/result/execute.ts`: wspólne wykonanie operacji (zgoda, zapis, odczyt kontrolny, dziennik) dla `drime_run` i narzędzi głównych.
- `src/recipes/`: `path.ts`, `upload.ts` (do 5 MiB jednym żądaniem, większe w częściach), `download.ts` (plik tymczasowy, potem zmiana nazwy).
- Odstępstwa od planu: PLAN, sekcja F4. Testy: 103/103. Odczyty na żywo: research/12.
- Następny krok (wtedy): F5 (zapisy na żywym koncie w folderze testowym; każde uruchomienie za zgodą użytkownika).

### F5 (2026-12-22)
- `scripts/test-live.mjs --write`: 21 sprawdzeń na żywym koncie, wszystkie przechodzą; ten sam skrypt działa w `npm test` na atrapie.
- Naprawione po teście: ustawienia nowego linku (data i uprawnienia przepadały po cichu), strefa czasowa daty. Szczegóły: research/12.
- Pobieranie bez wskazanego folderu trafia do systemowego folderu Pobrane (`src/local/downloads.ts`); `to` = jednorazowo, `downloadDir` = na stałe.
- Testy: 107/107.
- Następny krok (wtedy): F5a (foldery i przenoszenie między workspace'ami, PLAN), wymaganie użytkownika.

### F5a (2026-12-22)
- Wysyłanie całych folderów (`src/recipes/upload-folder.ts`), przenoszenie i kopiowanie między workspace'ami, test na żywo.
- Zasada „nazwy zamiast numerów” (PLAN §3.4b) w całym serwerze; workspace można podać nazwą.
- Testy: 110/110, oba skrypty na żywo zielone. Ustalenia: research/12.
- **Następny krok:** F6 (trasy spoza OpenAPI) albo F7, według PLAN.

### F7, F6, F8 (2026-12-22)
- F6: `src/registry/extra.ts` (tagi, komentarze, wersje, notatki, aktywność, rozmiary, kolor folderu); wspólne typy w `src/registry/fields.ts`. Notatki przeniesione na `/v1/notes`.
- F7: README.md i README.pl.md. Claude Code: połączenie i zadania. OpenCode: połączenie. Claude Desktop: do sprawdzenia przez użytkownika (narzędzia, `drime_status`, pytanie przy usuwaniu na zawsze).
- F8: `scripts/eval-agents.mjs`, `scripts/test-live-load.mjs`, research/13.
- Pozostałość na koncie: jedna notatka „drime-mcp-test” w starym systemie notatek, której nie udało się usunąć przez API.
- **Następny krok:** Claude Desktop, agent w OpenCode, potem F9 (publikacja, za zgodą użytkownika).

### Strony (2026-12-22)

- Nowe narzędzia `drime_page_read`, `drime_page_write`, `drime_page_copy`; zastąpiły `notes.get/create/rename/replaceText`. Doszły `notes.versions` i `notes.restoreVersion`. Nowa zależność: `marked` (bez własnych zależności).
- Wyniki: testy lokalne 117/117, na żywo 29/29. Test praktyczny: kopia prawdziwej instrukcji w innym workspace, nowy układ odczytany z powrotem bez różnic, oryginał bez zmian.
- Testy z DeepSeekiem przez Command Code: zrobione (research/13). Poprawka: `confirm` bez wcześniejszego podglądu nie działa.
- Wygląd stron w aplikacji ocenia człowiek.

### Audyt (2026-12-22)
- Trzy modele (Sonnet 5.6, DeepSeek V4 Pro, MiniMax M4) i własne próby; wyniki, odrzucone uwagi i to, co zostaje: [research/16-audyt.md](research/16-audyt.md).
- Nowe: `src/result/turns.ts` (kolejka zmian tej samej rzeczy), `test/audit.test.ts`, `drime_info` z osobami i linkiem, `offset` w `drime_page_read`.
- Po poprawkach: testy lokalne 132/132, na żywo 29/29, zadania agenta (Haiku) 18/18.
- **Następny krok:** ocena wyglądu strony przez użytkownika, Claude Desktop, agent w OpenCode, F9.

### Filmy, napisy i tabele (2026-12-22)
- Użytkownik zaliczył wygląd strony z próby praktycznej.
- Nowe narzędzia (razem 24): `drime_films`, `drime_subtitles`, `drime_table_read`, `drime_table_write`; w rejestrze `subtitles.update/delete`, `tables.list/deleteRow/delete`. `drime_page_read` podaje nazwy tabel ze strony.
- Ustalenia o trasach: research/12. Zakres i zasady: PLAN F6a.
- Wyniki: testy lokalne 140/140, na żywo wszystkie sprawdzenia zielone, zadania agenta (Haiku) 21/21. Zadanie z napisami raz się nie powiodło (agent podłączył mniej i zapytał); po doprecyzowaniu opisu 3 z 3.
- Odczyt prawdziwego folderu (34 filmy, 36 plików napisów, 8 s): wszystkie pliki dopasowane, nic nie zmieniono.
- **Następny krok:** Claude Desktop, agent w OpenCode, F9.

### Własne czynności (2026-12-22)
- Nowe `drime_routine` (razem 25 narzędzi), `src/config/routines.ts`; `drime_films` oznacza filmy pionowe. Zasady: PLAN F6b.
- Użytkownik: „podsumuj” to jego własna czynność (strona z tabelą filmów i liczbami), nie funkcja serwera. Zapisana w jego ustawieniach; przykład w `scripts/eval-agents.mjs`.
- Testy lokalne 143/143; zadania agenta 22-24 (zapis, użycie, „podsumuj”). Próba na prawdziwym folderze: strona próbna w workspace testowym.
- **Następny krok:** Claude Desktop, agent w OpenCode, F9.

### „Podsumuj”: tabela publikacji (2026-12-23)
- Decyzja użytkownika: bez dat dodania na stronie; pod tabelą filmów druga tabela z polami YouTube, Instagram, YT Shorts dla pracownika.
- Aktualizacja dopisuje tylko brakujące filmy i nie rusza odhaczeń (zadanie agenta 25). Kod serwera bez zmian, zmieniona tylko zapisana czynność.

### Drime Skills, Drime workflow, szerokości kolumn (2026-12-23)
- Własne czynności nazywają się „Drime Skills” (`drime_skill`), doszły „Drime workflow” (`drime_workflow`, razem 26 narzędzi). Zasady: PLAN F6c. Zapisane czynności przeniesione z `routines` do `skills`.
- W ustawieniach użytkownika zapisany workflow: po dodaniu filmów w jego workspace sprawdź podsumowanie serii i zaproponuj aktualizację lub utworzenie.
- Szerokości sprawdzone w stylach aplikacji i na stronie próbnej; ręcznie ustawione zostały zachowane.
- Testy lokalne 152/152, na żywo wszystkie zielone, zadania agenta (Haiku) 22-29 zaliczone. Wznowienie w nowej sesji udawało się raz na dwa razy; po przypomnieniu w pierwszej odpowiedzi 3 z 3.
- **Następny krok:** Claude Desktop, agent w OpenCode, F9.

### Podwójna kontrola przed publikacją (2026-12-23)
- Druga runda audytu (Sonnet, DeepSeek, MiniMax): research/16. Testy lokalne 155/155, na żywo wszystkie zielone, zadania agenta (Haiku) 29/29 (19 i 20 po poprawce błędu w samym skrypcie testów).
- Pliki i cała historia sprawdzone pod kątem tokenu, haseł, adresów i nazw prywatnych: nic nie znaleziono.

### Uwagi po pierwszym prawdziwym użyciu (2026-12-23)
- 12 filmów, 12 napisów i strona zapisane bez błędów. Potwierdzone i poprawione: filmy, których Drime jeszcze nie zmierzył, mają `notMeasured` (pion rozpoznawany wtedy po folderze i nazwie), a `drime_subtitles` podaje `lengthNotChecked`; liczby z aplikacji (zapisane jako tekst) czytane jako liczby; wzory: zgoda dana z góry, istniejąca tabela publikacji, wygląd strony (także w opisie `drime_page_write`).
- Znalezione przy sprawdzaniu: przy antywirusie podmieniającym certyfikaty serwer nie łączył się, gdy klient nie przekazał `NODE_USE_SYSTEM_CA`. Teraz sam dołącza certyfikaty systemu.
- Testy lokalne 157/157, na żywo 33/33, zadania agenta 14, 18, 19, 20, 24, 27, 28 zaliczone.
- Druga porcja uwag: `drime_table_write` dodaje i przemianowuje kolumny (`columns`), `tables.deleteColumn` usuwa kolumnę po zgodzie, tabele zdjęte ze strony nie są brane za widoczne. Wzory: ciągła numeracja, osobna kolumna na każdą platformę, liczby w ramkach bez tabeli. Testy lokalne 159/159, na żywo 33/33, zadania agenta 21, 24, 25, 28 zaliczone.

### Audyt Opus 5.6 i dziewięć nowości (2026-12-23)
- Naprawione wszystkie błędy z audytu: historia przerwanych zapisów tabel i ostrzeżenie o uciętym `before`; zapis strony nie powtarza się sam, gdy ktoś ją w międzyczasie zmienił; równoległe `mkdir`, `move`, `rename` i `upload` mają wspólną kolejkę nazw; pobieranie nie tworzy plików, których słuchają agenci; niemożliwe daty odrzucane; niepotwierdzone napisy nie są zgłaszane jako nieudane.
- Nowe: cofanie zapisu tabeli (`undo`), `onlyMissing`, `drime_page_look` i `preview`, `writeWorkspaces`, `drime_comments`, transkrypcje Drime, `doctor` sprawdza połączenie, wzór `whats-new`, mniej zapytań (50 usunięć: 152 → 54). Razem 28 narzędzi.
- `writeWorkspaces` pilnuje klient HTTP: zapis bez podanego workspace'u (`into`) jest odrzucany, więc zapomniane miejsce kończy się odmową. Test przechodzi po wszystkich operacjach rejestru.
- Podgląd rysuje własny HTML, nie aplikację Drime (ta wymaga logowania w przeglądarce). Wymiary zmierzone na zrzucie ekranu użytkownika. Chrome omija proxy dla adresów tego komputera, stąd `--proxy-bypass-list=<-loopback>`; z podmienionym `USERPROFILE` zawiesza się na Windows.
- Transkrypcja (z kodu aplikacji, na wypełnionej nie sprawdzona): `{status, text, segments: [{start, text, speaker_id}], overrides: {nr: tekst}}`.
- Decyzja użytkownika: transkrypcje Drime tylko za jego zgodą. `drime_films` czyta je dopiero z `transcripts: true` i po potwierdzeniu; zgoda obowiązuje dla folderu do końca sesji.
