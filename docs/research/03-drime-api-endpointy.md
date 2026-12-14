# Katalog operacji z OpenAPI (66)

Wygenerowane skryptem z `snapshots/openapi-2026-12-07.yaml` (2026-12-07). Pełne parametry każdej operacji:
[snapshots/openapi-ops-dump-2026-12-07.txt](snapshots/openapi-ops-dump-2026-12-07.txt).
Rozbieżności z dokumentacją stron: [07-docs-vs-openapi.md](07-docs-vs-openapi.md).

- **Zakres**: wyliczony z reguł strony zakresów ([02](02-drime-api-przeglad.md) §3). Token „All” ma wszystkie.
- **Klasa**: `odczyt` (bez skutków), `zapis` (zmienia dane, odwracalne), `NISZCZĄCA` (usuwa lub trudno odwracalna).
  Klasa steruje potwierdzaniem w MCP (operacje NISZCZĄCE wymagają jawnego potwierdzenia).

| Metoda | Ścieżka | operationId | Opis | Zakres (scope) | Klasa | Uwagi |
|---|---|---|---|---|---|---|
| | **User & Workspaces** | | | | | |
| `GET` | `/users/me` | `getLoggedUser` | Get logged-in user information | (każdy token) | odczyt |  |
| `GET` | `/me/workspaces` | `getUserWorkspaces` | Get user workspaces | workspaces.read | odczyt |  |
| `GET` | `/user/space-usage` | `getSpaceUsage` | Get user space usage | analytics.read | odczyt |  |
| `POST` | `/workspace` | `createWorkspace` | Create a new workspace | workspaces.write | zapis |  |
| `GET` | `/workspace/{id}` | `getWorkspace` | Get workspace details | workspaces.read | odczyt |  |
| `PUT` | `/workspace/{id}` | `updateWorkspace` | Update workspace | workspaces.write | zapis |  |
| `DELETE` | `/workspace/{id}` | `deleteWorkspace` | Delete workspace | workspaces.write | NISZCZĄCA | method spoofing |
| `POST` | `/workspace/{id}/avatar` | `updateWorkspaceAvatar` | Upload workspace avatar | workspaces.write | zapis |  |
| `GET` | `/workspace_roles` | `getWorkspaceRoles` | Get available workspace roles | workspaces.read | odczyt |  |
| `GET` | `/workspace_files` | `getWorkspaceFiles` | Get workspace file stats | workspaces.read | odczyt |  |
| `GET` | `/notifications` | `getNotifications` | Get user notifications | notifications.read (brak w liście uprawnień tokenu osobistego) | odczyt |  |
| | **Notes** | | | | | |
| `GET` | `/notes` | `getNotes` | Get all notes | BRAK w tabeli zakresów [DO SPRAWDZENIA] | odczyt |  |
| `GET` | `/getNote/{id}` | `getNote` | Get a single note | BRAK w tabeli zakresów [DO SPRAWDZENIA] | odczyt |  |
| `POST` | `/notes/create` | `createNote` | Create a new note | BRAK w tabeli zakresów [DO SPRAWDZENIA] | zapis |  |
| | **Files and Folders** | | | | | |
| `GET` | `/users/{userId}/folders` | `getUserFolders` | Get all folders for a user | folders.read | odczyt |  |
| `POST` | `/entry/getAvailableName` | `getAvailableName` | Get an available alternative filename | files.write | odczyt |  |
| `GET` | `/drive/file-entries` | `indexEntry` | Get file entries | files.read | odczyt |  |
| `POST` | `/file-entries/delete` | `deleteEntries` | Delete entries (move to trash or delete permanently) | files.write | NISZCZĄCA |  |
| `GET` | `/file-entry-tags` | `getFileEntryTags` | Search or get file entry tags | tags.read | odczyt |  |
| `GET` | `/file-backup` | `getFileBackupHistory` | Get file backup history | files.read | odczyt |  |
| `POST` | `/entry/convert` | `convertEntry` | Convert a file by URL | files.write | zapis |  |
| `DELETE` | `/file-entries` | `entriesDelete` | Move entries to trash or delete permanently (deprecated - use POST /file-entries/delete) | files.write | NISZCZĄCA | przestarzałe |
| `GET` | `/file-entries/download/{hash}` | `downloadFileByHash` | Download a file or folder by hash | files.read | odczyt |  |
| `GET` | `/file-entries/{entryId}/model` | `getEntry` | Get a single file entry by ID | files.read | odczyt |  |
| `PUT` | `/file-entries/{entryId}` | `entryUpdate` | Update an existing file entry | files.write | zapis |  |
| `POST` | `/file-entries/{entryId}/metadata` | `setEntryMetadata` | Set file metadata (modification time, EXIF, Live Photo) | files.write | zapis |  |
| `POST` | `/file-entries/hash/check` | `checkFileHash` | Check if a file with a given content hash exists (deduplication) | files.read | odczyt |  |
| `POST` | `/file-entries/{entryId}/verify-integrity` | `verifyFileIntegrity` | Verify stored file content against a SHA-256 hash | files.write | odczyt |  |
| `POST` | `/folders` | `createFolder` | Create a new folder | folders.write | zapis |  |
| `POST` | `/file-entries/move` | `entriesMove` | Move specified entries to a different folder | files.write | zapis |  |
| `POST` | `/file-entries/duplicate` | `entriesCopy` | Duplicate specified entries | files.write | zapis |  |
| `POST` | `/file-entries/restore` | `entriesRestore` | Restore file entries from trash to original folder | files.write | zapis |  |
| `POST` | `/file-entries/{entryId}/extract` | `extractArchive` | Extract a ZIP archive | files.write | zapis |  |
| `GET` | `/folders/{folderId}/count` | `getFolderCount` | Get count of items in a folder | folders.read | odczyt |  |
| `GET` | `/folders/{folderHash}/path` | `getFolderPath` | Get folder path hierarchy | folders.read | odczyt |  |
| | **Uploads** | | | | | |
| `POST` | `/uploads` | `upload` | Upload a file to Drime Cloud | files.write | zapis |  |
| `POST` | `/uploads/validate` | `validateUpload` | Validate files before upload (duplicate detection) | files.write | odczyt |  |
| `POST` | `/s3/simple/presign` | `getPresignedUrl` | Get a presigned URL for simple S3 upload | files.write | zapis |  |
| `POST` | `/s3/entries` | `createS3Entry` | Create file entry after S3 upload | files.write | zapis |  |
| | **Multipart Uploads** | | | | | |
| `POST` | `/s3/multipart/create` | `createMultipartUpload` | Initialize a multipart upload | files.write | zapis |  |
| `POST` | `/s3/multipart/batch-sign-part-urls` | `batchSignPartUrls` | Get signed URLs for uploading parts | files.write | zapis |  |
| `POST` | `/s3/multipart/complete` | `completeMultipartUpload` | Complete a multipart upload | files.write | zapis |  |
| `POST` | `/s3/multipart/abort` | `abortMultipartUpload` | Abort a multipart upload | files.write | NISZCZĄCA |  |
| `POST` | `/s3/multipart/get-uploaded-parts` | `getUploadedParts` | List already uploaded parts | files.write | odczyt |  |
| | **Sharing** | | | | | |
| `POST` | `/file-entries/{entryId}/share` | `shareEntry` | Share file or folder with specified users | sharing.write | zapis |  |
| `PUT` | `/file-entries/{entryId}/change-permissions` | `changePermissions` | Change permissions user has for shared entries | sharing.write | zapis |  |
| `POST` | `/file-entries/{entryId}/unshare` | `unshareEntry` | Unshare file or folder with specified user | sharing.write | zapis |  |
| | **Starring** | | | | | |
| `POST` | `/file-entries/star` | `starEntries` | Mark specified entries as starred | files.write | zapis |  |
| `POST` | `/file-entries/unstar` | `unstarEntries` | Unmark specified entries as starred | files.write | zapis |  |
| | **Shareable Links** | | | | | |
| `GET` | `/file-entries/{entryId}/shareable-link` | `getShareableLink` | Retrieve shareable link for specified entry | sharing.read | odczyt |  |
| `POST` | `/file-entries/{entryId}/shareable-link` | `createShareableLink` | Create new shareable link for specified entry | sharing.write | zapis |  |
| `PUT` | `/file-entries/{entryId}/shareable-link` | `updateShareableLink` | Update shareable link details | sharing.write | zapis |  |
| `DELETE` | `/file-entries/{entryId}/shareable-link` | `deleteShareableLink` | Delete shareable link by ID | sharing.write | NISZCZĄCA |  |
| | **Vault** | | | | | |
| `GET` | `/vault` | `getVault` | Get user vault information | vault.read | odczyt |  |
| `POST` | `/vault/create` | `createVault` | Create or initialize vault | vault.write | zapis | odczytane z ruchu web [niepewne] |
| `GET` | `/vault/file-entries` | `getVaultFileEntries` | Get vault file entries | vault.read | odczyt |  |
| `GET` | `/vault/entries` | `getVaultFileEntriesLegacy` | Get vault file entries (legacy alias) | vault.read | odczyt | przestarzałe |
| `POST` | `/vault/file-entries/move` | `moveVaultFileEntries` | Move vault entries to another folder | vault.write | zapis |  |
| `POST` | `/vault/delete-entries` | `deleteVaultEntries` | Delete vault entries | vault.write | NISZCZĄCA |  |
| `GET` | `/vault/entries/download/{entryId}` | `getVaultEntryDownload` | Get vault entry download information | vault.read | odczyt |  |
| `PUT` | `/vault/{entryId}` | `updateVaultEntry` | Update a vault entry | vault.write | zapis |  |
| `POST` | `/vault/{entryId}` | `updateVaultEntryMethodOverride` | Update a vault entry (method override) | vault.write | zapis | method spoofing |
| | **Tracking** | | | | | |
| `GET` | `/track/infos/{id}` | `getTrackInfo` | Get tracking information for a sent file | track.read | odczyt |  |
| `POST` | `/track/setTracked` | `setTracked` | Set tracked flag for a file | track.write | zapis | odczytane z ruchu web [niepewne] |
| `GET` | `/track/all` | `getTrackedFiles` | List all tracked files | track.read | odczyt |  |
| `GET` | `/track/infos/{entryId}` | `getTrackingStats` | Get detailed tracking stats for a file | track.read | odczyt |  |
