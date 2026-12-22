# ADR-0003: polityka HTTP (ponawianie, limity, PUT/DELETE, paginacja)

Status: proponowana (2026-12-07, poprawiona 2026-12-14 po recenzji krytyka 1).

## Kontekst
Fakty z [research/02](../research/02-drime-api-przeglad.md), [06](../research/06-rclone-backend.md) (zweryfikowane w kodzie rclone):
limit 2000 zapytań/min z nagłówkami `X-Ratelimit-Limit/Remaining`; Cloudflare zwraca 520 na dosłowny `PUT /file-entries/{id}`;
`per_page` ucinane do 200; brak `next_page_url`; limit 20 000 wpisów na folder (serwer powtarza ostatnią stronę);
chwilowa niespójność listingu po trwałym usunięciu (~1 s) i po przeniesieniu folderu (do 30 s).

## Decyzja
1. **Jeden klient HTTP** (`src/http/client.ts`) dla wszystkich wywołań: `Authorization: Bearer`,
   `Accept: application/json` (poza `response.kind: binary`: wtedy bez tego nagłówka, odpowiedź jako strumień),
   `User-Agent: drime-mcp/<wersja>`, limit czasu 30 s dla JSON (upload części: 5 min), przerwanie przez `AbortSignal` z MCP.
2. **PUT i DELETE** wysyłane jako `POST` z nadpisaniem metody (wzorzec rclone). Operacja w rejestrze ma pole
   `override: {method, via}`, gdzie `via` = `header` (`X-HTTP-Method-Override`) albo `query` (`?_method=`, np. usunięcie
   workspace). Wartość początkowa dla wszystkich PUT/DELETE: `header`; sonda transportu na żywo (koniec fazy F2 planu)
   potwierdza albo zmienia ją per trasa przed budową rejestru. Wynik 2026-12-22: dla zmiany nazwy działa `header`, `query`
   i dosłowny PUT; zostaje `header` (dosłowny PUT dawał rclone błąd 520).
3. **Ponawianie** zależy od idempotencji operacji (pole `idempotent` w rejestrze):
   | Sytuacja | Idempotentna (GET, POST tylko do odczytu, PUT części S3, rename, move) | Nieidempotentna (create folder, upload, duplicate, share) |
   |---|---|---|
   | 429 | ponów (Retry-After albo backoff) | ponów (zapytanie odrzucone przed wykonaniem) |
   | 500, 502–504, 509, 520–524, błąd sieci | ponów | **nie ponawiaj**; zwróć błąd z poleceniem sprawdzenia stanu (np. czy folder powstał) |
   | 400, 401, 403, 404, 422 | nie ponawiaj | nie ponawiaj |
   Backoff wykładniczy 0,5 s → 20 s z jitterem, maks. 5 prób, `Retry-After` ma pierwszeństwo.
4. **Limiter**: kubełek 1500 zapytań/min (zapas do 2000) + odczyt `X-Ratelimit-Remaining`; poniżej 100 spowalnia.
   Kubełek działa w jednym procesie; kilka sesji naraz dzieli limit konta, a koordynację zapewniają nagłówki
   `X-Ratelimit-*` (stan po stronie Drime, wspólny dla procesów) i ponawianie 429 z `Retry-After`. Bez wspólnej blokady
   między procesami (świadoma decyzja: prostota; agent rzadko zbliża się do 2000/min).
5. **Paginacja**: `perPage` maks. 200; koniec przy `current_page == last_page`; jeśli `current_page` ≠ żądana strona, przerwij
   i zwróć wynik częściowy z ostrzeżeniem „folder ma ponad 20 000 wpisów”. Obsługa obu kształtów: płaskiego (`data`, `current_page`)
   i opakowanego (`pagination: {...}`).
6. **Spójność po zapisie**: trwałe usunięcie = najpierw kosz, potem `deleteForever` (wzorzec rclone); po przeniesieniu
   lub zmianie nazwy folderu odpytywanie listingu (100 ms → 2 s, maks. 30 s), zanim narzędzie zgłosi sukces.
7. **Błędy** mapowane na komunikaty dla agenta (kod, treść Drime, co zrobić); `422 "entry ids is invalid"` przy usuwaniu = już usunięte.

## Konsekwencje
+ Wzorce sprawdzone przez rclone w produkcji; brak duplikatów przy niepewnym wyniku zapisu.
− Override PUT/DELETE trzeba potwierdzić sondą na żywo (koniec F2), resztę zasad w F5.
