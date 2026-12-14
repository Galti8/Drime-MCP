# Plan implementacji: Drime MCP

Wersja planu: 1.0 (2026-12-07). Autor: Opus (planowanie i recenzja). Stan prac: §9. Zmiany planu tylko w tym pliku,
każda zmiana stanu trafia do [DZIENNIK.md](../DZIENNIK.md).

Podstawa: [research/](../research/README.md) (fakty ze źródłami), [decisions/](../decisions/README.md) (ADR 0001–0006),
[research/11](../research/11-recenzja-researchu.md) (co zweryfikowano, a co nie).

---

## 1. Cel i definicja ukończenia

**Cel.** Lokalny serwer MCP `drime` (stdio), który daje agentom w Claude Code, Claude Desktop (Windows) i OpenCode
dostęp do wszystkich funkcji Drime dostępnych tokenem osobistym, w sposób prosty (mało narzędzi, gotowe przepisy)
i dokładny (walidacja parametrów, znane pułapki API obsłużone w kodzie).

**Gotowe, gdy:**
1. Wszystkie 66 operacji z OpenAPI są w rejestrze (albo jawnie wykluczone z powodem) i wykonywalne przez `drime_run`;
   test kontraktowy przechodzi (pokrycie 66/66).
2. Trasy spoza OpenAPI potwierdzone na żywo (faza F5) są w rejestrze z `confidence: verified-live`.
3. 12 narzędzi głównych przechodzi testy jednostkowe (mock) i test na żywo w folderze testowym.
4. Serwer działa w trzech klientach (lista kontrolna F6 odhaczona).
5. Ewaluacja agentów (F7): ≥ 9/10 zadań poprawnie na Haiku i na modelu OpenCode użytkownika.
6. Żaden token nie pojawia się w logach, odpowiedziach ani w repozytorium (test + `git grep`).

---

## 2. Pytania do użytkownika (blokują F0 lub F4)

| # | Pytanie | Propozycja | Blokuje |
|---|---|---|---|
| P1 | Z jakich katalogów lokalnych serwer może czytać (upload) i do jakich pisać (download)? | Jawna lista w `DRIME_LOCAL_ROOTS`, np. `D:\PROJECTS;C:\Users\…\Downloads`; bez niej tylko treść inline | F3 |
| P2 | Token do pracy i testów | Osobny token „drime-mcp-dev” z uprawnieniem **All** tylko na czas testów na żywo, potem token docelowy z węższymi uprawnieniami | F4 |
| P3 | Folder testowy na koncie | `/_drime-mcp-test` w przestrzeni osobistej (workspace 0); testy piszą tylko tam i sprzątają po sobie | F4 |
| P4 | Vault | Tylko operacje na zaszyfrowanych danych (bez odszyfrowania) czy pominąć całkiem? | F2 |
| P5 | Trasy niepotwierdzone (sign, whiteboards, contacts, file requests…) | Udostępniać dopiero po weryfikacji na żywo (ADR-0006) | F5 |
| P6 | Repozytorium git w folderze projektu | `git init` w F0 (potrzebne do pracy wykonawców i comm-delegate); bez zdalnego repo | F0 |

---

## 3. Architektura

### 3.1 Struktura plików (tworzone, gdy faza ich potrzebuje)
```
Drime MCP/
  package.json, package-lock.json, tsconfig.json, .gitignore (dist/, node_modules/, .env*), .env.example, README.md
  src/
    index.ts              start: konfiguracja → rejestr → narzędzia → StdioServerTransport
    config.ts             zmienne środowiskowe + walidacja (§3.6)
    http/client.ts        jeden klient HTTP: auth, timeout, override PUT/DELETE, ponawianie, limiter (ADR-0003)
    http/errors.ts        DrimeError + mapowanie na podpowiedzi dla agenta (§3.7)
    http/paginate.ts      pętla stron (perPage ≤ 200, wykrywanie limitu 20 000)
    registry/types.ts     typ Operation (§3.3)
    registry/ops/*.ts     operacje według obszaru: user, workspaces, files, folders, uploads, multipart,
                          sharing, links, starring, tags, notes, vault, tracking, extra (zweryfikowane spoza OpenAPI)
    registry/index.ts     ładowanie, kontrola unikalności id, indeks wyszukiwania (PL+EN)
    registry/traps.ts     pułapki API jako dane (do drime_describe/drime_find)
    recipes/              path.ts (ścieżka↔id + cache), upload.ts, download.ts, move.ts, copy.ts, remove.ts, preview.ts
    tools/catalog.ts      drime_find, drime_describe, drime_run
    tools/core.ts         12 narzędzi głównych (§3.4)
    format/shape.ts       zwięzły wpis, usuwanie sekretów, ucinanie do limitu
    local/guard.ts        sprawdzanie ścieżek lokalnych (realpath, DRIME_LOCAL_ROOTS)
  scripts/
    gen-registry.mjs      szkielet rejestru ze snapshotu OpenAPI (raz) + tryb --diff (nowy snapshot vs rejestr)
    check-contract.mjs    zgodność rejestru z OpenAPI, pokrycie 66/66
    probe-live.mjs        weryfikacja tras na żywo (F4/F5), tylko odczyt, chyba że --sandbox
  test/unit/*.test.ts, test/e2e/*.test.ts, test/live/*.test.ts
  docs/  (istniejąca dokumentacja)
```

### 3.2 Przepływ jednego wywołania (`drime_run` i narzędzia główne)
```
1. Rozpoznanie operacji   id z rejestru; nieznane → 3 najbliższe id (podobieństwo nazw + słowa kluczowe)
2. Wartości domyślne      workspaceId z DRIME_WORKSPACE_ID (domyślnie 0), jeśli operacja go przyjmuje i nie podano
3. Walidacja (zod)        błąd → lista pól z komunikatami + fragment schematu + przykład poprawnego wywołania
4. Rozwiązanie ścieżek    tylko narzędzia główne: path → id (§3.5)
5. Kontrola ryzyka        destructive && !confirm → podgląd skutków (§3.8), KONIEC (nic nie zmieniono)
6. Budowa zapytania       path params (encodeURIComponent), query (tablice: format do potwierdzenia w F4),
                          body JSON / multipart-form; PUT/DELETE → POST + X-HTTP-Method-Override
7. Wykonanie              klient HTTP: limiter → fetch → polityka ponawiania wg op.idempotent (ADR-0003)
8. Kształtowanie          wg op.response (entry | entries | page | raw | binary) → usunięcie sekretów → limit 20 000 znaków
9. Po zapisie             unieważnienie cache ścieżek, czekanie na spójność (op.settle), dziennik na stderr
```

### 3.3 Rejestr operacji (jedno źródło prawdy)
```ts
type Risk = 'read' | 'write' | 'destructive';
interface Operation {
  id: string;                    // 'files.list', 'links.create', 'multipart.complete' (obszar.czasownik, stabilne)
  title: string;                 // krótko, EN
  description: string;           // dla agenta: co robi, kiedy użyć, czego nie mylić (id vs hash)
  keywords: string[];            // synonimy PL + EN dla drime_find
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;                  // '/file-entries/{entryId}/shareable-link'
  override?: 'PUT' | 'DELETE';   // wysyłka jako POST + X-HTTP-Method-Override
  params: z.ZodObject;           // nazwy dokładnie jak w API (camelCase / snake_case, wg weryfikacji)
  placement: Record<string, 'path' | 'query' | 'body' | 'form' | 'file'>;
  scope: string;                 // 'files.read' … ; '(any)' dla /users/me
  risk: Risk;
  idempotent: boolean;
  settle?: 'trash-first' | 'poll-folder';   // spójność po zapisie (ADR-0003 pkt 6)
  response: { kind: 'entry' | 'entries' | 'page' | 'raw' | 'binary'; key?: string };
  source: 'openapi' | 'docs' | 'rclone' | `client:${string}` | 'frontend';
  confidence: 'documented' | 'verified-live' | 'observed';
  example: Record<string, unknown>;
  traps?: string[];              // id z registry/traps.ts
  preferTool?: string;           // np. 'drime_upload' dla operacji uploads.* (drime_find to podpowiada)
}
```
Zasady: `observed` nie jest ładowane do narzędzi (ADR-0006). Wykluczenia z 66 (np. przestarzałe `DELETE /file-entries`,
`GET /vault/entries`) są w `registry/excluded.ts` z powodem i liczą się do pokrycia.

### 3.4 Narzędzia MCP (15)

**Katalog (dostęp do 100% operacji):**
| Narzędzie | Parametry | Zwraca | Adnotacje |
|---|---|---|---|
| `drime_find` | `query` (PL/EN), `area?`, `limit?` (10) | id, tytuł, ryzyko, scope + pasujące pułapki i narzędzia główne | readOnly |
| `drime_describe` | `id` | pełny JSON Schema parametrów, umiejscowienie (path/query/body), przykład, kształt odpowiedzi, pułapki, scope | readOnly |
| `drime_run` | `id`, `params` (obiekt), `confirm?` | wynik operacji albo podgląd (destructive) albo błąd walidacji z poprawką | destructive (najgorszy przypadek) |

**Główne (codzienne zadania w jednym wywołaniu, każde przyjmuje `path` albo `id`):**
| Narzędzie | Parametry | Operacje API (kolejność) | Klasa |
|---|---|---|---|
| `drime_account` | — | `GET /users/me` (bez `access_token`), `GET /me/workspaces`, `GET /user/space-usage` | read |
| `drime_list` | `path\|id`, `type?`, `orderBy?`, `orderDir?`, `page?`, `perPage?`≤200, `all?` | `GET /drive/file-entries?folderId=…` | read |
| `drime_search` | `query`, `type?`, `filter?` (all/starred/shared/recent/trash), `within?` (path\|id), `page?` | `GET /drive/file-entries?query=…` (+ `folderId` jeśli działa, F4) | read |
| `drime_info` | `path\|id` | `GET /file-entries/{id}/model` + ścieżka (`GET /folders/{hash}/path` lub łańcuch rodziców) | read |
| `drime_mkdir` | `path`, `parents?` (true) | rozwiązanie ścieżki, `POST /folders` dla brakujących segmentów | write, idempotentne |
| `drime_upload` | `source` ({localPath}\|{text}\|{base64}), `destination` (path\|id folderu), `name?`, `onConflict` (fail\|rename\|replace\|skip, domyślnie fail), `verify?` | §3.9 | write |
| `drime_download` | `path\|id`, `to` ({localPath}\|{text, maxBytes?}), `overwrite?` | `GET /file-entries/{id}` (plik) albo `GET /file-entries/download/{hash}` (folder → ZIP) | read |
| `drime_move` | `items` (path\|id)[], `destination?`, `newName?` | rename: `POST /file-entries/{id}` + override PUT; move: `POST /file-entries/move`; move+rename: nazwa tymczasowa → move → nazwa docelowa | write |
| `drime_copy` | `items`[], `destination`, `onConflict?` | `POST /file-entries/duplicate`; kolizja „(1)” obsłużona wg `onConflict` | write, nieidempotentne |
| `drime_delete` | `items`[], `permanent?` (false), `confirm?` | `POST /file-entries/delete`; permanent: kosz → `deleteForever` (z potwierdzeniem) | write / destructive |
| `drime_trash` | `action` (list\|restore\|empty), `items?`, `confirm?` | `GET /drive/file-entries?deletedOnly=1`, `POST /file-entries/restore`, `POST /file-entries/delete {emptyTrash}` | read / write / destructive |
| `drime_link` | `path\|id`, `action` (get\|create\|update\|delete), `password?`, `expiresAt?`, `allowDownload?`, `allowEdit?`, `confirm?` | `/file-entries/{id}/shareable-link` (GET/POST/PUT/DELETE) | read / write / destructive |

Wszystko inne (udostępnianie osobom, gwiazdki, tagi, notatki, workspace, vault, śledzenie, metadane, integralność,
rozpakowanie ZIP, konwersja, historia wersji, multipart ręczny) idzie przez `drime_find` → `drime_describe` → `drime_run`.
Opis każdego narzędzia głównego kończy się zdaniem: „Inne operacje: drime_find”.

### 3.5 Ścieżka → id (recipes/path.ts)
```
resolve(path, workspaceId):
  segs = normalize(path)              # '/', '\' → '/', bez pustych, bez '.', '..' odrzucone z błędem
  if segs == []: return ROOT          # folderId pominięte, parent_id null
  parent = ROOT
  for i, name in segs:
    key = workspaceId + ':' + join(segs[0..i])
    if cache.has(key) (ważne 60 s): parent = cache[key]; continue
    candidates = listAll(folderId = parent.id, type = (i < last ? 'folder' : any)) where entry.name == name
    0 kandydatów → NotFound(najbliższy istniejący folder, 5 nazw najbardziej podobnych)
    > 1 kandydat → Ambiguous(lista: id, typ, rozmiar, updatedAt) → agent podaje id
    cache[key] = candidates[0]; parent = candidates[0]
  return parent
Unieważnianie: każdy zapis usuwa z cache klucze z prefiksem ścieżki źródła i celu.
```
Dopasowanie nazwy: dokładne, z rozróżnianiem wielkości liter (serwer nie normalizuje Unicode, research/06 §9).

### 3.6 Konfiguracja (zmienne środowiskowe)
| Zmienna | Wymagana | Domyślnie | Znaczenie |
|---|---|---|---|
| `DRIME_API_TOKEN` | tak | — | token osobisty; brak → serwer startuje, każde narzędzie zwraca instrukcję utworzenia tokenu |
| `DRIME_WORKSPACE_ID` | nie | `0` | domyślna przestrzeń |
| `DRIME_LOCAL_ROOTS` | nie | brak (P1) | katalogi dozwolone dla plików lokalnych, rozdzielone `;` |
| `DRIME_BASE_URL` | nie | `https://app.drime.cloud/api/v1` | tylko testy (serwer mock) |
Zalecenie: token jako zmienna użytkownika Windows (`[Environment]::SetEnvironmentVariable('DRIME_API_TOKEN', '…', 'User')`),
dzięki czemu nie trafia do żadnego pliku konfiguracyjnego klienta (klienci dziedziczą środowisko).

### 3.7 Błędy widziane przez agenta
Format: `{"error": {"code": "...", "http": 403, "drime": "<oryginalny message>", "hint": "<co zrobić>"}}`.
| Sytuacja | `code` | `hint` |
|---|---|---|
| 401 | `AUTH_INVALID` | token zły lub usunięty; użytkownik musi utworzyć nowy (link do ustawień) |
| 403 „missing the required scope: X” | `SCOPE_MISSING` | token nie ma uprawnienia X; poproś użytkownika o token z X |
| 403 „restricted API key” | `ROUTE_BLOCKED` | trasa niedostępna dla tokenu ograniczonego; potrzebny token „All” albo niedostępne wcale |
| 403 „This action is unauthorized.” | `FORBIDDEN` | konto nie ma prawa do tego wpisu (np. udostępniony tylko do odczytu) |
| 404 | `NOT_FOUND` | sprawdź id (to liczba, nie hash) albo użyj drime_search |
| 422 | `INVALID_PARAMS` | pola z `errors` + poprawny schemat z rejestru |
| 422 „entry ids is invalid” przy usuwaniu | (sukces) | wpis już nie istnieje |
| 429 po ponowieniach | `RATE_LIMITED` | odczekaj; serwer już ponawiał |
| 5xx/52x przy operacji nieidempotentnej | `UNCERTAIN` | wynik nieznany; sprawdź stan (drime_list) zanim powtórzysz |
| walidacja lokalna | `BAD_INPUT` | które pole, jaki format, przykład |
| ścieżka lokalna poza dozwolonymi | `LOCAL_PATH_DENIED` | lista dozwolonych katalogów |

### 3.8 Podgląd operacji niszczących
Dla każdego wpisu: nazwa, typ, rozmiar, ścieżka; dla folderów liczba elementów (`GET /folders/{id}/count`).
Dla `emptyTrash`: liczba i łączny rozmiar wpisów w koszu. Dla workspace: nazwa, liczba członków, statystyki plików.
Odpowiedź: `{"preview": [...], "effect": "trwałe usunięcie 3 wpisów (1,2 GB), nieodwracalne", "next": "wywołaj ponownie z confirm: true"}`.

### 3.9 Upload (recipes/upload.ts)
```
1. Źródło: localPath (guard → realpath w DRIME_LOCAL_ROOTS, plik, rozmiar) | text | base64 (≤ 4 MB po dekodowaniu)
2. Cel: rozwiązanie destination → folder (parentId; root = brak parentId); name = name ?? basename
3. Walidacja nazwy: ≤ 255 bajtów UTF-8, bez '/' i '\', bez znaków sterujących, bez spacji na końcach
4. Kolizja: wyszukaj name w folderze (listing z cache) →
     fail    → błąd CONFLICT z id istniejącego wpisu
     skip    → zwróć istniejący wpis, status 'skipped'
     rename  → POST /entry/getAvailableName → nowa nazwa
     replace → wyślij nowy, potem usuń stary (kosz); 422 „entry ids is invalid” = OK (historia plików)
5. size ≤ 5 MiB (5 242 880 B):
     POST /uploads, multipart/form-data: file (filename = name, Content-Type = mime), parentId, relativePath = name,
     workspaceId (zawsze, także 0)   — bez automatycznego ponawiania (nieidempotentne)
   size > 5 MiB:
     a) POST /s3/multipart/create {filename: name, mime, size, extension (bez kropki), parentId, relativePath: name, workspaceId}
     b) partSize = max(5 MiB, ceil(size / 10 000)); części numerowane od 1
     c) po 8 numerów: POST /s3/multipart/batch-sign-part-urls {key, uploadId, partNumbers}
     d) PUT na podpisany URL (bez Authorization, Content-Length), 4 części naraz, ponawianie części (idempotentne),
        ETag z nagłówka zapisany dosłownie
     e) POST /s3/multipart/complete {key, uploadId, parts: [{PartNumber, ETag}] posortowane}
     f) POST /s3/entries {filename: ostatni segment key, size, clientName: name, clientMime: mime,
        clientExtension: rozszerzenie || 'bin', parentId, relativePath: name, workspaceId}
     g) błąd w a–f → POST /s3/multipart/abort {key, uploadId}, zwróć błąd
6. SHA-256 liczony w trakcie czytania; verify=true → POST /file-entries/{id}/verify-integrity {sha256}
   (pola fileHash/lastModified przy uploadzie dopiero po potwierdzeniu w F4)
7. Postęp: powiadomienia MCP progress po każdej części (gdy klient podał progressToken); anulowanie → abort
8. Wynik: zwięzły wpis + path + sha256 (+ verified)
```
Poza zakresem v1: wznawianie przerwanego uploadu między sesjami (`get-uploaded-parts`) — dostępne ręcznie przez drime_run.

### 3.10 Download (recipes/download.ts)
- Plik: `GET /file-entries/{id}` (wzorzec rclone, pole `url` wpisu), strumień do pliku tymczasowego obok celu,
  potem zmiana nazwy (atomowo); `overwrite=false` i plik istnieje → błąd. Rozmiar sprawdzany z `file_size`.
- `to: {text}`: tylko gdy rozmiar ≤ `maxBytes` (domyślnie 100 KB, maks. 1 MB) i treść jest poprawnym UTF-8 bez bajtów 0;
  inaczej błąd z podpowiedzią „użyj localPath”.
- Folder: `GET /file-entries/download/{hash}` → plik ZIP w `localPath`.

---

## 4. Fazy

Kolumna „Wykonawca” zgodnie z ORCHESTRATOR.md (sesja Opus): Opus planuje, zleca i czyta każdy diff przed scaleniem.
Gdy działa Command Code (po `git init`), prace mechaniczne sprawdzalne testami najpierw do darmowych modeli
przez comm-delegate; w przeciwnym razie Haiku (maks. 4 naraz) i Sonnet. Każdy wykonawca pracuje w osobnym worktree.

### F0. Szkielet i decyzje (≈ 0,5 dnia)
- **Wejście:** odpowiedzi P1–P6, akceptacja ADR 0001–0006 (zmiana statusu na „przyjęta”).
- **Kroki:** `git init`; `package.json` (type: module, engines node ≥ 20, skrypty build/test/check), `tsconfig.json`
  (strict, NodeNext, outDir dist), `.gitignore`, `.env.example` (bez wartości); `src/index.ts` z jednym narzędziem
  `drime_account` w wersji „ping” (bez API); sprawdzenie dokładnych importów SDK v2 w zainstalowanym pakiecie.
- **Akceptacja:**
  - `npm ci; npm run build` bez błędów
  - `npm test` (test e2e: klient MCP łączy się przez stdio, `listTools` zwraca `drime_account`)
  - uruchomienie w Claude Code (`claude mcp add` w zakresie projektu) i OpenCode (format płaski, `timeout: 600000`): narzędzie widoczne
- **Wykonawca:** Opus (mało kodu, decyzje SDK).
- **Ryzyko:** SDK v2 niezgodny z klientem → plan B z ADR-0001 (v1.32.x).

### F1. Rdzeń HTTP (≈ 1 dzień)
- **Pliki:** `src/config.ts`, `src/http/{client,errors,paginate}.ts`, `src/format/shape.ts`, `test/unit/http.*.test.ts`,
  `test/helpers/mock-drime.ts` (serwer `node:http` udający API i podpisane URL-e S3).
- **Zakres:** wszystko z ADR-0003 (override, macierz ponawiania, limiter, paginacja z wykrywaniem limitu 20 000,
  mapowanie błędów §3.7), usuwanie sekretów (`access_token`, `password`, nagłówki) i limit 20 000 znaków.
- **Akceptacja:** `npm test` — przypadki: 429 z `Retry-After`; 520 dla GET (ponowione) i dla POST create (nie ponowione,
  `UNCERTAIN`); PUT wysłany jako POST + nagłówek; strona powtórzona → wynik częściowy + ostrzeżenie; `per_page` i `pagination: {}`;
  odpowiedź z `access_token` nie zawiera go po kształtowaniu; `Authorization` nie pojawia się w logach (przechwycony stderr).
- **Wykonawca:** Sonnet (logika przez kilka plików), testy: Haiku albo darmowy model.

### F2. Rejestr + narzędzia katalogu (≈ 1,5 dnia)
- **Pliki:** `scripts/gen-registry.mjs`, `src/registry/**`, `src/tools/catalog.ts`, `scripts/check-contract.mjs`,
  `test/unit/registry.test.ts`, `test/e2e/catalog.test.ts`.
- **Kroki:** 1) generator tworzy szkielet 66 operacji ze snapshotu; 2) ręczna kuracja: id, opisy dla agenta, słowa kluczowe PL/EN,
  ryzyko, idempotencja, `override`, poprawki z [research/07](../research/07-docs-vs-openapi.md) (tabela rozstrzygnięć),
  [06](../research/06-rclone-backend.md) i [11](../research/11-recenzja-researchu.md) (np. `PUT /file-entries/{id}` → override;
  `folderId` przyjmuje id; osobne schematy linku dla POST snake_case i PUT camelCase; wymagalność pól wg stron dokumentacji),
  wykluczenia z powodem (przestarzałe `DELETE /file-entries`, `GET /vault/entries`, `POST /vault/{entryId}`, `GET /track/infos/{id}`); 3) `traps.ts` (z research/06 §8, 02 §4);
  4) `drime_find` (wyszukiwanie po id, tytule, słowach kluczowych, bez zależności), `drime_describe` (zod → JSON Schema),
  `drime_run` (przepływ §3.2 z podglądem dla destructive).
- **Akceptacja:** `npm run check:contract` (66/66: zgodne metoda, ścieżka, nazwy parametrów albo wykluczenie z powodem);
  `npm test` — dla każdej operacji zapytanie zbudowane z `example` trafia do mocka z właściwą metodą, ścieżką, query i body;
  `drime_find "udostępnij link"` i `"share link"` zwracają `links.create`; `drime_run` operacji destructive bez `confirm`
  nie wysyła żadnego zapytania zapisu (asercja na mocku).
- **Wykonawca:** generator i testy: Haiku; kuracja opisów i ryzyka: Opus (decyzje), mechaniczne uzupełnienie pól: Haiku.

### F3. Przepisy + narzędzia główne (≈ 2 dni)
- **Pliki:** `src/recipes/*.ts`, `src/local/guard.ts`, `src/tools/core.ts`, testy jednostkowe dla każdego przepisu.
- **Zakres:** §3.4–§3.10. Kolejność: path → list/search/info → mkdir → download → upload (prosty, potem multipart) →
  move/copy → delete/trash → link → account.
- **Akceptacja (`npm test`):** ścieżka niejednoznaczna → `Ambiguous` z kandydatami; `..` i dowiązanie poza root → `LOCAL_PATH_DENIED`;
  upload 1 KB → `/uploads` z `parentId`, `relativePath` = sama nazwa, `workspaceId`; upload 12 MB → create, 3 części,
  posortowany complete, `/s3/entries` z `filename` = UUID; błąd części 2 → abort; plik bez rozszerzenia → `clientExtension: bin`;
  `onConflict` 4 warianty; move+rename w 3 krokach; delete permanent bez confirm → podgląd, z confirm → kosz, potem `deleteForever`;
  download text > maxBytes → błąd z podpowiedzią.
- **Wykonawca:** upload/download/move: Sonnet; path, guard, link, trash, account: Haiku (osobne worktree); scalanie i diff: Opus.

### F4. Weryfikacja na żywo (≈ 0,5–1 dnia, wymaga P2, P3 i zgody na każde uruchomienie)
- **Kroki:** 1) `probe-live.mjs --read-only`: dla każdej operacji `read` z rejestru i każdej trasy kandydackiej z
  [research/08](../research/08-istniejace-klienty.md)/[09](../research/09-frontend-endpointy.md) zapisuje status HTTP i kształt
  odpowiedzi (same klucze i typy, bez wartości) do `docs/research/12-weryfikacja-na-zywo.md`;
  2) za zgodą: `npm run test:live` w `/_drime-mcp-test` (mkdir, upload 1 KB i 12 MB, list, info, rename, move, copy, link
  create/get/delete, delete → trash → restore → delete permanent, cleanup);
  3) potwierdzić/odrzucić (każdy punkt = wiersz w dokumencie 12):
     - transport: override PUT i DELETE per trasa vs dosłowne PUT/DELETE; `DELETE /workspace` jako POST `?_method=DELETE` (07 US-2);
       potrzeba `x-xsrf-token` (oczekiwane: niepotrzebny, 07 X-1);
     - listowanie: format tablic w query (`parentIds` z przecinkami vs powtórzenia, 07 FF-2), `query` + `folderId`,
       `folderId` jako id vs hash (06 §2, 07 VA-3), domyślne i maksymalne `perPage`;
     - upload: `fileHash`, `lastModified`, `exifData` w `/uploads` i `/s3/entries` (07 UP-1, UP-2), pominięty `parentId` = root
       (07 UP-5), pusty plik, duplikat nazwy pliku i folderu;
     - pobieranie: `GET /file-entries/{id}` (treść) i `/file-entries/download/{hash}` (ZIP folderu), `Range`;
     - udostępnianie: POST link snake_case vs PUT camelCase (07 SL-1), `password: null` (SL-3), unshare z `userId: "me"` (SH-4);
     - śledzenie: `/track/infos/{entryId}` (07 TR-1); vault download dla pliku vs folderu (VA-5), tylko jeśli P4 = tak;
     - limity: nagłówki `X-Ratelimit-*`, `Retry-After` przy 429 (bez celowego przekraczania limitu);
     - `/users/me`: czy zwraca `access_token` (07 US-1; i tak usuwany).
- **Akceptacja:** dokument 12 kompletny; test live zielony; folder testowy po teście pusty i usunięty;
  poprawki rejestru po weryfikacji z testami regresji.
- **Wykonawca:** Opus uruchamia (konto użytkownika, decyzje), Haiku pisze skrypt próbny według specyfikacji.

### F5. Trasy spoza OpenAPI (≈ 1 dzień, zależnie od wyników F4)
- Krok 0: dokończyć zbieranie tras z publicznego JS aplikacji (research/09 przeszukał 318 z 1 230 chunków): skrypt czyta tylko tekst,
  wynik do `snapshots/frontend-routes-<data>.txt`, porównanie z poprzednią listą.
- Każda trasa z `observed` → próba odczytu (F4) → jeśli działa: definicja w `registry/ops/extra.ts` z `confidence: verified-live`,
  zapisy testowane w folderze testowym za zgodą. Kolejność wg użyteczności: `GET /file-entries/{id}` (treść), shareable-links
  (lista/import), notatki (update), tagi, file requests, wersje plików, komentarze, reszta.
- **Akceptacja:** `npm run check:contract` (z rozszerzeniem: każda operacja `verified-live` ma wpis w dokumencie 12);
  `npm test` z mockami nowych tras.
- **Wykonawca:** Haiku (definicje + testy według wyników F4), recenzja Opus.

### F6. Klienci i dokumentacja (≈ 0,5 dnia)
- **README:** instalacja (`npm ci; npm run build`), utworzenie tokenu (minimalne uprawnienia), zmienna użytkownika Windows,
  konfiguracje:
  - Claude Code: `claude mcp add drime --scope user -- node "C:\path\to\drime-mcp\dist\index.js"`
    (token dziedziczony ze zmiennej użytkownika, bez `-e`);
  - Claude Desktop: `%APPDATA%\Claude\claude_desktop_config.json`, wpis `mcpServers.drime` {command: "node", args: [ścieżka]};
  - OpenCode 1.18 (sprawdzony format płaski): `"mcp": {"drime": {"type": "local", "command": ["node", "<ścieżka>"], "enabled": true, "timeout": 600000}}`
    oraz wariant `mcp.servers` dla nowszych wersji (`timeout.execution`).
- Pułapka Windows: katalog domowy może zawierać spacje i apostrofy (np. `C:\Users\Jan O'Brien`), więc w przykładach PowerShell ścieżki w podwójnych cudzysłowach.
- Sprawdzenie w każdym kliencie: lista narzędzi, `drime_account`, `drime_list /`, czy obsługuje `structuredContent`
  (wynik zapisany w research/05 i decyzja w ADR-0005 pkt 4).
- **Akceptacja:** lista kontrolna 3 × 4 punkty odhaczona w DZIENNIK.md.
- **Wykonawca:** Haiku (README), Opus (sprawdzenie w klientach).

### F7. Ewaluacja agentów i utwardzenie (≈ 1 dzień)
- 10 zadań (np. „wyślij raport.pdf do /Projekty/2026 i daj link ważny 7 dni”, „znajdź wszystkie PDF z 2025 i przenieś do archiwum”,
  „przywróć z kosza umowa.docx”, „ile miejsca zostało”, „pobierz folder X jako ZIP”, „udostępnij folder Y osobie Z do odczytu”).
  Uruchamiane na Haiku (Claude Code) i na modelu OpenCode użytkownika, w folderze testowym.
  Miara: poprawny wynik, liczba wywołań, błędne parametry. Poprawki opisów narzędzi, aż ≥ 9/10.
- Testy obciążeniowe: plik ≥ 100 MB (multipart, postęp, anulowanie w połowie → abort), folder > 200 wpisów (paginacja).
- **Akceptacja:** raport ewaluacji w `docs/research/13-ewaluacja.md`; `npm test` i `npm run test:live` zielone;
  `git grep -n "DRIME_API_TOKEN="` nie znajduje wartości tokenu.
- **Wykonawca:** Opus (ocena), Haiku (uruchamianie zadań).

---

## 5. Strategia testów (podsumowanie)
| Poziom | Narzędzie | Kiedy | Co chroni |
|---|---|---|---|
| Jednostkowe | `node:test` + mock HTTP (`DRIME_BASE_URL`) | każda zmiana | mapowanie parametrów, polityki HTTP, przepisy |
| Kontraktowe | `check-contract.mjs` vs snapshot OpenAPI | każda zmiana; po pobraniu nowego snapshotu `--diff` | zgodność z dokumentacją, pokrycie 66/66 |
| E2E MCP | klient MCP przez stdio | każda zmiana | rejestracja narzędzi, schematy, format odpowiedzi |
| Na żywo | `test:live` (opt-in, folder testowy) | F4, przed wydaniem, po zmianach API | prawdziwe zachowanie Drime |
| Agenci | 10 zadań (F7) | po F6 i po zmianach opisów | czy agenci rzeczywiście używają narzędzi poprawnie |
Aktualizacja API: co jakiś czas pobrać nowy `openapi.yaml` i `llms-full.txt` do `snapshots/`, uruchomić `gen-registry --diff`.

## 6. Ryzyka i odpowiedzi
| Ryzyko | Prawdopodobieństwo | Odpowiedź |
|---|---|---|
| Drime zmienia API bez zapowiedzi (rclone: 13 obejść w 10 miesięcy) | wysokie | snapshoty + `--diff`, test live, defensywne parsowanie (tylko pola z ADR-0005 pkt 3) |
| `duplicate` lub inna trasa chwilowo 500 | średnie | `UNCERTAIN` + podpowiedź; kopia przez pobranie i wysłanie jako fallback w `drime_copy` (tylko pliki ≤ 100 MB) |
| Agent kasuje dane | średnie | podgląd + `confirm`, kosz domyślnie, token z węższymi uprawnieniami |
| Prompt injection z treści plików | średnie | ADR-0004 pkt 5, potwierdzenia, ograniczone katalogi lokalne |
| Klient nie obsługuje funkcji MCP (structuredContent, progress) | średnie | tekst JSON jako format bazowy; funkcje opcjonalne |
| OpenCode: limit 5 s w formacie płaskim | pewne, jeśli nie ustawione | `timeout: 600000` w instrukcji i przykładzie |
| SDK v2 zmienia API w wersjach 2.x | niskie | przypięta wersja minor, test e2e w CI lokalnym |

## 7. Poza zakresem v1 (świadomie pominięte)
Odszyfrowywanie vault; synchronizacja folderów (to robi rclone); wznawianie uploadu między sesjami (ręcznie przez `drime_run`);
OAuth i webhooki (dotyczą aplikacji dla innych użytkowników); transport HTTP (tylko stdio); trasy zarządzania kontem
(tokeny, hasło, billing — token i tak nie ma do nich dostępu).

## 8. Kolejność i zależności
```
F0 → F1 → F2 → F3 ─┬→ F4 → F5 ─┐
                   └→ F6 ───────┴→ F7
```
F1 można zacząć równolegle z kuracją opisów w F2 (inne pliki). F4 wymaga tokenu i zgody użytkownika.

## 9. Stan prac
| Faza | Stan | Data |
|---|---|---|
| Research i dokumentacja | zakończone, wszystkie pliki zrecenzowane (research/11) | 2026-12-07 |
| Plan 1.0 | gotowy, czeka na odpowiedzi P1–P6 i akceptację ADR | 2026-12-07 |
| F0–F7 | nie rozpoczęte | — |
