# 07. Dokumentacja Drime Cloud API vs specyfikacja OpenAPI

## Wstęp

- **Data snapshotów:** 2026-12-07.
- **Źródła (tylko do odczytu):**
  - `openapi-2026-12-07.yaml` (4601 linii, 66 operacji). Numery "YAML L…" dotyczą tego pliku.
  - `llms-full-2026-12-07.txt` (8184 linii; w zleceniu podano 6685, faktyczny plik ma 8184). Numery "L…" dotyczą tego pliku; każda sekcja zaczyna się od `# Tytuł` i `Source:`. Zawiera 62 strony endpointów, stronę wstępu API (L2232) i strony przewodnikowe.
  - `openapi-ops-dump-2026-12-07.txt` (skrót; odpowiedzi są w nim ucięte, więc szczegóły sprawdzono w pełnym YAML).
  - `llms-2026-12-07.txt` (indeks dokumentacji).
- **Metoda:** przeczytano cały YAML, wszystkie strony llms-full oraz indeks. Porównanie wykonano ręcznie, pole po polu, dla każdej pary strona-operacja. Nie wykonywano zapytań do API Drime.
- **Skróty:** *Spec* = OpenAPI, *Docs* = llms-full.
- **[NIEPOTWIERDZONE]** oznacza wniosek z porównania tekstów, który wymaga sprawdzenia na żywym API.
- **Wynik liczbowy:** 62 rozbieżności Spec vs Docs (sekcja "Rozbieżności"), 17 sprzeczności wewnątrz Spec (sekcja "Sprzeczności w specyfikacji"), 7 sprzeczności wewnątrz Docs (sekcja "Sprzeczności w dokumentacji").

---

## Tabela pokrycia (strona ↔ operationId)

Każda z 62 stron endpointów ma dokładnie jedną operację w Spec. Nie ma stron bez operacji. Strona wstępu API (L2232) nie opisuje endpointu. 4 operacje nie mają strony (sekcja pod tabelą).

| # | Strona (Source) | L w llms-full | Metoda i ścieżka | operationId | Uwagi (ID rozbieżności) |
|---|---|---|---|---|---|
| 1 | files/check-file-hash | 1 | POST /file-entries/hash/check | checkFileHash | FF-4 |
| 2 | files/convert-file | 120 | POST /entry/convert | convertEntry | FF-14, X-1 |
| 3 | files/create-folder | 219 | POST /folders | createFolder | FF-7 |
| 4 | files/delete-entries | 331 | POST /file-entries/delete | deleteEntries | FF-11 |
| 5 | files/download-file | 453 | GET /file-entries/download/{hash} | downloadFileByHash | FF-15 |
| 6 | files/duplicate-entries | 555 | POST /file-entries/duplicate | entriesCopy | FF-9, X-2 |
| 7 | files/extract-archive | 649 | POST /file-entries/{entryId}/extract | extractArchive | FF-16, X-2 |
| 8 | files/get-available-name | 766 | POST /entry/getAvailableName | getAvailableName | OK |
| 9 | files/get-file-backup | 859 | GET /file-backup | getFileBackupHistory | FF-13, X-1 |
| 10 | files/get-file-entries | 972 | GET /drive/file-entries | indexEntry | FF-1, FF-2, X-3 |
| 11 | files/get-file-entry | 1142 | GET /file-entries/{entryId}/model | getEntry | FF-3, FF-18 |
| 12 | files/get-file-tags | 1311 | GET /file-entry-tags | getFileEntryTags | OK |
| 13 | files/get-folder-count | 1393 | GET /folders/{folderId}/count | getFolderCount | X-1 |
| 14 | files/get-folder-path | 1463 | GET /folders/{folderHash}/path | getFolderPath | X-1 |
| 15 | files/get-user-folders | 1564 | GET /users/{userId}/folders | getUserFolders | FF-17, X-1 |
| 16 | files/move-entries | 1680 | POST /file-entries/move | entriesMove | FF-8, X-2 |
| 17 | files/restore-entries | 1782 | POST /file-entries/restore | entriesRestore | FF-10 |
| 18 | files/set-file-metadata | 1851 | POST /file-entries/{entryId}/metadata | setEntryMetadata | FF-5 |
| 19 | files/update-file-entry | 1987 | PUT /file-entries/{entryId} | entryUpdate | OK |
| 20 | files/verify-file-integrity | 2097 | POST /file-entries/{entryId}/verify-integrity | verifyFileIntegrity | FF-6, FF-18 |
| – | (wstęp API) | 2232 | – | – | nie jest endpointem |
| 21 | links/create-shareable-link | 2363 | POST /file-entries/{entryId}/shareable-link | createShareableLink | SL-1, SL-2, SL-4 |
| 22 | links/delete-shareable-link | 2480 | DELETE /file-entries/{entryId}/shareable-link | deleteShareableLink | SL-2 |
| 23 | links/get-shareable-link | 2540 | GET /file-entries/{entryId}/shareable-link | getShareableLink | SL-2, SL-5 |
| 24 | links/update-shareable-link | 2651 | PUT /file-entries/{entryId}/shareable-link | updateShareableLink | SL-1, SL-2, SL-3 |
| 25 | multipart/abort-multipart | 2752 | POST /s3/multipart/abort | abortMultipartUpload | OK |
| 26 | multipart/complete-multipart | 2831 | POST /s3/multipart/complete | completeMultipartUpload | OK |
| 27 | multipart/create-multipart | 2941 | POST /s3/multipart/create | createMultipartUpload | UP-6 |
| 28 | multipart/get-uploaded-parts | 3077 | POST /s3/multipart/get-uploaded-parts | getUploadedParts | MP-1 |
| 29 | multipart/sign-part-urls | 3202 | POST /s3/multipart/batch-sign-part-urls | batchSignPartUrls | OK |
| 30 | notes/create-note | 3342 | POST /notes/create | createNote | NT-1 |
| 31 | notes/get-note | 3439 | GET /getNote/{id} | getNote | OK |
| 32 | notes/get-notes | 3522 | GET /notes | getNotes | OK |
| 33 | sharing/change-permissions | 3604 | PUT /file-entries/{entryId}/change-permissions | changePermissions | SH-2 |
| 34 | sharing/share-entry | 3700 | POST /file-entries/{entryId}/share | shareEntry | SH-1 |
| 35 | sharing/unshare-entry | 3807 | POST /file-entries/{entryId}/unshare | unshareEntry | SH-3, SH-4, SH-5 |
| 36 | starring/star-entries | 3891 | POST /file-entries/star | starEntries | ST-1 |
| 37 | starring/unstar-entries | 3969 | POST /file-entries/unstar | unstarEntries | ST-2 |
| 38 | tracking/get-tracked-files | 4042 | GET /track/all | getTrackedFiles | TR-3 |
| 39 | tracking/get-tracking-stats | 4160 | GET /track/infos/{entryId} | getTrackingStats | TR-1, TR-2 |
| 40 | tracking/set-tracked | 4289 | POST /track/setTracked | setTracked | TR-4, X-1 |
| 41 | uploads/create-s3-entry | 4369 | POST /s3/entries | createS3Entry | UP-2, UP-5 |
| 42 | uploads/presign-url | 4530 | POST /s3/simple/presign | getPresignedUrl | UP-6 |
| 43 | uploads/upload-file | 4689 | POST /uploads | upload | UP-1, UP-3, UP-5 |
| 44 | uploads/validate-upload | 4816 | POST /uploads/validate | validateUpload | UP-4, X-2 |
| 45 | user/create-workspace | 4945 | POST /workspace | createWorkspace | X-1 |
| 46 | user/delete-workspace | 5072 | DELETE /workspace/{id} | deleteWorkspace | US-2, US-3 |
| 47 | user/get-logged-user | 5156 | GET /users/me | getLoggedUser | US-1 |
| 48 | user/get-notifications | 5259 | GET /notifications | getNotifications | X-3 |
| 49 | user/get-space-usage | 5364 | GET /user/space-usage | getSpaceUsage | OK |
| 50 | user/get-workspace | 5447 | GET /workspace/{id} | getWorkspace | OK |
| 51 | user/get-workspace-files | 5528 | GET /workspace_files | getWorkspaceFiles | OK |
| 52 | user/get-workspace-roles | 5599 | GET /workspace_roles | getWorkspaceRoles | OK |
| 53 | user/get-workspaces | 5701 | GET /me/workspaces | getUserWorkspaces | X-1 |
| 54 | user/update-workspace | 5821 | PUT /workspace/{id} | updateWorkspace | OK |
| 55 | user/upload-workspace-avatar | 5909 | POST /workspace/{id}/avatar | updateWorkspaceAvatar | US-4 |
| 56 | vault/create-vault | 6009 | POST /vault/create | createVault | VA-1, VA-2, X-1 |
| 57 | vault/delete-vault-entries | 6092 | POST /vault/delete-entries | deleteVaultEntries | VA-4, X-1 |
| 58 | vault/download-vault-entry | 6170 | GET /vault/entries/download/{entryId} | getVaultEntryDownload | VA-5, X-1 |
| 59 | vault/get-vault | 6287 | GET /vault | getVault | X-1 |
| 60 | vault/get-vault-entries | 6378 | GET /vault/file-entries | getVaultFileEntries | VA-3, X-1 |
| 61 | vault/move-vault-entries | 6500 | POST /vault/file-entries/move | moveVaultFileEntries | X-1 |
| 62 | vault/update-vault-entry | 6591 | PUT /vault/{entryId} | updateVaultEntry | X-1 |

**Operacje bez strony w dokumentacji (4 z 66):**

| operationId | Metoda i ścieżka | YAML L | Stan |
|---|---|---|---|
| entriesDelete | DELETE /file-entries (`deprecated: true`) | 2059 | tylko Spec, patrz FF-12 |
| getVaultFileEntriesLegacy | GET /vault/entries (`deprecated: true`) | 3477 | tylko Spec, patrz VA-6 |
| updateVaultEntryMethodOverride | POST /vault/{entryId} (`_method=PUT`) | 3707 | tylko Spec, patrz VA-7 |
| getTrackInfo | GET /track/infos/{id} | 3776 | tylko Spec, patrz TR-1 |

Razem: 62 operacje ze stroną + 4 bez strony = 66 operacji ze Spec.

---

## Rozbieżności (Spec vs Docs)

Pogrupowane wg tagów. Przy każdej pozycji: co mówi Spec, co mówi Docs i z którą linią llms-full. Rekomendacje są w sekcji "Wnioski dla implementacji".

### Uploads

**UP-1. POST /uploads: `lastModified` i `fileHash`**
- Spec (YAML L726-743): multipart zawiera tylko `file`, `parentId`, `relativePath`, `workspaceId`. Brak `lastModified` i `fileHash`.
- Docs (L4721-4731): `lastModified` (ms, zapisywane jako `client_last_modified`) i `fileHash` (SHA-256, zapisywane jako `file_hash`, do deduplikacji). Potwierdzają to tip L1980-1984, Key concepts L6937-6938 i L6956-6959.

**UP-2. POST /s3/entries: `lastModified`, `fileHash`, `exifData`**
- Spec (YAML L1476-1521): brak tych trzech pól. Wymagane: `filename`, `size`, `clientName` (L1480-1484).
- Docs (L4412-4424): `lastModified` (ms), `fileHash` (SHA-256), `exifData` (base64 JSON lub raw JSON).

**UP-3. POST /uploads: limit rozmiaru i rekomendacja**
- Spec (YAML L717-743): brak uwagi o rozmiarze.
- Docs (L4696-4700): "recommended only for smaller files"; dla plików >5 MB zalecane presign lub multipart. Uploads guide (L8079-8089): direct upload dla <5 MB. Żadne źródło nie podaje maksymalnego rozmiaru pliku [NIEPOTWIERDZONE].

**UP-4. POST /uploads/validate: `workspaceId`**
- Spec (YAML L777-778 query; L811-814 body, opcjonalny): `workspaceId` w query i w body. Dodatkowo 400 `text/html` dla pustej tablicy (YAML L874-879).
- Docs (L4825-4829 query; L4833-4849 body bez `workspaceId`): tylko query. Brak 400.

**UP-5. POST /uploads i /s3/entries: `parentId` pusty czy null**
- Spec (YAML L732-736): `parentId` `integer`, nullable; "null will upload to root".
- Docs (L4747, L4754, L4778): przykłady wysyłają pusty string (`parentId=` lub `''`), a opis mówi "Use `null` for root" (L4710). Co serwer robi z pustym stringiem [NIEPOTWIERDZONE].

**UP-6. Typ `parentId` w presign i multipart create**
- Spec: `integer`, `format: int64`, nullable (YAML L1395-1400 presign; YAML L1002-1007 multipart create).
- Docs: zwykły `integer`, bez nullable (L4575-4577 presign; L2984-2986 multipart create).

### Multipart Uploads

**MP-1. POST /s3/multipart/get-uploaded-parts: kod 404**
- Spec (YAML L1339-1340): 404 "Upload not found (may have been aborted or completed)".
- Docs (L3076-3194): tylko przykłady 200; brak 404.

### User & Workspaces

**US-1. GET /users/me: `access_token` w odpowiedzi**
- Spec: schemat `User` ma pole `access_token` ("Access token that can be used to authenticate API requests for this user", YAML L4283-4285). `/users/me` zwraca `User` (YAML L44-50).
- Docs (L5236-5249 i L6786-6799): obiekt `user` bez `access_token`.
- Ryzyko: czy endpoint faktycznie zwraca token [NIEPOTWIERDZONE].

**US-2. DELETE /workspace/{id}: metoda HTTP**
- Spec (YAML L363 `delete:`; opis L367-369 "send as POST with `_method=DELETE` query parameter"; parametr `_method` wymagany, enum DELETE, L377-383).
- Docs: nagłówek "DELETE /workspace/{id}" (L5074), ale wszystkie przykłady to POST z `?_method=DELETE` (L5104, L5112-5114, L5129-5130), a notka mówi "you need to send a POST request" (L5150-5152).

**US-3. DELETE /workspace/{id}: 403**
- Spec (YAML L401-402): "Forbidden - user is not the workspace owner", bez treści odpowiedzi.
- Docs (L5144-5148): `{"message": "This action is unauthorized."}`.

**US-4. POST /workspace/{id}/avatar: format i wymagalność**
- Spec (YAML L417-425): `avatar` typu string, bez `required`; opis "Base64 encoded image or multipart form data (TBD)" (L424).
- Docs (L5924-5928): `avatar` wymagany, "Base64 encoded image data"; przykład to data URI `data:image/png;base64,…` (L5945).

### Files and Folders

**FF-1. GET /drive/file-entries: parametry `backup` i `pageId`**
- Spec: `backup` enum 0/1, domyślnie 0 (YAML L1662-1670); `pageId` string, dla wyszukiwania `pageId=search` (YAML L1703-1707).
- Docs (L982-1034): brak `backup` i `pageId`. Jest `folderId` (L1000-1002) i `query` (L1004-1006).

**FF-2. GET /drive/file-entries: serializacja `parentIds`**
- Spec (YAML L1688-1696): `array<int64>`, `explode: false`.
- Docs (L996-998): "array" bez opisu formatu. Konkretna forma w query [NIEPOTWIERDZONE].

**FF-3. GET /file-entries/{entryId}/model vs GET /file-entries/{entryId}**
- Spec: operacji `GET /file-entries/{entryId}` nie ma (YAML L2144-2147 tylko `/model`). Opis w YAML L2149-2151 twierdzi, że wersja bez `/model` zwraca zawartość pliku.
- Docs (L1152-1155): to samo twierdzenie. Brak strony opisującej pobranie zawartości po numerycznym ID; pobieranie jest opisane tylko przez hash (L456-472).

**FF-4. POST /file-entries/hash/check: format `fileHash`**
- Spec (YAML L2305-2309): string, opis "SHA-256 hex digest", bez ograniczenia długości ani wielkości liter.
- Docs (L21-23): "64 lowercase hex characters". Wyszukiwanie działa tylko dla plików wysłanych z hashem (L15-17).

**FF-5. POST /file-entries/{entryId}/metadata: typ `exifData`**
- Spec (YAML L2262-2264): `type: string`. Opis (YAML L2264) dopuszcza też obiekt JSON.
- Docs (L1886-1892): `string | object`; obiekt JSON jest dozwolony.

**FF-6. POST /file-entries/{entryId}/verify-integrity: szczegóły**
- Spec (YAML L2370-2375): `sha256` z `minLength`/`maxLength` 64; brak wzmianki o wielkości liter. 200: `serverHash` jest zawsze w schemacie (YAML L2389-2391), bez uwagi o pominięciu. 403: ogólny opis (YAML L2395-2398).
- Docs: "case-insensitive" (L2130); `serverHash` pomijany, gdy plik nie da się odczytać (L2144); 403 z `{"message":"This action is unauthorized."}` (L2218-2221).

**FF-7. POST /folders: `name` wymagany**
- Spec (YAML L2416-2430): brak listy `required`, więc `name` jest opcjonalny.
- Docs (L237 "name *required*"; 422 z przykładem "The name field is required." L320-328).

**FF-8. POST /file-entries/move: `workspaceId` w body**
- Spec (YAML L2516-2521): `workspaceId` (int64, nullable) w body i w query (L2469-2470).
- Docs (L1696-1704): w body tylko `entryIds` i `destinationId`. `workspaceId` tylko w query (L1690-1694).

**FF-9. POST /file-entries/duplicate: body, opis i nazwy kopii**
- Spec (YAML L2584-2589): `workspaceId` w body. Opis `destinationId` (YAML L2582-2583): "ID of folder specified entries should be moved to". To jest opis skopiowany z move i błędny dla duplicate.
- Docs: kopie w tym samym miejscu z "(copy)" w nazwie (L563; przykład "document (copy).pdf" L638). `destinationId` opcjonalny (L577-579). Brak `workspaceId` w body (L571-579). Spec nic nie mówi o nazwie kopii.

**FF-10. POST /file-entries/restore: typ `entryIds`**
- Spec (YAML L2612-2615): `integer`, `format: int32`. Reszta Spec używa int64.
- Docs (L1794-1796): `integer`.

**FF-11. POST /file-entries/delete: typ `entryIds`**
- Spec (YAML L1815-1821): `oneOf: [string, integer]`.
- Docs (L347-349): `array` bez typów elementów. Czy hash (string) jest przyjmowany [NIEPOTWIERDZONE].

**FF-12. DELETE /file-entries (deprecated)**
- Spec (YAML L2059-2102): `deprecated: true` (L2065); `entryIds` to `array<string>` (L2073-2077).
- Docs: brak strony. Usuwanie opisane tylko przez POST /file-entries/delete (L331-450).

**FF-13. GET /file-backup: parametry i nagłówek**
- Spec: `userId` w query (YAML L1918-1925); `perPage` bez domyślnej wartości (YAML L1926-1932); nagłówek `x-xsrf-token` (YAML L1909).
- Docs (L869-881): `file_id` (wymagany), `workspaceId`, `perPage` z domyślną 15 (L879). Brak `userId` i nagłówka.

**FF-14. POST /entry/convert: kształt odpowiedzi**
- Spec (YAML L2046-2053): odpowiedź `type: object` bez pól, opis "Response body was not captured in the provided HAR (may be large). Shape is best-effort."
- Docs (L152, L202-212): przykład 200 `{status, fileEntry:{id,name,type,mime}}`.

**FF-15. GET /file-entries/download/{hash}: kilka hashy**
- Spec (YAML L2111-2117): pojedynczy `hash`.
- Docs (L465-466 i L472): kilka hashy po przecinku, zwracane jako jeden ZIP.

**FF-16. POST /file-entries/{entryId}/extract: komunikat 422**
- Spec (YAML L2702-2703): "Invalid archive or extraction failed".
- Docs (L758-763): "Invalid archive or wrong password." Pole `password` zgodne w obu (docs L677-679; spec YAML L2668-2672).

**FF-17. GET /users/{userId}/folders: zdublowany parametr i typ `vault`**
- Spec (YAML L628-638): dwa parametry o nazwie `userId` (path i query). `vault` to `integer enum [0,1]` (YAML L644-649).
- Docs (L1574-1588): tylko path `userId`. `vault` to `integer`, opis "Set to 1" (L1586-1588). Brak query `userId`.

**FF-18. FileEntry.file_hash: znaczenie wartości**
- Spec (YAML L4185-4189): "SHA-256 hex digest of the file content, when available".
- Docs (L1194-1201): przed verify-integrity wartość to hash zadeklarowany przez klienta albo `null`. Po synchronizacji desktopowej bywa MD5 (32 znaki). SHA-256 gwarantowany dopiero po verify-integrity. Key concepts (L6935-6938) mówi tylko o SHA-256. Patrz DI-5.

### Sharing

**SH-1. POST /file-entries/{entryId}/share: wymagalność pól**
- Spec (YAML L2721-2741): `requestBody.required: true`, ale `emails` i `permissions` bez `required`.
- Docs (L3715-3727): oba wymagane.

**SH-2. PUT /file-entries/{entryId}/change-permissions: wymagalność pól**
- Spec (YAML L2779-2795): brak `required` (body bez `required: true`).
- Docs (L3619-3627): `userId` i `permissions` wymagane.

**SH-3. POST /file-entries/{entryId}/unshare: `entryId`**
- Spec (YAML L2828-2833): `integer`, jedna wartość.
- Docs (L3818-3825): `string`. "Accepts a single ID or several IDs separated by commas". Przykład ścieżki `/file-entries/123,456/unshare` (L3818-3819).

**SH-4. POST /file-entries/{entryId}/unshare: `userId`**
- Spec (YAML L2839-2842): `integer`.
- Docs (L3829-3832): `integer | string`. Wartość `"me"` usuwa użytkownika z udziału samego siebie, bez wymaganych uprawnień do wpisu.

**SH-5. POST /file-entries/{entryId}/unshare: wymagalność `userId`**
- Spec (YAML L2839-2842): brak `required`.
- Docs (L3829): `*required*`.

### Shareable Links

**SL-1. Nazwy pól POST vs PUT**
- Spec POST (YAML L3001-3009): `expires_at`, `allow_edit`, `allow_download` (snake_case). Spec PUT (YAML L3055-3063): `expiresAt`, `allowEdit`, `allowDownload` (camelCase).
- Docs POST (L2385-2395): snake_case. Docs PUT (L2672-2682): camelCase. Oba źródła są zgodne ze sobą, ale nazwy są niespójne w obrębie API.

**SL-2. `entryId`: typ i opis "ID or hash"**
- Spec (YAML L2957-2963, L2984-2991, L3039-3045, L3096-3102): `integer`, `minimum: 1`. Opis "ID or hash of entry" tylko w GET i POST (YAML L2959, L2986).
- Docs (L2377, L2493, L2553, L2664): "ID or hash". Key concepts (L6925) mówi, że `id` służy do wszystkich `/file-entries/{entryId}`. Patrz DI-6.

**SL-3. PUT: usunięcie hasła**
- Docs (L2670): "New password (or remove by setting to null)".
- Spec (YAML L3051-3053): `password` to string, bez nullable i bez opisu usuwania.

**SL-4. POST: wartości domyślne**
- Docs (L2389-2395): `allow_edit` i `allow_download` domyślnie `false`.
- Spec (YAML L3004-3009): brak `default`.

**SL-5. Treść 404**
- Docs (L2645): "Shareable link not found".
- Spec (YAML L2976-2977 dla GET): "File entry or shareable link not found". Spec PUT (YAML L3081-3082): "Shareable link not found".

### Starring

**ST-1. POST /file-entries/star: wymagalność i typ**
- Spec (YAML L2875-2885): `requestBody.required: true`, `entryIds` bez `required`. Elementy `integer` bez int64.
- Docs (L3900-3902): `entryIds` wymagany.

**ST-2. POST /file-entries/unstar: wymagalność**
- Spec (YAML L2915-2925): jak ST-1.
- Docs (L3980-3982): `entryIds` wymagany.

### Vault

**VA-1. POST /vault/create: `password`**
- Spec (YAML L3347-3370): brak `required`. Opis: "The exact request payload was not captured in the provided HAR files" (L3353-3354) i "fields are best-effort guesses" (L3364).
- Docs (L6018-6022): `password` wymagany. Jednorazowa inicjalizacja (L6016). Ostrzeżenie o utracie danych (L6086-6088).

**VA-2. POST /vault/create: odpowiedź**
- Spec (YAML L3381-3383): `vault` to `type: object, nullable`, bez pól.
- Docs (L6072-6084): obiekt `vault` z `id`, `user_id`, `salt`, `check`, `iv`, `created_at`.

**VA-3. GET /vault/file-entries: `folderId`**
- Spec (YAML L3403-3408): "Folder identifier ... Observed values include "0" and folder-hash-like strings" (hash).
- Docs (L6393-6395): "Folder ID to list" (ID liczbowe).

**VA-4. POST /vault/delete-entries: `deleteForever`**
- Spec (YAML L4489-4501): `boolean`, wymagany, bez ograniczenia do `true`.
- Docs (L6107-6109): "Must be `true` for vault entries". Kosz nie istnieje dla zaszyfrowanych plików (L6166).

**VA-5. GET /vault/entries/download/{entryId}: folder czy plik**
- Spec (YAML L3626-3644): "Get vault entry download information". Opis (YAML L3631-3633): "for a vault entry". Parametr: "Numeric ID of the vault entry". Brak mowy o folderze i rekurencji.
- Docs: tytuł "Download Vault Folder" (L6169-6171). Opis rekurencyjny (L6177-6179). Wyłącznie folder; dla pliku 422 "Entry is not a folder" (L6181-6185, L6274-6279). Przykład 200 dla pliku 111346 (L6226-6271). Sprzeczność w samej dokumentacji, patrz DI-1.

**VA-6. GET /vault/entries (legacy alias)**
- Spec (YAML L3477-3485): `deprecated: true`, "Deprecated alias of `GET /vault/file-entries`".
- Docs: brak strony i wzmianki. Istnieje tylko `/vault/file-entries` (L6378-6498).

**VA-7. POST /vault/{entryId} (method override)**
- Spec (YAML L3707-3741): operacja z `_method=PUT` (YAML L3724-3728) i nagłówkiem `x-http-method-override` (YAML L4575-4582).
- Docs: brak. Jest tylko PUT /vault/{entryId} (L6590-6683).

### Notes

**NT-1. POST /notes/create: wymagalność pól**
- Spec (YAML L578-590): `requestBody.required: true`, ale `title` i `body` bez `required`.
- Docs (L3353-3359): oba wymagane. 422 z przykładem (L3427-3434).

### Tracking

**TR-1. GET /track/infos/{id} vs GET /track/infos/{entryId}**
- Spec getTrackInfo (YAML L3776-3824): `id` = "ID of the tracking info". Odpowiedź: `{id, file_entry_id, views:[{ip, user_agent, viewed_at}]}`.
- Spec getTrackingStats (YAML L3933-3970): `entryId` (plik). Odpowiedź: `{status, views:[TrackingEvent]}`.
- Docs: tylko strona `/track/infos/{entryId}` (L4159-4281). Brak strony getTrackInfo.

**TR-2. GET /track/infos/{entryId}: 404 i format daty**
- Spec (YAML L3969-3970): 404 "File not found or not tracked". Format `date`: `'2025-12-28 06:42:58'` (YAML L4007-4009).
- Docs (L4159-4281): brak 404. Przykłady daty w tym samym formacie, niezgodnym z ISO (L4141, L4263). Pole `viewed_at` w getTrackInfo jest ISO (YAML L3814-3816).

**TR-3. GET /track/all: pola zdarzeń**
- Spec (YAML L3996-4020): `TrackingEvent` zawiera `file_id`, `location`, `user_id`, `email`.
- Docs (L4137-4143): przykład zdarzenia ma tylko `id`, `ip`, `date`, `action`.

**TR-4. POST /track/setTracked: nagłówek i notka**
- Spec (YAML L3836): `x-xsrf-token`. Opis (YAML L3832-3834): "Observed as `POST /track/setTracked` from the Drive UI".
- Docs (L4288-4316): brak nagłówka i brak notki o obserwacji z UI.

### Cross-cutting (X)

**X-1. Nagłówek `x-xsrf-token`**
- Spec: opcjonalny nagłówek w 17 operacjach. W YAML jest 19 wystąpień: 17 referencji plus 2 definicje w components (YAML L4555-4562).
- Lista 17 operacji: GET /me/workspaces; POST /workspace; GET /users/{userId}/folders; GET /file-backup; POST /entry/convert; GET /folders/{folderId}/count; GET /folders/{folderHash}/path; GET /vault; POST /vault/create; GET /vault/file-entries; GET /vault/entries; POST /vault/file-entries/move; POST /vault/delete-entries; GET /vault/entries/download/{entryId}; PUT /vault/{entryId}; POST /vault/{entryId}; POST /track/setTracked.
- Docs: zero wzmianek o CSRF lub `x-xsrf-token`. Jedyna wzmianka to "CSRF" w OAuth `state` (L7322). Autoryzacja to `Authorization: Bearer` (L2246-2250, L6693-6697, L6756-6761).

**X-2. `workspaceId`: query czy body**
- Spec ma `workspaceId` w body (a często też w query) dla: POST /uploads/validate (YAML L811-814), POST /file-entries/move (YAML L2516-2521), POST /file-entries/duplicate (YAML L2584-2589), POST /entry/getAvailableName (YAML L911-914), POST /s3/multipart/create (YAML L998-1001), POST /s3/simple/presign (YAML L1391-1394), POST /s3/entries (YAML L1518-1521), POST /file-entries/hash/check (YAML L2310-2313).
- Opis `WorkspaceId` (YAML L4571-4574) mówi, że web client dubluje wartość w query, ale nie precyzuje, która wygrywa przy konflikcie.
- Docs podają workspaceId tylko w query dla move (L1690-1694), duplicate (L565-569), validate (L4825-4829), convert (L130-134), folders (L231-233) i extract (L665-669). W body dla getAvailableName (L786-788) i hash/check (L25-27).

**X-3. Paginacja: nazwy i wartości domyślne**
- Nazwy: `perPage` w GET /drive/file-entries, GET /track/all i GET /file-backup. `per_page` w GET /notifications (Spec YAML L3240-3245; Docs L5270). Parametr strony `page` jest wszędzie, domyślnie 1.
- Odpowiedzi: Spec dla /notifications ma `per_page`, `from`, `to`, `next_page`, `prev_page` (YAML L3260-3284). Docs (L5337-5359) mają `from`/`to`, bez `next_page`/`prev_page`.
- Domyślne `perPage`: 50 (drive, YAML L1635-1641; Docs L988), 15 (track/all, YAML L3900-3905; Docs L4061; file-backup Docs L879), 10 dla notifications (YAML L3242-3245; Docs L5270). Ogólny opis paginacji mówi "perPage default 50" (Docs L2294-2301), co nie zgadza się z endpointami o innych domyślnych.

**X-4. Format błędu 422: stringi czy tablice**
- Spec: `ValidationError.errors` to obiekt z wartościami `string` (YAML L4365-4383).
- Docs: większość przykładów 422 ma `errors.pole` jako string (L325-327, L3431-3432, L3797-3801, L4808-4810, L5064-5066). Strona errors pokazuje tablice (L7074-7075). Patrz DI-4.

**X-5. Kody 429 i 500**
- Spec: brak odpowiedzi 429 i 500 we wszystkich operacjach.
- Docs: 429 w intro (L2330), w tabeli statusów (L7042) i w przykładzie ponowienia (L7127-7146). 500 w intro (L2292) i errors (L7043). Liczbowe limity są tylko dla OAuth (L7519-7526). Dla Data API: "A much higher, general limit" bez liczby, w sekcji OAuth (L7524). Limit liczbowy dla API danych nie jest podany w żadnym źródle [NIEPOTWIERDZONE].

**X-6. Formaty dat i czasu**
- Większość pól: ISO 8601 z mikrosekundami (np. `2025-12-18T18:39:07.000000Z`, Docs L1233-1243, Spec YAML L4043-4045).
- Wyjątki bez ISO: `date` zdarzeń śledzenia "2025-12-28 06:42:58" (Docs L4141; Spec YAML L4007-4009) oraz `joined_at` "2025-12-18 18:39:07" (YAML L106).
- `client_last_modified` i `lastModified` to epoch w milisekundach (Docs L1239-1243, L1877-1884; YAML L4215-4220, L2257-2261). Docs ostrzega przed sekundami w Pythonie (L1948-1949).
- `expires_at` to ISO (Docs L2385-2387, L2413; YAML L3001-3003).

**X-7. `id` vs `hash`: które endpointy przyjmują hash**
- Key concepts (Docs L6923-6926): `id` dla wszystkich `/file-entries/{entryId}`, metadata i integrity. `hash` dla linków, pobierania i ścieżek folderów.
- Zgodne: `/file-entries/download/{hash}` (YAML L2104-2117), `/folders/{folderHash}/path` (YAML L3177-3183), `/file-entries/{entryId}/metadata` tylko numeryczne (YAML L2250), `/verify-integrity` numeryczne (YAML L2355-2360).
- Niezgodne: shareable-link (SL-2), unshare (SH-3), vault folderId (VA-3), delete `entryIds` (FF-11).
- Nie wiadomo, które inne endpointy przyjmują hash [NIEPOTWIERDZONE].

**X-8. Trasy opisane w dokumentacji, których nie ma w Spec**
- `GET /drive/app-folder` (Docs L7233; strona app-folder L7216-7281).
- Sync API `/sync/…` (scopes L7693-7702; app-folder L7261).
- `POST /file-entries/download-urls`, `POST /file-entries/sync-info` (scopes L7689).
- `/user/storage-breakdown` (scopes L7682), `/me/workspace-permissions` (L7677), `/workspace/join/…` (L7690).
- `/file-entries/{id}/restrictions`, `/file-entries/{id}/email-recipients`, `/file-entries/{id}/sync-tags` (scopes L7674-7676).
- Stara ścieżka `GET /cli/loggedUser` (L5167) w notatce o przestarzałym przykładzie.
- Zasoby sign, whiteboards, file requests, contacts, analytics (scopes L7672-7682). W Spec są tylko `track` i `notifications`.
- OAuth: `/oauth/authorize`, `/oauth/token`, `/oauth/revoke` (L7592-7596). To inny kontrakt niż OpenAPI.

**X-9. Limity rozmiaru i równoległości**
- Próg multipart 5 MB (5 242 880 B): Spec YAML L958-963 i L1348-1354; Docs L2948 i L8137.
- Rozmiar części ~5 MB: Spec YAML L1070-1072; Docs L3073.
- Równoległość 8: Spec YAML L1075; Docs L3209.
- Presign ważny 3600 s: Spec YAML L1349; Docs L4583.
- Maksymalnego rozmiaru pliku nie podaje żadne źródło [NIEPOTWIERDZONE].

---

## Sprzeczności w specyfikacji

Są to niespójności wewnątrz `openapi-2026-12-07.yaml`. Pozycje z tym samym problemem co w Rozbieżnościach odsyłają do ich ID.

- **SP-1. DELETE /workspace/{id}:** metoda w ścieżce to DELETE (YAML L363), ale opis każe wysłać POST z `_method=DELETE` (YAML L367-369). Parametr `_method` jest wymagany (YAML L377-383). Zob. US-2.
- **SP-2. Dwie ścieżki GET /track/infos/{…}:** `{id}` (YAML L3776) i `{entryId}` (YAML L3933) mają ten sam kształt URL, ale inne znaczenie parametru i inne odpowiedzi. Zob. TR-1.
- **SP-3. Operacje deprecated bez spójnego wskazania zastępstwa:** `DELETE /file-entries` (YAML L2063-2065) i `GET /vault/entries` (YAML L3481-3483). Zob. FF-12, VA-6.
- **SP-4. Nazwy pól shareable-link:** POST snake_case (YAML L3001-3009), PUT camelCase (YAML L3055-3063). Zob. SL-1.
- **SP-5. `entryId` typu integer z opisem "ID or hash":** YAML L2957-2963 vs L2959 i L2986. Zob. SL-2.
- **SP-6. Opis `destinationId` w duplicate skopiowany z move:** YAML L2582-2583. Zob. FF-9.
- **SP-7. Pola bez źródła zapisu:** `FileEntry.file_hash` (YAML L4185-4189) i `client_last_modified` (YAML L4215-4220) są w schemacie odpowiedzi, ale żaden endpoint zapisu w Spec nie przyjmuje `fileHash` ani `lastModified` (YAML L717-743, L1476-1521). Zob. UP-1, UP-2, FF-18.
- **SP-8. Oznaczenia niepewności w Spec:** "not captured in the provided HAR" (YAML L2053 i L3353-3354), "best-effort guesses" (YAML L3364), "(TBD)" (YAML L424), "Observed as … from the Drive UI" (YAML L3832-3834), "Observed values include" (YAML L3399 i L3405). Pola opisane tak są niepotwierdzone. Zob. VA-1, FF-14, US-4, TR-4, VA-3.
- **SP-9. Zdublowany parametr `userId`:** w path i w query w jednej operacji (YAML L628-638). Zob. FF-17.
- **SP-10. Różne typy `entryIds`:** `restore` używa int32 (YAML L2612-2615), reszta int64 (np. YAML L1694-1696, L2507-2509). Zob. FF-10.
- **SP-11. `exifData`:** schemat to string (YAML L2262-2264), a opis dopuszcza obiekt. Zob. FF-5.
- **SP-12. Przykład `FileEntry.url`:** "secure/uploads/3260" (YAML L4176-4179), a Docs mówi "api/v1/file-entries/{id}" (L1223-1225, L1300).
- **SP-13. Token w odpowiedzi `/users/me`:** `User.access_token` (YAML L4283-4285), a `/users/me` zwraca `User` (YAML L44-50). Zob. US-1.
- **SP-14. Inna forma błędu przy walidacji uploadu:** 400 jako `text/html` z `type: string` (YAML L874-879), podczas gdy reszta błędów 422 to JSON `ValidationError`.
- **SP-15. Body wymagane, pola nie:** `requestBody.required: true` bez wymaganych pól w operacjach share (YAML L2721-2724), notes/create (YAML L578-579), star (YAML L2876), unshare (YAML L2834-2835). Zob. SH-1, NT-1, ST-1, SH-5.
- **SP-16. Enum typu w filtrze vs schemacie:** filtr `type` w `/drive/file-entries` nie ma `file` (YAML L1681-1687), a `FileEntry.type` ma (YAML L4190-4199). [NIEPOTWIERDZONE] czy to zamierzone.
- **SP-17. Nagłówek override i `_method` w jednej operacji:** `POST /vault/{entryId}` wymaga `_method=PUT` w query (YAML L3724-3728) i nagłówka `x-http-method-override` (YAML L3716). Zob. VA-7.

---

## Sprzeczności w dokumentacji

Są to niespójności wewnątrz `llms-full-2026-12-07.txt`.

- **DI-1. Download vault: folder czy plik.** Strona mówi, że działa tylko dla folderów i zwraca 422 dla pliku (L6181-6185, L6274-6279). Przykład 200 pokazuje plik 111346 (L6226-6271). Zob. VA-5.
- **DI-2. Delete workspace: DELETE czy POST.** Nagłówek mówi DELETE (L5074), wszystkie przykłady używają POST (L5104-5130), a notka mówi, że trzeba wysłać POST (L5150-5152).
- **DI-3. 401 na `/users/me`.** Strona get-logged-user pokazuje `"Authentication required."` (L5251-5254). Strona authentication (L6807-6810), errors (L7049-7052) i tabela błędów OAuth (L7487) pokazują `"Unauthenticated."`.
- **DI-4. Format błędów 422.** Errors (L7074-7075) pokazuje tablice w `errors`. Pozostałe strony pokazują stringi (L325-327 i inne). Zob. X-4.
- **DI-5. `file_hash`.** Key concepts (L6935-6938): SHA-256 ustawiany przy uploadzie lub verify. Get file entry (L1194-1201): wartość zadeklarowana przez klienta lub MD5 po sync, a SHA-256 dopiero po verify. Zob. FF-18.
- **DI-6. `id` vs "ID or hash".** Key concepts (L6925): `id` dla wszystkich `/file-entries/{entryId}`. Strony shareable-link (L2377, L2493, L2553, L2664): "ID or hash". Zob. SL-2.
- **DI-7. Przykłady w uploads guide bez nagłówka Authorization i z ścieżkami względnymi.** Przykłady `fetch('/s3/simple/presign')`, `fetch('/s3/entries')` i `fetch('/uploads/validate')` nie mają nagłówka `Authorization` (L8111-8118, L8128-8132, L8168-8180). To błąd w przykładach, nie zachowanie API.

---

## Wnioski dla implementacji

### Reguły ogólne

1. **Metody i ścieżki:** przyjąć Spec (66 operacji). Zgodne z Docs, z dwoma wyjątkami: DELETE /workspace (US-2) i dwie ścieżki GET /track/infos (TR-1).
2. **Pola request body i query:** wysyłać to, co pokazują przykłady w Docs (curl, JS, Python). Wymagalność w schemacie MCP ustawić według Docs, bo Spec jest tu luźniejszy. Serwer i tak zwróci 422.
3. **Pola oznaczone w Spec jako best-effort, TBD, not captured lub observed:** traktować jako niepotwierdzone. Używać ich tylko po teście na żywym API.
4. **Pola tylko w Docs** (`lastModified`, `fileHash`, `exifData` przy uploadzie): przyjąć Docs (to oficjalny opis z przykładami), ale oznaczyć jako wymagające testu, bo Spec ich nie zna.
5. **`x-xsrf-token`:** nie wysyłać. Docs mówią tylko o Bearer. Sprawdzić na żywym API, czy zapisy działają bez tego nagłówka.
6. **`id` vs `hash`:** domyślnie numeryczne `id`. Hash tylko tam, gdzie Docs lub Spec tego wprost wymagają (download, ścieżki folderów). Wyjątki w X-7.
7. **Niepewne rekordy zapisu** (np. tworzenie vault, konwersja): nie testować na koncie użytkownika bez zgody. Test tylko na koncie testowym, po zgodzie.

### Rozstrzygnięcia dla każdej rozbieżności

| ID | Przyjąć za prawdę | Sprawdzić na żywym API |
|---|---|---|
| UP-1 | Docs (`lastModified` ms, `fileHash` SHA-256) | Czy /uploads zapisuje `client_last_modified` i `file_hash`; jaki format zwraca |
| UP-2 | Docs | Czy /s3/entries akceptuje i zapisuje `lastModified`, `fileHash`, `exifData` |
| UP-3 | Docs jako zalecenie, bez twardego limitu w MCP | Maksymalny rozmiar przy /uploads (tylko za zgodą, na pliku testowym) |
| UP-4 | Query i body razem (Spec); w MCP wysyłać w query | Konflikt query vs body; czy 400 dla pustej tablicy `files` |
| UP-5 | Pominąć `parentId` (zamiast pustego stringa) | Co robi serwer z `parentId=` i z brakiem pola (root?) |
| UP-6 | Spec (int64, nullable) | Akceptowanie `null` w presign i multipart |
| MP-1 | Spec (404 możliwe) | Kod odpowiedzi po abort i po complete |
| US-1 | Nie zakładać, że token jest w odpowiedzi; nie logować go | Czy `/users/me` zwraca pole `access_token` |
| US-2 | Docs: wysyłać POST z `?_method=DELETE` | Czy bezpośredni DELETE działa; czy POST z `_method` działa |
| US-3 | Docs (komunikat 403) | Brak działania; tylko obsługa kodu 403 |
| US-4 | Docs: JSON, `avatar` jako data URI, wymagany | Czy multipart jest akceptowany |
| FF-1 | Spec: `backup`, `pageId` opcjonalne | Działanie `pageId=search` i `backup=0/1` |
| FF-2 | Spec (`explode: false`) | Serializacja `parentIds` (przecinki czy powtórzenia) |
| FF-3 | Nie implementować GET /file-entries/{id} bez potwierdzenia; używać /download/{hash} | Czy GET /file-entries/{id} zwraca treść |
| FF-4 | Docs (64 hex, małe litery), walidacja w MCP | Czy duże litery są akceptowane |
| FF-5 | Wysyłać string (base64 lub JSON string) | Czy obiekt JSON w `exifData` jest przyjmowany |
| FF-6 | Docs (case-insensitive; `serverHash` pominięty przy błędzie) | Wielkość liter w `sha256`; skutek uboczny nadpisania `file_hash` |
| FF-7 | Docs: `name` wymagany (walidacja w MCP) | POST /folders bez `name` zwraca 422 |
| FF-8 | Query (Spec i Docs); body pominąć | Czy body `workspaceId` bywa wymagane lub konfliktowe |
| FF-9 | Docs: `destinationId` opcjonalny, bez body `workspaceId`; kopie "(copy)" | Nazwa kopii i lokalizacja domyślna |
| FF-10 | Int (int64 w praktyce) | Niski priorytet |
| FF-11 | Liczby (ID); hash tylko po teście | Czy string hash działa w /file-entries/delete |
| FF-12 | Nie używać DELETE /file-entries; używać POST /file-entries/delete | Czy deprecated endpoint w ogóle działa (niski priorytet) |
| FF-13 | Docs (`file_id`, `workspaceId`, `perPage` 15); pominąć `userId` | Czy `userId` jest wymagane |
| FF-14 | Nie polegać na kształcie; traktować jako nieznany | Odpowiedź konwersji (np. JPEG do PNG) |
| FF-15 | Pojedynczy hash | Czy lista po przecinku daje ZIP |
| FF-16 | Docs (komunikat); 422 traktować jako błędne hasło lub archiwum | Brak działania; obsługa kodu |
| FF-17 | `userId` w path; query `userId` pominąć | Czy query `userId` jest potrzebne |
| FF-18 | `file_hash` jako niezaufany do czasu verify-integrity | Długość `file_hash` (32 czy 64) na kilku wpisach |
| SH-1 | Docs: `emails` i `permissions` wymagane | Czy share bez `permissions` daje 422 |
| SH-2 | Docs: `userId` i `permissions` wymagane | Czy change-permissions bez `userId` daje 422 |
| SH-3 | Spec: pojedynczy numeryczny `entryId`; comma tylko po teście | Czy `/file-entries/123,456/unshare` działa |
| SH-4 | Docs: `userId` integer lub `"me"` | Czy `"me"` działa |
| SH-5 | Docs: `userId` wymagany | Czy unshare bez `userId` daje 422 |
| SL-1 | Metoda: POST snake_case, PUT camelCase | Czy PUT akceptuje snake_case i odwrotnie (ignorowanie pól) |
| SL-2 | Spec: numeryczny `entryId`; hash tylko po teście | Czy GET shareable-link działa z hashem |
| SL-3 | Docs: `null` usuwa hasło | Czy `password: null` usuwa hasło |
| SL-4 | Nie wysyłać domyślnych `false` przy braku wartości; wysyłać jawnie | Wartości domyślne zwracane w odpowiedzi |
| SL-5 | Obsługa 404 ogólna | Niski priorytet |
| ST-1 | Docs: `entryIds` wymagany | Czy star bez `entryIds` daje 422 |
| ST-2 | Docs: `entryIds` wymagany | Jak ST-1 |
| VA-1 | Docs (`password` wymagany); nie tworzyć vault na koncie użytkownika | Tylko na koncie testowym i po zgodzie |
| VA-2 | Docs (obiekt `vault`) | Kształt odpowiedzi na koncie testowym |
| VA-3 | Docs: `folderId` jako ID; Spec mówi hash, więc przetestować oba | Obie formy w /vault/file-entries |
| VA-4 | Wysyłać `deleteForever: true` | Czy `false` jest odrzucane |
| VA-5 | Docs (folder); nie wywoływać na plikach | Czy dla pliku zwraca 200 czy 422 |
| VA-6 | Nie używać | Niski priorytet |
| VA-7 | Nie wysyłać override; używać PUT | Czy `x-http-method-override` jest wymagany |
| NT-1 | Docs: `title` i `body` wymagane | Czy create z pustym body daje 422 |
| TR-1 | Używać tylko `/track/infos/{entryId}` (Docs) | Co zwraca `/track/infos/{id}` |
| TR-2 | Obsługa 404 i daty jako string bez zakładania ISO | Format daty w odpowiedzi |
| TR-3 | Pola zdarzeń jako opcjonalne | Pełny zestaw pól w TrackingEvent |
| TR-4 | Nie wysyłać `x-xsrf-token` | Czy setTracked działa bez CSRF |
| X-1 | Nie wysyłać `x-xsrf-token`; używać `Authorization: Bearer` | Wybrane operacje z X-1 bez nagłówka (np. GET /vault, POST /workspace) |
| X-2 | Query dla wszystkich; body tylko tam, gdzie Docs go pokazują | Konflikt query vs body (move, duplicate, validate) |
| X-3 | Nazwy per endpoint wg Spec; wartości domyślne wg Docs | Domyślne `perPage` i `per_page` w odpowiedziach |
| X-4 | Obsługa obu formatów błędu (string i tablica) | Kształt 422 dla /folders bez `name` |
| X-5 | Obsługa 429 i 5xx z backoff; bez twardych limitów liczbowych | Czy 429 zwraca nagłówek `Retry-After` [NIEPOTWIERDZONE] |
| X-6 | Parsować daty elastycznie; `lastModified` w ms | Format `client_last_modified` i `captured_at` w odpowiedziach |
| X-7 | Numeryczne `id` domyślnie; wyjątki z listy | Które endpointy przyjmują hash (poza listą) |
| X-8 | Nie implementować narzędzi dla tras spoza Spec bez osobnego researchu | Zakres tokenu PAT dla sync i app-folder |
| X-9 | Nie wymuszać limitu rozmiaru poza progiem 5 MB | Maksymalny rozmiar pliku (tylko za zgodą, na pliku testowym) |

**Sprzeczności w specyfikacji (SP-1 do SP-17)** rozstrzygają się przez wyżej wymienione ID. Dla SP-7 i SP-8 przyjąć, że pola są niepotwierdzone, dopóki test nie potwierdzi.

**Sprzeczności w dokumentacji (DI-1 do DI-7):**
- DI-1 (vault download): folder-only, zgodnie z ostrzeżeniem i opisem błędu 422. Sprawdzić na żywym API.
- DI-2 (delete workspace): POST z `_method=DELETE`, zgodnie z przykładami i notką.
- DI-3 (401): traktować jako dowolny komunikat; obsługiwać po kodzie 401, nie po treści.
- DI-4 (422): obsługiwać oba formaty (zob. X-4).
- DI-5 (file_hash): zob. FF-18.
- DI-6 (id vs hash): zob. SL-2.
- DI-7 (uploads guide): przykłady do poprawki. Nagłówek `Authorization` jest wymagany wszędzie poza PUT na presigned URL.

### Najważniejsze dla implementacji (top 5)

1. **UP-1, UP-2 (lastModified, fileHash, exifData przy uploadzie):** tylko w Docs. Bez nich sync i deduplikacja nie działają. Pierwszy test na żywym API.
2. **SH-3, SH-4 (unshare):** Docs dopuszczają comma-separated ID i `"me"`, Spec tylko integer. Przyjąć pojedynczy numeryczny `entryId`, `userId` integer lub `"me"`.
3. **US-2 (DELETE /workspace):** wysyłać POST z `?_method=DELETE` wg Docs. Spec mówi DELETE, więc test obowiązkowy.
4. **SL-1 (shareable-link):** POST snake_case, PUT camelCase. Mapowanie w MCP per metoda, nie wspólny schemat. **Rozstrzygnięte 2026-12-22:** działa tylko camelCase, także w POST ([12](12-weryfikacja-na-zywo.md)).
5. **VA-5 i TR-1 (vault download, track/infos):** vault download tylko dla folderów wg Docs. Track: używać `/track/infos/{entryId}`, nie `{id}`.

---

## Zakres i ograniczenia przeglądu

- Porównanie wykonane ręcznie przez czytanie całego YAML i stron llms-full. Drobne różnice w pojedynczych przykładach mogły zostać pominięte. Lista jest kompletna pod względem parametrów, pól body, wymagalności, typów, metod i ścieżek.
- Liczbę 6685 linii z zlecenia zastąpiono faktyczną 8184 linią llms-full. Numery linii w tym raporcie pochodzą z pliku faktycznego.
- Brak zapytań do API. Wszystkie wnioski oznaczone [NIEPOTWIERDZONE] wymagają sprawdzenia na koncie testowym, po zgodzie użytkownika.
