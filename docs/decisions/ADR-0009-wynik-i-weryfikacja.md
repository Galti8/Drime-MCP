# ADR-0009: jednolity wynik, odczyt kontrolny po zapisie i dziennik

Status: proponowana (2026-12-14, poprawiona po recenzjach krytyków 1 i 2).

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
   | download pliku | rozmiar pliku lokalnego = `file_size`; zapis atomowy zakończony; SHA-256 zwracany |
   | download folderu (ZIP) | plik niepusty, poprawny katalog centralny ZIP, liczba pozycji w wyniku |
   | download `text` | liczba bajtów = `file_size` |
   | move / rename | `parent_id` = cel, `name` = nowa nazwa |
   | copy | nowe wpisy w celu, rozmiary zgodne |
   | delete (kosz) | `deleted_at` ustawione w `GET …/model` (pole jest w typach rclone, potwierdza sonda F2); inaczej obecność w listingu `deletedOnly=1`; trwałe: `GET …/model` → 404 |
   | restore | `deleted_at` puste, wpis w folderze |
   | link create/update/delete | `GET …/shareable-link` zwraca ustawienia albo 404 |
   | share/unshare | lista użytkowników wpisu zawiera / nie zawiera osoby z uprawnieniami |
   | prefs set | ponowny odczyt pliku = wartość |
   `drime_run`: każda operacja `write`/`destructive` w rejestrze ma deklaratywne `verify` albo `verify.none` z powodem
   (wymusza `check-contract`). Gdy odpowiedź zawiera wpis, domyślny odczyt to `GET /file-entries/{id}/model` i porównanie
   zmienionych pól. Tylko przy `verify.none`: `verified: {"passed": null, "note": "<powód>"}`.
3. **Niepewny wynik** (5xx/52x/timeout przy operacji nieidempotentnej): zamiast ślepego `uncertain` serwer wykonuje odczyt
   kontrolny i zwraca `done` (zapis jednak się wykonał) albo `failed`; `uncertain` tylko, gdy odczyt też się nie uda.
4. **Operacje wsadowe** (wiele wpisów): wynik per element + `partial`, jeśli nie wszystkie przeszły.
5. **Dziennik** zapisów (JSONL w katalogu stanu, `history/RRRR-MM-DD.jsonl`, jeden plik na dzień): czas, narzędzie, akcja, cele (id/ścieżki), status,
   `verified`, czas trwania; bez treści plików i sekretów. Kilka procesów naraz: każdy wpis to jedna linia (< 4 KB)
   dopisywana w trybie append; stare dni są po prostu kasowane, więc blokada nie jest potrzebna (zmiana z F4). Prywatność: dziennik zawiera nazwy plików użytkownika, więc wpisy starsze niż 30 dni są usuwane,
   preferencja `journal: false` wyłącza zapis, `drime-mcp history --clear` czyści, a katalog stanu jest na liście
   zakazanej (ADR-0004). Narzędzie `drime_history {limit}` pokazuje ostatnie wpisy
   (np. „co agent zrobił wczoraj”), CLI `drime-mcp history`.

## Konsekwencje
+ Model wie od razu, czy się udało, i nie powtarza zapisu, który faktycznie przeszedł.
− Każdy zapis kosztuje 1–3 dodatkowe zapytania odczytu (limit 2000/min daje duży zapas).
