# 09. Trasy API wywoływane przez frontend Drime (app.drime.cloud)

Źródło: publiczny JavaScript aplikacji webowej, pobrany bez logowania. Dane z 2026-12-07.
Porównanie z oficjalną specyfikacją: `snapshots/openapi-ops-dump-2026-12-07.txt`.

Legenda pewności:
- **W**: wysoka. Metoda i ścieżka z jednego wywołania klienta HTTP (`apiClient`, `axios`, `ne`, `R`, `U` itd.) albo z literału.
- **S**: średnia. Ścieżka pewna, ale metoda lub parametry wynikają z wrappera albo z konwencji biblioteki (np. Uppy).
- **N**: niska, oznaczone jako [NIEPOTWIERDZONE].

Ścieżki są podane względem bazy `/api/v1` (`${origin}/api/v1`), tak jak w specyfikacji. Zmienne w szablonach zapisano jako `{id}`.

## (1) Metoda

- Pobrano: `https://app.drime.cloud/` (1 971 735 B) i `/drive` (1 970 853 B) bez logowania, przeglądarkowy User-Agent. Oba zwróciły HTTP 200 i ten sam shell SPA.
- Entry point: `main-BlQpQQrH.js` (modulepreload, `type=module`), CSS `main-Tj9gQ_GX.css`. Hash builda: `BlQpQQrH` (main), 2026-12-07.
- `https://app.drime.cloud/build/manifest.json` zwrócił HTTP 200 (manifest Vite, 1 230 chunków JS). `/build/.vite/manifest.json` zwrócił HTTP 401 i nie został użyty.
- Pobrano **318 plików JS** (około 21 MB) w katalogu `<scratchpad>\frontend-js\js`. Crawl zatrzymano po przekroczeniu limitu ok. 300 plików, więc około 900 chunków z manifestu nie zostało pobranych. Mogą one zawierać dodatkowe trasy (zwłaszcza strony rzadziej używane, np. billing, family, admin, mail/calendar).
- Pliki nie były uruchamiane. Analiza to grep po tekście. Wyciągnięte literały: `...\scratchpad\work\calls.txt` (953 wiersze, surowe wywołania get/post/put/patch/delete). Po normalizacji `...\scratchpad\work\routes-norm.txt` (781 wpisów, zawiera szum, np. `Map.get` i nazwy parametrów, nie tylko trasy).
- Nie wysłano żadnego zapytania do `/api/`, nie logowano się.
- Zastrzeżenie: pliki są zminifikowane. Pola body wyciągnięto z literałów obiektów w kodzie, a wyniki dotyczą wyłącznie zebranych chunków.

## (2) Tabela tras spoza OpenAPI

### files (pliki, podgląd, konwersja, archiwa)

| Metoda | Ścieżka | Parametry | Cel | Źródło | Pewność |
|---|---|---|---|---|---|
| GET | `file-entries/{id}/subtitles` | query (np. język) | lista napisów wideo | `DrimeCaptions-v8d4jBls.js`: `.get(\`file-entries/${t}/subtitles${a}\`)` | W |
| POST | `file-entries/{id}/subtitles` | body [NIEPOTWIERDZONE] | dodanie napisów | `DrimeCaptions-v8d4jBls.js` | W (ścieżka) / N (body) |
| POST | `file-entries/{id}/subtitles/generate` | body [NIEPOTWIERDZONE] | generowanie napisów (AI) | `DrimeCaptions-v8d4jBls.js`; mapa uprawnień `main-BlQpQQrH.js`: name "Generate subtitles" | W / S |
| PATCH, DELETE | `file-entries/{id}/subtitles/{subId}` | body [NIEPOTWIERDZONE] | edycja/usunięcie napisów | `DrimeCaptions-v8d4jBls.js` | W (ścieżka) |
| GET | `file-entries/{id}/subtitles/{lang}/download?format={fmt}` | query `format` | pobranie napisów | `t.id}/subtitles/${Q}/download?format=${Y}` (literał w chunku) | W |
| POST | `file-entries/{id}/replace-content` | body treści pliku (format zależny od edytora) | zapis treści z edytora (markdown, rtf, arkusz, obraz, kod) | `markdown-file-preview-D--MMxfJ.js`, `rtf-file-preview-DzAh5fPP.js`, `sheet-editor-preview-SCYPyC_e.js`, `code-editor-preview-D3567CiF.js` | W (ścieżka) |
| POST | `file-entries` | body [NIEPOTWIERDZONE] | utworzenie pliku z edytora (nowy plik tekstowy/arkusz/obraz) | `image-file-preview-Devpa9OU.js`, `rtf-file-preview-DzAh5fPP.js` | W (ścieżka) |
| POST | `file-entries/{id}/thumbnail` | multipart z miniaturą | ustawienie miniatury | `designs-api-Gbcftqoy.js`, `main-BlQpQQrH.js` | W |
| POST | `file-entries/{id}/web-version` | body [NIEPOTWIERDZONE] | wersja webowa pliku (podgląd) | `main-BlQpQQrH.js` | W (ścieżka) |
| POST | `file-entries/{id}/web-version/presign` | body [NIEPOTWIERDZONE] | presigned URL do wersji webowej | `main-BlQpQQrH.js` | W (ścieżka) |
| POST | `file-entries/{id}/web-version/complete` | body [NIEPOTWIERDZONE] | zakończenie uploadu wersji webowej | `main-BlQpQQrH.js` | W (ścieżka) |
| GET | `file-entries/{id}/preview-url` | brak / query [NIEPOTWIERDZONE] | URL podglądu | `main-BlQpQQrH.js`: `get file-entries/${xt}/preview-url` | W |
| GET | `file-entries/{hash}/signed-url` | brak | podpisany URL pliku | `drive-dialogs-container-Bk9euL8g.js`, `drive-routes-Dp0b_gF9.js` | W |
| GET | `file-entries/{id}/raw` | query [NIEPOTWIERDZONE] | surowa zawartość pliku | literał `/api/v1/file-entries/${e.id}/raw${s?` w chunku | W (ścieżka) |
| GET | `file-entries/{id}/transcode-status` | brak | status transkodowania wideo | `drive-routes-Dp0b_gF9.js`, `file-preview-container-Bst8d84d.js` | W |
| GET | `file-entries/{id}/transcript` | brak | transkrypcja pliku audio/wideo | `file-preview-container-Bst8d84d.js` | W |
| POST | `file-entries/{id}/transcript` | body [NIEPOTWIERDZONE] | utworzenie transkrypcji | `file-preview-container-Bst8d84d.js` | W (ścieżka) |
| PATCH | `file-entries/{id}/transcript` | body [NIEPOTWIERDZONE] | edycja transkrypcji | `file-preview-container-Bst8d84d.js` | W (ścieżka) |
| POST | `ai/scout/transcribe` | body [NIEPOTWIERDZONE] | transkrypcja (asystent AI "Scout") | `drive-routes-Dp0b_gF9.js` | W (ścieżka) |
| GET, DELETE | `ai/scout/conversations/{id}` | brak | historia / usunięcie rozmowy AI | `drive-routes-Dp0b_gF9.js` | W |
| POST | `ai/scout/conversations/{id}/reset` | brak | reset rozmowy AI | `drive-routes-Dp0b_gF9.js` | W |
| GET | `file-entries/{id}/archive/file` | query [NIEPOTWIERDZONE] | podgląd pliku z archiwum | `archive-file-preview-BpljSBWb.js`, `archive-sources-MArWI9A-.js` | W |
| GET | `file-entries/{id}/archive-contents` | brak | lista zawartości archiwum | `archive-sources-MArWI9A-.js` | W |
| POST | `file-entries/{id}/archive/save` | body [NIEPOTWIERDZONE] | zapis pliku z archiwum do Drive | `archive-file-preview-BpljSBWb.js` | W (ścieżka) |
| POST | `file-entries/{id}/archive/save-nested` | body [NIEPOTWIERDZONE] | zapis zagnieżdżonego pliku z archiwum | `archive-file-preview-BpljSBWb.js` | W (ścieżka) |
| POST | `file-entries/{id}/extract` | brak / body [NIEPOTWIERDZONE] | rozpakowanie archiwum | `main-BlQpQQrH.js`, mapa "Extract archive" | W (w OpenAPI, patrz (3)) |
| GET | `file-entries/{id}/extraction-status` | brak | status rozpakowania | `extraction-store-ChviLGa0.js` | W |
| POST | `file-entries/reorder` | body: kolejność pozycji [NIEPOTWIERDZONE] | zmiana kolejności w folderze | `folder-tree-BW98StmN.js` | W (ścieżka) |
| POST | `file-entries/reorder/append` | body [NIEPOTWIERDZONE] | dodanie na koniec kolejności | `folder-tree-BW98StmN.js` | W (ścieżka) |
| POST | `file-entries/tags/add` | body [NIEPOTWIERDZONE] (lista tagów, ids) | dodanie tagu do plików | `main-BlQpQQrH.js`, mapa "Add tag" | S |
| POST | `file-entries/download-urls` | body: ids [NIEPOTWIERDZONE] | zbiorcze URL-e do pobrania | `main-BlQpQQrH.js`, mapa "Download" (wzorzec regex `download-urls\|download-manifest`) | S |
| POST | `file-entries/download-manifest` | body: ids [NIEPOTWIERDZONE] | manifest pobierania (wiele plików) | `main-BlQpQQrH.js`, mapa "Download" | S |
| DELETE | `file-entries/{ids...}` | ids w ścieżce, połączone przecinkami | usunięcie zaznaczonych | `delete-selected-items-action-BJCN87M1.js`: `delete ${t}/${s.join(...)}`; wzorzec `file-entries/[^/]+` w `main` | N (baza `${t}` nieustalona) |
| GET | `file-entries/{id}/shortcut-target` | brak | cel skrótu | `main-BlQpQQrH.js` | W |
| POST | `createWebShortcut` | body: URL, nazwa, folder [NIEPOTWIERDZONE] | utworzenie skrótu do strony www | `drive-dialogs-container-Bk9euL8g.js` | W (ścieżka) |
| GET | `drive/file-entries/{id}/model` | brak | model pliku (zamiast `file-entries/{id}/model`, patrz (3)) | `drive-routes-Dp0b_gF9.js`, `main-BlQpQQrH.js` | W |
| GET | `drive/file-entries` | query: filtry, folder, sort | listowanie/wyszukiwanie plików | `main-BlQpQQrH.js`, `navbar-search-BQY9egwL.js`, `move-entries-dialog-C1tBQVTB.js` | W |
| GET | `drive/folder-previews` | brak / query [NIEPOTWIERDZONE] | podglądy folderów | `drive-routes-Dp0b_gF9.js` | W |
| GET | `drive/recents` | brak | ostatnio używane | `drive-routes-Dp0b_gF9.js` | W |
| GET | `drive/folders/{id}/storage-breakdown` | brak | rozbicie miejsca w folderze | `drive-routes-Dp0b_gF9.js` | W |
| GET | `drive/folders/{id}/storage-items` | brak | pozycje zajmujące miejsce | `drive-routes-Dp0b_gF9.js` | W |
| GET | `drive/preview-links/{id}` | brak | podgląd linku | `main-BlQpQQrH.js`, `drime-host-Chqr8GlT.js` | S |
| GET | `drive/media-entries`, `drive/media-bucket`, `drive/media-buckets`, `drive/media-select-all` | query: bucket, zakres [NIEPOTWIERDZONE] | widok galerii zdjęć/mediów | `main-BlQpQQrH.js` | W (ścieżki) |
| GET, PUT | `drive/media/excluded-folders` | body: lista folderów [NIEPOTWIERDZONE] | foldery wykluczone z galerii mediów | `announcements-host-DHYPKsEy.js` | W (ścieżka) |
| POST | `entry/convert` | body: id pliku, format docelowy [NIEPOTWIERDZONE] | konwersja pliku | `drive-dialogs-container-Bk9euL8g.js` | W (ścieżka) |
| GET | `entry/convert/{id}/status` | brak | status konwersji | `drive-dialogs-container-Bk9euL8g.js` | W |
| GET | `entry/convert/{id}/download` | brak | pobranie wyniku konwersji | `drive-dialogs-container-Bk9euL8g.js` | W |
| GET | `entry/convert/{id}/deposit` | brak | "deposit" wyniku konwersji do Drive [NIEPOTWIERDZONE znaczenie] | `drive-dialogs-container-Bk9euL8g.js` | N |
| POST | `link-reports` | body: link, powód [NIEPOTWIERDZONE] | zgłoszenie linku | `file-preview-container-Bst8d84d.js` | W (ścieżka) |
| POST | `check-email` | body: email | sprawdzenie adresu e-mail | `file-preview-container-Bst8d84d.js`, `main-BlQpQQrH.js` | W |
| POST | `users/verify-emails` | body: lista e-maili | weryfikacja adresów przy udostępnianiu | `share-dialog-DbEd5DmF.js` | W |

### folders

| Metoda | Ścieżka | Parametry | Cel | Źródło | Pewność |
|---|---|---|---|---|---|
| GET | `folder/{id}/naming-rules` | brak | reguły nazewnictwa plików w folderze | `drive-dialogs-container-Bk9euL8g.js`: `P.get(\`folder/${n}/naming-rules\`)` | W |
| PUT | `folder/{id}/naming-rules` | body: `{rules, options, auto_apply}` | zapis reguł nazewnictwa | `drive-dialogs-container-Bk9euL8g.js`: `P.put(...,{rules:r,options:d,auto_apply:p})` | W |
| POST | `folder/{id}/naming-rules/preview` | body: JSON reguł | podgląd nazw po zastosowaniu reguł | `drive-dialogs-container-Bk9euL8g.js` | W |
| POST | `folder/{id}/apply-naming-rules` | brak / body [NIEPOTWIERDZONE] | zastosowanie reguł do istniejących plików | `drive-dialogs-container-Bk9euL8g.js` | W |
| GET, PUT | `folder/{id}/notification-prefs` | body: preferencje powiadomień [NIEPOTWIERDZONE] | powiadomienia o zmianach w folderze | `drive-dialogs-container-Bk9euL8g.js` | W |
| POST | `folder/color` | body: `{folder id, color}` [NIEPOTWIERDZONE] | kolor folderu (optymistyczna aktualizacja) | `apply-color-optimistic-DQsj0T4F.js` | W (ścieżka) |
| GET | `folders/{id}/count` | brak | liczba elementów (w OpenAPI) | `file-preview-container-Bst8d84d.js` | W |

Uwaga: w kodzie są dwie formy: `folder/` (naming rules, notification prefs, color) i `folders/` (POST `folders`, GET `folders/{id}/path`, `folders/{id}/count`, `folders/{id}/storage-*`). Obie pojawiają się w zebranym kodzie.

### sharing (udostępnianie, linki, ograniczenia dostępu)

| Metoda | Ścieżka | Parametry | Cel | Źródło | Pewność |
|---|---|---|---|---|---|
| GET | `file-entries/{id}/restrictions` | brak | lista osób z dostępem | `share-dialog-DbEd5DmF.js` | W |
| POST | `file-entries/{id}/restrictions` | body: `{user_ids: [...]}` | ograniczenie dostępu do wybranych użytkowników | `share-dialog-DbEd5DmF.js`: `R.post(...restrictions,{user_ids:n})` | W |
| DELETE | `file-entries/{id}/restrictions/{userId}` | ścieżka | przywrócenie dostępu | `share-dialog-DbEd5DmF.js`: `R.delete(...)` | W |
| GET | `drive/file-entries/{id}/email-recipients` | brak | lista odbiorców wiadomości z linku | `share-dialog-DbEd5DmF.js` | W |
| PATCH | `drive/file-entries/{id}/email-recipients/{recipientId}` | body [NIEPOTWIERDZONE] | zmiana odbiorcy | `share-dialog-DbEd5DmF.js` | W (ścieżka) |
| DELETE | `drive/file-entries/{id}/email-recipients/{recipientId}` | ścieżka | usunięcie odbiorcy | `share-dialog-DbEd5DmF.js` | W |
| GET | `file-entries/{id}/shareable-link` | brak | pobranie linku | `build-shareable-public-url-CGm2oADi.js` | W (w OpenAPI) |
| POST | `file-entries/{id}/shareable-link` | body: `{audience?}` albo `{}` | utworzenie linku (audience: `workspace` lub `anyone`) | `share-dialog-DbEd5DmF.js` | W (w OpenAPI, body widoczne tylko tu) |
| PUT | `file-entries/{id}/shareable-link` | body: `{allowEdit, allowComment, allowDownload, expiresAt, audience}` | zmiana uprawnień linku | `share-dialog-DbEd5DmF.js` | W |
| DELETE | `file-entries/{id}/shareable-link` | brak | wyłączenie linku ("restricted") | `share-dialog-DbEd5DmF.js` | W (w OpenAPI) |
| GET | `shareable-links/{id}` | brak | szczegóły publicznego linku | `file-preview-container-Bst8d84d.js` | W |
| POST | `shareable-links/{id}/check-password` | body: `{password}` [NIEPOTWIERDZONE] | sprawdzenie hasła linku | `drive-routes-Dp0b_gF9.js` | W (ścieżka) |
| POST | `shareable-links/{id}/import` | body [NIEPOTWIERDZONE] | import pliku z publicznego linku do konta | `drive-routes-Dp0b_gF9.js`, `shareable-links/${t.linkId}/import` | W (ścieżka) |
| GET | `share-invite?...` | query | strona zaproszenia (to route frontendu, nie API) | `share-invite-page-CLRZKha4.js` | N (nie API) |

### file_requests (prośby o pliki)

Tworzenie prośby o pliki idzie przez endpoint linków, a edycja przez osobny endpoint `file-requests`:

| Metoda | Ścieżka | Parametry | Cel | Źródło | Pewność |
|---|---|---|---|---|---|
| POST | `file-entries/{folderId}/shareable-link` | body: `{request: {title, description, deadlineAt, deadlineTimezone, lateUploadPolicy ("deny" lub inne), password, maxUploadSize, renameFiles, senderFolders}}` | utworzenie prośby o pliki (file request) | `request-routes-BkHJwi-s.js`: `U.post(\`file-entries/${t.id}/shareable-link\`, {request:{...}})` | W |
| POST | `file-requests/{id}` | body: `{title, description, deadlineAt, deadlineTimezone, lateUploadPolicy, status, password, maxUploadSize, renameFiles, senderFolders}` | edycja prośby | `request-routes-BkHJwi-s.js` | W |
| DELETE | `file-requests/{id}` | brak | usunięcie prośby | `request-routes-BkHJwi-s.js` | W |
| POST | `file-requests/{id}/invite` | body: `{emails: [...]}` [NIEPOTWIERDZONE] | zaproszenie osób do prośby | `request-routes-BkHJwi-s.js` | W (ścieżka) |

### tags

| Metoda | Ścieżka | Parametry | Cel | Źródło | Pewność |
|---|---|---|---|---|---|
| POST | `file-entries/tags/add` | body: ids + tag [NIEPOTWIERDZONE] | przypisanie tagu do plików | `main-BlQpQQrH.js` (mapa uprawnień) | S |
| POST, PUT | `tags`, `tags/{id}` | body: nazwa, kolor [NIEPOTWIERDZONE] | tagi (tylko w panelu admina) | `admin-routes-BbLCWZYr.js` | W (panel admina, patrz (4)) |

Nie znaleziono w zebranym kodzie `file-entry-tags` (OpenAPI: GET). Trasy użytkownika do tagów wyglądają inaczej niż w specyfikacji.

### workspaces

| Metoda | Ścieżka | Parametry | Cel | Źródło | Pewność |
|---|---|---|---|---|---|
| POST | `workspace/{id}/settings` | body: ustawienia workspace [NIEPOTWIERDZONE] | zapis ustawień | `main-BlQpQQrH.js`: `workspace/${Wt}/settings` | W (ścieżka) |
| POST | `workspace/{id}/updateName` | body: `{name}` | zmiana nazwy | `main-BlQpQQrH.js` | W |
| POST | `workspace/{id}/invite` | body: `{email, role?}` [NIEPOTWIERDZONE] | zaproszenie członka | `main-BlQpQQrH.js`, `onboarding-page-CNy66LNt.js` | W (ścieżka) |
| POST | `workspace/{id}/{userOrEmail}/resend` | brak | ponowne wysłanie zaproszenia | `main-BlQpQQrH.js` | W (ścieżka) |
| POST | `workspace/{id}/{userId}/{roleId}/change-role` | body [NIEPOTWIERDZONE] | zmiana roli członka | `main-BlQpQQrH.js` | W (ścieżka) |
| DELETE | `workspace/invite/{inviteId}` | brak | cofnięcie zaproszenia | `main-BlQpQQrH.js` | W |
| GET | `workspace/join/{token}` | brak | dane zaproszenia do workspace | `main-BlQpQQrH.js` | W |
| GET | `workspace/{id}/my-feature-access` | brak | dostęp do funkcji dla bieżącego użytkownika | `main-BlQpQQrH.js` | W |
| GET | `workspace/{id}/my-2fa-exemption` | brak | wyjątek od 2FA w workspace | `drive-routes-Dp0b_gF9.js` | W |
| GET | `workspace/permissions/{roleId}` | brak | uprawnienia roli | `main-BlQpQQrH.js` | W |
| GET | `me/workspace-permissions` | brak | uprawnienia bieżącego użytkownika | `main-BlQpQQrH.js` | W |
| GET | `value-lists/workspaceRoles` | brak | lista ról (zamiast OpenAPI `/workspace_roles`) | `main-BlQpQQrH.js` | W |
| GET, POST | `workspace/{id}/alert-policies`, `.../alert-policies/{policyId}`, `.../exclusions`, `member-usage` | body: próg, zakres [NIEPOTWIERDZONE] | polityki alertów o zużyciu miejsca | `alert-policy-detail-page-ClKERdja.js`, `family-routes-Brj2GFeT.js` | W (ścieżki) |
| DELETE | `workspace` (bez id) | [NIEPOTWIERDZONE] | usunięcie workspace (kontekst niejasny) | `main-BlQpQQrH.js` | N |

### sign (e-podpis, nowy obszar bez OpenAPI)

Najliczniejszy obszar spoza specyfikacji (ok. 50 tras). Główny przepływ: dokument z Drive -> envelope -> wysłanie -> podpisujący.

| Metoda | Ścieżka | Parametry | Cel | Źródło | Pewność |
|---|---|---|---|---|---|
| POST | `sign/envelopes/from-drime` | body: `{entry_id, workspaceId}` | utworzenie envelope z pliku Drive; zwraca `envelope.slug` | `main-BlQpQQrH.js`, `native-pdf-preview-C14dS1Xz.js`, `drive-routes-Dp0b_gF9.js` | W |
| POST | `sign/envelopes/from-template` | body: template id, `workspaceId` [NIEPOTWIERDZONE] | envelope z szablonu | `main-BlQpQQrH.js` | W (ścieżka) |
| GET | `sign/envelopes/stats` | brak | statystyki | `main-BlQpQQrH.js`, `sidebar-Da1nRQ4_.js` | W |
| GET | `sign/envelopes/{slug}` | brak | szczegóły envelope | `main-BlQpQQrH.js` | W |
| PUT | `sign/envelopes/{slug}` | body: pola envelope [NIEPOTWIERDZONE] | edycja envelope | `main-BlQpQQrH.js` | W |
| DELETE | `sign/envelopes/{ids}` | ids połączone przecinkami | usunięcie envelope | `main-BlQpQQrH.js` | W |
| GET | `sign/envelopes/{slug}/email-events` | brak | zdarzenia e-mail | `main-BlQpQQrH.js` | W |
| POST | `sign/envelopes` | body: envelope [NIEPOTWIERDZONE] | utworzenie envelope | mapa "Create envelope" w `main` | S |
| POST | `sign/envelopes/{slug}/send` | brak / body [NIEPOTWIERDZONE] | wysłanie do podpisu | mapa "Send for signature" | S |
| POST | `sign/envelopes/{slug}/retry-seal` | brak | ponowienie pieczętowania dokumentu | `main-BlQpQQrH.js` | W |
| POST | `sign/envelopes/{slug}/fields/batch` | body: pola podpisu | zapis pól w batchu | `main-BlQpQQrH.js` | W |
| POST | `sign/envelopes/{slug}/signers/batch` | body: lista podpisujących | dodanie podpisujących | `main-BlQpQQrH.js` | W |
| POST | `sign/envelopes/{slug}/signers/{signerId}/remind` | brak | przypomnienie | `main-BlQpQQrH.js` | W |
| POST | `sign/envelopes/{slug}/signers/{signerId}/resubmit` | brak | ponowne wysłanie | `main-BlQpQQrH.js` | W |
| POST | `sign/envelopes/{slug}/signers/{signerId}/link/copied` | brak | zdarzenie "skopiowano link" | `main-BlQpQQrH.js` | W |
| GET | `sign/envelopes/{slug}/signers/{signerId}/link` | brak | link dla podpisującego | `main-BlQpQQrH.js` | W |
| PUT | `sign/envelopes/{slug}/signers/{signerId}/link` | body [NIEPOTWIERDZONE] | zmiana linku | `main-BlQpQQrH.js` | W (ścieżka) |
| DELETE | `sign/envelopes/{slug}/signers/{signerId}/link` | brak | cofnięcie linku | `main-BlQpQQrH.js` | W |
| POST | `sign/envelopes/{slug}/save-to-drive` | body [NIEPOTWIERDZONE] | zapis podpisanego dokumentu do Drive | `main-BlQpQQrH.js` | W |
| POST | `sign/envelopes/{id}/sync-from-source` | brak | synchronizacja ze źródłem | `drive-routes-Dp0b_gF9.js` | W |
| POST | `sign/envelopes/{slug}/thumbnail` | multipart | miniatura | `main-BlQpQQrH.js` | W |
| POST | `sign/bulk/parse`, `sign/bulk/send` | multipart (CSV) / body [NIEPOTWIERDZONE] | masowa wysyłka | `main-BlQpQQrH.js` | W (ścieżki) |
| GET, POST | `sign/templates` | body: nazwa, pola [NIEPOTWIERDZONE] | szablony | `main-BlQpQQrH.js` | W |
| GET, PUT, DELETE | `sign/templates/{slug}` | body [NIEPOTWIERDZONE] | szablon | `main-BlQpQQrH.js` | W |
| POST | `sign/templates/{id}/clone` | brak | klon szablonu | `main-BlQpQQrH.js` | W |
| POST | `sign/templates/{id}/thumbnail` | multipart | miniatura | `main-BlQpQQrH.js` | W |
| GET, PUT | `sign/preferences` | body: preferencje [NIEPOTWIERDZONE] | ustawienia podpisu | `main-BlQpQQrH.js`, `my-signature-CsBRc_9f.js` | W |
| GET, POST | `sign/my-signature` | body: podpis (obraz) [NIEPOTWIERDZONE] | własny podpis | `my-signature-CsBRc_9f.js` | W |
| GET | `sign/usage` | brak | zużycie funkcji podpisu | `main-BlQpQQrH.js` | W |
| GET | `sign/verify/{code}` | brak | weryfikacja dokumentu po kodzie | `main-BlQpQQrH.js` | W |
| POST | `sign/verify/upload` | multipart | weryfikacja pliku | `main-BlQpQQrH.js` | W |
| GET | `sign/resolve/{code}` | brak | rozwiązanie krótkiego linku | `short-link-resolver-CJDcIFeH.js` | W |
| GET | `sign/public/{slug}` | brak | widok publiczny dla podpisującego | `main-BlQpQQrH.js` | W |
| POST | `sign/public/{slug}/complete`, `/decline`, `/form-started` | body: dane podpisu [NIEPOTWIERDZONE] | akcje podpisującego | `main-BlQpQQrH.js` | W |
| GET, POST, PUT, DELETE | `sign/webhooks`, `sign/webhooks/{id}` | body: URL, zdarzenia [NIEPOTWIERDZONE] | webhooki podpisu | `main-BlQpQQrH.js` | W |
| GET | `sign/webhooks/{id}/deliveries` | brak | historia dostarczeń | `main-BlQpQQrH.js` | W |
| POST | `sign/webhooks/{id}/test`, `sign/webhooks/deliveries/{id}/resend` | brak | test i ponowna wysyłka | `main-BlQpQQrH.js` | W |
| POST | `onlyoffice/sign/{id}` | body [NIEPOTWIERDZONE] | podpisanie w edytorze OnlyOffice | `onlyoffice-frame-DfNSfozg.js`, `drime-host-Chqr8GlT.js` | W |
| GET | `editor-service/health` | brak | status serwisu edytora | `onlyoffice-frame-DfNSfozg.js` | W |

Admin sign (certyfikaty, TSA): `admin/sign/certificate` (GET), `.../certificate/import|init|regenerate` (POST), `.../certificate/custom` (DELETE), `admin/sign/tsa/test` (POST). Patrz (4).

### whiteboards, designs, docs, notes (wyjątek: notes w (2) jako osobny obszar)

| Metoda | Ścieżka | Parametry | Cel | Źródło | Pewność |
|---|---|---|---|---|---|
| GET, POST | `whiteboards` | body: nazwa, folder [NIEPOTWIERDZONE] | lista i tworzenie tablic | `sidebar-Da1nRQ4_.js`, `drive-dialogs-container-Bk9euL8g.js`, mapa "Create whiteboard" | W |
| GET, POST | `designs`, `designs/{id}` | body: typ, nazwa [NIEPOTWIERDZONE] | projekty graficzne (design) | `designs-api-Gbcftqoy.js` | W |
| GET, PUT | `designs/{id}/document` | body: dokument (binarny/JSON) [NIEPOTWIERDZONE]; nagłówki `x-design-revision`, `x-design-document-bytes` | odczyt i zapis dokumentu designu | `designs-api-Gbcftqoy.js` | W (ścieżka) / S (nagłówki) |
| GET, PUT, POST | `designs/{id}/link`, `designs/{id}/link/reset`, `designs/{id}/link-preview/image` | body: uprawnienia linku [NIEPOTWIERDZONE] | link do designu | `designs-api-Gbcftqoy.js` | W |
| DELETE | `designs/{id}/link/members/{email}` | ścieżka | usunięcie członka linku | `designs-api-Gbcftqoy.js` | W |
| POST, DELETE | `designs/assets`, `designs/assets/{id}`, `designs/{id}/assets` | multipart (obraz) | zasoby designu | `designs-api-Gbcftqoy.js` | W |
| GET, POST, DELETE | `designs/fonts`, `designs/fonts/{name}` | multipart (plik fontu) | czcionki | `designs-api-Gbcftqoy.js` | W |
| GET, POST, PATCH, DELETE | `designs/library`, `designs/library/{id}` | body: nazwa, zawartość [NIEPOTWIERDZONE] | biblioteka komponentów | `designs-api-Gbcftqoy.js` | W |
| GET | `designs/link-preview` | query: url [NIEPOTWIERDZONE] | podgląd linku | `designs-api-Gbcftqoy.js` | W |
| POST | `design-links/open` | body: link [NIEPOTWIERDZONE] | otwarcie linku do designu | `designs-api-Gbcftqoy.js` | W |
| POST | `docs/palette/{id}`, DELETE `docs/palette/{id}` | body: paleta kolorów [NIEPOTWIERDZONE] | paleta w dokumencie | `drime-host-Chqr8GlT.js` | W |
| POST | `docs/videos/drime`, `docs/videos/office-file`, `docs/videos/resolve` | body: parametry wideo [NIEPOTWIERDZONE] | wideo w dokumentach | `drime-host-Chqr8GlT.js` | W |
| GET | `docs/ai/usage`, `docs/link-preview` | brak / query | zużycie AI w dokumentach, podgląd linku | `drime-host-Chqr8GlT.js`, `main-BlQpQQrH.js` | W |
| GET | `createDoc/styles` | brak | style nowego dokumentu tekstowego | `drime-host-Chqr8GlT.js` | W |
| GET | `office-templates/state` | brak | stan szablonów Office | `drive-routes-Dp0b_gF9.js` | W |
| PUT | `office-templates/state` | body: stan [NIEPOTWIERDZONE] | zapis stanu szablonów | `drive-routes-Dp0b_gF9.js` | W |
| POST | `office-templates/{id}/use` | body: `{workspaceId?, folderId?}` [NIEPOTWIERDZONE] | utworzenie pliku z szablonu | `drive-routes-Dp0b_gF9.js` | W (ścieżka) |
| POST | `office-thumbnails/ensure` | body: ids [NIEPOTWIERDZONE] | wygenerowanie miniatur | `main-BlQpQQrH.js` | W |

Uwaga: `createDoc`, `createSheet`, `createSlide` (oraz `createText`) to nazwy typów dokumentu w kodzie (`Ws={word:"createDoc",cell:"createSheet",slide:"createSlide"}`), a nie trasy API. Nie ma w zebranym kodzie endpointu `getEditor`.

### track (śledzenie plików)

Nazwa "track" dotyczy śledzenia dostępu do udostępnionego pliku (wniosek z UI "Track a file" i przełącznika przy udostępnianiu). Znaczenie [NIEPOTWIERDZONE].

| Metoda | Ścieżka | Parametry | Cel | Źródło | Pewność |
|---|---|---|---|---|---|
| GET | `track/infos/{id}` | query: `file_id` | czy plik jest śledzony, czy limitowany | `share-dialog-DbEd5DmF.js`: `R.get(\`track/infos/${n.id}\`,{file_id:n.id})` | W (w OpenAPI) |
| POST | `track/setTracked` | body: `{file_id, tracked: bool}` | włączenie/wyłączenie śledzenia | `share-dialog-DbEd5DmF.js` | W (w OpenAPI) |
| POST | `track/create-tracked` | body: `{file_id}` [NIEPOTWIERDZONE] | utworzenie wpisu śledzenia | `main-BlQpQQrH.js`, mapa "Track a file" | S |
| GET | `track/overview` | brak | przegląd śledzenia | `sidebar-Da1nRQ4_.js` | W |
| GET, PUT | `track/preferences` | body: preferencje [NIEPOTWIERDZONE] | preferencje śledzenia | `main-BlQpQQrH.js` | W |

### contacts

| Metoda | Ścieżka | Parametry | Cel | Źródło | Pewność |
|---|---|---|---|---|---|
| GET | `contacts` | brak | lista kontaktów | `main-BlQpQQrH.js` | W |
| POST | `contacts` | body: `{name, email}` [NIEPOTWIERDZONE] | dodanie kontaktu | `main-BlQpQQrH.js` | W |
| PUT, DELETE | `contacts/{id}` | body (PUT) [NIEPOTWIERDZONE] | edycja / usunięcie | `main-BlQpQQrH.js` | W |
| PATCH, GET | `me/auto-add-contacts` | body: bool | automatyczne dodawanie kontaktów | `main-BlQpQQrH.js` | W |

### analytics

Brak dedykowanej trasy statystyk dla zwykłego użytkownika. Znalezione:
- `developers/apps/{id}/analytics` (GET): analityka aplikacji deweloperskiej (patrz (4)).
- `track/overview` (GET) i `docs/ai/usage` (GET): zużycie i przegląd.
- Pozostałe `analytics` w zebranych plikach są w panelu admina (patrz (4)).

### notifications i komunikaty

| Metoda | Ścieżka | Parametry | Cel | Źródło | Pewność |
|---|---|---|---|---|---|
| GET, PUT | `notifications/me/subscriptions` | body: subskrypcje [NIEPOTWIERDZONE] | ustawienia powiadomień | `main-BlQpQQrH.js` | W |
| POST | `notifications/mark-as-read` | body: ids | oznaczenie jako przeczytane | `main-BlQpQQrH.js` | W |
| GET | `announcements/active` | brak | aktywne komunikaty | `announcements-host-DHYPKsEy.js` | W |
| POST | `announcements/{id}/dismiss`, `announcements/{id}/track-click` | brak | zamknięcie / klik | `announcements-host-DHYPKsEy.js` | W |
| POST | `promotions/{id}/dismiss` | brak | zamknięcie promocji | `main-BlQpQQrH.js` | W |

Nie znaleziono w zebranym kodzie trasy `GET /notifications` z OpenAPI (sprawdzono literały `notifications`).

### sync (urządzenia, kopie zapasowe, desktop)

Nie znaleziono w zebranym kodzie tras `sync-info`, `sync-tags`, `download-urls` (tylko w mapie uprawnień jako `file-entries/download-urls`) ani `file-backup` (z OpenAPI). Backupy urządzeń mają własny zestaw tras:

| Metoda | Ścieżka | Parametry | Cel | Źródło | Pewność |
|---|---|---|---|---|---|
| GET | `devices` | brak | lista urządzeń (desktop/mobile) | `drive-routes-Dp0b_gF9.js`, `sidebar-Da1nRQ4_.js` | W (w zebranym kodzie) |
| GET | `devices/presence` | brak | obecność urządzeń | `main-BlQpQQrH.js` | W |
| PATCH | `devices/{id}` | body: `{name}` | zmiana nazwy urządzenia | `drive-routes-Dp0b_gF9.js` | W |
| PATCH | `devices/mobile/{id}` | body: `{name}` | zmiana nazwy urządzenia mobilnego | `drive-routes-Dp0b_gF9.js` | W |
| POST | `devices/mobile:restore` | body [NIEPOTWIERDZONE] | przywrócenie urządzenia mobilnego | `drive-routes-Dp0b_gF9.js` | W (ścieżka) |
| POST | `devices/{id}/commands` | body: `{type, deviceBackupId?, payload?}`; typy: `pause`, `resume`, `rename_device`, `open_backup_picker` | komenda do urządzenia (pauza/wznowienie kopii, zmiana nazwy, dodanie kopii) | `drive-routes-Dp0b_gF9.js`: `ne.post(\`devices/${t.id}/commands\`,{type:c,deviceBackupId:s.id})` | W |
| GET | `device-backups/{id}/issues` | brak | problemy kopii | `drive-routes-Dp0b_gF9.js` | W |
| PATCH | `device-backups/{id}` | body: ustawienia kopii [NIEPOTWIERDZONE] | zmiana ustawień kopii | `drive-routes-Dp0b_gF9.js` | W |
| POST | `device-backups/{id}/convert-to-drive` | brak | zamiana kopii w zwykłe pliki Drive | `drive-routes-Dp0b_gF9.js` | W |
| POST | `device-backups/{id}/delete-cloud-copy` | brak | usunięcie kopii w chmurze | `drive-routes-Dp0b_gF9.js` | W |
| POST | `backup-issues/{id}/retry`, `backup-issues/{id}/skip` | brak | ponowienie / pominięcie problemu | `drive-routes-Dp0b_gF9.js` | W |
| POST | `backup-security/send-code` | brak | wysłanie kodu weryfikacyjnego do kopii | `drive-routes-Dp0b_gF9.js` | W |
| GET | `cloud-imports/connections`, `cloud-imports/active`, `cloud-imports/access-token`, `cloud-imports/{id}` | brak | import z zewnętrznych chmur | `drive-dialogs-container-Bk9euL8g.js`, `main-BlQpQQrH.js` | W |
| POST | `cloud-imports`, `cloud-imports/{id}/cancel` | body: źródło, ścieżka [NIEPOTWIERDZONE] | start / anulowanie importu | `drive-dialogs-container-Bk9euL8g.js` | W |
| POST | `secure/auth/cloud/{provider}/disconnect/{id}` | brak | odłączenie konta chmury | `main-BlQpQQrH.js` | W |

### vault (sejf)

Sejf używa osobnej rodziny tras. Część z OpenAPI, reszta spoza.

| Metoda | Ścieżka | Parametry | Cel | Źródło | Pewność |
|---|---|---|---|---|---|
| POST | `vault/create` | body: `{name, ...}` | utworzenie sejfu | `sidebar-Da1nRQ4_.js` | W (w OpenAPI) |
| GET | `vault/list` | brak | lista sejfów | `sidebar-Da1nRQ4_.js` | W |
| GET | `vault/file-entries` | brak | pliki w sejfie | `main-BlQpQQrH.js` | W (w OpenAPI) |
| GET | `vault/entries/download/{id}` | brak | pobranie pliku z sejfu | `main-BlQpQQrH.js` | W (w OpenAPI) |
| GET | `vault/stream/{id}` | brak | strumień odszyfrowany | `fetch-decrypt-CeuL8bwr.js` | W |
| POST | `vault/document` | body: dokument [NIEPOTWIERDZONE] | zapis dokumentu w sejfie | `file-preview-container-Bst8d84d.js` | W |
| POST | `vault/delete-entries` | body: ids | usunięcie wpisów | `nacl-util-DdV_Ub9U.js` | W (w OpenAPI) |
| POST | `vault/file-entries/move` | body: ids, folder | przeniesienie | `sidebar-Da1nRQ4_.js` | W (w OpenAPI) |
| POST | `vault/file-entries/restore` | body: ids | przywrócenie z kosza | `nacl-util-DdV_Ub9U.js`, `file-preview-container-Bst8d84d.js` | W |
| POST | `vault/file-entries/star`, `vault/file-entries/unstar` | body: ids | gwiazdka | `file-preview-container-Bst8d84d.js` | W |
| PUT | `vault/meta/{id}` | body: metadane [NIEPOTWIERDZONE] | edycja metadanych (zamiast OpenAPI `PUT /vault/{id}`) | `sidebar-Da1nRQ4_.js` | W |
| POST | `vault/thumbnails/fetch`, `vault/thumbnails/{id}`, `vault/previews/fetch` | body: ids | miniatury i podglądy | `sidebar-Da1nRQ4_.js` | W |
| GET | `vault/resettable` | brak | czy sejf można zresetować | `main-BlQpQQrH.js` | W |
| POST | `vault/self-reset` | body [NIEPOTWIERDZONE] | reset sejfu przez użytkownika | `main-BlQpQQrH.js` | W |
| GET | `vault/entries/download/{id}` | brak | j.w. | `main-BlQpQQrH.js` | W |

Trasy sejfu są wrażliwe. Dotyczą kluczy szyfrowania, patrz sekcja (4).

### notes (v1)

Frontend używa wersji `v1/notes`. OpenAPI zna tylko stare `GET /notes`, `GET /getNote/{id}`, `POST /notes/create`. Stare nazwy (`notes/create`, `notes/update`, `notes/updateTitle`, `notes/share`) występują jeszcze w mapie uprawnień w `main-BlQpQQrH.js`.

| Metoda | Ścieżka | Parametry | Cel | Źródło | Pewność |
|---|---|---|---|---|---|
| GET | `v1/notes` | query: folder, sort, filtr [NIEPOTWIERDZONE] | lista stron | `blocknote-theme-DOYd09VX.js`, `agent-tools-BTC6Ayq0.js` | W |
| POST | `v1/notes` | body: `{title, ...}` [NIEPOTWIERDZONE] | utworzenie strony | `blocknote-theme-DOYd09VX.js`, `link-preview-BxBXpSm8.js` | W |
| GET | `v1/notes/{id}` | brak | strona | `agent-tools-BTC6Ayq0.js` | W |
| PUT | `v1/notes/{id}` | body: treść/tytuł [NIEPOTWIERDZONE] | zapis strony | `link-preview-BxBXpSm8.js`, mapa "Edit page" | W |
| DELETE | `v1/notes/{id}` | brak | przeniesienie do kosza | `link-preview-BxBXpSm8.js` | W |
| DELETE | `v1/notes/{id}/force` | brak | trwałe usunięcie | `link-preview-BxBXpSm8.js` | W |
| GET | `v1/notes/trash`, `v1/notes/shared-with-me`, `v1/notes/search`, `v1/notes/link-preview`, `v1/notes/unsplash/search` | query | listy / wyszukiwanie / podgląd / zdjęcia Unsplash | `blocknote-theme-DOYd09VX.js`, `notes-routes-lM4_xJqa.js`, `link-preview-BxBXpSm8.js`, `agent-tools-BTC6Ayq0.js` | W |
| POST | `v1/notes/unsplash/track-download` | body: id zdjęcia | zgodność z licencją Unsplash | `agent-tools-BTC6Ayq0.js` | W |
| POST | `v1/notes/{id}/duplicate`, `/favorite`, `/lock`, `/restore` | brak | operacje na stronie | `link-preview-BxBXpSm8.js` | W |
| POST | `v1/notes/reorder` | body: kolejność | zmiana kolejności | `link-preview-BxBXpSm8.js` | W |
| POST | `v1/notes/{id}/ungroup` | brak | rozgrupowanie | `blocknote-theme-DOYd09VX.js` | W |
| GET, POST, PUT, DELETE | `v1/notes/{id}/publish` | body: ustawienia publikacji [NIEPOTWIERDZONE] | publikacja strony | `agent-tools-BTC6Ayq0.js` | W |
| GET, POST, PUT, DELETE | `v1/notes/{id}/shares`, `v1/notes/{id}/shares/{shareId}` | body: `{email, role}` [NIEPOTWIERDZONE] | udostępnianie strony | `agent-tools-BTC6Ayq0.js` | W |
| GET | `v1/notes/{id}/versions`, `v1/notes/{id}/versions/{n}` | brak | historia wersji | `agent-tools-BTC6Ayq0.js` | W |
| POST | `v1/notes/{id}/versions/{n}/restore` | brak | przywrócenie wersji | `agent-tools-BTC6Ayq0.js` | W |
| GET | `v1/notes/{id}/comments` | brak | komentarze | `notes-routes-lM4_xJqa.js` | W |
| POST | `v1/notes/{id}/comments`, `.../comments/{n}/resolve`, `.../reopen` | body: treść [NIEPOTWIERDZONE] | komentarze | `notes-routes-lM4_xJqa.js` | W |
| DELETE | `v1/notes/{id}/comments/{n}` | brak | usunięcie komentarza | `notes-routes-lM4_xJqa.js` | W |
| GET | `v1/notes/{id}/export` | query: format [NIEPOTWIERDZONE] | eksport strony | `agent-tools-BTC6Ayq0.js` | W |
| GET | `v1/notes/{id}/task-members` | brak | członkowie zadania | `agent-tools-BTC6Ayq0.js` | W |
| POST, GET | `v1/notes/{id}/synced-blocks`, `v1/synced-blocks/{id}` | PUT body [NIEPOTWIERDZONE] | zsynchronizowane bloki | `blocknote-theme-DOYd09VX.js` | W |
| POST | `v1/notes/{id}/agent/follow-ups` | body: kontekst [NIEPOTWIERDZONE] | sugestie AI | `notes-routes-lM4_xJqa.js` | W |
| POST | `v1/notes/ai/stream`, `v1/notes/{id}/agent/stream` | body: prompt [NIEPOTWIERDZONE] | strumieniowe odpowiedzi AI (SSE) | `notes-routes-lM4_xJqa.js`, `agent-tools-BTC6Ayq0.js` | W (ścieżka); ANOMALIA: literał `/api/v1/v1/notes/...` (patrz niżej) |
| POST | `notes/update`, `notes/updateTitle`, `notes/share` | body [NIEPOTWIERDZONE] | stare endpointy notatek (mapa uprawnień) | `main-BlQpQQrH.js` | S |

Bazy danych notatek (`v1/note-databases`, lista z 20+ trasami): `GET` i `POST` na `v1/note-databases` i `.../{id}`, `.../{id}/rows` (GET, POST), `.../rows/{id}` (PUT, DELETE), `.../rows/delete-many` (POST), `.../fields` (POST, `.../fields/{id}` PUT, DELETE), `.../views` (POST, `.../views/{id}` PUT, DELETE, `.../views/reorder` POST), `.../form-stats` (GET), `.../relation-options` (GET), `.../formula-preview` (POST), `.../views/{id}/form` (POST). Źródła: `link-database-dialog-Da2I9ztH.js`, `agent-tools-BTC6Ayq0.js`. Pewność W (ścieżki), S (metody dla części).

### uploads i S3 (pobieranie i wysyłanie plików)

Ten obszar pokrywa się w dużej mierze z OpenAPI (`s3/*`, `uploads`). Poza OpenAPI:

| Metoda | Ścieżka | Parametry | Cel | Źródło | Pewność |
|---|---|---|---|---|---|
| POST | `uploads/telemetry` | body: zdarzenia uploadu | telemetria uploadów | `main-BlQpQQrH.js`, `announcements`/`drime-host` | W |
| POST | `uploads/validate` | body: nazwa, rozmiar | walidacja przed uploadem (w OpenAPI) | `main-BlQpQQrH.js` | W |
| POST | `tus/entries` | body: metadane TUS | start uploadu TUS | `main-BlQpQQrH.js`, mapa "Upload files" | W |
| POST | `tus/upload` | nagłówki TUS | wysyłka TUS | literał `${kt}/api/v1/tus/upload` | W (ścieżka) |
| POST | `s3/entries/batch` | body: lista plików | batch tworzenia wpisów S3 | `main-BlQpQQrH.js`, mapa "Upload files" | W |
| POST | `s3/simple/presign-batch` | body: lista plików | presign wielu plików | `main-BlQpQQrH.js` | W |
| POST | `s3/uploads/release` | body: upload id | zwolnienie uploadu | `main-BlQpQQrH.js` | W |
| POST | `s3/cors/upload` | body: CORS [NIEPOTWIERDZONE] | konfiguracja CORS (admin) | `admin-routes-BbLCWZYr.js` | W (ścieżka) |
| GET | `s3/params?filename&type&...` | query (metadane) | podpisane parametry uploadu (Uppy) | `vendor-uppy-CWxMjaI0.js` | S |
| GET | `s3/sts` | brak | tymczasowe dane STS | `vendor-uppy-CWxMjaI0.js` | S |
| POST | `s3/multipart` | body: `{filename, type, ...}` | utworzenie multipart (Uppy) | `vendor-uppy-CWxMjaI0.js` | S |
| GET | `s3/multipart/{uploadId}?key={key}` | query: key | lista części (Uppy) | `vendor-uppy-CWxMjaI0.js` | S |
| GET | `s3/multipart/{uploadId}/{partNumber}?key={key}` | query: key | podpisany URL części (Uppy) | `vendor-uppy-CWxMjaI0.js` | S |
| DELETE | `s3/multipart/{uploadId}?key={key}` | query: key | przerwanie multipart (Uppy) | `vendor-uppy-CWxMjaI0.js` | S |
| POST | `s3/multipart/{uploadId}/complete?key={key}` | query: key, body: parts | zakończenie multipart (Uppy) | `vendor-uppy-CWxMjaI0.js` | S |

Nie znaleziono w zebranym kodzie `download-urls` poza mapą uprawnień (patrz files).

### comments

| Metoda | Ścieżka | Parametry | Cel | Źródło | Pewność |
|---|---|---|---|---|---|
| GET | `comments/getAll/{entryId}` | brak | komentarze do pliku | `main-BlQpQQrH.js`, `file-preview-container-Bst8d84d.js` | W |
| GET | `comments/mentionable/{id}` | brak | osoby do @wzmianki | `drime-host-Chqr8GlT.js`, `ed-range-CqOZ_pdM.js` | W |
| POST | `comments/add`, `comments/addVideo`, `comments/reply` | body: `{entry_id, body, time? (addVideo)}` [NIEPOTWIERDZONE] | dodanie komentarza, komentarza do wideo, odpowiedzi | `main-BlQpQQrH.js`, `ed-range-CqOZ_pdM.js`, mapa "Comment" | S |
| POST | `comments/update`, `comments/delete`, `comments/archive`, `comments/react` | body: id, treść/reakcja [NIEPOTWIERDZONE] | edycja, usunięcie, archiwizacja, reakcja | `ed-range-CqOZ_pdM.js` | W |

### file activities i inne (w zebranych plikach)

| Metoda | Ścieżka | Parametry | Cel | Źródło | Pewność |
|---|---|---|---|---|---|
| GET | `file-activities/{entryId}` | brak | historia zmian pliku | `file-preview-container-Bst8d84d.js` | W |
| POST | `file-activities` | body: zdarzenie [NIEPOTWIERDZONE] | zapis zdarzenia | `file-preview-container-Bst8d84d.js` | W |
| POST | `app-events`, `app-diagnostics` | body: zdarzenia / diagnostyka [NIEPOTWIERDZONE] | telemetria aplikacji | `main-BlQpQQrH.js`, `app-admin-routes-C9Dj56Y0.js` | W |
| GET | `quick-access/entries`, POST `quick-access` | body: pozycja [NIEPOTWIERDZONE] | skróty "szybki dostęp" | `sidebar-Da1nRQ4_.js`, `quick-access-query-QOjMmRqL.js` | W |
| GET | `storage/largest-files`, `storage/origins`, POST `storage/duplicates`, GET `user/storage-breakdown` | query: limit, workspaceId [NIEPOTWIERDZONE] | analiza miejsca (największe pliki, duplikaty) | `main-BlQpQQrH.js` | W |
| GET | `storage-simulate` | — | symulacja miejsca (dev) | `sidebar-Da1nRQ4_.js` | W |
| GET | `user/space-usage/origins` | query | pochodzenie zużycia | `sidebar-Da1nRQ4_.js` | W |
| POST | `drive/export-for-transfer` | body: wybór plików [NIEPOTWIERDZONE] | przygotowanie eksportu do transferu | `main-BlQpQQrH.js` | W |
| POST | `file-versions/{id}/revert` | brak | przywrócenie wersji pliku | `drime-host-Chqr8GlT.js` | W |
| GET, DELETE | `file-versions/{id}` | brak | wersja pliku, usunięcie | `drime-host-Chqr8GlT.js` | W |
| GET `file-versioning/stats`, POST `file-versioning/toggle` (body: `{enabled}` [NIEPOTWIERDZONE]), DELETE `file-versioning/clear-all` | — | ustawienia wersjonowania | `main-BlQpQQrH.js` | W |
| POST | `entry/getAvailableName` | body: `{name, folderId}` | wolna nazwa w folderze (w OpenAPI) | `drive-routes-Dp0b_gF9.js` | W |
| POST | `folders` | body: `{name, parent_id}` [NIEPOTWIERDZONE] | utworzenie folderu (w OpenAPI jako POST /folders) | `new-folder-dialog-CsdTMluW.js` | W |
| POST | `albums`, `albums/{id}/entries` | body: `{name}` / `{entry ids}` [NIEPOTWIERDZONE] | albumy zdjęć | mapa uprawnień w `main-BlQpQQrH.js` | S |
| GET | `drive/file-entries` (wyszukiwanie) | query: `query`, `workspaceId` | wyszukiwanie | `navbar-search-BQY9egwL.js` | W |

## (3) Trasy z OpenAPI potwierdzone w kodzie

Potwierdzone (metoda i ścieżka zgadzają się z dumpem):
- `GET /users/me` (użycie w bootstrap/`main`), `GET /me/workspaces`, `GET /user/space-usage` (frontend: `user/space-usage`), `GET /users/{id}/folders`.
- `GET /file-entries/download/{hash}` (frontend: `file-entries/download/{hash}?encrypted=true`).
- `GET /file-entries/{id}/shareable-link`, `POST` (z `audience`), `PUT` (body `allowEdit`, `allowComment`, `allowDownload`, `expiresAt`, `audience`), `DELETE`.
- `POST /file-entries/{id}/share`, `PUT /file-entries/{id}/change-permissions`, `POST /file-entries/{id}/metadata`, `POST /file-entries/{id}/extract`.
- `POST /file-entries/delete`, `POST /file-entries/restore`, `POST /file-entries/move`, `POST /file-entries/duplicate`, `POST|PUT` gwiazdki (`file-entries/star|unstar`) (wszystkie jako wzorce w mapie uprawnień).
- `PUT /file-entries/{id}` (zmiana nazwy, frontend: `file-entries/{id}` PUT).
- `GET /folders/{id}/count`, `GET /folders/{hash}/path`, `POST /folders`.
- `POST /entry/getAvailableName`, `POST /entry/convert`.
- `GET /track/infos/{id}`, `POST /track/setTracked` (body `file_id`, `tracked`).
- `POST /workspace` (utworzenie), `GET /workspace/{id}`, `DELETE /workspace/{id}`, `POST /workspace/{id}/avatar`.
- `GET /workspace_files?workspaceId=` (frontend: `workspace_files?workspaceId=...`).
- `GET /vault/file-entries`, `GET /vault/entries/download/{id}`, `POST /vault/create`, `POST /vault/delete-entries`, `POST /vault/file-entries/move`.
- `POST /uploads`, `POST /uploads/validate`.
- `POST /s3/entries`, `POST /s3/simple/presign`, `POST /s3/multipart/create|abort|complete|get-uploaded-parts`, `POST /s3/multipart/batch-sign-part-urls`.
- `GET /file-entries/{id}/model` (frontend używa wariantu `drive/file-entries/{id}/model`, patrz różnice).

Różnice parametrów i ścieżek widoczne w kodzie:
- **Prefiks `drive/`**: frontend używa `drive/file-entries/{id}/model` i `drive/file-entries` (GET). OpenAPI: `/file-entries/{entryId}/model` i `/drive/file-entries`. Oba warianty występują.
- **DELETE vs POST**: OpenAPI ma `DELETE /file-entries`; frontend używa `POST file-entries/delete` i `DELETE file-entries/{id}` (pojedynczy) oraz DELETE z listą ids w ścieżce.
- **Workspace update**: OpenAPI ma `PUT /workspace/{id}`; frontend używa `POST workspace/{id}/settings` i `POST workspace/{id}/updateName`. Brak PUT.
- **Vault update**: OpenAPI ma `POST /vault/{entryId}` i `PUT /vault/{entryId}`; frontend używa `PUT vault/meta/{id}`.
- **Workspace roles**: OpenAPI `GET /workspace_roles`; frontend `GET value-lists/workspaceRoles`.
- **Notes**: OpenAPI `GET /notes`, `GET /getNote/{id}`, `POST /notes/create`; frontend `v1/notes` (nowszy zestaw).
- **Tags**: OpenAPI `GET /file-entry-tags`; w kodzie użytkownika brak. Frontend używa `file-entries/tags/add`.
- **Folder prefix**: `folder/` (naming, notification, color) obok `folders/`.
- **Ścieżki z prefiksem `api/v1`** w literałach (`api/v1/s3/multipart/batch-sign-part-urls`, `/api/v1/v1/notes/ai/stream`, `/api/v1/v1/notes/.../agent/stream`): prawdopodobnie błąd lub osobny baseURL. Efektywne URL [NIEPOTWIERDZONE].

Trasy z OpenAPI niezauważone w zebranych plikach (mogą być w pozostałych ~900 chunkach): `GET /file-backup`, `GET /file-entry-tags`, `GET /notifications`, `GET /track/all`, `GET /vault`, `GET /vault/entries`, `POST /file-entries/hash/check`, `POST /file-entries/{id}/verify-integrity`, `POST /file-entries/{id}/unshare`, `POST /file-entries/duplicate` (tylko jako wzorzec), `GET /getNote/{id}`, `POST /notes/create` (tylko jako nazwa w mapie), `POST /vault/{entryId}`.

## (4) Trasy konta, rozliczeń i administracji

Oficjalna dokumentacja mówi, że tokeny nigdy nie sięgają tras zarządzania kontem, tokenami, hasłami, 2FA, billingiem ani administracją. Poniższe trasy oznaczam jako "token nie ma dostępu". Nie testowano ich.

- **Auth/konto**: `auth/login`, `auth/register`, `auth/logout`, `auth/forgot-password`, `auth/reset-password`, `auth/two-factor-challenge`, `auth/user/*` (2FA, recovery codes, confirm-password, password PUT), `user-email/change*`, `users/me` (PUT), `users/me/preferences|theme|locale|developer-mode|features|search-indexing|chrome-theme|dashboard-layouts`, `users/{id}/avatar`, `user/code/redeem`. Token nie ma dostępu.
- **Tokeny i sesje**: `access-tokens` (POST, DELETE `{id}`), `user-sessions` (GET, DELETE `{id}`, `logout-other`, `applications/{consentId}`, `devices/{tokenId}`). Token nie ma dostępu.
- **Passkey**: `${PASSKEY_API}/login/options|verify`, `register/options|verify`, DELETE `{id}`. Token nie ma dostępu.
- **OAuth consent**: `oauth/authorize/context` (GET), `oauth/authorize/{id}` (POST). Token nie ma dostępu.
- **Billing**: `billing/*` (customer-profile, payment-method, subscriptions/{id}/cancel|change-plan, stripe create-*, paypal, cancellation-feedback, family-plans), `billing-simulate`. Token nie ma dostępu.
- **Family**: `family`, `family/members/*`, `family/invitations`, `family/requests`, `family/takeover`, `family/room`, `family/children*`. Token nie ma dostępu.
- **Blokady użytkowników**: `user-blocks` (GET, POST, DELETE `{id}`). Token nie ma dostępu.
- **Developer apps** (aplikacje OAuth): `developers/apps` (GET, POST), `developers/apps/{id}` (GET, PUT, DELETE), `developers/apps/{id}/analytics|secret|submit|webhook`. Token nie ma dostępu wg dokumentacji.
- **Admin**: wszystkie `admin/*` (users, users/{id}/storage, invoices, families, promotions, plans, settings-v2, terms, announcements, education submissions, onboarding stats, developer-apps, page-icons, appearance, cache/flush, sitemap/generate, s3/cors/upload, roles/{id}/add-users, vault/user/reset, users-export), `admin/sign/certificate*`, `admin/sign/tsa/test`, `localizations`, `settings`, `cache/flush`. Token nie ma dostępu.
- **Mail/kalendarz** (zewnętrzne konta): `mail/accounts`, `mail/folders`, `mail/messages/*`, `mail/send`, `mail/drafts`, `mail/unread`, `calendar/connection`, `calendar/events`, `calendar/calendars`. Nie jest to zarządzanie kontem Drime, ale nie ma ich w OpenAPI. Dostęp tokenem [NIEPOTWIERDZONE].
- **Vault (klucze)**: `vault/self-reset`, `vault/user/reset` (admin), `vault/resettable`. Token nie ma dostępu do resetu.
- **Analityka deweloperska**: `developers/apps/{id}/analytics`. Patrz (4) wyżej.

## Ograniczenia i następne kroki

- Pokryto około 26% pliku manifestu (318 z 1 230 chunków). Strony billing, family, admin i część sign/notes mogą mieć dodatkowe trasy w pozostałych chunkach.
- Trzy wpisy wymagają weryfikacji w działającej aplikacji poza tym zadaniem (nie wykonywano): body `file-entries/{id}/subtitles`, `shareable-links/{id}/check-password`, `file-requests/{id}/invite`.
- Surowe dane: `calls.txt` i `routes-norm.txt` w scratchpadzie.
