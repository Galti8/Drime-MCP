# ADR-0008: preferencje użytkownika i nazwane miejsca

Status: proponowana (2026-12-14).

## Kontekst
Użytkownik chce, żeby MCP zapamiętywał preferencje, np. „zapisuj zawsze w folderze X na dysku B”. Odpowiedź na P1:
katalogi wskazuje użytkownik w rozmowie. Projekt będzie publiczny, więc żadnych stałych ścieżek w kodzie.

## Decyzja
1. **Plik** `prefs.json` w katalogu konfiguracji użytkownika (ADR-0010 pkt 2), schemat zod z polem `version`,
   zapis atomowy (plik tymczasowy + zmiana nazwy), odczyt przy każdym wywołaniu (zmiany z CLI i innych sesji działają od razu;
   przy równoczesnym zapisie wygrywa ostatni, akceptowalne).
2. **Klucze v1**:
   | Klucz | Przykład | Znaczenie |
   |---|---|---|
   | `downloadDir` | `D:\Pobrane\Drime` | domyślny katalog pobierania, gdy rozmowa nie wskazuje innego; nieustawiony = systemowy folder Pobrane |
   | `uploadFolder` | `/Inbox` | domyślny folder w Drime dla wysyłanych plików |
   | `workspaceId` | `0` | domyślna przestrzeń |
   | `onConflict` | `rename` | domyślna reakcja na kolizję nazw (upload, copy); fabrycznie `fail` |
   | `verify` | `basic` \| `full` | poziom sprawdzania po zapisie (ADR-0009); `full` = SHA-256 dla uploadów |
   | `journal` | `true` | dziennik zapisów (ADR-0009 pkt 5); `false` wyłącza; zmiana jak `localAccess`: tylko z terminala lub przez elicitation |
   | `places` | `{"faktury": "drime:/Firma/Faktury", "pobrane": "local:D:\\Pobrane"}` | nazwane miejsca używane jako `@faktury` |
   | `localAccess` | `{"mode": "open", "allow": [], "denyExtra": []}` | ADR-0004 pkt 2–3; `denyExtra` tylko zawęża (lista zakazana bez wyjątków); zmiana tylko z terminala lub przez elicitation |
3. **Narzędzie** `drime_prefs` (`get` / `set` / `unset`): model ustawia preferencję, gdy użytkownik o to prosi
   („zapamiętaj, że pobrane pliki mają iść do …”). Ścieżki lokalne w preferencjach przechodzą tę samą kontrolę co w narzędziach
   (lista zakazana). `localAccess` przez MCP: tylko z elicitation (inaczej odmowa z instrukcją polecenia terminalowego).
4. **Widoczność**: `drime_status` zwraca bieżące preferencje i miejsca, żeby model znał domyślne cele bez zgadywania;
   każde narzędzie używające wartości domyślnej mówi w wyniku, skąd ją wzięło (`"destination": "/Inbox (prefs.uploadFolder)"`).
5. CLI: `drime-mcp prefs get|set|unset` z tą samą walidacją.

6. `places` zmienia się po jednym: klucz `places.<nazwa>`. Uszkodzony `prefs.json` = błąd `PREFS_BROKEN`, bez domyślnych
   wartości i bez nadpisania (plik może ograniczać dostęp). `downloadDir` i miejsca `local:` muszą istnieć.

## Konsekwencje
+ Użytkownik mówi raz „zawsze zapisuj w …” i działa to we wszystkich klientach i sesjach.
+ Zero stałych ścieżek w kodzie; każda instalacja ma własne preferencje.
− Preferencje są wspólne dla wszystkich sesji jednego użytkownika (profile mogą przyjść później, poza v1).
