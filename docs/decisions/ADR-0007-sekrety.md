# ADR-0007: przechowywanie tokenu i ochrona przed innymi agentami

Status: proponowana (2026-12-14, poprawiona po recenzji krytyka 1).

## Kontekst
- Użytkownik chce skryptu, który pozwala wpisać sekrety, i ochrony przed agentami z innych sesji (Claude Code, OpenCode
  z pełnymi uprawnieniami), żeby przypadkiem nie odczytały tokenu ani innych wrażliwych danych.
- Wcześniejsza propozycja (zmienna środowiskowa użytkownika) jest sprzeczna z tym celem: każdy agent może wypisać
  zmienne środowiskowe (`env`, `Get-ChildItem env:`).
- Model zagrożeń (ten sam użytkownik systemu):
  | # | Zagrożenie | Typowa droga |
  |---|---|---|
  | T1 | token w plikach, które agenci czytają lub commitują | konfiguracje klientów MCP, `.env`, historia powłoki, argumenty procesu |
  | T2 | token w wynikach narzędzi i logach → transkrypty | echo tokenu, błędy z nagłówkami, pole `access_token` w `/users/me` |
  | T3 | użytkownik wkleja token do czatu → transkrypt na dysku | prośba agenta „podaj token” |
  | T4 | inny proces celowo czyta magazyn sekretów | API Credential Manager / D-Bus Secret Service |
  | T5 | serwer użyty do wywiezienia sekretów z dysku | `drime_upload ~/.ssh/id_ed25519` po prompt injection |
- Biblioteki (npm, 2026-12-14): `@napi-rs/keyring` 2.1.3 (aktywnie rozwijana, gotowe binaria Windows/macOS/Linux,
  następca archiwalnego `keytar` 7.9.0).

## Decyzja
1. **Magazyn**: systemowy sejf przez `@napi-rs/keyring` (Windows Credential Manager, macOS Keychain, Linux Secret Service),
   wpis `service = "drime-mcp"`, `account = "<profil>"` (domyślnie `default`). Kolejność odczytu przy starcie:
   sejf → plik `secret` → `DRIME_API_TOKEN` (tylko CI; `drime_status` ostrzega) → brak (instrukcja).
   Linux bez Secret Service: `setup` podaje instrukcję instalacji keyringu (gnome-keyring, KWallet); dopiero jawne
   `setup --store file` zapisuje token w pliku `secret` w katalogu konfiguracji (uprawnienia 0600, katalog na liście
   zakazanej z ADR-0004, ostrzeżenie w `status`: każdy proces użytkownika może go odczytać). Ten sam backend
   (`DRIME_MCP_SECRET_BACKEND=file`, `DRIME_MCP_HOME` tymczasowy) służy testom; osobnego backendu testowego nie ma.
2. **Wpisywanie sekretów** tylko przez polecenie w terminalu: `drime-mcp setup` (z npm: `npx -y drime-mcp setup`;
   z repozytorium: `scripts/setup.cmd` do kliknięcia na Windows, `scripts/setup.sh` na macOS/Linux). Ukryte wpisywanie
   (bez echa), sprawdzenie tokenu przez `GET /users/me` (pokazuje nazwę konta i zamaskowany e-mail), zapis do sejfu.
   Skrypty z repozytorium: `setup.cmd` i `setup.sh` (bez wariantu `.ps1`).
   Token **nigdy** jako argument wiersza poleceń (historia, lista procesów); automatyzacja tylko przez `--stdin`.
   Pozostałe polecenia: `drime-mcp status`, `drime-mcp logout` (usuwa z sejfu), `drime-mcp doctor`,
   `drime-mcp config <klient>` (wypisuje gotową konfigurację klienta bez tokenu, z rzeczywistą ścieżką instalacji;
   plików klientów nie edytuje).
3. **Nigdy w czacie**: brak tokenu → narzędzia odpowiadają „uruchom `drime-mcp setup` w terminalu; nie wklejaj tokenu do czatu”.
   Serwer nie ma narzędzia przyjmującego token.
4. **Czystość wyjść** (T2): redakcja pól `access_token`, `token`, `password`, `secret`, nagłówka `Authorization` w każdej
   odpowiedzi, logu i komunikacie błędu; test jednostkowy z tokenem-wartownikiem sprawdza, że nie pojawia się nigdzie.
5. **T5**: twarda lista zakazana z ADR-0004 pkt 2 (w tym katalog serwera i magazyny poświadczeń).
6. **T4 (uczciwie)**: na Windows i Linux proces działający jako ten sam użytkownik może odczytać sejf przez API systemu;
   na macOS Keychain pyta użytkownika, gdy inna aplikacja chce odczytać wpis. Pełna izolacja wymaga osobnego konta systemu
   (poza zakresem). Środki łagodzące w README: osobny token tylko dla MCP, minimalne uprawnienia (Read Only / Restricted),
   wymiana tokenu (`setup` nadpisuje, stary usunąć w panelu Drime), przykładowe reguły odmowy dla innych agentów
   (np. `permissions.deny` w Claude Code) w README do samodzielnego wklejenia.
7. Te same zasady dla innych sekretów, gdyby się pojawiły (np. hasła linków nie są zapisywane; vault: nigdy hasło).

## Konsekwencje
+ Token nie leży w żadnym pliku tekstowym, zmiennej środowiskowej, konfiguracji klienta ani transkrypcie.
+ Jedno polecenie konfiguracji dla użytkowników publicznej wersji.
− Jedna zależność natywna (`@napi-rs/keyring`); plan B: systemowe CLI (`security` na macOS, `secret-tool` na Linux,
  PowerShell DPAPI na Windows) za tym samym interfejsem `secrets.ts`.
− Ochrona przed celowym atakiem procesu tego samego użytkownika jest ograniczona (pkt 6) i README mówi to wprost.
