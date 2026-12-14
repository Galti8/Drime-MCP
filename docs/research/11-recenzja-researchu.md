# Recenzja researchu (Opus, 2026-12-07)

Każdy plik agenta sprawdzony wyrywkowo na źródłach pierwotnych. Tu: co potwierdzono, co poprawiono, co zostaje otwarte.
Ta recenzja ma pierwszeństwo przed treścią plików 04–09, jeśli się różnią.

## 04-mcp-sdk.md (Haiku)
| Twierdzenie | Weryfikacja | Wynik |
|---|---|---|
| SDK v2 `@modelcontextprotocol/server` 2.4.0, Node ≥ 20, `zod ^4.2.0`, zależy od `@modelcontextprotocol/core` 2.4.0 | `npm view` | **potwierdzone** (dist-tag latest, 2026-10-23) |
| SDK v1 `@modelcontextprotocol/sdk` 1.32.2, Node ≥ 18, `zod ^3.25 \|\| ^4.0` | `npm view` | **potwierdzone** |
| Najnowsza specyfikacja MCP: 2026-07-28 (bez handshake `initialize`) | modelcontextprotocol.io: `/specification/latest` → `2026-07-28` | **potwierdzone, że istnieje** |
| SDK obsługują 2026-07-28 | `LATEST_PROTOCOL_VERSION` w tarballach `core@2.4.0` i `sdk@1.32.2` = **`2025-11-25`** | **NIE**: oba SDK mówią protokołem ≤ 2025-11-25 |

Wniosek: serwer mówi tym, co implementuje SDK (2025-11-25 z handshake `initialize`). Klienci negocjują wersję:
OpenCode domyślnie (`protocol: "auto"`) próbuje 2026-07-28 i wraca do `legacy` (schemat OpenCode, niżej).
Nie implementujemy protokołu ręcznie. Sekcje 04 opisujące 2026-07-28 traktować jako tło, nie wymaganie.

## 05-klienci-mcp.md (Haiku)
| Twierdzenie | Weryfikacja | Wynik |
|---|---|---|
| OpenCode: nowy format `mcp.servers.<nazwa>` z `disabled`, `timeout: {startup, catalog, execution}`, `protocol`, `codemode`, `pool` | schemat https://opencode.ai/config.json (`Mcp.LocalConfigEncoded`) | **potwierdzone** |
| Stary format płaski `mcp.<nazwa>` z `enabled`, `timeout` (liczba) | ten sam schemat: `additionalProperties` z `"deprecated": true` | **nadal akceptowany, przestarzały** |
| — | lokalna konfiguracja OpenCode **1.18.31** na komputerze deweloperskim (npm latest 1.19.6) używa formatu płaskiego i działa | **format płaski działa na tym komputerze** |
| — | schemat, `McpLocalConfig.timeout`: „Defaults to 5000 (5 seconds) if not specified” | **PUŁAPKA: w formacie płaskim domyślny limit 5 s na wywołanie narzędzia; upload/download przerwie się. Ustawiać `timeout` jawnie (np. 600000).** |
| Wyłączanie narzędzi przez tablicę `permissions` | niezweryfikowane (schemat nieprzejrzany pod tym kątem) | [NIEPOTWIERDZONE], nie używać w planie |

Decyzja dla planu: przykład konfiguracji OpenCode w formacie płaskim (sprawdzony lokalnie) z `timeout: 600000`
oraz wariant `mcp.servers` dla nowszych wersji, oba w README projektu.

## 06-rclone-backend.md (Sonnet)
Sprawdzone w pobranym `drime.go` (v1.76.0): komentarz o `X-Ratelimit-Limit: 2000` / min (linie 5–14), lista
ponawianych kodów 429/500/502/503/504/509/520–524 (266–278), `POST` + `X-HTTP-Method-Override: PUT` przy zmianie
nazwy z komentarzem o Cloudflare 520 (809–817), wykrywanie powtórzonej strony przy limicie 20 000 wpisów (552–556),
warunek końca `current_page == last_page` (573). **Wszystko potwierdzone.** Plik oceniony jako wiarygodny.

Uwaga: rclone pisze, że Drime nie obsługuje mtime i hashy. Oficjalna dokumentacja (stan 2026-12-07) ma już
`POST /file-entries/{id}/metadata` (`lastModified`), `fileHash`/`file_hash`, `hash/check`, `verify-integrity`:
to nowsze funkcje, których rclone nie używa. Do sprawdzenia na żywym API (faza weryfikacji w planie).

## 08-istniejace-klienty.md (Haiku)
Przejrzane: tabela źródeł i sekcja o istniejącym MCP. Kluczowe fakty (istnienie repozytoriów pydrime, qrypt,
shivamsnaik/drime-mcp-server, 12 narzędzi) spójne z raportem; szczegóły tras traktować jako „średnia pewność”
do czasu weryfikacji na żywym API. Ważne: istniejący MCP (shivamsnaik) używa tras `/drive/file-entries/...`
innych niż spec. Nie kopiujemy ich bez testu.

Drobne błędy w 08: `deleteForever` **jest** w specyfikacji (`POST /file-entries/delete`), a `GET /folders/{folderHash}/path`
**jest** wśród 66 operacji (`getFolderPath`). Poprawione tutaj, plik 08 bez zmian.

## 07-docs-vs-openapi.md (Haiku)
Sprawdzone wyrywkowo w snapshotach: `lastModified`/`fileHash` są na stronie Upload File (llms-full, sekcja od linii 4688),
a nie w schemacie `/uploads` w OpenAPI (UP-1); POST shareable-link ma `expires_at`/`allow_edit`, PUT `expiresAt`/`allowEdit`
(SL-1, widoczne w dumpie operacji); opis `deleteWorkspace` każe wysyłać POST z `_method=DELETE` (US-2); dwie ścieżki
`/track/infos/{id}` i `/track/infos/{entryId}` (YAML L3776, L3933; TR-1). **Potwierdzone.** Plik wiarygodny i bardzo szczegółowy.

Rozstrzygnięcia Opus tam, gdzie 07 kłóci się z dowodem z działającego klienta (06, rclone v1.76.0):
| ID w 07 | Zalecenie 07 | Dowód przeciw | Decyzja |
|---|---|---|---|
| FF-3 | nie używać `GET /file-entries/{id}` (treść), pobierać przez `/download/{hash}` | rclone pobiera pliki właśnie przez `url` wpisu = `api/v1/file-entries/{id}` (06 §6); 4 klienty w 08 też | pliki: `GET /file-entries/{id}`; foldery (ZIP): `/download/{hash}`; oba w teście F4 |
| VA-7 (i ogólnie PUT) | używać dosłownego PUT, bez override | rclone: dosłowny `PUT /file-entries/{id}` → Cloudflare 520; POST + `X-HTTP-Method-Override: PUT` działa (06 §7) | domyślnie override dla PUT/DELETE (ADR-0003 pkt 2); F4 sprawdza obie formy per trasa |
| US-1 | nie zakładać `access_token` w `/users/me` | schemat `User` go zawiera (SP-13) | i tak usuwamy pole przy kształtowaniu (ADR-0004 pkt 2); F4 tylko notuje, czy jest |

Pozostałe rozstrzygnięcia z tabeli „Rozstrzygnięcia dla każdej rozbieżności” w 07 przyjęte bez zmian; pozycje do testu
weszły do listy F4 w planie.

## 09-frontend-endpointy.md (Haiku)
Sprawdzone: znormalizowana lista tras (kopia: `snapshots/frontend-routes-2026-12-07.txt`, 781 wierszy) zawiera realne literały
tras, m.in. `sign/envelopes/{id}`, `file-versions/{id}`, `file-requests/{id}`, `file-entries/{id}/restrictions`,
`drive/file-entries/{id}/email-recipients`, `comments/getAll/{id}`, `v1/notes/{id}/comments/{id}`. **Potwierdzone jako źródło kandydatów.**
Ograniczenia: przeszukano 318 z 1 230 chunków JS (crawl przerwany), lista zawiera szum (np. `Map.get`), metody i pola body
często wywnioskowane. Wniosek: lista kandydatów do F5, nie specyfikacja. Dokończenie crawla = krok 0 fazy F5
(skrypt wyciągający literały ze wszystkich chunków, tylko odczyt tekstu).
