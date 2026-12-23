# Weryfikacja na żywym API

## Workspace'y i odczyty (F3, 2026-12-22, tylko odczyt)
Token użytkownika widzi przestrzeń osobistą (0) i dwa workspace'y.

| Ustalenie | Skutek w kodzie |
|---|---|
| `/me/workspaces` nie zawiera przestrzeni osobistej (0) | `listWorkspaces` dodaje ją na początku |
| lista z nieistniejącym `workspaceId` = 200 i pusto, bez błędu | pusta lista → sprawdzenie, czy workspace istnieje (`requireWorkspace`); przed zapisem zawsze |
| folder z innego workspace'u z `workspaceId=0` albo bez niego = **pusto, bez błędu** (`folderId` id i hash, `parentIds`) | workspace brany z samego wpisu (`chooseWorkspace`) |
| `GET /file-entries/{id}/model` działa dla wpisu z każdego workspace'u, niezależnie od `workspaceId` | tak ustalamy workspace wpisu |
| szukanie zmyślonej nazwy zwraca wynik | „nie ma pliku” = żadna nazwa nie zawiera wszystkich szukanych słów (`hasNameMatch`) |
| bardzo ogólne szukanie (`a`) przekroczyło 30 s | — |
| `/workspace_roles` wymaga `workspaceId` (400), OpenAPI o tym nie mówi | parametr wymagany |
| `/file-backup` bez `userId` = 500, z nim działa (FF-13) | parametr wymagany |
| brak linku: `GET …/shareable-link` = 404; odpowiedź z linkiem ma `viewToken` | `links.get`; redakcja każdego pola kończącego się na `token(s)` |
| `/file-entry-tags` zwraca `results`, nie `tags` | — |
| notatki i powiadomienia działają z tokenem użytkownika | operacje zostają |

Przez serwer MCP sprawdzono na żywo 19 odczytów, wszystkie działają; `files.backups` z `userId` sprawdzono tylko klientem HTTP. Operacje zapisu z rejestru sprawdzono tylko
na atrapie (poza trasami z sekcji „Transport”); na żywo: F5.

## Transport (2026-12-22)
`node scripts/probe-live.mjs --transport`, dwa przebiegi na koncie użytkownika za jego zgodą, przestrzeń 0, w folderze
`_drime-mcp-test`, usuniętym na końcu. Po pierwszym przebiegu kosz i folder główny sprawdzone osobno, po drugim także: czysto.

| Sprawdzenie | Wynik | Wniosek |
|---|---|---|
| zmiana nazwy: nagłówek `X-HTTP-Method-Override`, `?_method=PUT`, dosłowny PUT | wszystkie trzy działają (nazwa odczytana ponownie) | `override: header` zostaje; 520 z rclone nie wystąpił, ale to 2 próby |
| upload 1 KB przez `/uploads` | działa; `file_hash` puste zaraz po wysłaniu | sumy nie ma od razu: `verify: full` musi wołać `verify-integrity` |
| `verify-integrity` | działa; przyjmuje SHA-256 małymi i wielkimi literami; zapisuje `file_hash` | zgodne z OpenAPI |
| **upload na zajętą nazwę** | **zastępuje plik**: nowe id, stare id → 404, na liście jeden plik z nową treścią, starego nie ma w koszu | kolizję trzeba sprawdzić przed wysłaniem |
| kosz | `deleted_at` ustawione w `/model`, wpis widoczny w `deletedOnly=1` | weryfikacja kosza możliwa |
| `deleteForever` po koszu | `/model` → 404 | weryfikacja usunięcia możliwa |
| `s3/multipart/create` → `abort` | działa | — |

Uwagi:
- Zastępowanie sprawdzono przy `file_versioning_enabled: true`. Czy stara treść trafia do historii wersji i co się dzieje
  przy wyłączonej historii: nie sprawdzono.
- Wpisy plików mają pola `editor_token` i `preview_link_token`; redakcja usuwa teraz każde pole `*_token`.
- `query` w `/drive/file-entries` szuka w przybliżeniu: zwraca wpisy, których nazwa nie zawiera szukanego tekstu, a liczba
  wyników zmienia się między wywołaniami. Istnienie nazwy sprawdzać tylko listingiem folderu; `drime_search` musi to mówić modelowi.
- Usuwanie przez `DELETE` (np. workspace) nie było sprawdzane, zostaje na F5.

## Narzędzia główne (F4, 2026-12-22, tylko odczyt)
Przez serwer MCP działają na żywo: `drime_status`, `drime_list`, `drime_info` (id, ścieżka, zagnieżdżenie), pytanie o inne workspace'y,
`drime_link get`, `drime_download` (plik 176 B i jako tekst), `drime_trash list`, `drime_history`.
- `GET /file-entries/{id}` zwraca treść bez przekierowania, z `Content-Length`.
- `GET /folders/{hash}/path` zwraca folder razem z nadrzędnymi, od góry.
- `path` wpisu to id od folderu głównego, rozdzielone `/`; `file_size` folderu to suma zawartości.
- Adres linku: `https://app.drime.cloud/drive/shares/{hash}` (z dokumentacji; nie otwierano go).
- Niesprawdzone: pobieranie folderu jako ZIP (dostępne foldery były za duże) i wszystkie zapisy.

## Zapisy narzędziami głównymi (F5, 2026-12-22)
`scripts/test-live.mjs --write`, trzy przebiegi za zgodą użytkownika, plus jednorazowa próba pól linku. Folder testowy usunięty, w koszu nic nie zostało.

| Ustalenie | Skutek w kodzie |
|---|---|
| **SL-1: POST linku ignoruje bez błędu `expires_at`, `allow_edit`, `allow_download`** (nazwy z dokumentacji); działają `expiresAt`, `allowEdit`, `allowDownload`; `password` działa | `links.create` w camelCase, wyjątek w teście kontraktowym |
| **data linku: Drime zapisuje same cyfry i pomija strefę** (`12:00+01:00` → 12:00 UTC) | wymagana strefa, przeliczenie na UTC przed wysłaniem |
| PUT zmienia tylko podane pola; `password: null` i `expiresAt: null` usuwają hasło i datę (SL-3) | `links.update` |
| `GET` linku zwraca `password`, gdy jest ustawione | redakcja zamienia je na `hasPassword`; odczyt kontrolny sprawdza hasło, datę i uprawnienia |
| upload: pusty plik, 12 MB w 3 częściach bez rozszerzenia, SHA-256 zgodne | bez zmian |
| ZIP folderu: kompletny, z podfolderami | bez zmian |
| kopia do innego folderu zachowuje nazwę, obok oryginału dostaje `(1)` przed rozszerzeniem | bez zmian |
| przywrócenie z kosza: wraca na poprzednie miejsce | bez zmian |
| gwiazdka: lista ulubionych raz spóźniła się o ok. 5 s | czekanie do 15 s |

## Foldery i workspace'y (F5a, 2026-12-22)
`scripts/test-live-folders.mjs`: 73 pliki, 2 podfoldery, 28 MB, przestrzeń osobista i drugi workspace; na końcu wszystko usunięte.

| Ustalenie | Skutek w kodzie |
|---|---|
| **move z `workspaceId` źródła = 200, ale wpis zostaje ze starym `workspace_id` pod folderem z drugiego workspace'u i nie widać go na żadnej liście**; z `workspaceId` celu przechodzi razem z zawartością | `chooseWorkspace` zawsze bierze workspace folderu docelowego; kontrola sprawdza też `workspace_id` |
| copy między workspace'ami działa, źródło bez zmian | `toWorkspace` |
| **copy folderu działa w tle**: odpowiedź od razu, po ok. 1 s 6 z 73 plików, po ok. 6 s komplet | kontrola liczy pliki i bajty w całym drzewie (do 50 folderów), czeka do 60 s |
| `file_size` folderu jest opóźniony o wiele sekund i bywa za mały | nie służy do kontroli, pominięty w podglądach usuwania |
| przeniesienie do głównego folderu innego workspace'u (`destinationId: null`) i z powrotem działa | bez zmian |
| link zostaje po przeniesieniu: ten sam adres i ustawienia | bez zmian; dostęp osób po przeniesieniu niesprawdzony |
| ZIP folderu po rozpakowaniu: 73/73 zgodne SHA-256 | bez zmian |
| upload z `relativePath` „a/b/plik” tworzy foldery | nieużywane: foldery tworzymy jawnie |
| wysłanie 73 plików: ok. 17 s, z porównaniem SHA-256 ok. 25 s | 4 pliki naraz, postęp po każdym |

## Trasy spoza OpenAPI (F6, 2026-12-22)
Zebrane wszystkie chunki JS aplikacji: 1316 z 1316 (manifest z 2026-12-22), 2102 surowe wyniki (z szumem). Odczyty sprawdzone GET-em, zapisy
na własnym pliku, tagu, komentarzu i notatce, potem usuniętych. Operacje: `src/registry/extra.ts`, test: `scripts/test-live.mjs --write`.

| Ustalenie | Skutek w kodzie |
|---|---|
| **Udokumentowane `POST /notes/create`, `GET /notes`, `GET /getNote/{id}` to stary system: nowe `GET /v1/notes`, którego używa aplikacja, takiej notatki nie zwraca, a usunąć jej przez API się nie udało** (`DELETE /notes/{id}` → metoda nieobsługiwana) | `notes.*` używają `/v1/notes`; stare trasy wykluczone z powodem |
| Notatka = lista bloków (`content`), `plain_text` powstaje tylko z `content: [{type:'text', text, styles:{}}]` | `src/pages/markdown.ts` zamienia Markdown na bloki i z powrotem |
| Drime zapisuje wersję strony tylko co jakiś czas (3 szybkie zmiany = 1 wersja); przywrócenie wersji zapisuje najpierw stan obecny | `drime_page_write` trzyma poprzedni stan lokalnie (`undo`) |
| **Nowa wersja pliku powstała tylko przy tej samej nazwie i tym samym typie MIME**; bez typu są dwa pliki o jednej nazwie | serwer i tak odmawia przy zajętej nazwie |
| Po zastąpieniu plik ma nowe id, a link starego nie przechodzi na nowy | zastępowania nadal nie oferujemy |
| Cofnięcie wersji zachowuje obecną treść jako wersję; wersje bez nazwy Drime trzyma 90 dni | `versions.revert` to zwykły zapis |
| Tagi widać tylko na liście plików, nie w `/model`; próbowane filtry po tagu nie działały | kontrola przez listę folderu |
| `folder/color` przyjmuje dowolny tekst jako kolor | sprawdzamy format `#rrggbb` |
| `comments/archive` ukrywa komentarz na liście | nieoferowane |
| `drive/folders/{id}/storage-breakdown` podał właściwy rozmiar folderu od razu (jedna próba) | `folders.usage` |

**Odpowiada, ale nieoferowane** (na koncie nie było danych do sprawdzenia albo mało przydatne): `sign/envelopes`, `sign/templates`, `sign/usage`, `whiteboards`,
`designs/recent`, `playlists`, `contacts`, `cloud-imports/active`, `drive/media-buckets`, `quick-access`, `sync/changes`, `workspace/{id}/labels`,
`workspace/{id}/dashboard`, `workspace/{id}/member-usage`, `workspace/{id}/shared-summary`, `folder/{id}/naming-rules`.
**Pominięte celowo:** `user-sessions` i `devices` (adresy IP i urządzenia), ustawienia konta, rozliczenia, rodzina, vault.
**Nie działa z tokenem:** `file-requests`, `shareable-links` (lista), `calendar/calendars`, `mail/accounts` (404); `file-entries/{id}/restrictions` (403); `albums` (brak odpowiedzi w 15 s).
Pozostałe trasy z JS (w tym zapisy e-podpisu, tablic i projektów) nie były próbowane.
`user/space-usage` podaje bajty.

## Napisy i tabele (2026-12-22)
Próby zapisu na własnym filmie, stronie i bazie, potem usuniętych. Kod: `src/recipes/films.ts`, `subtitles.ts`, `tables.ts`; test: `scripts/test-live.mjs --write`.

| Ustalenie | Skutek w kodzie |
|---|---|
| `GET /file-entries/{id}/subtitles` zwraca ścieżki razem z treścią (VTT); plik SRT o nazwie filmu w tym samym folderze pojawia się sam jako `source: "sidecar"` | jako podłączone liczą się tylko pozostałe |
| `POST …/subtitles` `{language, label, is_default, entry_id}` albo `content` zamiast `entry_id`; zły plik daje 422 | `drime_subtitles` |
| **Drugie dodanie tego samego języka tworzy drugą ścieżkę** | sprawdzamy przed dodaniem, porównując czasy i słowa |
| `PATCH` i `DELETE …/subtitles/{track_id}` działają; usunięcia nie da się cofnąć | `subtitles.update`, `subtitles.delete` (za zgodą) |
| `…/subtitles/{język}/download` → 500 | treść bierzemy z listy |
| Długość filmu jest w `/model` (`video_metadata.duration`), data nagrania w `captured_at`; tuż po wysłaniu długości nie ma | pole pomijane, gdy brak |
| Bazy: `v1/note-databases` i `.../rows`, `.../fields`; `PUT` wiersza zmienia tylko podane komórki | `drime_table_write` |
| Szerokości kolumn: w bazie `PUT v1/note-databases/{id}/views/{widok}` z całym `config` i `column_widths` `{pole: px}` (domyślnie 280 i 200, najmniej 80, długi tekst jest ucinany); w zwykłej tabeli `content.columnWidths`. Strona ma domyślnie 860 px, na tabelę zostaje ok. 730 (sprawdzone 2026-12-23) | `src/pages/widths.ts` |
| **Baza przyjmuje wszystko bez błędu: nieistniejącą opcję, kolumnę i datę w złym formacie** | nazwy i wartości sprawdzamy przed pierwszą zmianą |
| Liczby wpisane w aplikacji wracają jako tekst (`"58"`) | porównanie jako tekst |
| Krótsze trasy `/databases/{id}` i `/databases/{id}/rows` też odpowiadają na odczyt | nieużywane |
| OpenAPI z 2026-12-22 nie ma już starych notatek (`/notes`, `/getNote/{id}`, `/notes/create`) | usunięte z listy wykluczeń |

Nie próbowane: napisy z AI (`…/subtitles/generate`), kosz i przywracanie baz, kolumny typu osoba, relacja, formuła i pliki (tylko odczyt).
