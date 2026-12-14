# ADR-0010: publiczny projekt na GitHubie, bez stałych ścieżek

Status: proponowana (2026-12-14).

## Kontekst
Użytkownik chce na końcu udostępnić MCP publicznie na GitHubie. Wymaga to przenośności (Windows, macOS, Linux),
prostej instalacji, braku danych osobowych w repozytorium i historii, oraz poszanowania licencji Drime
(OpenAPI Drime ma licencję „Proprietary”).

## Decyzja
1. **Dystrybucja**: pakiet npm `drime-mcp` (nazwa wolna 2026-12-14) z poleceniem `drime-mcp` (bez argumentów: serwer stdio;
   podpolecenia `setup`, `status`, `logout`, `prefs`, `history`, `doctor`, `config`). Klienci uruchamiają `npx -y drime-mcp`
   albo `node <instalacja>/dist/index.js`. Licencja MIT, dopisek „nieoficjalny, niezwiązany z Drime”.
2. **Katalogi** wyliczane z systemu, nigdy wpisane na stałe:
   | System | Konfiguracja (prefs) | Stan (dziennik, cache) |
   |---|---|---|
   | Windows | `%APPDATA%\drime-mcp` | `%LOCALAPPDATA%\drime-mcp` |
   | macOS | `~/Library/Application Support/drime-mcp` | to samo |
   | Linux | `$XDG_CONFIG_HOME/drime-mcp` (`~/.config`) | `$XDG_STATE_HOME/drime-mcp` (`~/.local/state`) |
   Nadpisanie jednym `DRIME_MCP_HOME` (testy, instalacje przenośne).
3. **Języki**: kod, opisy narzędzi i komunikaty dla modelu po angielsku (publiczność, jakość modeli); słowa kluczowe
   `drime_find` po angielsku i polsku; README po angielsku + `README.pl.md`; dokumentacja projektowa w `docs/` po polsku.
4. **Bez redystrybucji dokumentacji Drime**: `docs/research/snapshots/` w `.gitignore`; `scripts/fetch-snapshots.mjs`
   pobiera aktualne `openapi.yaml` i `llms-full.txt`; test kontraktowy używa ich, gdy są (w CI pobiera je pierwszy krok).
5. **Prywatność**: `docs/private/` w `.gitignore`; `scripts/privacy-check.mjs` przeszukuje pliki śledzone przez git
   pod kątem wzorców z nieśledzonej listy `docs/private/privacy-patterns.txt` oraz ogólnych (e-maile, długie tokeny,
   ścieżki domowe); uruchamiany przed każdym commitem wydania i w CI. Tożsamość git w tym repo to zastępcza
   `drime-mcp-dev`; przed publikacją użytkownik wybiera tożsamość GitHub (np. adres noreply) i decyduje, czy publikować
   historię, czy świeże repo z jednym commitem.
6. **CI** (GitHub Actions): Windows, macOS, Ubuntu × Node 20, 22, 24: build, testy jednostkowe, kontraktowe, e2e;
   testy na żywo tylko ręcznie (workflow_dispatch z sekretem repozytorium, poza v1).
7. **Wydanie**: `npm pack --dry-run` (lista plików bez docs/private, snapshotów i testów na żywo), SemVer, CHANGELOG.

## Konsekwencje
+ Każdy może zainstalować jednym poleceniem i skonfigurować `setup`; brak śladów prywatnych danych autora.
− Dodatkowa praca: CI na 3 systemach, README w dwóch językach, sprawdzenie prywatności przed wydaniem.
