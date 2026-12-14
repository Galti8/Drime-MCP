# ADR-0009: jednolity wynik, odczyt kontrolny po zapisie i dziennik

Status: proponowana (2026-12-14).

## Kontekst
Użytkownik chce, żeby model od razu dostawał informację, czy akcja wykonała się poprawnie. Samo „HTTP 200” nie wystarcza:
Drime bywa chwilowo niespójny po zapisie (research/06: listing po usunięciu ~1 s, po przeniesieniu folderu do 30 s),
a niektóre zapisy zwracają 5xx, choć się wykonały (wynik nieznany). Wzorzec MagicScript: skrypty odczytują stan po zmianie.

## Decyzja
1. **Koperta wyniku** każdego narzędzia:
   ```json
   {"ok": true, "status": "done", "action": "upload",
    "summary": "Wysłano raport.pdf (2,1 MB) do /Projekty/2026 (id 123).",
    "verified": {"passed": true, "checks": [{"check": "entry exists", "ok": true},
                                            {"check": "size 2203648 = 2203648", "ok": true}]},
    "result": {"...": "zwięzły wpis"}, "warnings": [], "next": null}
   ```
   `status`: `done` | `preview` (nic nie zmieniono, potrzebne potwierdzenie) | `failed` | `uncertain` | `partial` | `skipped`.
   Dla `failed`, `uncertain` i `partial` wynik MCP ma `isError: true`, żeby klient i model widzieli błąd.
2. **Odczyt kontrolny** (read-back) po każdym zapisie, z ponawianiem do ustalenia spójności (1 s dla plików, 30 s dla
   przenoszenia folderów), dopiero potem `passed`:
   | Akcja | Sprawdzenie |
   |---|---|
   | mkdir | folder istnieje, nazwa i rodzic zgodne |
   | upload | wpis istnieje, rozmiar = rozmiar źródła, rodzic i nazwa zgodne; `verify: full` → `verify-integrity` SHA-256 |
   | download | rozmiar pliku lokalnego = `file_size`; zapis atomowy zakończony; SHA-256 zwracany |
   | move / rename | `parent_id` = cel, `name` = nowa nazwa |
   | copy | nowe wpisy w celu, rozmiary zgodne |
   | delete (kosz) | wpis w koszu (`deleted_at`); trwałe: `GET …/model` → 404 |
   | restore | `deleted_at` puste, wpis w folderze |
   | link create/update/delete | `GET …/shareable-link` zwraca ustawienia albo 404 |
   | share/unshare | lista użytkowników wpisu zawiera / nie zawiera osoby z uprawnieniami |
   | prefs set | ponowny odczyt pliku = wartość |
   `drime_run`: operacja może mieć w rejestrze deklaratywne `verify`; bez niego `verified: {"passed": null, "note": "brak odczytu kontrolnego; HTTP 200"}`.
3. **Niepewny wynik** (5xx/52x/timeout przy operacji nieidempotentnej): zamiast ślepego `uncertain` serwer wykonuje odczyt
   kontrolny i zwraca `done` (zapis jednak się wykonał) albo `failed`; `uncertain` tylko, gdy odczyt też się nie uda.
4. **Operacje wsadowe** (wiele wpisów): wynik per element + `partial`, jeśli nie wszystkie przeszły.
5. **Dziennik** zapisów (JSONL w katalogu stanu, rotacja 1 MB × 3): czas, narzędzie, akcja, cele (id/ścieżki), status,
   `verified`, czas trwania; bez treści plików i sekretów. Narzędzie `drime_history {limit}` pokazuje ostatnie wpisy
   (np. „co agent zrobił wczoraj”), CLI `drime-mcp history`.

## Konsekwencje
+ Model wie od razu, czy się udało, i nie powtarza zapisu, który faktycznie przeszedł.
− Każdy zapis kosztuje 1–3 dodatkowe zapytania odczytu (limit 2000/min daje duży zapas).
