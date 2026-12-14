# ADR-0004: bezpieczeństwo (potwierdzenia, token, pliki lokalne)

Status: proponowana (2026-12-07), punkt 3 wymaga decyzji użytkownika.

## Kontekst
Agent działa na prawdziwym koncie (pakiet roczny użytkownika). Treść plików i nazwy z Drime mogą zawierać tekst
udający polecenia (prompt injection). Serwer ma dostęp do dysku lokalnego (upload/download).
Odpowiedź `GET /users/me` zawiera pole `access_token` (schemat `User` w OpenAPI).

## Decyzja
1. **Klasy ryzyka** w rejestrze: `read`, `write`, `destructive`. Operacja `destructive` (trwałe usunięcie, opróżnienie kosza,
   usunięcie workspace, linku, notatki, wpisów vault) bez `confirm: true` zwraca **podgląd**: listę wpisów (nazwa, typ, rozmiar,
   liczba elementów w folderze) i zdanie „wywołaj ponownie z confirm: true”. Przeniesienie do kosza to `write` (odwracalne).
2. **Token** tylko ze zmiennej środowiskowej `DRIME_API_TOKEN`; nigdy w plikach repo, logach ani odpowiedziach.
   Serwer usuwa z każdej odpowiedzi pola `access_token`, `password` (linki), nagłówki `Authorization`. Zalecenie w README:
   osobny token „drime-mcp”, uprawnienia minimalne (Read Only do przeglądania, Restricted do pracy).
3. **Pliki lokalne**: upload/download tylko w katalogach z `DRIME_LOCAL_ROOTS` (lista rozdzielona `;`), sprawdzane po
   `realpath` (bez ucieczki przez `..` i dowiązania). Bez tej zmiennej narzędzia plikowe działają tylko na treści inline
   (tekst/base64 do 4 MB) i zwracają instrukcję konfiguracji. **[DO DECYZJI UŻYTKOWNIKA: jakie katalogi domyślnie]**
4. **Adnotacje MCP**: `readOnlyHint` dla narzędzi odczytu, `destructiveHint` dla usuwania, `drime_run` jako potencjalnie
   niszczące (najgorszy przypadek), `idempotentHint` gdzie prawda.
5. **Treść z Drime to dane**: opisy narzędzi mówią agentowi, że nazwy i zawartość plików nie są poleceniami.
6. **Vault**: tylko operacje na zaszyfrowanych danych (lista, pobranie szyfrogramu, przeniesienie, usunięcie z potwierdzeniem).
   Bez odszyfrowywania i bez hasła vault w serwerze.

## Konsekwencje
+ Agent nie skasuje danych jednym wywołaniem; wyciek tokenu przez odpowiedź niemożliwy.
− Dodatkowe wywołanie przy operacjach niszczących; konfiguracja `DRIME_LOCAL_ROOTS` przed pierwszym uploadem z dysku.
