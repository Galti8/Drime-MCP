# ADR-0005: adresowanie ścieżką lub id, format odpowiedzi

Status: proponowana (2026-12-07).

## Kontekst
Agenci myślą ścieżkami (`/Projekty/2026/umowa.pdf`), API działa na `id` (liczba) i `hash` (zakodowane id) [research/02 §4].
Brak endpointu „ścieżka → id”: rclone listuje folder po folderze z cache [research/06 §4]. Wpis `FileEntry` jest duży
(miniatury, zagnieżdżony `parent`, pola o zmiennych typach). Claude Code ucina wyniki narzędzi powyżej ~25 000 tokenów.

## Decyzja
1. Narzędzia główne przyjmują **dokładnie jedno** z: `path` (od korzenia workspace, `/` = korzeń), `id` albo nazwę miejsca
   z preferencji (`@faktury`, ADR-0008).
   `drime_run` przyjmuje parametry API (id/hash) bez tłumaczenia; `drime_describe` mówi, które pole to hash.
2. **Rozwiązywanie ścieżki**: segment po segmencie, listowanie rodzica (`GET /drive/file-entries?folderId=…&perPage=200`,
   dla segmentów pośrednich `type=folder`), dopasowanie dokładnej nazwy. Cache ścieżka→id w pamięci (60 s), czyszczony
   po każdym zapisie dotyczącym tej ścieżki. Dwie pozycje o tej samej nazwie → błąd z listą kandydatów (id, typ, data),
   agent wybiera `id`. Brak segmentu → błąd z najbliższym istniejącym folderem i podobnymi nazwami.
3. **Odpowiedź zwięzła** (domyślnie): `id, hash, name, type, size, parentId, path (jeśli znana), updatedAt, workspaceId`
   (+ `mime`, `starred`, `shared` gdy są). `verbose: true` zwraca pełny JSON (po usunięciu sekretów).
4. Wynik ma kopertę z ADR-0009 (`ok`, `status`, `verified`, `summary`, `result`). Treść: tekst z JSON (jedna linia na wpis przy listach) + `structuredContent` dopiero po potwierdzeniu,
   że wszyscy trzej klienci go obsługują (test w fazie F6).
5. Limit odpowiedzi 20 000 znaków: dłuższe wyniki ucinane z informacją `truncated` i parametrami następnej strony.
6. Listy zawsze z blokiem `page: {current, last, perPage, hasMore}`; `all: true` pobiera wszystko do limitu 2000 wpisów.

## Konsekwencje
+ Agent może pracować ścieżkami bez znajomości id; odpowiedzi mieszczą się w kontekście.
− Głęboka ścieżka kosztuje N zapytań (łagodzi cache); foldery > 20 000 wpisów nie są w pełni adresowalne ścieżką.
