# Weryfikacja na żywym API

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
