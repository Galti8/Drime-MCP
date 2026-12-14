# API Drime: przegląd (fakty potwierdzone dokumentacją)

Źródła w nawiasach kwadratowych odnoszą się do [01-zrodla.md](01-zrodla.md).

## 1. Podstawy
- Base URL: `https://app.drime.cloud/api/v1` [S1, S9]. Trasy OAuth (`/oauth/...`) nie mają wersji, ale nas nie dotyczą.
- Uwierzytelnianie: nagłówek `Authorization: Bearer <token>` w każdym zapytaniu [S1, S4].
- Format: JSON. Sukces zwykle zawiera `"status": "success"` [S9]. Upload bezpośredni wysyła `multipart/form-data`.
- Drime to aplikacja Laravel (komunikaty `No query results for model [App\\FileEntry]`, method spoofing `_method=DELETE`) [S1, S9].

## 2. Token osobisty („Tokeny dostępu do API”) [S4]
- Tworzony w Ustawienia → Developers → API access tokens → Create token (https://app.drime.cloud/account-settings#developers).
- Pokazywany raz. **Nie wygasa**; działa do usunięcia. Lista tokenów pokazuje datę ostatniego użycia.
- Uprawnienia: **All** (domyślne, wszystko, co konto może przez API), **Read Only** (tylko odczyt), **Restricted**
  (per zasób: No Access / Read / Write; Write obejmuje Read).
- Zasoby uprawnień tokenu: Files, Folders, Sharing, Workspaces, Vault, Sign, Whiteboards, File requests,
  Send & Track, Contacts, Tags, Analytics (tylko odczyt). To te same zakresy co w OAuth (`files.read`, `files.write`...).
- `GET /users/me` działa dla każdego tokenu, niezależnie od uprawnień. Służy do sprawdzenia, czy token żyje.
- Token Read Only/Restricted nigdy nie sięga tras zarządzania kontem (tokeny, sesje, hasło, 2FA, billing, admin)
  ani tras nienależących do żadnego zasobu. [S4, S5]
- Vault: z uprawnieniem Vault token listuje i pobiera **zaszyfrowane** dane; odszyfrowanie wymaga hasła po stronie klienta.
  (Aplikacje OAuth w ogóle nie mają dostępu do Vault; token osobisty ma, jeśli ma uprawnienie.) [S4, S5]

## 3. Zakresy a trasy [S5]
Reguła: `GET`/`HEAD` wymaga `{zasób}.read`, każda inna metoda `{zasób}.write`. Wyjątki tylko do odczytu:
`POST /file-entries/download-urls`, `POST /file-entries/sync-info`, `POST /file-entries/hash/check`.
`GET /workspace/join/...` wymaga `workspaces.write`.

| Zakres | Trasy pod `/api/v1` (prefiksy) |
|---|---|
| files | `file-entries…`, `drive/…`, `uploads…`, `s3/…`, `tus/…`, `file-versions…`, `file-versioning…`, `file-backup…`, `backups/…`, `entry/…`, `videos/…`, `stream/…`, `albums…`, `playlists…`, `comments/…`, `file-activities…`, `devices…`, `device-backups…`, `getEditor/…`, `createDoc`, `createSheet`, `createSlide`, `createWebShortcut` |
| folders | `folders…`, `folder/…`, `drive/folders/…`, `users/{id}/folders` |
| sharing | `file-entries/{id}/share`, `…/unshare`, `…/change-permissions`, `…/shareable-link`, `…/restrictions…`, `shareable-links…`, `drive/file-entries/{id}/email-recipients…` |
| file_requests | `file-requests…` |
| tags | `tags…`, `file-entry-tags…`, `file-entries/{id}/sync-tags` |
| workspaces | `workspace…`, `me/workspaces`, `me/workspace-permissions`, `me/workspace/personal…` |
| sign | `sign/…` |
| whiteboards | `whiteboards…`, `whiteboard/…` |
| track | `track/…` |
| contacts | `contacts…` |
| analytics (read) | `user/space-usage…`, `user/storage-breakdown` |
| notifications (read) | `notifications…` |
| sync | `/sync/…` wymaga files+folders (`POST /sync/batch`: oba `.write`) |

**Wniosek:** powierzchnia API dostępna tokenem jest **znacznie większa** niż 66 operacji z OpenAPI. Trasy spoza
specyfikacji (tus, wersje, albumy, komentarze, file requests, tagi, sign, whiteboards, contacts, sync...) trzeba
zidentyfikować z innych źródeł ([08](08-istniejace-klienty.md), [09](09-frontend-endpointy.md)) i potwierdzić na żywym API.
Notatki (`/notes`, `/getNote`) nie pasują do żadnego zakresu: możliwe, że działają tylko z tokenem „All”
albo wcale [DO SPRAWDZENIA].

## 4. Identyfikatory [S7]
- `id`: numeryczny klucz główny. Używany w `/file-entries/{entryId}/...`, metadanych, integralności, move/copy/delete.
- `hash`: zakodowane `id` (np. `NDg1NTI5Njc4fA`), **nie** hash treści. Używany w URL-ach publicznych,
  `GET /file-entries/download/{hash}`, `GET /folders/{folderHash}/path`, `folderId`/`pageId` przy listowaniu.
- `file_hash`: SHA-256 (hex) treści. Ustawiany, gdy klient poda `fileHash` przy uploadzie albo po `verify-integrity`.
- `parent_id: null` = katalog główny. `workspace_id`/`workspaceId = 0` = przestrzeń osobista.
- Uwaga: `GET /file-entries/{entryId}` **bez** `/model` zwraca treść pliku, a z `/model` JSON z metadanymi [S1].

## 5. Czas [S7]
`created_at`, `updated_at`, `captured_at` (EXIF): ISO 8601 UTC. `client_last_modified`: Unix epoch w **milisekundach**.
Zachowanie mtime: `lastModified` (ms) przy uploadzie albo `POST /file-entries/{id}/metadata`.

## 6. Upload [S8, S1]
| Rozmiar | Ścieżka |
|---|---|
| < 5 MB | `POST /uploads` (multipart/form-data: `file`, `parentId`, `relativePath`, `workspaceId`) |
| < 5 MB (szybciej) | `POST /s3/simple/presign` → `PUT` na URL (ważny 3600 s) → `POST /s3/entries` |
| ≥ 5 MB (5 242 880 B) | `POST /s3/multipart/create` → `POST /s3/multipart/batch-sign-part-urls` → `PUT` części (~5 MB, zalecane ≤ 8 równolegle), zebrać `ETag` → `POST /s3/multipart/complete` → `POST /s3/entries` |
- Wznowienie: `POST /s3/multipart/get-uploaded-parts`; anulowanie: `POST /s3/multipart/abort`.
- `/s3/entries`: `filename` = część UUID klucza S3 (bez `uploads/` i folderów); `relativePath` tworzy brakujące foldery.
- Duplikaty: `POST /uploads/validate` (lista nazw-duplikatów), potem `POST /entry/getAvailableName` (np. `file (1).txt`).
- Deduplikacja: `POST /file-entries/hash/check` (`fileHash`) mówi, czy plik o tej treści już istnieje.

## 7. Paginacja [S9, S1]
Parametry `page` (od 1) i `perPage` (domyślnie 50). Odpowiedź Laravel: `data`, `current_page`, `last_page`, `per_page`,
`total`, `from`, `to`. Niektóre endpointy używają `per_page` (`/notifications`) albo opakowania `pagination: {...}`
(`/workspace_roles`, `/file-backup`, `/track/all`, `/vault/file-entries`). Klient musi obsłużyć oba kształty.

## 8. Błędy [S4, S6, S9]
| Kod | Treść | Znaczenie dla MCP |
|---|---|---|
| 401 | `Unauthenticated.` | Token zły/usunięty. Nie ponawiać. Komunikat: „sprawdź DRIME_API_TOKEN”. |
| 403 | `This API key is missing the required scope: <scope>` | Brak uprawnienia tokenu: podać agentowi nazwę zakresu. |
| 403 | `This endpoint cannot be accessed with a restricted API key.` | Trasa zawsze zablokowana dla tokenu ograniczonego. |
| 403 | `This action is unauthorized.` | Konto nie ma prawa (np. plik udostępniony tylko do odczytu). |
| 404 | `No query results for model [App\\FileEntry] <id>` | Zły id. |
| 422 | `{status, message, errors: {pole: [komunikaty]}}` | Walidacja: przekazać pola agentowi. |
| 429 | Too Many Requests | Ponawiać z rosnącym opóźnieniem (dokumentacja: 1 s, 2 s, 4 s...). |
| 500 | Server error | Ponowić raz tylko dla operacji idempotentnych. |
Limit dla API danych: „znacznie wyższy, ogólny” (brak liczby) [S6].

## 9. Czego dokumentacja nie mówi (do ustalenia)
- Liczbowe limity zapytań dla API danych i nagłówki rate-limit [DO SPRAWDZENIA na żywym API].
- Czy nagłówek `x-xsrf-token` (dodany w specyfikacji do wielu operacji) jest potrzebny przy tokenie Bearer.
  Dokumentacja autoryzacji go nie wymaga [prawdopodobnie zbędny, DO SPRAWDZENIA].
- Pełny opis tras spoza OpenAPI (sekcja 3).
- Maksymalny rozmiar pliku, limity nazw.
