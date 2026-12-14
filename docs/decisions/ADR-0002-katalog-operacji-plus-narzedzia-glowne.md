# ADR-0002: katalog operacji (find/describe/run) + kilkanaście narzędzi głównych

Status: proponowana (2026-12-07, uzupełniona 2026-12-14), do potwierdzenia przez użytkownika.

## Kontekst
- Token osobisty sięga co najmniej 66 operacji z OpenAPI i wielu tras spoza specyfikacji (~150+ łącznie).
- Jedno narzędzie MCP na operację = dziesiątki tysięcy tokenów definicji w kontekście każdej sesji;
  słabsze modele (OpenCode/DeepSeek, Haiku) gorzej wybierają spośród setek narzędzi.
- Użytkownik chce wzorca MagicScript: lista „skryptów”, agent uruchamia akcję z dopełnionymi parametrami
  ([research/10](../research/10-wzorzec-magicscript.md)).
- Najczęstsze zadania (lista, szukanie, upload, download, przenoszenie) wymagają kilku wywołań API
  i znajomości pułapek (id vs hash, próg 5 MB, paginacja).

## Decyzja
Dwie warstwy nad jednym rejestrem operacji (single source of truth):
1. **Narzędzia katalogu** (dostęp do 100% funkcji):
   `drime_find` (szukaj operacji i przepisów po słowach, PL/EN), `drime_describe` (pełny schemat parametrów,
   przykład, zakres, klasa ryzyka, pułapki), `drime_run` (wykonaj operację z walidacją parametrów).
2. **Narzędzia główne** (12, najczęstsze zadania, gotowe przepisy wieloetapowe): status, lista, szukanie, info, mkdir,
   upload, download, przenieś/zmień nazwę, kopiuj, usuń, kosz, link udostępniania.
3. **Narzędzia pomocnicze** (2): `drime_prefs` (preferencje, ADR-0008) i `drime_history` (dziennik, ADR-0009).
Razem 17 narzędzi; pełna lista w PLAN §3.4.
Operacje klasy NISZCZĄCEJ (trwałe usunięcie, opróżnienie kosza, usunięcie workspace) zwracają najpierw
podgląd skutków, a wykonują się dopiero z `confirm: true`.

## Konsekwencje
+ Mały, stały koszt kontekstu niezależnie od liczby operacji; nowe trasy dodaje się do rejestru bez zmiany narzędzi.
+ Częste zadania w jednym wywołaniu, z ukrytymi pułapkami (jak skrypty MagicScript).
− `drime_run` przyjmuje parametry jako obiekt ogólny: walidację robi serwer (zod) i zwraca precyzyjny błąd
  z poprawnym schematem, zamiast walidacji po stronie klienta.
− Dodatkowe wywołanie `drime_describe` przed nieznaną operacją.
Alternatywy odrzucone: (a) jedno narzędzie na operację – koszt kontekstu, (b) tylko katalog – zbyt wiele kroków
przy codziennych zadaniach i większe ryzyko błędów agenta.
