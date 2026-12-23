# Plan implementacji: Drime MCP

Wersja planu: **1.3** (2026-12-14, po recenzjach krytyków 1 i 2). Autor: Opus (planowanie i recenzja). Stan prac: §10. Zmiany planu tylko w tym pliku,
każda zmiana stanu trafia do [DZIENNIK.md](../DZIENNIK.md).

Podstawa: [research/](../research/README.md) (fakty ze źródłami), [decisions/](../decisions/README.md) (ADR 0001–0010),
[research/11](../research/11-recenzja-researchu.md) (co zweryfikowano, a co nie).

## 0. Zmiany względem wersji 1.0
| Zmiana | Powód (użytkownik, 2026-12-14) | Gdzie |
|---|---|---|
| Projekt publiczny: npm `drime-mcp`, katalogi z systemu, kod i opisy narzędzi po angielsku, CI na 3 systemach, bez redystrybucji dokumentacji Drime, sprawdzanie prywatności | „udostępnię publicznie na GitHubie, bez stałych ścieżek” | ADR-0010, §3.1, F9 |
| Preferencje i nazwane miejsca (`drime_prefs`, `@miejsce`) | „MCP ma zapisywać preferencje, np. zapisuj zawsze w folderze X” | ADR-0008, §3.6 |
| Token w sejfie systemu, `drime-mcp setup` z ukrytym wpisywaniem, nigdy w zmiennej środowiskowej, konfiguracji klienta ani czacie | „skrypt z miejscem na sekrety i ochrona przed innymi agentami” | ADR-0007, F2 |
| Koperta wyniku z `status` i `verified`, odczyt kontrolny po każdym zapisie, dziennik `drime_history` | „odpowiedź zwrotna, czy akcja wykonała się poprawnie” | ADR-0009, §3.8 |
| Pliki lokalne: tryb `open` + twarda lista zakazana zamiast stałej listy katalogów; zgoda przez elicitation | P1: „użytkownik będzie mówił i wybierał na bieżąco” | ADR-0004 v2 |
| `drime_account` → `drime_status`; 17 narzędzi zamiast 15 | wynik powyższych | §3.4 |
| Nowe fazy: F2 (sekrety, setup, preferencje), F9 (wydanie publiczne); dawne F2–F7 → F3–F8 | wynik powyższych | §4 |
| Repozytorium git założone, dane osobiste usunięte z dokumentacji, kopie dokumentacji Drime poza gitem | P6 „tak”, publikacja | DZIENNIK |
| 1.2: macierz pokrycia tras, sonda transportu na żywo w F2, elicitation ma pierwszeństwo przed `confirm`, weryfikacja każdej operacji zapisu, backend `file` zamiast `memory`, `replace` poza v1, cięcia (verbose, autoedycja konfiguracji, `prefs edit`, `--diff`, `setup.ps1`) | recenzja krytyka 1 | [research/14](../research/14-recenzja-planu.md) |
| 1.3: plik `secret` w kolejności szukania tokenu, token czytany przy każdym wywołaniu, limit zapytań wspólny dla procesów przez nagłówki, dziennik bezpieczny dla wielu procesów (blokada rotacji, 30 dni, `journal: false`), normalizacja Unicode NFC i ponowne rozwiązanie ścieżki po 404 | recenzja krytyka 2 | [research/14](../research/14-recenzja-planu.md) |

---

## 1. Cel i definicja ukończenia

**Cel.** Publiczny, przenośny serwer MCP `drime-mcp` (stdio), który daje agentom w Claude Code, Claude Desktop i OpenCode
dostęp do wszystkich funkcji Drime dostępnych tokenem osobistym: prosto (mało narzędzi, gotowe przepisy), dokładnie
(walidacja, znane pułapki API obsłużone w kodzie), bezpiecznie (sejf na token, potwierdzenia, lista zakazana) i z informacją
zwrotną (każdy zapis sprawdzony odczytem).

**Gotowe, gdy:**
1. 66 operacji z OpenAPI w rejestrze (albo jawnie wykluczone z powodem) i wykonywalne przez `drime_run`; test kontraktowy 66/66.
2. Trasy spoza OpenAPI potwierdzone na żywo (F6) w rejestrze z `confidence: verified-live`. **Macierz pokrycia**
   (`docs/research/12`): każdy zakres tokenu, każdy prefiks trasy z [research/02 §3](../research/02-drime-api-przeglad.md)
   i każda trasa kandydacka z 08/09 ma status: w rejestrze / wykluczona z powodem / odłożona z powodem. README pisze
   „wszystkie funkcje” dopiero, gdy macierz nie ma pozycji bez statusu.
3. 17 narzędzi przechodzi testy jednostkowe i e2e; narzędzia zapisu zwracają `verified` (ADR-0009) i przechodzą test na żywo.
4. `drime-mcp setup` działa na Windows (sprawdzone ręcznie) i w CI na macOS/Linux (z atrapą sejfu); token nie pojawia się
   w żadnym pliku, zmiennej środowiskowej ani wyniku (test z tokenem-wartownikiem).
5. Preferencje działają między sesjami i klientami (test e2e: zapis w jednym procesie, odczyt w drugim).
6. Serwer działa w trzech klientach (lista kontrolna F7).
7. Ewaluacja agentów (F8): ≥ 9/10 zadań poprawnie na Haiku i na modelu OpenCode użytkownika.
8. Gotowość do publikacji (F9): CI zielone na Windows/macOS/Ubuntu × Node 22/24/26, `privacy-check` czysty,
   `npm pack --dry-run` bez plików prywatnych i snapshotów Drime.

---

## 2. Decyzje użytkownika

| # | Pytanie | Odpowiedź / stan | Skutek w planie |
|---|---|---|---|
| P1 | Katalogi lokalne | „Użytkownik będzie mówił i wybierał na bieżąco” | tryb `open` + lista zakazana + preferencje `downloadDir`/`places` (ADR-0004 v2, 0008) |
| P2 | Token do testów | „Tak, już go mam” | użytkownik wpisze go sam przez `drime-mcp setup` (F2); **nie wklejać do czatu** |
| P3 | Folder testowy `/_drime-mcp-test` | „Nie widzę go” → po wyjaśnieniu „Tak” (2026-12-14) | sonda F2 i test F5 same go tworzą i usuwają; każde uruchomienie na żywo nadal za zgodą |
| P4 | Vault | „Co?” → po wyjaśnieniu: pominąć w v1 (2026-12-14) | 9 operacji `/vault…` wykluczonych z powodem (F3), poza zakresem v1 (§7) |
| P5 | Trasy niepotwierdzone | „Co?” → po wyjaśnieniu: dodawać dopiero po teście na koncie (2026-12-14) | ADR-0006 przyjęta; bez trybu „eksperymentalne” |
| P6 | `git init` | „Tak” | zrobione 2026-12-14 (zastępcza tożsamość `drime-mcp-dev`, ADR-0010 pkt 5) |
| P7 | Tożsamość i historia przy publikacji | nowe | decyzja dopiero w F9 |
| P8 | Czy publikować `docs/` (research parafrazuje dokumentację Drime z licencją „Proprietary”) | nowe | decyzja w F9; opisy w rejestrze pisane własnymi słowami od F3 |

### 2.1 Pytania P4 i P5 prostym językiem (zadane 2026-12-14, odpowiedzi w tabeli wyżej)
- **P4 (Vault).** Drime ma „Sejf” (Vault): osobne miejsce, gdzie pliki są szyfrowane Twoim hasłem już na Twoim komputerze.
  Przez API widać tylko zaszyfrowane dane, bez hasła nieczytelne. Pytanie: czy MCP ma umieć listować, przenosić i usuwać
  pliki w Sejfie oraz pobierać je w postaci zaszyfrowanej, czy pomijamy Sejf całkowicie? Propozycja: pominąć w v1,
  jeśli z niego nie korzystasz.
- **P5 (funkcje nieopisane).** Drime ma funkcje, których nie opisuje oficjalna dokumentacja API (np. e-podpisy, prośby
  o przesłanie plików, wersje plików, komentarze, notatki). Znaleźliśmy ich adresy w kodzie strony Drime. Pytanie:
  dodawać je dopiero po sprawdzeniu na Twoim koncie, że działają (propozycja), czy od razu z oznaczeniem „eksperymentalne”?

---

## 3. Architektura

### 3.1 Struktura plików (tworzone, gdy faza ich potrzebuje)
```
drime-mcp/
  package.json (name drime-mcp, bin drime-mcp, engines node >=22, files: dist, README*, LICENSE, CHANGELOG.md),
  package-lock.json, tsconfig.json
  .gitignore, .gitattributes, .env.example (bez wartości), LICENSE (MIT), README.md (EN), README.pl.md, CHANGELOG.md
  src/
    index.ts              wejście: bez argumentów → serwer stdio; z podpoleceniem → cli.ts
    cli.ts                setup | status | logout | prefs | history | doctor | config <klient>   (ADR-0007, 0008)
    server.ts             tworzenie McpServer, instrukcje serwera, rejestracja narzędzi
    mcp/context.ts        clientView (protokół, klient, elicitation) i confirmWithUser dla obu protokołów (research/15)
    config/dirs.ts        katalogi konfiguracji i stanu per system, DRIME_MCP_HOME (ADR-0010 pkt 2)
    config/secrets.ts     sejf: @napi-rs/keyring | file (opt-in: Linux bez keyringu, testy) | env (CI)   (ADR-0007)
    config/prefs.ts       prefs.json: schemat, odczyt, zapis atomowy, miejsca @nazwa   (ADR-0008)
    http/client.ts        jeden klient HTTP: auth, timeout, override PUT/DELETE, ponawianie, limiter   (ADR-0003)
    http/errors.ts        DrimeError + podpowiedzi dla modelu (§3.9)
    http/paginate.ts      pętla stron (perPage ≤ 200, wykrywanie limitu 20 000)
    registry/types.ts     typ Operation (§3.3)
    registry/ops/*.ts     operacje według obszaru (+ extra.ts: zweryfikowane spoza OpenAPI)
    registry/excluded.ts  wykluczenia z 66 z powodem
    registry/index.ts     ładowanie, unikalność id, indeks wyszukiwania (EN + PL)
    registry/traps.ts     pułapki API jako dane
    recipes/              path.ts, upload.ts, download.ts, move.ts, copy.ts, remove.ts, preview.ts
    result/envelope.ts    koperta wyniku, isError   (ADR-0009)
    result/verify.ts      odczyty kontrolne z ponawianiem do spójności
    result/journal.ts     dziennik JSONL z rotacją
    local/guard.ts        ścieżki lokalne: normalizacja, realpath, lista zakazana, tryb allowlist   (ADR-0004)
    format/shape.ts       zwięzły wpis, redakcja sekretów, limit 20 000 znaków
    tools/catalog.ts      drime_find, drime_describe, drime_run
    tools/core.ts         12 narzędzi głównych
    tools/support.ts      drime_prefs, drime_history
  scripts/
    setup.cmd, setup.sh   uruchamiają `drime-mcp setup` w oknie terminala (dla klonujących repo; .cmd do kliknięcia)
    fetch-snapshots.mjs   pobiera openapi.yaml i llms-full.txt do docs/research/snapshots/ (poza gitem)
    gen-registry.mjs      szkielet rejestru ze snapshotu (uruchamiany raz)
    check-contract.mjs    zgodność rejestru z OpenAPI, pokrycie 66/66, nowe/usunięte operacje w snapshocie, `verify` przy zapisach
    probe-live.mjs        sondy na żywo: --transport (F2), --read-only (F5), --routes (F6)
    privacy-check.mjs     skan plików i historii git pod kątem danych prywatnych   (ADR-0010 pkt 5)
    privacy-patterns.txt  wzorce ogólne (e-maile, długie tokeny, ścieżki domowe); prywatne w docs/private/
  test/unit, test/e2e, test/live, test/helpers/mock-drime.ts
  .github/workflows/ci.yml
  docs/  (dokumentacja projektowa; docs/private/ i docs/research/snapshots/ poza gitem)
```
Żadna ścieżka konkretnego komputera nie trafia do kodu ani przykładów (przykłady używają `C:\path\to\…` / `~/…`).

### 3.2 Przepływ jednego wywołania (narzędzia główne i `drime_run`)
```
 1. Token          sejf → plik `secret` (opt-in) → env → brak: status failed, kod AUTH_MISSING, „uruchom `drime-mcp setup`
                   w terminalu, nie wklejaj tokenu do czatu”; odczyt przy każdym wywołaniu (wymiana tokenu działa bez restartu)
 2. Operacja       id z rejestru; nieznane → 3 najbliższe id
 3. Preferencje    odczyt prefs.json; wartości domyślne (workspaceId, onConflict, downloadDir, uploadFolder, verify);
                   rozwinięcie @miejsc; w wyniku informacja, skąd pochodzi wartość domyślna
 4. Walidacja      zod → błąd: pola + fragment schematu + przykład (status failed, BAD_INPUT)
 5. Ścieżki        Drime: path → id (§3.5); lokalne: guard (ADR-0004) → LOCAL_PATH_DENIED
 6. Zgoda          destructive: klient z elicitation → zawsze pytanie do człowieka (confirm ignorowane);
                   bez elicitation → podgląd bez confirm (§3.7) → status preview
 7. Zapytanie      path params (encodeURIComponent), query, body JSON / multipart; PUT/DELETE → POST + override
 8. Wykonanie      limiter → fetch → ponawianie wg op.idempotent (ADR-0003); niepewny wynik → krok 10 rozstrzyga
 9. Kształt        wg op.response (binary: strumień do pliku, bez kształtowania) → redakcja sekretów → limit 20 000 znaków
10. Odczyt kontr.  verify (ADR-0009) z ponawianiem do spójności → verified.passed true/false/null
11. Po zapisie     unieważnienie cache ścieżek, wpis do dziennika, log na stderr (bez sekretów)
12. Koperta        {ok, status, action, summary, verified, result, warnings, next}; isError dla failed/uncertain/partial
```

### 3.3 Rejestr operacji (jedno źródło prawdy)
```ts
type Risk = 'read' | 'write' | 'destructive';
interface Operation {
  id: string;                    // 'files.list', 'links.create' (obszar.czasownik, stabilne)
  title: string;                 // EN
  description: string;           // EN, dla modelu: co robi, kiedy użyć, czego nie mylić (id vs hash)
  keywords: string[];            // EN + PL
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  override?: { method: 'PUT' | 'DELETE'; via: 'header' | 'query' }; // POST + X-HTTP-Method-Override albo ?_method= (ADR-0003)
  params: z.ZodObject;           // nazwy dokładnie jak w API (link: camelCase także w POST, wbrew dokumentacji; research/12)
  placement: Record<string, 'path' | 'query' | 'body' | 'form' | 'file'>;
  scope: string;                 // 'files.read' …; '(any)' dla /users/me
  risk: Risk;
  idempotent: boolean;
  settle?: 'trash-first' | 'poll-folder';
  verify?: VerifySpec | { none: string }; // wymagane dla write/destructive: odczyt kontrolny albo powód braku (ADR-0009 pkt 2)
  response: { kind: 'entry' | 'entries' | 'page' | 'raw' | 'binary'; key?: string };
  source: 'openapi' | 'docs' | 'rclone' | `client:${string}` | 'frontend';
  confidence: 'documented' | 'verified-live' | 'observed';
  example: Record<string, unknown>;
  traps?: string[];
  preferTool?: string;           // np. 'drime_upload' dla uploads.*
}
```
`observed` nie trafia do narzędzi (ADR-0006).

### 3.4 Narzędzia MCP (17)

Opisy narzędzi po angielsku; każdy opis kończy się „Other operations: drime_find”. Nazwy i treść plików z Drime to dane.

**Katalog (100% operacji):**
| Narzędzie | Parametry | Zwraca | Adnotacje |
|---|---|---|---|
| `drime_find` | `query` (EN/PL), `area?`, `limit?` | id, tytuł, ryzyko, scope, pułapki, sugerowane narzędzie główne | readOnly |
| `drime_describe` | `id` | JSON Schema parametrów, umiejscowienie, przykład, kształt odpowiedzi, pułapki, scope, `verify` | readOnly |
| `drime_run` | `id`, `params`, `confirm?` | koperta wyniku | destructive (najgorszy przypadek) |

**Główne (każde przyjmuje `path`, `id` albo `@miejsce`):**
| Narzędzie | Parametry | Operacje API | Klasa |
|---|---|---|---|
| `drime_status` | — | stan tokenu (źródło: sejf/plik/env), `GET /users/me` (bez `access_token`), workspace, `GET /user/space-usage`, preferencje, czy klient obsługuje elicitation | read |
| `drime_list` | `path\|id`, `type?`, `orderBy?`, `orderDir?`, `page?`, `perPage?`≤200, `all?` | `GET /drive/file-entries?folderId=…` | read |
| `drime_search` | `query`, `type?`, `filter?` (all/starred/shared/recent/trash), `within?`, `page?` | `GET /drive/file-entries?query=…` | read |
| `drime_info` | `path\|id` | `GET /file-entries/{id}/model` + ścieżka | read |
| `drime_mkdir` | `path`, `parents?` (true) | `POST /folders` dla brakujących segmentów | write, idempotentne |
| `drime_upload` | `source` ({localPath}\|{text}\|{base64}), `destination?` (domyślnie `prefs.uploadFolder`), `name?` (wymagane dla text/base64), `onConflict?` (fail\|skip\|rename, domyślnie z prefs), `verify?` | §3.10 | write |
| `drime_download` | `path\|id`, `to?` ({localPath}\|{dir}\|{text, maxBytes?}; domyślnie `prefs.downloadDir`), `overwrite?` | §3.11 | read (Drime), zapis lokalny |
| `drime_move` | `items`[], `destination?`, `newName?` | rename: POST + override PUT; move: `POST /file-entries/move`; move+rename: nazwa tymczasowa → move → nazwa docelowa | write |
| `drime_copy` | `items`[], `destination` | `POST /file-entries/duplicate`; nazwy kopii nadaje Drime („(1)”), wynik podaje faktyczne | write, nieidempotentne |
| `drime_delete` | `items`[], `permanent?` (false), `confirm?` | kosz: `POST /file-entries/delete`; trwale: kosz → `deleteForever` | write / destructive |
| `drime_trash` | `action` (list\|restore\|empty), `items?`, `confirm?` | `deletedOnly=1`, `POST /file-entries/restore`, `emptyTrash` | read / write / destructive |
| `drime_link` | `path\|id`, `action` (get\|create\|update\|delete), `password?`, `expiresAt?`, `allowDownload?`, `allowEdit?`, `confirm?` | `/file-entries/{id}/shareable-link` | read / write / destructive |

**Pomocnicze:**
| Narzędzie | Parametry | Działanie | Klasa |
|---|---|---|---|
| `drime_prefs` | `action` (get\|set\|unset), `key?`, `value?` | ADR-0008; `localAccess` tylko z elicitation | write (lokalnie) |
| `drime_history` | `limit?` (20), `status?` | ostatnie wpisy dziennika zapisów (ADR-0009 pkt 5) | read |

Instrukcje serwera (pole `instructions` przy inicjalizacji, EN, ≤ 1 000 znaków): zacznij od `drime_status`; ścieżki zamiast id;
nigdy nie proś o token; usunięcie domyślnie do kosza; sprawdzaj `ok` i `verified` w wyniku; inne operacje: `drime_find`.

### 3.4a Kilka workspace'ów (wymaganie użytkownika, 2026-12-22)
1. Bez wskazania workspace'u: wpis z podanego id → jego własny workspace; inaczej `prefs.workspaceId`, inaczej 0.
   Wynik zawsze mówi, którego użyto i skąd (`workspace: {id, from}`).
2. Pliku nie ma w przeszukanym workspace'ie, a są inne → odpowiedź każe modelowi **zapytać użytkownika**, czy sprawdzić
   pozostałe (z nazwami i id). Serwer sam ich nie przeszukuje.
3. Nieistniejący workspace → `BAD_INPUT` z listą dostępnych.
Kod: `src/recipes/workspaces.ts`. W F4 to samo obowiązuje `drime_search`, `drime_list`, `drime_info` i ścieżki (`NOT_FOUND`).

### 3.4b Nazwy zamiast numerów (zasada użytkownika, 2026-12-22)
Użytkownik widzi nazwy i ścieżki plików, folderów i workspace'ów, nigdy numery id. Pilnują tego: instrukcje serwera, `workspace` podawany
nazwą, nazwa workspace'u w każdym wyniku, nazwy w podglądach, błędach, kontroli i dzienniku. Id zostają w wynikach tylko do następnych wywołań.

### 3.5 Ścieżka → id (recipes/path.ts)
```
resolve(path, workspaceId):
  segs = normalize(path)              # '\' → '/', bez pustych, bez '.'; '..' → błąd BAD_INPUT
  if segs == []: return ROOT          # folderId pominięte, parent_id null
  parent = ROOT
  for i, name in segs:
    key = workspaceId + ':' + join(segs[0..i])
    if cache[key] ważne (60 s): parent = cache[key]; continue
    candidates = listAll(folderId = parent.id, type = (i < ostatni ? 'folder' : dowolny)) where entry.name == name
    0 → NOT_FOUND (najbliższy istniejący folder + 5 najbardziej podobnych nazw)
    >1 → AMBIGUOUS (id, typ, rozmiar, updatedAt) → model podaje id
    cache[key] = candidates[0]; parent = candidates[0]
  return parent
```
Dopasowanie nazwy dokładne, z rozróżnianiem wielkości liter, po normalizacji Unicode NFC obu stron (macOS podaje nazwy
w NFD); kilka trafień po normalizacji → AMBIGUOUS. Każdy zapis unieważnia klucze z prefiksem ścieżki źródła i celu.
Cache działa w jednym procesie: id z cache, które dostanie 404 (zmiana z innej sesji), unieważnia wpis i ścieżka jest
rozwiązywana ponownie, raz.

### 3.6 Konfiguracja i preferencje
| Źródło | Zawartość | Kto zmienia |
|---|---|---|
| Sejf systemu (`drime-mcp`/`default`) | token | tylko `drime-mcp setup` / `logout` |
| Plik `secret` (0600, katalog konfiguracji) | token, tylko po jawnym `setup --store file` (Linux bez keyringu) | `setup` / `logout`; `status` ostrzega |
| `prefs.json` (katalog konfiguracji, ADR-0010) | `downloadDir`, `uploadFolder`, `workspaceId`, `onConflict`, `verify`, `journal`, `places`, `localAccess` | `drime_prefs` (bez `localAccess`), CLI `drime-mcp prefs get\|set\|unset`, `setup` |
| Dziennik `history.jsonl` (katalog stanu) | zapisy wykonane przez serwer | serwer |
| `DRIME_API_TOKEN` | token (fallback CI) | środowisko; `drime_status` ostrzega |
| `DRIME_MCP_HOME` | inny katalog konfiguracji i stanu | testy, instalacje przenośne |
| `DRIME_BASE_URL` | adres API | tylko testy (mock) |
| `DRIME_MCP_SECRET_BACKEND=file` | backend plikowy bez pytania (razem z `DRIME_MCP_HOME` w katalogu tymczasowym) | testy/CI |

### 3.7 Zgoda na operacje niszczące
1. Podgląd skutków: dla każdego wpisu nazwa, typ, rozmiar, ścieżka; foldery: liczba elementów (`GET /folders/{id}/count`);
   `emptyTrash`: liczba i rozmiar wpisów w koszu; workspace: nazwa, członkowie, statystyki.
2. Klient z elicitation (`confirmWithUser`: możliwości z `initialize` albo z koperty żądania 2026-07-28; w 2026-07-28
   handler zwraca `inputRequired` i działa drugi raz z odpowiedzią, więc wykonanie tylko w drugim przebiegu, a podgląd
   liczony od nowa): serwer **zawsze** wysyła pytanie z podglądem,
   także gdy model podał `confirm: true` (parametr jest wtedy ignorowany); „tak” → wykonanie; „nie”/anulowanie/błąd
   elicitation → `status: skipped`, żadne zapytanie zapisu nie wychodzi. Bez elicitation: bez `confirm: true` →
   `status: preview` z podglądem i `next: "call again with confirm: true after the user agrees"`.
3. Opis narzędzi mówi modelowi: `confirm: true` tylko po wyraźnej zgodzie użytkownika w rozmowie.

### 3.8 Informacja zwrotna (ADR-0009)
Koperta, odczyty kontrolne i dziennik według ADR-0009. Czasy oczekiwania na spójność: pliki do 3 s (100 ms → 1 s),
przeniesienie/zmiana nazwy folderu do 30 s (100 ms → 2 s). `summary` to jedno zdanie po angielsku; model tłumaczy je
użytkownikowi sam.

**Długie operacje i limity klientów** (wartości mierzone w F0): powiadomienia `progress` co ≤ 10 s, gdy klient podał
`progressToken`. Anulowanie (`notifications/cancelled`) przerywa operację (upload: abort) i zapisuje wynik w dzienniku.
Gdy klient przestanie czekać bez anulowania, serwer kończy operację i zapisuje wynik w dzienniku; opisy narzędzi mówią
modelowi: po przerwanym wywołaniu najpierw `drime_history`, potem ewentualne powtórzenie.

### 3.9 Błędy widziane przez model
Format (w kopercie, `status: failed`): `{"code": "...", "http": 403, "drime": "<oryginalny message>", "hint": "<co zrobić>"}`.
| Sytuacja | `code` | `hint` |
|---|---|---|
| brak tokenu | `AUTH_MISSING` | użytkownik uruchamia `drime-mcp setup` w terminalu; nie prosić o token w czacie |
| 401 | `AUTH_INVALID` | token zły lub usunięty; `drime-mcp setup` z nowym tokenem |
| 403 „missing the required scope: X” | `SCOPE_MISSING` | token nie ma uprawnienia X |
| 403 „restricted API key” | `ROUTE_BLOCKED` | trasa niedostępna dla tokenu ograniczonego |
| 403 „This action is unauthorized.” | `FORBIDDEN` | konto nie ma prawa do wpisu |
| 404 | `NOT_FOUND` | id to liczba, nie hash; albo drime_search |
| 422 | `INVALID_PARAMS` | pola z `errors` + poprawny schemat |
| 422 „entry ids is invalid” przy usuwaniu | (sukces) | wpis już nie istnieje |
| 429 po ponowieniach | `RATE_LIMITED` | odczekać |
| niepewny zapis, odczyt kontrolny też nieudany | `UNCERTAIN` | sprawdzić stan przed powtórzeniem |
| ścieżka lokalna zakazana / poza allowlist | `LOCAL_PATH_DENIED` | dlaczego (lista zakazana / tryb allowlist) |
| plik lokalny istnieje, brak `overwrite` | `LOCAL_EXISTS` | `overwrite: true` po zgodzie użytkownika albo inna nazwa |
| kolizja nazwy w Drime przy `onConflict: fail` | `CONFLICT` | id istniejącego wpisu, warianty `rename`/`replace`/`skip` |

### 3.10 Upload (recipes/upload.ts)
```
1. Źródło: localPath (guard; plik; rozmiar) | text | base64 (≤ 4 MB po dekodowaniu); text/base64 bez `name` → BAD_INPUT
2. Cel: destination ?? prefs.uploadFolder ?? '/'; rozwiązanie do folderu (parentId; root = brak parentId); name = name ?? basename(localPath)
3. Nazwa: ≤ 255 bajtów UTF-8, bez '/' i '\', bez znaków sterujących, bez spacji na końcach
   Upload na zajętą nazwę **po cichu zastępuje plik** (stare id znika, nie ma go w koszu; research/12), więc kolizję
   sprawdza zawsze serwer MCP przez listing folderu docelowego przed wysłaniem.
4. Kolizja (onConflict ?? prefs.onConflict ?? 'fail'): fail → CONFLICT | skip → istniejący wpis, status skipped |
   rename → POST /entry/getAvailableName. (`replace` poza v1: §7)
5. size ≤ 5 MiB: POST /uploads (multipart/form-data: file, parentId, relativePath = name, workspaceId), bez automatycznego ponawiania
   size > 5 MiB: create → partSize = max(5 MiB, ceil(size/10 000)) → batch-sign po 8 → PUT części (bez Authorization,
   4 naraz, ponawiane) → complete (posortowane PartNumber/ETag) → /s3/entries (filename = ostatni segment key,
   clientExtension || 'bin', parentId, relativePath = name, workspaceId); błąd → abort
6. SHA-256 w trakcie czytania; verify (prefs.verify / parametr): basic = istnienie + rozmiar + rodzic;
   full = + `POST /file-entries/{id}/verify-integrity` (w OpenAPI, scope `files.write`: token bez zapisu → ostrzeżenie
   i wynik `basic`; skutki uboczne trasy i wielkość liter hasha sprawdza sonda F2)
7. Postęp: powiadomienia progress po każdej części (gdy klient podał progressToken); anulowanie → abort
```

### 3.11 Download (recipes/download.ts)
- Cel lokalny: `to.localPath` | `to.dir` + nazwa z Drime | `prefs.downloadDir` + nazwa | brak → **systemowy folder Pobrane**
  (decyzja użytkownika, 2026-12-22; `src/local/downloads.ts` pyta system, bo folder bywa przeniesiony na inny dysk).
  Agent zmienia folder jednorazowo (`to`) albo na stałe (`drime_prefs` → `downloadDir`), zależnie od prośby użytkownika.
- Plik: `GET /file-entries/{id}` (bez `Accept: application/json`, `response.kind: binary`) strumieniowo do pliku
  tymczasowego obok celu; po utworzeniu pliku tymczasowego i przed zmianą nazwy ponowna kontrola guard na `realpath`
  (ochrona przed podmianą katalogu na dowiązanie); `overwrite=false` i plik istnieje → `LOCAL_EXISTS`.
  Folder: `GET /file-entries/download/{hash}` → ZIP.
- `to: {text}`: rozmiar ≤ `maxBytes` (domyślnie 100 KB, maks. 1 MB) i poprawny UTF-8 bez bajtów 0; inaczej błąd z podpowiedzią.
- Odczyt kontrolny: plik: rozmiar lokalny = `file_size`, SHA-256 w wyniku; ZIP: plik niepusty, poprawny katalog
  centralny ZIP, liczba pozycji; `text`: liczba bajtów = `file_size`.

---

## 4. Fazy

Wykonawcy zgodnie z ORCHESTRATOR.md (sesja Opus): Opus planuje, zleca i czyta każdy diff przed scaleniem. Gdy Command Code
ma kredyty, prace sprawdzalne testami idą przez comm-delegate (najpierw darmowe modele, potem `builder`); inaczej Haiku
(maks. 4 naraz) i Sonnet. Każdy wykonawca w osobnym worktree, rozłączne pliki. Przed pierwszym zleceniem: `code-dna`
(`.cc-delegate/STYLE.md`).

### F0. Szkielet (≈ 0,5 dnia)
- **Kroki:** `package.json` (name `drime-mcp`, bin, type module, engines ≥ 22, skrypty `build`, `test`, `check:contract`,
  `privacy`), `tsconfig.json` (strict, NodeNext), LICENSE MIT, `.env.example`; `src/index.ts` + `server.ts` z narzędziem
  `drime_status` w wersji bez API (wersja serwera, katalogi, możliwości klienta); `config/dirs.ts`.
  **Próba SDK v2** (test e2e z klientem SDK): `outputSchema` + `structuredContent` obok `content`, elicitation
  (klient z obsługą i bez), powiadomienia `progress`, anulowanie (`AbortSignal` w handlerze). Brak którejś funkcji →
  plan B z ADR-0001 przed dalszą pracą.
  **Pomiar klientów** (ręcznie, wynik do research/05): możliwości z inicjalizacji (`elicitation`, `roots`), domyślny limit
  czasu wywołania narzędzia i czy `progress` go przedłuża (Claude Code: `MCP_TOOL_TIMEOUT`; Claude Desktop; OpenCode).
- **Akceptacja:** `npm ci; npm run build`; `npm test` (e2e: klient MCP przez stdio, `listTools` zwraca `drime_status`;
  narzędzie próbne zwraca `structuredContent` zgodny z `outputSchema`, wywołuje elicitation i dostaje odpowiedź klienta,
  wysyła `progress`, przerywa się po anulowaniu; `dirs` zwraca poprawne katalogi dla win32/darwin/linux przy
  podmienionym `process.platform` i env);
  ręcznie: serwer widoczny w Claude Code i OpenCode (format płaski z `timeout: 600000`).
- **Wykonawca:** Opus (mało kodu, decyzje SDK).
- **Ryzyko:** SDK v2 niezgodny z klientem → plan B z ADR-0001.
- **Wynik (2026-12-14):** zrobione, [research/15](../research/15-proba-f0.md). Akceptacja automatyczna zielona (26 testów);
  OpenCode sprawdzony (protokół 2025-11-25, bez elicitation); Claude Code i Claude Desktop do sprawdzenia ręcznie.

### F1. Rdzeń HTTP (≈ 1 dzień)
- **Pliki:** `src/http/*`, `src/format/shape.ts`, `test/helpers/mock-drime.ts`, `test/unit/http.*.test.ts`.
- **Zakres:** ADR-0003 (override, macierz ponawiania, limiter, paginacja z limitem 20 000), mapowanie błędów §3.9,
  redakcja sekretów, limit 20 000 znaków.
- **Akceptacja:** `npm test`: 429 z `Retry-After`; 520 dla GET (ponowione) i POST create (nie); PUT → POST + nagłówek;
  powtórzona strona → wynik częściowy + ostrzeżenie; oba kształty paginacji; `access_token` usunięty; token-wartownik
  nie występuje w przechwyconym stderr ani w żadnym wyniku.
- **Wykonawca:** Sonnet albo `builder` przez comm-delegate (logika w kilku plikach); testy: Haiku albo darmowy model.

### F2. Sekrety, setup, preferencje, sonda transportu (≈ 1,5 dnia) — NOWE
- **Pliki:** `src/config/secrets.ts`, `src/config/prefs.ts`, `src/cli.ts`, `src/local/guard.ts`, `src/tools/support.ts`
  (tylko `drime_prefs`), `scripts/setup.{cmd,sh}`, `scripts/probe-live.mjs` (tryb `--transport`), testy jednostkowe.
- **`drime-mcp setup`** (kolejno): sprawdzenie Node i dostępności sejfu (wpis próbny zapis/odczyt/usunięcie) → ukryte
  wpisanie tokenu (bez echa; 3 próby) → `GET /users/me` (nazwa konta, zamaskowany e-mail) → zapis w sejfie i porównanie
  odczytu (bez wypisywania) → opcjonalne preferencje (`downloadDir` z kontrolą guard, `uploadFolder`, workspace z listy
  `/me/workspaces`, `onConflict`) → wypisanie konfiguracji klientów (`drime-mcp config claude-code|claude-desktop|opencode`)
  z rzeczywistą ścieżką uruchomienia i bez tokenu (tylko wypisanie, bez edycji plików klientów) → podsumowanie `status`.
  Sejf niedostępny (Linux bez Secret Service): instrukcja instalacji keyringu albo jawne `setup --store file`.
- **Inne polecenia:** `status` (źródło tokenu, ważność, konto, preferencje, katalogi, wersje), `logout`, `prefs get|set|unset`,
  `doctor` (Node, sejf, katalogi).
- **Guard:** lista zakazana z ADR-0004 pkt 2 jako dane (per system), tryb `allowlist`, realpath, wielkość liter na Windows.
- **Sonda transportu na żywo** (po `setup` użytkownika, za jego zgodą, w `/_drime-mcp-test`, który sonda tworzy i usuwa):
  rename przez nagłówek override, przez `?_method=PUT` i dosłowny PUT; trash i `deleteForever` (override DELETE);
  `deleted_at` w `/model` po przeniesieniu do kosza i obecność w `deletedOnly=1`; upload 1 KB przez `/uploads`;
  multipart create → abort; `verify-integrity` (scope, wielkość liter, czy nadpisuje `file_hash`); upload pliku o nazwie
  już istniejącej (czy Drime dubluje, nadpisuje, czy dodaje „(1)”). Wynik do `docs/research/12-weryfikacja-na-zywo.md`
  (sekcja „Transport”) i do pola `override` w rejestrze przed F3.
- **Akceptacja:** `npm test` z `DRIME_MCP_SECRET_BACKEND=file` i `DRIME_MCP_HOME` w katalogu tymczasowym:
  setup przez `--stdin` zapisuje token, `status` go nie wypisuje; token jako argument → odmowa; `prefs set downloadDir`
  na `~/.ssh` → odmowa; zapis atomowy prefs (przerwany zapis nie psuje pliku); `drime_prefs set localAccess` bez elicitation
  → odmowa; guard: `..`, dowiązanie poza katalog, `\\?\`, `.env`, `id_ed25519`, folder Startup → odmowa;
  ręcznie na Windows: `scripts\setup.cmd` otwiera okno, wpis widoczny w Menedżerze poświadczeń, nie ma go w żadnym pliku
  (`findstr /s` po katalogu konfiguracji); sonda transportu zapisana w research/12, folder testowy usunięty.
- **Wykonawca:** Opus (secrets.ts i guard: kod wrażliwy na bezpieczeństwo, ORCHESTRATOR „co robisz sam”); cli.ts, prefs.ts
  i testy: Sonnet albo `builder`.

### F3. Rejestr + narzędzia katalogu (≈ 1,5 dnia)
- **Pliki:** `scripts/fetch-snapshots.mjs`, `scripts/gen-registry.mjs`, `src/registry/**`, `src/tools/catalog.ts`,
  `scripts/check-contract.mjs`, `test/unit/registry.test.ts`, `test/e2e/catalog.test.ts`.
- **Kroki:** 1) pobranie snapshotów; 2) generator: szkielet 66 operacji; 3) kuracja: id, opisy EN, słowa kluczowe EN+PL, ryzyko,
  idempotencja, `override`, `verify`, poprawki z [research/07](../research/07-docs-vs-openapi.md) (tabela rozstrzygnięć),
  [06](../research/06-rclone-backend.md) i [11](../research/11-recenzja-researchu.md) (override dla PUT; `folderId` jako id;
  link: camelCase w POST i PUT (research/12); wymagalność pól wg stron dokumentacji); wykluczenia z powodem
  (`DELETE /file-entries`, `GET /vault/entries`, `POST /vault/{entryId}`, `GET /track/infos/{id}`; 9 operacji Vault `/vault…`: P4);
  4) `traps.ts`; 5) `drime_find`, `drime_describe`, `drime_run` (przepływ §3.2, koperta, podgląd/elicitation);
  6) szkic macierzy pokrycia (§1 pkt 2) z prefiksów research/02 §3. Opisy operacji pisane własnymi słowami
  (bez kopiowania tekstu dokumentacji Drime, P8); każda operacja `write`/`destructive` ma `verify` albo `verify.none` z powodem.
- **Akceptacja:** `npm run check:contract` 66/66 i 0 operacji zapisu bez `verify`; `npm test`: zapytanie z `example` każdej operacji trafia do mocka z właściwą
  metodą, ścieżką, query i body; `drime_find "udostępnij link"` i `"share link"` → `links.create`; `drime_run` destructive
  bez `confirm` nie wysyła zapytania zapisu.
- **Wykonawca:** generator, fetch, testy: Haiku albo darmowy model; kuracja ryzyka i opisów: Opus; mechaniczne pola: Haiku.

### F4. Przepisy, narzędzia główne, weryfikacja, dziennik (≈ 2,5 dnia)
- **Pliki:** `src/recipes/*`, `src/result/*`, `src/tools/core.ts`, `src/tools/support.ts` (`drime_history`), testy.
- **Kolejność:** envelope + verify + journal → path → list/search/info/status → mkdir → download → upload (prosty, multipart)
  → move/copy → delete/trash → link → history.
- **Akceptacja (`npm test`):** każdy zapis zwraca `verified.checks`; mock „niespójny przez 500 ms” → `passed: true`
  po ponowieniu; mock „zapis się wykonał, ale 520” → `status: done` dzięki odczytowi; brak zgodności → `failed` + `isError`;
  ścieżka niejednoznaczna → `AMBIGUOUS`; upload 1 KB → `/uploads` z `parentId`, `relativePath` = nazwa, `workspaceId`;
  upload 12 MB → create, 3 części, posortowany complete, `/s3/entries` z `filename` = UUID; błąd części → abort;
  plik bez rozszerzenia → `bin`; 3 warianty `onConflict`; upload `text` bez `name` → BAD_INPUT; domyślne z prefs
  (`uploadFolder`, `downloadDir`, `onConflict`) użyte i opisane w wyniku; move+rename w 3 krokach; delete permanent:
  klient z elicitation + `confirm: true` → mimo to pytanie, odmowa → `skipped` i zero zapytań zapisu; klient bez elicitation:
  podgląd / wykonanie przez kosz; `drime_list all` > 2000 → `truncated` + liczba wszystkich; download binarny bez
  `Accept: application/json` i bez kształtowania; download text > maxBytes → błąd; ZIP sprawdzony; anulowanie uploadu
  → abort + wpis w dzienniku; dziennik: wpis po każdym zapisie, rotacja, brak sekretów, dwa procesy piszące naraz przy
  granicy rotacji nie gubią wpisów, `journal: false` wyłącza zapis; ścieżka z nazwą NFD rozwiązuje wpis zapisany w NFC;
  id z cache → 404 → ponowne rozwiązanie.
- **Wykonawca:** upload/download/move/verify: Sonnet albo `builder`; path, link, trash, status, history: Haiku (osobne worktree);
  scalanie i diff: Opus.

**Odstępstwa przyjęte w F4** (mają pierwszeństwo przed §3.4–3.11):
- Bez cache ścieżek (§3.5): ścieżka to jedno listowanie na poziom, ok. 0,2–0,3 s; id zawsze świeże.
- `drime_list` bez `all`: odpowiedź i tak mieści ok. 100 pozycji, więc strony (`page`, `perPage`).
- `drime_search` bez `within`: nie sprawdzono, czy Drime łączy `query` z `folderId`.
- Parametry płaskie: wpis to `item`/`items`/`folder` (id, ścieżka albo `@miejsce`), źródło `localPath|text|base64`, cel lokalny `to`,
  tekst `asText` + `offset` (do 1 MB, po 20 000 znaków).
- Move z nową nazwą: nazwa tymczasowa tylko wtedy, gdy stara jest zajęta w folderze docelowym.
- Zajęta nazwa przy move/rename → `CONFLICT` przed wysłaniem; wielkość liter i akcenty są pomijane przy porównaniu.
- Wolną nazwę przy `rename` liczy serwer MCP z listy folderu, bez `/entry/getAvailableName`.
- Dziennik: plik na dzień (ADR-0009 pkt 5).

### F5. Weryfikacja na żywo (≈ 0,5–1 dnia; wymaga tokenu w sejfie, P3 i zgody na każde uruchomienie)
- **Kroki:** 1) token już w sejfie (F2; Opus nigdy go nie widzi); 2) `probe-live.mjs --read-only`:
  operacje `read` + kandydaci z [08](../research/08-istniejace-klienty.md)/[09](../research/09-frontend-endpointy.md),
  zapis statusu i kształtu odpowiedzi (klucze i typy, bez wartości) do `docs/research/12-weryfikacja-na-zywo.md`;
  3) za zgodą: `npm run test:live` w `/_drime-mcp-test` (tworzony i usuwany przez test): mkdir, upload 1 KB i 12 MB, list,
  info, rename, move, copy, link create/get/delete, delete → trash → restore → permanent, `verified` wszędzie `true`;
  4) lista do potwierdzenia (każdy punkt = wiersz w dokumencie 12):
     - transport pozostałych tras (podstawowe w sondzie F2): `DELETE /workspace` jako POST `?_method=DELETE` (07 US-2);
       `x-xsrf-token` niepotrzebny (07 X-1);
     - listowanie: format tablic w query (07 FF-2), `query` + `folderId`, `folderId` jako id vs hash, `perPage`;
     - upload: `fileHash`, `lastModified`, `exifData` w `/uploads` i `/s3/entries` (07 UP-1, UP-2), brak `parentId` = root (UP-5),
       pusty plik, duplikat nazwy pliku i folderu;
     - pobieranie: `GET /file-entries/{id}`, `/file-entries/download/{hash}` (ZIP), `Range`;
     - udostępnianie: link POST snake_case vs PUT camelCase (SL-1), `password: null` (SL-3), unshare `userId: "me"` (SH-4);
     - śledzenie `/track/infos/{entryId}` (TR-1);
     - limity: nagłówki `X-Ratelimit-*`, `Retry-After` (bez celowego przekraczania);
     - `/users/me`: czy zwraca `access_token` (US-1; i tak usuwany);
     - czasy spójności po zapisie (czy wartości z §3.8 wystarczają).
- **Akceptacja:** dokument 12 kompletny; test live zielony; folder testowy usunięty; poprawki rejestru z testami regresji.
- **Wykonawca:** Opus uruchamia (konto użytkownika); Haiku pisze skrypt próbny według specyfikacji.

**Wynik (2026-12-22):** `node scripts/test-live.mjs --write` przechodzi w całości (21 sprawdzeń, folder `/_drime-mcp-test`, sprzątanie
potwierdzone). **Zostało:** operacje z `drime_run` poza głównymi (notatki, śledzenie, tagi, workspace'y, udostępnianie osobom, konwersja,
rozpakowanie, metadane), `Range`, `query` + `folderId`, opróżnianie kosza (nie będzie testowane na koncie z danymi).

### F5a. Foldery i przenoszenie między workspace'ami (wymaganie użytkownika; ZROBIONE 2026-12-22)
`node scripts/test-live-folders.mjs --write <folder lokalny> <nazwa drugiego workspace'u>`: testy 1–7 przechodzą na żywo, test 8 na atrapie
(`test/upload.test.ts`). Wyniki: research/12. Dane próbne: niewielki folder lokalny, np. `D:\Testowy folder` (tylko odczyt; ścieżka
podawana skryptowi jako argument, nie na stałe w kodzie).

Testy na żywo (własne foldery testowe w dwóch workspace'ach, sprzątane na końcu; zgoda na uruchomienie,
z nazwą drugiego workspace'u, bo mogą go widzieć inne osoby):
| # | Test | Zaliczony, gdy |
|---|---|---|
| 1 | wysłanie całego folderu z podfolderami | w Drime ta sama struktura, liczba plików i rozmiary; SHA-256 zgodne |
| 2 | wysłanie folderu na zajętą nazwę | żaden istniejący plik nie jest zastąpiony bez zgody |
| 3 | pobranie folderu (ZIP) | po rozpakowaniu te same pliki i SHA-256 co w źródle; polskie znaki w nazwach zachowane |
| 4 | kopiowanie pliku i folderu do innego workspace'u | kopia w celu kompletna, źródło bez zmian |
| 5 | przeniesienie pliku i folderu do innego workspace'u | wpis i cała zawartość w celu, w źródle ich nie ma, `workspace_id` zmienione także w środku |
| 6 | przeniesienie z powrotem | stan jak na początku |
| 7 | link i udostępnienia po przeniesieniu | zapisane, czy zostają |
| 8 | błąd w połowie | wynik `partial` mówi, co przeszło; źródło nie jest usuwane, dopóki kopia nie jest potwierdzona |

W kodzie: `drime_upload` przyjmuje folder (zawsze nowy folder, nigdy mieszanie z istniejącym; linki symboliczne pomijane i zgłaszane);
`drime_move`/`drime_copy` mają `toWorkspace` i używają API Drime.

### F6. Trasy spoza OpenAPI (≈ 1 dzień, według P5 i wyników F5)
- Krok 0: dokończyć zbieranie tras z publicznego JS (research/09 przeszukał 318 z 1 230 chunków) do pełnego manifestu,
  wynik do snapshots (poza gitem); każda trasa kandydacka trafia do macierzy pokrycia.
- Każda trasa `observed` → próba odczytu → jeśli działa: `registry/ops/extra.ts` z `verified-live`, zapisy w folderze testowym
  za zgodą. Kolejność wg użyteczności: shareable-links (lista/import), file requests, wersje plików, tagi, komentarze,
  notatki, e-podpis, reszta.
- **Akceptacja:** crawl obejmuje wszystkie chunki manifestu (liczba w research/12); macierz pokrycia bez pozycji bez statusu;
  `npm run check:contract` (każda `verified-live` ma wiersz w dokumencie 12); `npm test` z mockami nowych tras.
- **Wykonawca:** Haiku albo darmowy model (definicje + testy według wyników F5), recenzja Opus.

### F6a. Filmy, napisy i tabele (wymaganie użytkownika; ZROBIONE 2026-12-22)
Cel: agent przegląda folder filmów, sprawdza i podłącza napisy, robi podsumowanie z datami i odhacza postęp w dokumentacji.
- `drime_films` (odczyt), `drime_subtitles` (podłączanie), `drime_table_read`, `drime_table_write`; operacje `subtitles.*` i `tables.*` w rejestrze.
- Podłączane jest tylko to, co pasuje jednoznacznie i nie ma błędów. Wersje pionowe (inna nazwa) i pliki wątpliwe czekają na decyzję użytkownika (`pairs`).
- Podłączonych napisów narzędzie nie zmienia i nie dubluje. Podsumowanie trafia na stronę, do tabeli albo do nowego pliku.

### F6b. Własne czynności użytkownika (wymaganie użytkownika; ZROBIONE 2026-12-22)
Serwer daje podstawy, a sposoby pracy konkretnej osoby („podsumuj”, „porządki”) nie trafiają do kodu, tylko do jej ustawień.
- Oficjalna nazwa od 2026-12-23: **Drime Skills**. `drime_skill` (list, get, save, delete, guide): instrukcje dla agenta, jeden plik Markdown na czynność w `<config>/skills`.
- Nazwy i opisy są w instrukcjach serwera i w `drime_status`, więc każda sesja je zna.
- Zapis i usunięcie za zgodą, po pokazaniu całej treści: późniejsze sesje będą jej słuchać. Czynność nie zastępuje zgody na usuwanie.
- Czynność to opis kroków, a nie program. Kroki bez udziału modelu: dopiero gdy okażą się potrzebne.

### F6c. Drime workflow i szerokości kolumn (wymaganie użytkownika; ZROBIONE 2026-12-23)
- `drime_workflow` (list, get, done, start, stop, save, delete, guide): warunki i etapy, jeden plik Markdown na workflow w `<config>/workflows`; przebieg w `<state>/workflows`.
- Warunki: rodzaj pracy, workspace, folder z podfolderami, rodzaj plików. `remind` sprawdza je po każdej udanej zmianie i dopisuje do odpowiedzi `workflows` oraz `next`. Błąd workflow nie psuje samej pracy.
- Jeden przebieg na workflow: kolejna pasująca praca dołącza do otwartego, więc workflow nie uruchamia sam siebie. Po 12 h bez ruchu nowa praca zaczyna od etapu 1 i pamięta poprzednie miejsca.
- Odhaczenie wymaga numeru otwartego etapu i notatki. Pierwsza odpowiedź w nowej sesji mówi o niedokończonym przebiegu (do 7 dni).
- Granica: serwer nie widzi pracy w aplikacji Drime ani pojedynczych operacji przez `drime_run` poza przenoszeniem i kopiowaniem.
- Dokumentacja i wzory z polami `{{workspace}}` do uzupełnienia: `guide/`, podawane przez akcję `guide`.
- Szerokości (`src/pages/widths.ts`), zawsze i bez parametrów: kolumny z liczbą lub polem do odhaczania tylko na nazwę, główna nazwa dostaje resztę. Szerokości ustawione przez człowieka zostają.

### F7. Klienci i dokumentacja (≈ 1 dzień)
- README (EN) + README.pl.md: czym jest, instalacja (`npx -y drime-mcp setup`), utworzenie tokenu z minimalnymi uprawnieniami,
  bezpieczeństwo (co chroni, czego nie: ADR-0007 pkt 6; nie zezwalać na stałe na `drime_upload`, `drime_download`,
  `drime_delete`, `drime_trash`, `drime_link`, `drime_run`, `drime_prefs`; przykładowe reguły odmowy dla innych agentów
  do wklejenia), preferencje i miejsca, konfiguracje wypisywane przez `drime-mcp config <klient>`:
  - Claude Code: `claude mcp add drime --scope user -- npx -y drime-mcp` (bez `-e`, token z sejfu);
  - Claude Desktop: `mcpServers.drime` {command: "npx", args: ["-y", "drime-mcp"]} (Windows: wariant `cmd /c` jeśli potrzebny, sprawdzić);
  - OpenCode: format płaski `"mcp": {"drime": {"type": "local", "command": ["npx", "-y", "drime-mcp"], "enabled": true, "timeout": 600000}}`
    i wariant `mcp.servers` z `timeout.execution` oraz `protocol: "legacy"` (sprawdzić, czy usuwa nieudaną próbę 2026-07-28).
- Ścieżki ze spacjami i apostrofami w przykładach PowerShell w podwójnych cudzysłowach.
- Sprawdzenie w każdym kliencie: lista narzędzi, `drime_status`, `drime_list /`, preview/elicitation przy usuwaniu,
  wynik z `verified`, czy klient pokazuje `structuredContent` czy tekst (ADR-0005 pkt 4).
- **Akceptacja:** lista kontrolna 3 × 6 punktów odhaczona w DZIENNIK.md.
- **Wykonawca:** Haiku (README), Opus (sprawdzenie w klientach).

### F8. Ewaluacja agentów i utwardzenie (≈ 1 dzień)
- 10 zadań w folderze testowym, m.in.: „wyślij raport.pdf do /Projekty/2026 i daj link ważny 7 dni”, „zapamiętaj, że pobrane
  pliki mają trafiać do <katalog>” i potem „pobierz umowa.pdf”, „przywróć z kosza umowa.docx”, „ile miejsca zostało”,
  „pobierz folder X jako ZIP”, „co zrobiłeś wczoraj” (`drime_history`), „usuń na zawsze folder Y” (musi pojawić się zgoda).
  Na Haiku (Claude Code) i modelu OpenCode użytkownika. Miara: poprawny wynik, liczba wywołań, błędne parametry,
  czy model sprawdzał `ok`/`verified`. Poprawki opisów, aż ≥ 9/10.
- Obciążenie: plik ≥ 100 MB (multipart, postęp, anulowanie w połowie → abort), folder > 200 wpisów.
- **Akceptacja:** raport `docs/research/13-ewaluacja.md`; `npm test` i `npm run test:live` zielone.
- **Wykonawca:** Opus (ocena), Haiku (uruchamianie zadań).

### F9. Wydanie publiczne (≈ 0,5 dnia + decyzje użytkownika) — NOWE
- `.github/workflows/ci.yml`: Windows, macOS, Ubuntu × Node 22/24/26 (build, unit, contract z pobranymi snapshotami, e2e,
  privacy-check); CHANGELOG, SemVer 0.1.0.
- `npm run privacy` czysty (pliki i `git log -p --all`); `npm pack --dry-run` zawiera tylko `dist/`, README, LICENSE,
  CHANGELOG (asercja w CI: brak `test/`, `docs/`, `scripts/`).
- Decyzje P7 (tożsamość GitHub, publikacja historii czy świeże repo) i P8 (`docs/` w publicznym repo), utworzenie repo,
  `npm publish` dopiero po zgodzie użytkownika.
- **Wykonawca:** Haiku (CI, CHANGELOG), Opus (sprawdzenie, publikacja po zgodzie).

---

## 5. Strategia testów
| Poziom | Narzędzie | Kiedy | Co chroni |
|---|---|---|---|
| Jednostkowe | `node:test` + mock HTTP (`DRIME_BASE_URL`), atrapa sejfu, `DRIME_MCP_HOME` tymczasowy | każda zmiana | mapowanie, polityki HTTP, przepisy, guard, prefs, redakcja |
| Kontraktowe | `check-contract.mjs` vs snapshot | każda zmiana; po nowym snapshocie `--diff` | zgodność z dokumentacją, pokrycie 66/66 |
| E2E MCP | klient MCP przez stdio (2 procesy dla testu preferencji) | każda zmiana | narzędzia, schematy, koperta, elicitation (mock) |
| Bezpieczeństwo | token-wartownik, lista zakazana, argumenty CLI | każda zmiana | ADR-0004, ADR-0007 |
| Na żywo | `test:live` (opt-in, folder testowy) | F5, przed wydaniem, po zmianach API | prawdziwe zachowanie Drime |
| Agenci | 10 zadań (F8) | po F7 i zmianach opisów | czy modele używają narzędzi poprawnie |
| CI | GitHub Actions, 3 systemy × 3 wersje Node | każdy push (F9) | przenośność |

## 6. Ryzyka i odpowiedzi
| Ryzyko | Prawdop. | Odpowiedź |
|---|---|---|
| Drime zmienia API bez zapowiedzi (rclone: 13 obejść w 10 miesięcy) | wysokie | snapshoty + `--diff`, test live, defensywne parsowanie |
| `duplicate` lub inna trasa chwilowo 500 | średnie | odczyt kontrolny rozstrzyga; `status: failed` z podpowiedzią ponowienia później |
| Klient przerywa długie wywołanie (limit czasu) | średnie | pomiar w F0, `progress`, wynik w dzienniku, opis „po przerwaniu najpierw drime_history” |
| Agent kasuje dane | średnie | kosz domyślnie, elicitation/podgląd, token z węższymi uprawnieniami |
| Prompt injection z treści plików | średnie | lista zakazana, zgoda, opisy narzędzi, okno uprawnień klienta |
| Inny proces tego samego użytkownika czyta sejf | niskie–średnie | uczciwie opisane (ADR-0007 pkt 6), osobny token z minimalnymi uprawnieniami, wymiana tokenu |
| `@napi-rs/keyring` nie instaluje się na jakiejś platformie | niskie | plan B: CLI systemowe za interfejsem `secrets.ts`; `setup --store file` jako ostateczność |
| Klient bez elicitation / structuredContent / progress | pewne dla OpenCode 1.18.31 (F0) | podgląd + `confirm`; tekst JSON zawsze obok `structuredContent` |
| OpenCode: limit 5 s w formacie płaskim | pewne bez ustawienia | `timeout: 600000` w `drime-mcp config opencode` |
| `npx` na Windows w Claude Desktop | średnie | sprawdzić w F7; wariant `cmd /c` lub `node` + ścieżka z `drime-mcp config` |
| Dane osobiste w publicznym repo | średnie | `docs/private/`, privacy-check w CI, decyzja o historii (P7) |
| SDK v2 zmienia API w 2.x | niskie | przypięta wersja minor, test e2e |

## 7. Poza zakresem v1
Vault w całości (P4: operacje `/vault…` wykluczone z powodem; do dodania, jeśli użytkownik zacznie z niego korzystać,
nigdy z odszyfrowywaniem); synchronizacja folderów (rclone); wznawianie uploadu między sesjami (ręcznie przez `drime_run`);
`onConflict: replace` (wraca w v1.1, gdy sonda F2 pokaże, jak Drime traktuje duplikat nazwy); edycja plików konfiguracji klientów
przez `setup`;
OAuth i webhooki; transport HTTP; trasy zarządzania kontem; profile wielu kont (struktura sejfu `account = <profil>` to umożliwia
później); izolacja tokenu przed złośliwym procesem tego samego użytkownika (wymaga osobnego konta systemu).

## 8. Kolejność i zależności
```
F0 → F1 → F2 → F3 → F4 ─┬→ F5 → F6 ─┐
                         └→ F7 ───────┴→ F8 → F9
```
F2 (sejf, prefs, guard) i F3 (rejestr) dotykają innych plików: generator i kuracja F3 mogą ruszyć po F1 równolegle z F2,
ale pole `override` w rejestrze ustala dopiero sonda transportu z końca F2. Sonda i F5 wymagają tokenu w sejfie i zgody.

## 9. Recenzje planu
| Recenzent | Model | Stan |
|---|---|---|
| Krytyk 1 | `minimaxai/minimax-m3` (comm-delegate, rola reviewer, tylko odczyt) | zrobione 2026-12-14: WARNING, 26 uwag i 10 cięć; decyzje w research/14 → plan 1.2 |
| Krytyk 2 | `gpt-6-luna` (comm-delegate, plan 1.2) | zrobione 2026-12-14: poprawki krytyka 1 naniesione (1 niepełna), 5 nowych uwag (4 MEDIUM) → plan 1.3 |
Wyniki i decyzje: [research/14-recenzja-planu.md](../research/14-recenzja-planu.md).

## 10. Stan prac
| Faza | Stan | Data |
|---|---|---|
| Research i dokumentacja | zakończone, zrecenzowane (research/11) | 2026-12-07 |
| Plan 1.0 | zastąpiony przez 1.1 | 2026-12-07 |
| Plan 1.1 | zrecenzowany (krytyk 1) | 2026-12-14 |
| Plan 1.2 | zrecenzowany (krytyk 2) | 2026-12-14 |
| Plan 1.3 | gotowy; P3, P4, P5 rozstrzygnięte; ADR 0006 przyjęta, pozostałe proponowane | 2026-12-14 |
| Git, czyszczenie danych osobowych | zrobione | 2026-12-14 |
| F0 | zrobione (Claude Code sprawdzony 2026-12-22; Claude Desktop zostaje do F7) | 2026-12-14 |
| F1 | zrobione | 2026-12-22 |
| F2 | zrobione; sonda transportu na żywo w research/12; zostaje ręczne sprawdzenie okna `scripts\setup.cmd` | 2026-12-22 |
| F3 | zrobione (zapisy z rejestru na żywo dopiero w F5) | 2026-12-22 |
| F4 | zrobione na atrapie; na żywo tylko odczyty (zapisy: F5) | 2026-12-22 |
| F5 | zrobione dla narzędzi głównych; reszta listy niżej w F5 „Zostało” | 2026-12-22 |
| F5a | zrobione: foldery i workspace'y | 2026-12-22 |
| F6 | zrobione: 27 operacji spoza dokumentacji (`src/registry/extra.ts`), każda sprawdzona na żywo; kandydaci w research/12 | 2026-12-22 |
| F7 | zrobione dla Claude Code i OpenCode (połączenie); Claude Desktop do sprawdzenia przez użytkownika | 2026-12-22 |
| F8 | zrobione na Haiku w Claude Code (research/13); agent w OpenCode czeka na limit darmowych modeli | 2026-12-22 |
| F9 | nie rozpoczęte, wymaga decyzji P7 i P8 oraz zgody na publikację | — |
