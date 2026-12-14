# 08. Istniejące klienty i integracje Drime: endpointy spoza specyfikacji

Data researchu: 2026-12-07. Źródła pobrane (shallow clone, tylko do odczytu) do `<scratchpad>\clients-src`. Nic nie zostało uruchomione ani zainstalowane. Nie wysłano żadnego zapytania do `app.drime.cloud/api`.

Oznaczenia pewności: **wysoka** = ten sam endpoint, ta sama metoda i kształt użycia w co najmniej dwóch niezależnych źródłach; **średnia** = jedno źródło z kodem; **niska** = wzmianka w dokumentacji bez kodu. Wnioski nie potwierdzone wprost oznaczone [NIEPOTWIERDZONE].

Referencja do specyfikacji: `docs/research/snapshots/openapi-ops-dump-2026-12-07.txt` (66 operacji).

---

## (1) Tabela źródeł

| # | Nazwa | URL | Typ | Ostatnia zmiana (pushed_at / commit) | Licencja | Wiarygodność |
|---|---|---|---|---|---|---|
| 1 | rclone Drime backend | https://github.com/rclone/rclone/tree/master/backend/drime (plik `drime.go`, 1709 linii) | Backend w oficjalnym rclone | commity do `backend/drime`: 2026-10-14, 2026-09-23 (`https://api.github.com/repos/rclone/rclone/commits?path=backend/drime`) | MIT (rclone) [NIEPOTWIERDZONE: nie sprawdzono pliku LICENSE rclone] | Wysoka (upstream, zmiany w kodzie) |
| 2 | pydrime (ledgerwerk) | https://github.com/ledgerwerk/pydrime | Python CLI + klient API | 2026-12-06 (`pushed_at`); PyPI `pydrime` 0.8.2 (2025-12-21 wg PyPI) | MIT | Wysoka dla endpointów (największy klient, 58 wywołań `_request`); 13 gwiazdek |
| 3 | drime-mcp-server (shivamsnaik) | https://github.com/shivamsnaik/drime-mcp-server | Serwer MCP (TypeScript) | 2026-11-16 (commit "Add M8ven Score badge") | MIT (`package.json`) | Wysoka dla tras, którymi się posługuje; 12 narzędzi |
| 4 | drime-s3 (essare) | https://github.com/essare/drime-s3 | Brama S3 → Drime (TS), zawiera `drime-swagger.yaml` | 2026-09-18 (`pushed_at`) | MIT | Średnia/wysoka; swagger ma tylko 22 ścieżki i szablon "SITE_NAME API" |
| 5 | drime-s3 (diegojuan) | https://github.com/diegojuan/drime-s3 | Brama S3 → Drime (Python) | 2026-01-24 | brak pliku licencji w API (`license: null`) | Średnia; 4 trasy |
| 6 | drime-notion (vaddisrinivas) | https://github.com/vaddisrinivas/drime-notion | CLI, rozszerzenie Chrome, adapter Notion↔Drime | 2026-12-07 | MIT | Wysoka dla tras `/v1/notes`, `/v1/note-databases` (kod adaptera) |
| 7 | qrypt (yinzhenyu-su) | https://github.com/yinzhenyu-su/qrypt (`pkg/drivers/drime/`) | Mount/driver w Go, 193 gwiazdki | 2026-12-07 | MIT | Wysoka; najbogatszy kod share/shareable-links |
| 8 | drime-desktop-linux (DaveTheGameDev) | https://github.com/DaveTheGameDev/drime-desktop-linux | Desktop Linux (rclone + bisync + WebKit) | 2026-09-13 | "Other"/NOASSERTION | Średnia; jedna nieudokumentowana trasa |
| 9 | Drime-Docs (org `cloud-drime`, autor nieustalony) | https://github.com/cloud-drime/Drime-Docs | Edytor dokumentów oparty na ONLYOFFICE Docs CE (demo, harness) | 2026-12-03 | AGPL-3.0 | Oficjalna organizacja, ale to NIE jest klient API: brak tras `getEditor`/`createDoc` w kodzie [NIEPOTWIERDZONE co do związku z API Drime] |
| 10 | pydrime na PyPI | https://pypi.org/pypi/pydrime/json | Dystrybucja pakietu | wersja 0.8.2 | MIT | Wysoka (metadane) |
| 11 | essare drime-swagger.yaml | https://github.com/essare/drime-s3/blob/main/drime-swagger.yaml | Fragment OpenAPI | j.w. | MIT | Średnia; nagłówek `title: SITE_NAME API`, `SITE_URL/account/settings` (szablon, zgodny z hipotezą Vebto/BeDrive) |
| 12 | drime-desktop-linux (web.py) | j.w. | Kod | j.w. | j.w. | Średnia |
| 13 | Drime Cloud Docs - zakresy tokenów | https://docs.drime.cloud/oauth/scopes | Oficjalna dokumentacja (WebFetch, 2026-12-07) | brak daty | - | Wysoka dla listy tras i scope'ów (lista zaczerpnięta z zadania, zgodna z pobraną stroną) |
| 14 | Blog Drime | https://drime.cloud/blog-posts | Oficjalna strona | - | - | Nie udało się pobrać listy (strona zwróciła błąd treści; brak wpisów o API potwierdzonych) |

Nie znaleziono w GitHub search (`q=drime`, 98 wyników, z czego większość to niezwiązane słowa "drime/drimer" i fałszywe trafienia) żadnego innego klienta API Drime o znaczeniu. Repozytorium `drimecloud/Drimeclientpublic` (2024-06-19, tylko README, zob. sekcja 4). Repozytoria `bguilbeau/plugin-drime` (2025-11-21, wtyczka JS, brak modułu API w tej formie) i `NeonVR-CTRL/Drime-SQL` (pusty katalog) nie zawierają tras.

**Źródła wtórne (BeDrive/Vebto):** wyszukiwanie `q=bedrive` zwróciło 44 repozytoria, wszystkie to projekty niezwiązane z Vebto/BeDrive API lub duplikaty. Nie znaleziono publicznego `routes/api.php` BeDrive/Vebto. Hipoteza o BeDrive pozostaje [NIEPOTWIERDZONE], wspiera ją jedynie szablon w `drime-swagger.yaml` (źródło 11).

---

## (2) Istniejące serwery MCP dla Drime

Znaleziono jeden publiczny serwer MCP dedykowany Drime (poza `inyofaycez/Drimey-organizer-mcp`, który nie dotyczy Drime Cloud).

**shivamsnaik/drime-mcp-server** (źródło 3), opis: "An unofficial MCP Server for Drime Cloud users". Źródło: https://github.com/shivamsnaik/drime-mcp-server, README: https://github.com/shivamsnaik/drime-mcp-server/blob/main/README.md

- Stack: TypeScript, `package.json` wersja 0.1.0, MIT. npm: brak paczki pod tą nazwą (registry zwróciło pusty wynik) [NIEPOTWIERDZONE czy opublikowano].
- Liczba narzędzi: **12**. Read: `drime_get_user`, `drime_list_workspaces`, `drime_get_space_usage`, `drime_list_files`, `drime_search_files`, `drime_get_file_info`, `drime_get_folders`, `drime_read_file`. Write: `drime_upload_file` (base64, do 5 MB), `drime_create_folder`, `drime_delete_files` (do kosza), `drime_move_files`.
- Używane trasy (`src/drime-client.ts`): `GET /users/me`, `GET /me/workspaces`, `GET /user/space-usage`, `GET /drive/file-entries`, `GET /file-entries/{id}`, `POST /drive/file-entries/folders`, `DELETE /drive/file-entries`, `POST /drive/file-entries/move`, `GET /users/{id}/folders`, `GET /file-entries/download/{hash}`, `POST /uploads`.
- Braki względem tokenu: brak udostępniania (share/shareable-link), brak tagów, wersji, wideo, komentarzy, koszu (restore), workspace write, notatek, vault. Brak testów na prawdziwym API (testy z mockami).
- Uwaga: część tras pisanych przez MCP (`/drive/file-entries/folders`, `/drive/file-entries/move`, `DELETE /drive/file-entries`) różni się od spec (`POST /folders`, `POST /file-entries/move`, `POST /file-entries/delete`). Trasy `/drive/...` mogą być aliasami [NIEPOTWIERDZONE].

Inne pokrewne narzędzia (nie MCP): qrypt (mount FUSE, źródło 7), rclone drime (źródło 1), drime-desktop-linux (źródło 8), drime-notion (źródło 6), pydrime CLI (źródło 2). Żaden z nich nie jest serwerem MCP.

---

## (3) Katalog endpointów spoza specyfikacji

Legenda kolumny "Źródło": PY = pydrime `pydrime/api.py` (linia), MCP = shivamsnaik `src/drime-client.ts`, QR = qrypt `pkg/drivers/drime/*.go`, RC = rclone `backend/drime/drime.go`, NT = drime-notion `packages/core/src/adapters/drime.ts`, S3 = essare `src/drime/client.ts`, SW = essare `drime-swagger.yaml`, DL = drime-desktop-linux `src/drime_desktop/web.py`.

Wszystkie ścieżki poniżej są względem `https://app.drime.cloud/api/v1` (chyba że napisano inaczej). Parametry `workspaceId` (query) są powszechne w QR i PY. Kształt odpowiedzi: `{ fileEntry: {...} }` (MCP `drime-client.ts:175`); reszta nieopisana w źródłach, więc nie podaję.

### files

| Metoda | Ścieżka | Parametry | Źródło | Pewność |
|---|---|---|---|---|
| GET | `/file-entries/{entryId}` | path `entryId`; query `workspaceId` (PY: `?workspaceId=`) | PY 1633 (`_request GET /file-entries/{id}`), MCP `drime-client.ts:175`, QR `read.go:122` (używana jako URL wpisu), NT `drime.ts:274` (URL udostępnienia `/api/v1/file-entries/{id}`) | **wysoka** (4 źródła). Brak w 66 operacjach spec: spec ma tylko `PUT /file-entries/{entryId}` |
| PUT (lub POST + `X-HTTP-Method-Override: PUT`) | `/file-entries/{entryId}` | body: zmiana nazwy/metadanych | QR `write.go:40`, RC `drime.go:813-817` (POST z nagłówkiem override), PY `1658` (`?_method=PUT`) | wysoka (spec ma PUT; rclone i PY używają obejścia POST) |
| GET | `/file-entries/{entryId}/model` | query `workspaceId` | QR `write.go:210`, `read.go:130` | wysoka, ale w spec (GET `/file-entries/{entryId}/model`) |
| POST | `/drive/file-entries/folders` | body: name, parentId | MCP `drime-client.ts:182` | średnia; spec ma `POST /folders` [NIEPOTWIERDZONE czy alias] |
| DELETE | `/drive/file-entries` | body: ids | MCP `drime-client.ts:190` | średnia; spec ma `DELETE /file-entries` |
| POST | `/drive/file-entries/move` | body: ids, destinationId | MCP `drime-client.ts:197` | średnia; spec ma `POST /file-entries/move` |
| POST | `/file-entries/delete` z `entryIds` i `deleteForever` | body: `{entryIds:[...], deleteForever:bool}` | NT `drime.ts:237`; RC `drime.go:719` (`deleteForever`/`hard_delete`) | wysoka; spec ma `POST /file-entries/delete`, ale parametr `deleteForever` nie jest w dumpie [NIEPOTWIERDZONE, spec może go mieć] |
| GET | `/drive/file-entries` (lista z `workspaceId`, `page`, `perPage`, `query`, `sort`, `type`) | query | PY 1591, MCP `:155`, QR `list.go:41`, S3 `client.ts:160` | wysoka; w spec jest `GET /drive/file-entries` |
| GET | `/file-entries/download/{hash}?workspaceId=null&encrypted=true` | query `encrypted` | PY 2368 (pliki z vault) | średnia; wariant `encrypted` nie w spec |
| GET | `/api/v1/file-entries/download/{hash}` (pełny URL z `downloadBase`) | - | QR `read.go:125`, `share.go:375` | wysoka; w spec jako `/file-entries/download/{hash}` |
| POST | `/file-entries/hash/check` | body: sha256 | QR `upload.go:87` | wysoka; w spec |
| POST | `/file-entries/{entryId}/verify-integrity` | body `{sha256}` | QR `upload.go:98,589` | wysoka [tylko QR] |
| POST | `/file-entries/duplicate?workspaceId=` | body z `entryIds`, `destinationId` | QR `write.go:165`, `upload.go:109`, PY 1796, RC `drime.go:1047` | wysoka; w spec |
| POST | `/entry/getAvailableName` | body | PY 874 | wysoka; w spec |
| GET | `/folders/{folderId}/count` | - | PY 1863 | wysoka; w spec |
| GET | `/folders/{folderHash}/path` | - | PY 1911 | średnia; **nie** w 66 operacjach |

### folders

| Metoda | Ścieżka | Parametry | Źródło | Pewność |
|---|---|---|---|---|
| POST | `/folders?workspaceId=` | body: name, parentId | QR `list.go:116`, RC `drime.go:480`, S3 `client.ts:196` | wysoka; w spec `POST /folders` |
| GET | `/users/{userId}/folders` | - | MCP `:205`, PY 1838 | wysoka; w spec |

### sharing

| Metoda | Ścieżka | Parametry | Źródło | Pewność |
|---|---|---|---|---|
| POST | `/file-entries/{entryId}/shareable-link` | body (payload: expiresAt, password, allowEdit, ...) | QR `share.go:69`, PY `sharing.py:82` | wysoka; w spec (`POST .../shareable-link`) |
| GET | `/file-entries/{entryId}/shareable-link?workspaceId=` | query | QR `share.go:95`, PY `sharing.py:105` | wysoka; w spec |
| PUT | `/file-entries/{entryId}/shareable-link?workspaceId=` | body | QR `share.go:148`, PY `sharing.py:138` | wysoka; w spec |
| DELETE | `/file-entries/{entryId}/shareable-link` | - | QR `share.go:173`, PY `sharing.py:161` | wysoka; w spec |
| GET | `/shareable-links/{linkId}` | - | QR `share.go:100,237` | średnia; **NIE** w spec (spec ma tylko `/file-entries/{id}/shareable-link*`) |
| GET | `/shareable-links/{linkId}?{query}` (lista wpisów w linku, z kursorem) | query: cursor, path | QR `share.go:314`, `ListShareEntries` | średnia; **NIE** w spec |
| POST | `/shareable-links/{hash}/import` | body z `workspaceId`, nazwą/celem | QR `share.go:413` | średnia; **NIE** w spec |
| POST | `/file-entries/{entryId}/share`, `.../unshare`, `PUT .../change-permissions` | body | PY `sharing.py:29,52,69` | wysoka; w spec |
| GET | `/file-entries/download/{hash}` (link publiczny, `?` z parametrami) | query | QR `share.go:375` | wysoka; w spec |
| Konwencja nazwy `/file_entries/{id}/shareable-link` (underscore) | - | - | SW `drime-swagger.yaml:751` | niska; wariant z podkreślnikiem tylko w szablonie (SW) [NIEPOTWIERDZONE] |

### file_requests

Brak trasy w kodzie. Nie znaleziono w żadnym z 13 źródeł.

### tags

Brak trasy w kodzie. (Spec: `GET /file-entry-tags`.)

### workspaces

| Metoda | Ścieżka | Parametry | Źródło | Pewność |
|---|---|---|---|---|
| GET | `/me/workspaces` | - | MCP `:141`, PY `:2172`, S3 `:363` | wysoka; w spec |
| POST | `/workspace` | body `{name}` | S3 `client.ts:370`, SW(docs essare `design.md:107`) | wysoka; w spec `POST /workspace` |
| GET | `/workspace/join/...` | - | tylko zadanie (lista tras Drime) | [NIEPOTWIERDZONE] nie znaleziono w kodzie |
| GET | `/cli/loggedUser` | - | PY `api.py:2181` | średnia; **NIE** w spec |

### sign, whiteboards, track, contacts

- `track/*`: w spec jest `GET /track/infos/{id}`, `POST /track/setTracked`, `GET /track/all`, `GET /track/infos/{entryId}`. Brak użycia w kodzie klientów.
- `sign/*`, `whiteboards*`, `contacts*`: brak jakichkolwiek trafień w 13 źródłach. [NIEPOTWIERDZONE, tylko lista z zadania].

### analytics

Brak trasy. Scope `analytics.read` występuje na stronie zakresów (źródło 13), bez trasy w kodzie.

### notifications

| Metoda | Ścieżka | Źródło | Pewność |
|---|---|---|---|
| GET | `/notifications` | PY `api.py:2244` | wysoka; w spec |

### notes (nie w zadaniu, ale wykryte; poza listą zakresów)

Drime Notes są w spec częściowo (`GET /notes`, `GET /getNote/{id}`, `POST /notes/create`). Dodatkowe, nie w spec:

| Metoda | Ścieżka | Źródło | Pewność |
|---|---|---|---|
| POST | `/notes/update` | PY `api.py:3124` | średnia |
| POST | `/notes/updateTitle` | PY `api.py:3162` | średnia |
| GET | `/notes/{id}/task-members` | NT `drime.ts:229` | średnia (ścieżka względem `base`, czyli `/api/v1/v1/notes/...`, [NIEPOTWIERDZONE: wygląda na podwójne `v1`]) |
| POST | `/v1/notes/{id}?_method=PUT` i `?_method=DELETE` | NT `drime.ts:174,183` | średnia; wzorzec `?_method=` (Laravel method spoofing) |
| GET/POST | `/v1/note-databases`, `/v1/note-databases/{id}`, `.../fields`, `.../fields/{fid}?_method=PUT`, `.../views`, `.../views/{vid}?_method=PUT`, `.../rows`, `.../rows/{rid}` (POST, `?view_id=` w GET) | NT `drime.ts:201-358` | średnia, jedno źródło; pełny prefiks `https://app.drime.cloud/api/v1/v1/note-databases` (jak w kodzie) [NIEPOTWIERDZONE co do prefiksu] |

### vault (nie w zadaniu jako osobna grupa, ale wykryte)

| Metoda | Ścieżka | Źródło | Pewność |
|---|---|---|---|
| GET | `/vault` | PY 2280 | wysoka; w spec |
| GET | `/vault/file-entries` | PY 2322 | wysoka; w spec |
| POST | `/vault/delete-entries` | PY 2580 | wysoka; w spec |
| GET | `/vault/entries/download/{id}` | PY 2334/2368 | wysoka; w spec |

### uploads i S3 (w spec, potwierdzone wieloma źródłami)

`POST /uploads` (MCP, PY, QR, S3), `POST /uploads/validate` (PY 837), `POST /s3/multipart/create|batch-sign-part-urls|complete|abort|get-uploaded-parts`, `POST /s3/simple/presign` (PY 1290, QR 155), `POST /s3/entries` (PY 1229, 1345; QR 529). Wszystkie w spec.

### sync

- `POST /sync/batch`, `POST /file-entries/download-urls`, `POST /file-entries/sync-info`, `/file-entries/{id}/sync-tags`, `/sync/...`: **brak trafień w 13 źródłach**. [NIEPOTWIERDZONE, tylko lista z zadania].

### inne trasy znalezione w kodzie klientów, nieobjęte zakresami

| Metoda | Ścieżka | Źródło | Uwaga |
|---|---|---|---|
| GET | `/api/v1/bootstrap-data` | DL `web.py:14,186` (`fetch("/api/v1/bootstrap-data", {credentials:"include"})`) | Sesyjna trasa WWW, pobiera token/sesję. Nie zalecana dla tokenu API [NIEPOTWIERDZONE co do zakresu] |
| POST | `/file-entries/{id}/metadata` | w spec | (brak użycia w klientach) |
| POST | `/user/sign_in` | QR (`user/sign_in` w `drive` tests, 6 trafień) | prawdopodobnie test/inna usługa, nie Drime [NIEPOTWIERDZONE] |

---

## Podsumowanie liczbowe

- Trasy użyte w kodzie klientów spoza 66 operacji spec (po deduplikacji, bez alias `/drive/...` i bez notatek): około **10** unikalnych par metoda+ścieżka, najmocniej potwierdzone: `GET /file-entries/{entryId}` (4 źródła), `GET /shareable-links/{id}` oraz `POST /shareable-links/{hash}/import` (qrypt), `GET /cli/loggedUser` (pydrime), `GET /folders/{hash}/path` (pydrime), `POST /notes/update|updateTitle` (pydrime).
- Dodatkowo aliasy `/drive/file-entries/{folders|move}`, `DELETE /drive/file-entries` (MCP) i zestaw `/v1/notes*`, `/v1/note-databases*` (drime-notion, ok. 20 ścieżek/metod).
- Trasy z listy zadania, których NIE znaleziono w żadnym kodzie: patrz sekcja 4.

---

## (4) Czego nie znaleziono

1. **Trasy z listy zadania bez żadnego trafienia w kodzie** (13 źródeł): `tus/…`, `file-versions…`, `file-versioning…`, `file-backup` (jest w spec, ale bez użycia), `backups/…`, `videos/…`, `stream/…`, `albums…`, `playlists…`, `comments/…`, `file-activities…`, `devices…`, `device-backups…`, `getEditor/…`, `createDoc`, `createSheet`, `createSlide`, `createWebShortcut`, `folder/…` (liczba pojedyncza), `drive/folders/…`, `file-entries/{id}/restrictions…`, `drive/file-entries/{id}/email-recipients…`, `file-requests…`, `tags…`, `file-entries/{id}/sync-tags`, `me/workspace-permissions`, `me/workspace/personal…`, `workspace/join/…`, `sign/…`, `whiteboards…`, `whiteboard/…`, `contacts…`, `user/storage-breakdown`, `sync/…`, `POST /sync/batch`, `POST /file-entries/download-urls`, `POST /file-entries/sync-info`, `analytics`.
   - Uwaga: `rclone` i `pydrime` używają spec-owych tras; `createDoc/createSheet/...` mogą istnieć w edytorze webowym, ale żaden kod tego nie wywołuje.
2. **Drime Docs (`cloud-drime/Drime-Docs`)** to edytor oparty na ONLYOFFICE Docs CE (AGPL-3.0), NIE klient API. Nie zawiera tras `getEditor`/`createDoc`. Jego związek z trasami `getEditor`/`createDoc` z listy zadania nie jest potwierdzony [NIEPOTWIERDZONE].
3. **Potwierdzenie BeDrive/Vebto**: nie znaleziono publicznego `routes/api.php` BeDrive/Vebto ani repozytorium Vebto Common. Szablon w `drime-swagger.yaml` ("SITE_NAME API", "SITE_URL/account/settings") sugeruje wspólne pochodzenie kodu, ale to tylko poszlaka. [NIEPOTWIERDZONE].
4. **Oficjalny blog i changelog Drime**: `drime.cloud/blog-posts` nie zwrócił listy wpisów (błąd treści). Brak potwierdzonej informacji o sync API, rclone API, WebDAV czy S3 z oficjalnej strony poza tym, co jest w specyfikacji i w rclone.
5. **Oficjalny pakiet/klient Drime** (`drimecloud/Drimeclientpublic`, `drime/drime`): repo `drimecloud/Drimeclientpublic` ma tylko README (2024-06-19), bez kodu.
6. **npm**: brak paczki dla MCP Drime (wyszukiwanie `drime` zwróciło 0 wyników; `drime-mcp-server` w registry nie istnieje).
7. **PyPI**: `pydrime` istnieje (0.8.2, MIT, https://pypi.org/pypi/pydrime/json); pakietów `drime` i `drime-s3` na PyPI nie sprawdzono pod kątem wersji (metadane `drime-s3` zwrócono, ale nie zweryfikowano ich pod kątem tras).
8. **Tokeny i wersjonowanie**: strona zakresów mówi, że tokeny mają stałe scope'y ustalone przy wydaniu i że `GET /users/me` działa z każdym tokenem. Nie podaje czasu życia tokenu ani polityki wersji API (źródło 13).
9. **Rzeczywista odpowiedź serwera** dla tras spoza spec: nie weryfikowano (zgodnie z zasadami nie wysyłano zapytań do API). Wszystkie kształty odpowiedzi pochodzą wyłącznie z typów w kodzie klientów.

---

## Wnioski dla projektu MCP

1. Gotowy MCP dla Drime istnieje (shivamsnaik, 12 narzędzi, bez share/tags/versions/notes/vault), ale nie pokrywa całego tokenu.
2. Najpewniejsze rozszerzenie względem spec: `GET /file-entries/{entryId}` (cztery niezależne źródła) i grupa `shareable-links` z qrypt.
3. Notatki (`/v1/notes*`, `/v1/note-databases*`) to dodatkowa, nieopisana w zakresach powierzchnia; warto sprawdzić, czy token API je obejmuje, zanim je dodamy.
4. Trasy z zadania (`tus`, `file-versions`, `videos`, `stream`, `sync/*`, `createDoc`, itd.) wymagają weryfikacji na żywym API przez właściciela konta, nie z kodu publicznego.
