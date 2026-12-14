# Backend Drime w rclone: jak naprawdę rozmawia z API

Analiza kodu `backend/drime/` z rclone. Cel: dowód, które endpointy i formaty działają w praktyce, jako wzór dla serwera MCP.

## 1. Źródła

Data analizy: 2026-12-07. Nic nie zostało uruchomione ani skompilowane, do API Drime nie wysłano żadnego zapytania.

| Źródło | URL | Wersja |
|---|---|---|
| Kod backendu | https://raw.githubusercontent.com/rclone/rclone/v1.76.0/backend/drime/drime.go | tag v1.76.0 (wydanie 2026-11-06), 1709 linii |
| Typy API | https://raw.githubusercontent.com/rclone/rclone/v1.76.0/backend/drime/api/types.go | j.w., 246 linii |
| Testy | .../backend/drime/drime_internal_test.go, drime_test.go | j.w. |
| Dokumentacja | https://rclone.org/drime/ (źródło: .../docs/content/drime.md) | `versionIntroduced: v1.73` |
| Historia | https://api.github.com/repos/rclone/rclone/commits?path=backend/drime | 22 commity, 2025-12-03 do 2026-10-04 |
| Lista plików | https://api.github.com/repos/rclone/rclone/contents/backend/drime | drime.go, drime_internal_test.go, drime_test.go, api/types.go |

- `drime.go` z tagu v1.76.0 jest identyczny z `master` (sprawdzone `diff`, master HEAD repo: `9e3390b7c`). Ostatni commit dotykający backendu: `ae39ec6f6` (2026-10-04).
- Numery linii poniżej dotyczą `drime.go` z v1.76.0, chyba że napisano inaczej.
- Porównanie z OpenAPI: `docs/research/snapshots/openapi-ops-dump-2026-12-07.txt` (66 operacji) oraz `llms-full-2026-12-07.txt`.
- Etykieta [NIEPOTWIERDZONE] oznacza fakt wywnioskowany, nie odczytany z kodu backendu.

Uwaga: rclone nie jest dokumentacją, tylko działającym klientem. Komentarze w commitach (zwłaszcza o awariach po stronie serwera) są jedynym źródłem wiedzy o pułapkach, więc cytuję je poniżej.

## 2. Tabela endpointów

Base URL: `https://app.drime.cloud/api/v1` (`rootURL`, linia 54). Wszystkie wywołania idą przez `rest.Client` z domyślnymi nagłówkami `Authorization: Bearer <token>` i `Accept: application/json` (linie 385-386).

"workspaceId" w kolumnie parametrów oznacza: dodawany tylko, gdy `workspace_id` jest ustawione (poza `/uploads`, patrz niżej).

| Metoda | Ścieżka | Cel | Parametry / body (jak w kodzie) | W OpenAPI? |
|---|---|---|---|---|
| GET | `/drive/file-entries` | listowanie folderu (linia 526) | query: `folderId`, `type=folder` (opcjonalnie), `workspaceId`, `perPage`, `page` | tak |
| POST | `/folders` | utworzenie folderu (linia 480) | query `workspaceId`; JSON `{"name","parentId"}` (parentId pominięte dla roota) | tak |
| POST | `/uploads` | upload do 5 MiB, multipart/form-data (linia 1661) | pola formularza `parentId`, `relativePath`, `workspaceId`; część pliku `file` | tak |
| POST | `/s3/multipart/create` | start uploadu wieloczęściowego (linia 1233) | JSON `filename, mime, size, extension, parentId, relativePath, workspaceId` | tak |
| POST | `/s3/multipart/batch-sign-part-urls` | presigned URL części (linia 1291) | JSON `uploadId, key, partNumbers:[n]` | tak |
| PUT | presigned URL (host R2/S3, nie Drime) | wysłanie części (linia 1319) | body = bajty części; `Authorization` czyszczony | poza API Drime (S3) |
| POST | `/s3/multipart/complete` | zakończenie uploadu (linia 1379) | JSON `uploadId, key, parts:[{ETag,PartNumber}]` | tak |
| POST | `/s3/entries` | rejestracja pliku w Drime po uploadzie S3 (linia 1413) | JSON `clientMime, clientName, filename, size, clientExtension, parentId, relativePath, workspaceId` | tak |
| POST | `/s3/multipart/abort` | porzucenie uploadu (linia 1434) | JSON `uploadId, key` | tak |
| POST | `/file-entries/delete` | kosz lub trwałe usunięcie (linia 718) | JSON `{"entryIds":["id"],"deleteForever":bool}`; bez `workspaceId` | tak |
| **POST + `X-HTTP-Method-Override: PUT`** | `/file-entries/{id}` | zmiana nazwy (linia 813) | query `workspaceId`; JSON `{"name"}` | **spec ma tylko `PUT /file-entries/{entryId}`; wariant POST z override jest poza specyfikacją** |
| POST | `/file-entries/move` | przeniesienie (linia 849) | query `workspaceId`; JSON `{"entryIds":["id"],"destinationId":"id"}` | tak |
| POST | `/file-entries/duplicate` | kopia serwerowa (linia 1047) | query `workspaceId`; JSON `{"entryIds":["id"],"destinationId":"id"}` | tak |
| GET | `/user/space-usage` | quota (linia 1460) | query `workspaceId` | tak |
| **GET** | **`https://app.drime.cloud/` + `item.url`** (np. `api/v1/file-entries/{id}`) | pobranie zawartości (linia 1584) | brak parametrów; `Range` z opcji | **spec ma `GET /file-entries/download/{hash}`; rclone używa pola `url` z wpisu; ścieżka `GET /file-entries/{id}` (bez `/model`) jest w spec tylko wspomniana w opisie `getEntry`, nie jako osobna operacja** |

Endpointy używane w historii, ale usunięte z kodu: `GET /folders/{hash}/path` (commit `667903dca`, cofnięty przez `afb29064e`). Jest w OpenAPI.

Endpointy z OpenAPI, których rclone NIE używa (a które mogą być przydatne w MCP): wyszukiwanie (`query` w `/drive/file-entries`), `/entry/getAvailableName`, `/uploads/validate`, `/s3/simple/presign`, `/s3/multipart/get-uploaded-parts`, `GET /file-entries/{id}/model`, `/file-entries/restore`, `/file-entries/hash/check`, `/file-entries/{id}/verify-integrity`, udostępnianie, gwiazdki, vault, śledzenie. Nie ma dowodu z rclone, że działają.

### Endpointy spoza OpenAPI (wniosek)

Żaden zupełnie nowy URL nie jest spoza specyfikacji. Dwa wywołania odbiegają od niej formą:

1. `POST /file-entries/{id}` z nagłówkiem `X-HTTP-Method-Override: PUT` (zamiast `PUT`). Spec opisuje tylko `PUT`.
2. Pobieranie przez `item.url` (`api/v1/file-entries/{id}`), nie przez `/file-entries/download/{hash}` ze specyfikacji.

Dodatkowo: rclone przekazuje do `folderId` liczbowe ID folderu, a spec opisuje `folderId` jako "Alias for pageId - display files in specified folder hash" (hash). Praktyka (działa na ID) jest ważniejsza niż opis w spec. Spec zaleca `parentIds[]`, a rclone musiał z niego zrezygnować (patrz sekcja 3).

## 3. Uwierzytelnianie, base URL, workspaceId, root

- Token: opcja `access_token`, nagłówek `Authorization: Bearer <token>` na każdym żądaniu (linia 385). Token tworzy się w panelu: Settings, Developer (docs rclone). Spec pisze o `https://app.drime.cloud/account-settings#developers`.
- Base URL: stała `https://app.drime.cloud/api/v1`, nie jest konfigurowalna (linie 53-54).
- Nagłówki globalne: `Authorization`, `Accept: application/json`. Content-Type ustawia `CallJSON` dla żądań z body. Backend nie ustawia User-Agent ręcznie; klient HTTP rclone wysyła własny `rclone/<wersja>` [NIEPOTWIERDZONE, wiedza o `fshttp`, nie z tych plików].
- Presigned PUT części: `Authorization` jest jawnie zerowany (linia 1326), bo URL jest podpisany i wskazuje na inny host.
- `workspace_id`: opcja (string, domyślnie pusta). Przekazywana jako query `workspaceId` w: listowaniu, `/folders`, rename, move, duplicate, space-usage. W body: `/s3/multipart/create` i `/s3/entries`. W formularzu `/uploads` pole `workspaceId` jest wysyłane ZAWSZE, także puste (linia 1656, `{o.fs.opt.WorkspaceID}`). `/file-entries/delete` NIE dostaje `workspaceId` (kod go nie wysyła; działa na samym ID).
- Historia workspaceId: dwie poprawki (`b7ebec865` 2026-02-02, `c7da3ab77` 2026-02-23): pliki i foldery lądowały w domyślnym workspace, dopóki nie dodano `workspaceId` także do uploadu wieloczęściowego i `/s3/entries`.
- Root folder: opcja `root_folder_id`. Gdy pusta, `listAll` po prostu pomija `folderId` (linia 529), a API zwraca root dysku (lub workspace). Dokumentacja twierdzi, że rclone "wypełni to automatycznie", ale kod v1.76.0 nie robi żadnego wywołania do ustalenia roota. Dokumentacja podaje też przykładowe ID w formie UUID, a kod i typy używają `json.Number` (ID liczbowe, np. `485529678` w spec). Przykład w docs jest więc nieaktualny.
- Ograniczenie do folderu: `root_folder_id` = ID folderu. Foldery udostępnione z innego konta też działają przez `root_folder_id`, ale tylko gdy listuje się `folderId` (commit `e95b64be0` 2026-05-13: `parentIds[]` dawało HTTP 500 na folderach udostępnionych, zamiana na `folderId` to naprawiła).
- Identyfikator wpisu: wszystkie ID są liczbami, ale rclone traktuje je jako `json.Number`/string (`item.ID.String()`). W żądaniach `entryIds` idą jako stringi (`[]string`, typy `DeleteRequest`, `MoveRequest`), `parentId` jako liczba JSON (`json.Number`). Spec dla delete dopuszcza `string | integer`.

## 4. Listowanie, paginacja, wyszukiwanie, mapowanie ścieżka na ID

### Listowanie (`listAll`, linie 523-579)
- `GET /drive/file-entries?folderId=<id>&perPage=<list_chunk>&page=<n>` (+ `workspaceId`, + `type=folder` przy listowaniu samych folderów).
- `list_chunk` domyślnie 1000 (linia 96), ale serwer ucina `per_page` do 200 (commit `306fb0a30`, 2026-05-01: "drime appears to be capping per_page to 200"). W MCP używać 200.
- Odpowiedź: `{current_page, last_page, per_page, total, from, to, next_page_url, prev_page_url, data:[Item]}` (typ `Listing`).
- Warunek końca: `current_page == last_page` (linia 573). Następna strona to `current_page + 1`.
- Pułapka 1: `next_page_url` NIE jest zwracane (commit `306fb0a30`: "next_page is not currently being returned on listings ... likely a regression in Drime"). Nie wolno polegać na `next_page_url` ani `total`. Na pierwszym żądaniu `last_page` bywa tylko `current_page + 1` i rośnie o 1 przy każdej stronie, aż do końca.
- Pułapka 2 (limit 20 000 wpisów): serwer nie listuje więcej niż 20 000 wpisów folderu; prośba o dalszą stronę zwraca ostatnią dozwoloną stronę ponownie (z `current_page` mniejszym niż żądany). Rclone wykrywa `result.CurrentPage != page` i zwraca błąd (linia 554, commit `ae39ec6f6` 2026-10-04: poprzednio pętla była nieskończona i zjadała pamięć). Test `drime_internal_test.go` symuluje 5 wpisów na stronę i limit 20.
- Paginacja nie jest stabilna wobec zmian w trakcie listowania [NIEPOTWIERDZONE, brak testu w kodzie].
- Filtrowanie `filesOnly`/`directoriesOnly`: tylko `directoriesOnly` jest wysyłane do serwera (`type=folder`); pliki odfiltrowuje klient po `item.Type == "folder"` (linie 557-566). Inne wartości `type` (np. `text`, `image`) oznaczają plik.
- Nazwy w odpowiedzi są dekodowane z kodowania rclone (`ToStandardName`) — w MCP trzeba zdecydować, czy używać surowych nazw.
- Komentarz do `listAll` mówi "If name is set then the server will limit the returned items to those with that name" (linie 519-520), ale argument `name` w kodzie NIE jest wysyłany do serwera. Filtrowanie po nazwie odbywa się po stronie klienta. Komentarz jest mylący.

### Wyszukiwanie po nazwie
- Rclone nie używa parametru `query` ze spec. Znalezienie pliku po nazwie to `listAll` całego folderu rodzica i porównanie `item.Name == leaf` (`readMetaDataForPath`, linie 290-313). Koszt rośnie liniowo z rozmiarem folderu i jest zablokowany limitem 20 000 wpisów. Dla MCP warto przetestować `query` + `parentIds`/`folderId` [NIEPOTWIERDZONE, rclone tego nie robi].
- Odczyt po ID (`getItem`, linia 316): także przez listowanie folderu rodzica i filtr `item.ID == id`. Spec ma `GET /file-entries/{id}/model`, ale rclone go nie używa.

### Mapowanie ścieżka na ID
- Rclone używa `dircache` (`lib/dircache`): ścieżka rozbijana na segmenty, dla każdego segmentu `FindLeaf` (linia 462) listuje folder rodzica z `type=folder` i szuka nazwy; wyniki cache'owane w pamięci (`dirCache.Put` przy każdym listowaniu, linia 585). Cache jest czyszczony (`FlushDir`) po usunięciu i przeniesieniu folderu.
- Brak endpointu "resolve path"; mapowanie to sekwencja listowań (głębokość N = N żądań bez cache).
- Tworzenie brakujących folderów: `FindDir(..., create=true)` wywołuje `FindLeaf`, a przy braku `CreateDir` (`POST /folders`).
- Duplikaty nazw folderów: serwer pozwala zapewne mieć dwa wpisy o tej samej nazwie w folderze [NIEPOTWIERDZONE]; `FindLeaf` bierze pierwszy dopasowany.
- Specjalny przypadek: `NewFs` zakłada, że ścieżka to plik, gdy `FindRoot` zawiedzie (linie 393-422).

## 5. Upload

### Próg i wybór trybu (`Object.Update`, linia 1633)
- `size < 0 || size > upload_cutoff` => multipart; inaczej jedno żądanie `POST /uploads`.
- `upload_cutoff` domyślnie 5 MiB (`defaultUploadCutoff`, linia 57, "as per https://docs.drime.cloud/uploads-guide"). Opis: min 0, maks 5 GiB.
- Historia: kiedyś 200 MB. Commit `c55634bdf` (2026-05-05): "uploads have stopped working using single part upload for 100..200Mish files. Their docs now recommend 5M". Pułapka: pojedyncze `POST /uploads` zawodzi dla plików powyżej kilku-kilkudziesięciu MB (granica niepewna, 100-200 MB zawodziło) [NIEPOTWIERDZONE co do dokładnej wartości].
- Pliki o nieznanym rozmiarze (`size == -1`) zawsze idą multipart.

### Upload prosty `POST /uploads` (linie 1646-1671)
- `multipart/form-data`, pola: `parentId` (ID folderu), `relativePath` (samo leaf, po zakodowaniu nazwy), `workspaceId` (może być pustym stringiem), część pliku o nazwie `file` z `filename = leaf` i `Content-Type = MIME` (z `fs.MimeType`).
- Wywoływany przez `pacer.CallNoRetry` — bez ponowień, bo strumień wejściowy nie da się cofnąć (linia 1664). W MCP: ponowić można tylko przy plikach z dysku.
- Odpowiedź `{"status","fileEntry":{...}}`; `fileEntry` zawiera `id`, `url`, `file_size`, `updated_at`, `mime`, `parent_id`.

### Multipart (`OpenChunkWriter`, `WriteChunk`, `Close`, linie 1180-1427)
1. `POST /s3/multipart/create` z JSON `{filename: leaf, mime, size, extension (bez kropki), parentId, relativePath: leaf, workspaceId}`. Odpowiedź: `{uploadId, key}`; `key` ma postać `uploads/{uuid}/{uuid}` (spec).
2. Dla każdej części (numeracja od 1): `POST /s3/multipart/batch-sign-part-urls` z `{uploadId, key, partNumbers:[n]}` (rclone prosi o jeden URL na część, mimo że endpoint jest "batch"). Odpowiedź `{urls:[{url, partNumber}]}`; kod wymaga dokładnie 1 URL.
3. `PUT <presigned url>` z body = bajty części, `Content-Type: application/octet-stream`, `Content-Length`, bez `Authorization`. Z odpowiedzi czytany nagłówek `ETag` (surowa wartość, razem z cudzysłowami jeśli są) (linia 1346). Część powtarzalna po `Seek(0)`; ponawiana przez pacer.
4. `POST /s3/multipart/complete` z `{uploadId, key, parts:[{"ETag":..., "PartNumber":n}]}` — części posortowane rosnąco po `PartNumber` (linia 1368). Uwaga na wielkość liter kluczy: `ETag`, `PartNumber`.
5. `POST /s3/entries` — rejestracja wpisu w bazie Drime: `{clientMime, clientName: leaf, filename: path.Base(key) (czyli sam UUID z ostatniego segmentu klucza), size, clientExtension, parentId, relativePath: leaf, workspaceId}`. Odpowiedź `{fileEntry:{...}}`. Dopiero ten krok tworzy plik widoczny w Drime.
6. Przy błędzie: `POST /s3/multipart/abort` z `{uploadId, key}` (`LeavePartsOnError: false`).

- Rozmiar części: min 5 MiB (`minChunkSize`), domyślnie 5 MiB (`chunk_size`). Dla znanego rozmiaru `chunksize.Calculator` zwiększa część, aby zmieścić się w 10 000 części (`maxUploadParts`, linia 55). Dla nieznanego rozmiaru maks = 5 MiB x 10 000 = ok. 48 GiB.
- Współbieżność: `upload_concurrency` = 4 części jednego pliku naraz (spec zaleca maks 8).
- Pusta ostatnia część (rozmiar 0, numer > 1) jest pomijana (linia 1285). Dla `size == 0` w multipart `createSize = max(0,size)`.
- Rozszerzenie: dla `/s3/multipart/create` `extension` to rozszerzenie z nazwy, ale `/s3/entries` dostaje `clientExtension = "bin"` gdy nazwa nie ma rozszerzenia (linie 1247-1251: "must have file extension for multipart upload"). Pułapka: plik bez rozszerzenia wymaga fallbacku `bin`.
- Nie ma `Content-MD5`, ani sum kontrolnych: integralność opiera się na ETagach S3. Rclone nie weryfikuje niczego po `complete`.

### Wyznaczanie folderu docelowego (ważne pułapki)
- Commit `afb29064e` (2026-05-26): pole to `parentId` (camelCase), NIE `parent_id` — API cicho ignoruje `parent_id`. `relativePath` musi być samym leaf. Wysłanie pełnej ścieżki powodowało budowanie folderów z niej i gubienie segmentów `"0"` (np. `.../data/0/file` -> `.../data/file`).
- Commit `667903dca` (2026-05-04) opisywał, że `relativePath` jest interpretowane jako ścieżka bezwzględna od roota dysku, nie względem `parentId`; poprawka została później zastąpiona (`afb29064e`) przez wysyłanie `parentId` + samego leaf.
- Spec opisuje `relativePath` w `/s3/entries`: "the file will be placed in the specified folder path, creating any missing folders automatically".

### Nadpisywanie istniejącego pliku (`Update`, linie 1613-1631; `Put`, linie 659-669)
- `Put`: `NewObject` (listowanie folderu) -> jeśli istnieje, `Update` na istniejącym obiekcie; jeśli nie, `PutUnchecked` (tworzy duplikat, gdy plik jednak istnieje).
- `Update`: wysyła NOWY plik pod tą samą nazwą i dopiero po sukcesie usuwa stare ID (`deleteObject`). Czyli kolejność: upload nowego -> usunięcie starego.
- Pułapka (commit `4343b8094`, 2026-05-11): przy włączonej historii plików ("file history") Drime sam obsługuje usunięcie starej wersji, a późniejsze `delete` na starym ID zwraca HTTP 422 z komunikatem zawierającym "entry ids is invalid" (patrz sekcja 7). Rclone traktuje to jako sukces. Nie ma dowodu, co dzieje się z nazwą nowego pliku, gdy historia plików jest wyłączona (czy serwer dodaje "(1)" przy uploadzie) [NIEPOTWIERDZONE]. Rclone zakłada, że po usunięciu starego ID nowy plik ma poprawną nazwę.
- Rclone nie używa `/uploads/validate` ani `/entry/getAvailableName` (które są w spec) do obsługi duplikatów.

### mtime i hash
- Czas modyfikacji źródła NIE jest wysyłany. Zob. sekcja 8.

## 6. Download

- `GET https://app.drime.cloud/` + `item.url` (linie 1582-1586). Pole `url` we wpisie ma postać `api/v1/file-entries/{id}` (przykład ze spec: `api/v1/file-entries/485529678`), więc faktyczny URL to `https://app.drime.cloud/api/v1/file-entries/{id}`.
- Nagłówek `Authorization: Bearer` z domyślnych nagłówków klienta; pacer + `shouldRetry` jak wszędzie.
- `Range`: obsługiwany przez opcje rclone (`fs.FixRangeOption`, `rest.Opts.Options`) — kod zakłada, że serwer honoruje `Range` [NIEPOTWIERDZONE, brak testu w repo, ale rclone używa tego do częściowych odczytów i mount].
- Po uploadzie obiekt może nie mieć `url`; wtedy rclone ponownie czyta metadane (listowanie rodzica) (linia 1573).
- Przekierowania: kod ich nie obsługuje specjalnie; używa domyślnego klienta HTTP Go (podąża za redirectami, ale zdejmuje `Authorization` przy zmianie hosta) [NIEPOTWIERDZONE czy serwer w ogóle przekierowuje].
- Nie używa `GET /file-entries/download/{hash}` ze spec (ten endpoint zwraca ZIP dla folderów i przyjmuje listę hashy po przecinku).
- Nagłówki odpowiedzi (Content-Length, Content-Disposition) nie są czytane; rozmiar bierze się z `file_size` we wpisie.

## 7. Operacje na wpisach

### Kasowanie (`deleteObject`, `deleteEntry`, linie 702-743)
- `POST /file-entries/delete` z `{"entryIds":["<id>"],"deleteForever":false|true}`. Domyślnie `false` = kosz. Odpowiedź `{status, message, errors:{<name>: <string>}}`; kod sprawdza mapę `errors` i traktuje jakikolwiek wpis jako błąd (linia 739).
- `hard_delete` (domyślnie false): najpierw przeniesienie do kosza (`deleteForever=false`), potem `deleteForever=true` (commit `a2e2b7372`, 2026-09-23). Powód: "Deleting forever doesn't invalidate the server's cache of the parent folder listing, so the entry keeps being listed for about a second". Przeniesienie do kosza unieważnia cache. Skutek: `rmdir` zaraz po opróżnieniu kończył się "directory not empty".
- Błąd 422 z tekstem `entry ids is invalid` oznacza: wpis już nie istnieje; rclone mapuje go na `ErrorObjectNotFound` (linia 733), co przy nadpisywaniu pliku jest ignorowane.
- Usuwanie folderu: ten sam endpoint z ID folderu (serwer usuwa zawartość rekurencyjnie, `Purge`); `Rmdir` najpierw sprawdza, czy folder jest pusty, listując go (linie 759-769).
- Spec zna dodatkowo `emptyTrash`, `DELETE /file-entries`, `POST /file-entries/restore`; rclone ich nie używa.

### Zmiana nazwy (`patch`, linie 803-831)
- `POST /file-entries/{id}?workspaceId=...` z nagłówkiem `X-HTTP-Method-Override: PUT` i JSON `{"name": "..."}`. Komentarz w kodzie (linie 809-811): "The drime origin returns a malformed response (seen by Cloudflare as a 520) for a literal PUT to this endpoint, so use a POST with Laravel method spoofing instead".
- Commit `8cb4bb19b` (2026-05-26): dosłowne `PUT` zawodziło (520), co psuło rename, a przez to server-side copy i move. Pułapka dla MCP: nie używać `PUT /file-entries/{id}`.
- Serwer odmawia zmiany nazwy na istniejącą nazwę w tym samym folderze (komentarz linie 1074-1076).
- Odpowiedź: `{status, fileEntry:{...}}`.

### Przenoszenie (`move`, `moveTo`, linie 840-909)
- `POST /file-entries/move` z `{"entryIds":["<id>"],"destinationId":"<id>"}` (+ `workspaceId` w query). Odpowiedź `{status, entries}` — kod jej nie czyta; po ruchu bez rename rclone pobiera wpis przez `getItem` (listowanie).
- Przenosiny z równoczesną zmianą nazwy: najpierw rename na nazwę tymczasową `<nowa nazwa>.<8 losowych znaków>`, potem move, potem rename na docelową (linie 876-899). Cel: nie nadpisać niczego w folderze docelowym przy kolizji. Wniosek: serwer nie ma atomowego "move + rename".
- Przenoszenie folderu (`DirMove`): ten sam endpoint z ID folderu. Pułapka (commit `387be8d8c`, 2026-05-28, issue rclone #9450): "Drime's folder rename returns success immediately but the children listing of the renamed folder briefly returns empty before settling". Rclone po `DirMove` odpytuje listing przeniesionego folderu aż do zgodności liczby dzieci: timeout 30 s, backoff od 100 ms podwajany do 2 s (linie 968-992).

### Kopiowanie (`copy`, `copyTo`, linie 1038-1139)
- `POST /file-entries/duplicate` z `{"entryIds":["<id>"],"destinationId":"<id>"}` (+ `workspaceId`). Odpowiedź `{status, entries:[Item]}`; używany `entries[0]`.
- Brak możliwości nadania nowej nazwy w żądaniu. Serwer nazywa kopię `"<nazwa> (1)"`, jeśli w folderze docelowym już jest wpis o tej nazwie (commit `eb10c48a1`, 2026-09-23).
- Procedura rclone: kopiuj -> usuń istniejący plik docelowy -> zmień nazwę kopii, jeśli `info.Name != oczekiwana`.
- Pułapka: endpoint `/file-entries/duplicate` zwracał 500 dla KAŻDEGO żądania od 2026-06 do 2026-07-27 (commit `961266888`: "returns a 500 Server Error for every request (reported to Drime 2026-06)", revert `d97e33fc8`: "This has been fixed on the server side"). Obecnie działa, ale jest to endpoint o niskiej niezawodności. W MCP: wykrywać błąd i oferować fallback (pobierz + wyślij) [wniosek, nie z kodu].
- Kopiowanie folderów: rclone implementuje `Copy` tylko dla plików; nie ma dowodu na rekurencyjną kopię folderu przez `duplicate` [NIEPOTWIERDZONE].
- Kopia i przenoszenie nie zmieniają `workspaceId` poza tym, co jest w query.

### Tworzenie folderów
- `POST /folders?workspaceId=...` z `{"name": "...", "parentId": <id>}`; `parentId` pomijane dla roota. Odpowiedź `{status, folder:{...}}`; ID z `folder.id`.
- Kontrola duplikatów w kodzie: brak (wyłącznie `FindLeaf` przed utworzeniem w `dircache`). Zachowanie serwera przy tworzeniu folderu o istniejącej nazwie [NIEPOTWIERDZONE].
- Foldery i pliki nie mają osobnych endpointów kasowania/przenoszenia; wszystko po ID wpisu.

## 8. Błędy, limity, pacer

### Ponawianie (`retryErrorCodes`, linie 266-287)
Ponawiane kody HTTP: 429, 500, 502, 503, 504, 509, 520, 521, 522, 523, 524. Dodatkowo błędy sieciowe wg `fserrors.ShouldRetry` (timeouty, reset połączenia itp.). Kody Cloudflare 520-524 dodano w commicie `8cb4bb19b` ("which may occur transiently"). Niepowtarzane: 400, 401, 403, 404, 422 (ten ostatni to błędy walidacji, w tym "entry ids is invalid").

Błąd anulowania kontekstu nie jest ponawiany (`fserrors.ContextError`).

### Pacer (linie 49-52, 377)
- `minSleep = 10 ms`, `maxSleep = 20 s`, `decayConstant = 1`; `pacer.NewDefault`. Liczba prób to `--low-level-retries` rclone, domyślnie 10 (komentarz w commicie `961266888`: "all server side copies fail after 10 retries"). Wzór wzrostu i spadku opóźnienia to standardowy pacer rclone [NIEPOTWIERDZONE, `lib/pacer` nie był analizowany]: przy ponowieniu opóźnienie rośnie wykładniczo do `maxSleep`, przy sukcesie maleje.
- Limit API: komentarz na górze pliku (linie 5-14): odpowiedzi niosą `X-Ratelimit-Limit: 2000` i `X-Ratelimit-Remaining: 1999`; "The limit is two thousand requests per minute, and rclone should stay under that". Rclone NIE czyta tych nagłówków ani `Retry-After`; opiera się na pacerze z 10 ms odstępu (czyli teoretycznie do 6000 żądań/min — kod nie dba o 2000/min, w praktyce pacer cofa się dopiero po błędzie 429) [wniosek].
- Spec (llms-full, "Rate Limiting"): przekroczenie limitu daje `429 Too Many Requests`.

### Parsowanie błędów (`errorHandler`, linie 334-352)
- Czyta body; próbuje JSON `{"message": "..."}`. Brak message -> `"<status> (<code>): <body>"`. Błędy mogą mieć puste body (komentarz: "they can be blank").
- Błędy walidacji Laravel (422) mają `{status, message, errors:{pole:[...]}}` (spec). Rclone czyta tylko `message`.
- Specjalny komunikat: `"entry ids is invalid"` (422) przy `delete` oznacza, że wpis już nie istnieje.

### Znane obejścia i anomalie API (zebrane)
| Anomalia | Źródło | Obejście w rclone |
|---|---|---|
| `PUT /file-entries/{id}` daje Cloudflare 520 | commit `8cb4bb19b`, linie 809-811 | `POST` + `X-HTTP-Method-Override: PUT` |
| `next_page_url` nie jest zwracany | commit `306fb0a30` | licz `current_page`/`last_page` |
| `per_page` ucinany do 200 | commit `306fb0a30` | brak, tylko stronicowanie |
| limit 20 000 wpisów na folder; ostatnia strona powtarzana | commit `ae39ec6f6`, linia 552-556 | błąd, gdy `current_page != page` |
| `parentIds[]` daje 500 na folderach współdzielonych | commit `e95b64be0` | użyj `folderId` |
| `parent_id` w multipart ignorowane (wymagane `parentId`) | commit `afb29064e` | camelCase |
| `relativePath` z pełną ścieżką tworzy foldery i gubi segment "0" | commit `afb29064e` | wysyłaj samo leaf |
| `/uploads` zawodzi dla plików 100-200 MB | commit `c55634bdf` | cutoff 5 MiB, potem multipart |
| `/file-entries/duplicate` 500 przez ok. 6 tygodni | commity `961266888`, `d97e33fc8` | wyłączone, potem przywrócone |
| duplicate nadaje "(1)" przy istniejącej nazwie; rename na zajętą nazwę odmówiony | commit `eb10c48a1`, linie 1074-1076 | usuń istniejący, zmień nazwę |
| usunięcie na zawsze nie unieważnia cache listingu (ok. 1 s) | commit `a2e2b7372`, linie 704-710 | najpierw kosz, potem trwale |
| zmiana nazwy folderu: listing dzieci chwilowo pusty | commit `387be8d8c`, linie 962-967 | polling do 30 s |
| delete starego pliku po nadpisaniu: 422 "entry ids is invalid" (historia plików) | commit `4343b8094` | traktuj jako już usunięty |
| `entry_permissions` raz `[]`, raz `{string:bool}` | commit `3ad0178b5` | typ `any` |
| `mux_status` zniknęło, są `transcode_status`/`stream_status` | commit `8a1305568` | pole usunięte |
| `Item.description`, `color`, `deleted_at`, `extension`, `file_hash`, `thumbnail_url`, `iv`, `vault_id`, `disk_prefix` bywają różnych typów | `types.go` (`any`) | typ `any` |

Wniosek ogólny: schemat wpisu jest niestabilny (pola zmieniają typy i znikają), więc parsować defensywnie i polegać tylko na `id, name, type, parent_id, file_size, updated_at, mime, url, hash`.

## 9. Hashe, mtime, ograniczenia

- Hashe: BRAK. `Hashes()` zwraca `hash.None`, `Object.Hash` zwraca `ErrUnsupported` (linie 1147-1150, 1508-1510). Wpis ma pola `hash` (URL-safe identyfikator wpisu używany w linkach, np. `MzI2MHxwYWRkaQ`, NIE suma kontrolna) i `file_hash` (typ `any`, nieużywany przez rclone). Docs rclone: "Drime does not support modification times or hashes". Spec ma `POST /file-entries/hash/check` i `/verify-integrity` (z `serverHash` SHA-256 w przykładzie); rclone ich nie używa [NIEPOTWIERDZONE, że działają].
- mtime: `ModTime` = `updated_at` wpisu (czas wysłania/zmiany po stronie serwera); `SetModTime` zwraca `ErrorCantSetModTime`; `Precision()` = `ModTimeNotSupported` (linie 789-791, 1554-1561). Czas źródła nie jest wysyłany do API. Wniosek dla MCP: nie obiecywać zachowania mtime; `updated_at` jest czasem serwera, format RFC 3339 (`time.Time`).
- Nazwy: maks 255 bajtów UTF-8 (docs, sekcja Limitations; komentarz testowy: 255 znaków 1-bajtowych, 127 dla 2-bajtowych, 85 dla 3-bajtowych, 63 dla 4-bajtowych, linie 168-171).
- Znaki zastępowane (kodowanie domyślne, linie 153-157): ukośnik `/`, odwrotny ukośnik `\` (zastępowany `＼`), znaki sterowne, DEL, spacja na początku i końcu nazwy (`␠`), niepoprawny UTF-8, nazwy `.` i `..`. Test w komentarzu (linie 162-177) wylicza znaki wymagające escape: `/ \ \a \b \f \n \r \t \v \x00-\x06 \x0e-\x1f \x7f \xbf \xfe`. Inne znaki Unicode i pozostałe znaki (np. `:`, `*`, `?`, `<`, `>`, `|`, `"`) są dozwolone w nazwie (rclone ich nie koduje) [wniosek z braku kodowania].
- Test: `canWriteUnnormalized = true`, `canReadUnnormalized = true`, `canReadRenormalized = false` — serwer przechowuje nazwy bez normalizacji Unicode.
- Puste pliki: obsługiwane przez `/uploads` (rozmiar 0 jest mniejszy niż cutoff) i w multipart tylko część nr 1 może mieć rozmiar 0 (linia 1285); brak jawnego testu na pusty plik w kodzie [NIEPOTWIERDZONE czy API akceptuje].
- Puste katalogi: obsługiwane (`CanHaveEmptyDirectories: true`).
- MIME: odczytywany z `mime` wpisu (`ReadMimeType`) i zapisywany przy uploadzie (`WriteMimeType`), z `fs.MimeType` po rozszerzeniu/ zawartości.
- Limit rozmiaru pliku: multipart do 10 000 części; części min 5 MiB (górny limit części zależny od S3/R2, 5 GiB) [NIEPOTWIERDZONE co do górnej granicy w Drime].
- Quota: `GET /user/space-usage` -> `{used, available, status, seo}`; `free = available - used`.

## 10. Opcje konfiguracyjne i wartości domyślne

| Opcja | Domyślnie | Znaczenie |
|---|---|---|
| `access_token` | brak (wymagane) | token API (Bearer) |
| `root_folder_id` | pusta | ID folderu będącego rootem; pusta = root dysku |
| `workspace_id` | pusta | ID workspace; pusta = domyślny |
| `list_chunk` | 1000 | `perPage` w listowaniu (serwer ucina do 200) |
| `hard_delete` | false | trwałe usunięcie (po kroku przez kosz) |
| `upload_cutoff` | 5 MiB | próg przełączenia na multipart (max 5 GiB) |
| `chunk_size` | 5 MiB | rozmiar części (min 5 MiB), skalowany automatycznie |
| `upload_concurrency` | 4 | równoległych części jednego pliku |
| `encoding` | Slash, BackSlash, Del, Ctl, LeftSpace, RightSpace, InvalidUtf8, Dot | kodowanie nazw |

Dodatkowo `description` (globalna opcja rclone). Stałe: `minSleep` 10 ms, `maxSleep` 20 s, `maxUploadParts` 10 000, `minChunkSize` 5 MiB.

## 11. Wnioski dla serwera MCP

### Przejąć 1:1 (sprawdzone wzorce)
1. Base URL `https://app.drime.cloud/api/v1`, nagłówki `Authorization: Bearer`, `Accept: application/json`.
2. Listowanie: `GET /drive/file-entries?folderId=<id>&perPage=200&page=<n>`; koniec gdy `current_page == last_page`; błąd, jeśli `current_page != żądana strona` (limit 20 000). Nie polegać na `next_page_url` ani `total`.
3. Foldery: `POST /folders` z `{name, parentId}`, odpowiedź `folder.id`.
4. Upload do 5 MiB: `POST /uploads` (multipart/form-data: `file`, `parentId`, `relativePath` = leaf, `workspaceId`).
5. Upload większy: `create` -> `batch-sign-part-urls` -> PUT na presigned (bez `Authorization`) -> `complete` (części posortowane, `ETag`/`PartNumber`) -> `/s3/entries` z `filename` = UUID z `key`, `clientExtension` z fallbackiem `bin`. Części 5 MiB lub więcej, do 10 000, współbieżność 4. Abort przy błędzie.
6. Pole `parentId` (camelCase) w uploadach; `relativePath` = samo leaf; `workspaceId` także w `/s3/entries`.
7. Zmiana nazwy: `POST /file-entries/{id}` + `X-HTTP-Method-Override: PUT`.
8. Move: `POST /file-entries/move` z `entryIds` i `destinationId`. Dla move+rename: rename na tymczasową nazwę, move, rename na docelową.
9. Delete: `POST /file-entries/delete` z `entryIds` (stringi) i `deleteForever`; domyślnie kosz. Przy trwałym usunięciu: najpierw kosz, potem trwale. Odpowiedź 422 "entry ids is invalid" = wpis już nie istnieje.
10. Kody ponawiane: 429, 500, 502, 503, 504, 509, 520-524 oraz błędy sieciowe; backoff wykładniczy (10 ms do 20 s).
11. Odczyt błędu: JSON `message`, a gdy brak, status + surowe body.
12. Pobieranie: `GET https://app.drime.cloud/` + `url` z wpisu, z nagłówkiem `Authorization`, z `Range`.

### Czego unikać
- `PUT /file-entries/{id}` (Cloudflare 520).
- `parentIds[]` w listowaniu (500 dla folderów współdzielonych); używać `folderId`.
- `parent_id`/pełnej ścieżki w `relativePath`.
- Pojedynczego `POST /uploads` dla plików powyżej progu 5 MiB (kłopoty już od 100 MB).
- Zakładania, że listowanie zaraz po `delete forever`, zmianie nazwy lub przeniesieniu folderu jest spójne (odczekać lub użyć kosza/pollingu).
- Wyszukiwania pliku po nazwie przez listowanie całego folderu w folderach powyżej 20 000 wpisów (błąd).
- Polegania na `mtime`, `hash`/`file_hash`, `next_page_url`, `total`, `mux_status`, `entry_permissions`.
- Nieograniczonego tempa żądań: limit 2000/min z nagłówkami `X-Ratelimit-*`; rclone ich nie czyta, MCP powinien (to tani, bezpieczny sposób na uniknięcie 429).
- Kopiowania serwerowego jako jedynej ścieżki (historia: 500 przez 6 tygodni); mieć fallback.

### Niepewne
- Czy `Range` jest honorowany i czy serwer przekierowuje przy pobieraniu [NIEPOTWIERDZONE].
- Zachowanie serwera przy tworzeniu folderu/pliku o istniejącej nazwie (czy zwraca duplikat, "(1)", czy błąd) poza przypadkiem `duplicate` [NIEPOTWIERDZONE].
- Czy pusty plik (0 B) jest akceptowany przez `/uploads` [NIEPOTWIERDZONE].
- Dokładny próg, od którego `/uploads` zawodzi (rclone podaje 100-200 MB; spec: 5 MiB to próg zalecany) [NIEPOTWIERDZONE].
- Wzór backoffu (sleep) w `lib/pacer` rclone i obsługa `Retry-After` — nie analizowano `lib/pacer` ani `fserrors` [NIEPOTWIERDZONE].
- Czy `GET /file-entries/{id}` bez `/model` jest stabilnym punktem pobierania (rclone go używa przez `item.url`, spec wspomina tylko w opisie).
- Czy wyszukiwanie (`query`), `sharing`, `restore` i inne endpointy spoza rclone działają stabilnie — brak dowodu praktycznego.
- Dokumentacja rclone (UUID jako ID folderów, "rclone sam wypełni root_folder_id") jest niezgodna z kodem v1.76.0; nie traktować jej jako źródła prawdy.
- Brak obsługi `If-Match`/ETag dla wpisów (rclone nie ma optymistycznej współbieżności).
