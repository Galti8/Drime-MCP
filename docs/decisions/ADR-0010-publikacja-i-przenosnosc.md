# ADR-0010: publiczny projekt na GitHubie, bez stałych ścieżek

Status: proponowana (2026-12-14, poprawiona po recenzji krytyka 1).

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
   | Windows | `%USERPROFILE%\.drime-mcp` | `%USERPROFILE%\.drime-mcp\state` |
   | macOS | `~/Library/Application Support/drime-mcp` | to samo |
   | Linux | `$XDG_CONFIG_HOME/drime-mcp` (`~/.config`) | `$XDG_STATE_HOME/drime-mcp` (`~/.local/state`) |
   Windows poza AppData (zmiana 2026-12-22): Claude Desktop ze sklepu dostaje prywatną kopię `%APPDATA%`, więc preferencje
   nie byłyby wspólne z OpenCode i terminalem.
   Nadpisanie jednym `DRIME_MCP_HOME` (testy, instalacje przenośne).
3. **Języki**: kod, opisy narzędzi i komunikaty dla modelu po angielsku (publiczność, jakość modeli); słowa kluczowe
   `drime_find` po angielsku i polsku; README po angielsku + `README.pl.md`; dokumentacja projektowa w `docs/` po polsku.
4. **Bez redystrybucji dokumentacji Drime**: `docs/research/snapshots/` w `.gitignore`; `scripts/fetch-snapshots.mjs`
   pobiera aktualne `openapi.yaml` i `llms-full.txt`; test kontraktowy używa ich, gdy są (w CI pobiera je pierwszy krok).
   Rejestr zawiera fakty potrzebne do współpracy z API (metody, ścieżki, nazwy pól) i opisy pisane własnymi słowami,
   bez kopiowania tekstu dokumentacji Drime. Czy `docs/` (research parafrazujący dokumentację) trafia do publicznego
   repozytorium: decyzja użytkownika P8 przed wydaniem.
5. **Prywatność**: `docs/private/` w `.gitignore`; `scripts/privacy-check.mjs` przeszukuje pliki śledzone przez git
   **i całą historię** (`git log -p --all`) pod kątem wzorców ogólnych ze śledzonego `scripts/privacy-patterns.txt`
   (e-maile, długie tokeny, ścieżki domowe) i, gdy istnieje, prywatnych z `docs/private/privacy-patterns.txt`;
   uruchamiany przed każdym commitem wydania i w CI (tam tylko wzorce ogólne). Tożsamość git w tym repo to zastępcza
   `drime-mcp-dev`; przed publikacją użytkownik wybiera tożsamość GitHub (np. adres noreply) i decyduje, czy publikować
   historię, czy świeże repo z jednym commitem.
6. **CI** (GitHub Actions): Windows, macOS, Ubuntu × Node 22, 24, 26: build, testy jednostkowe, kontraktowe, e2e;
   testy na żywo tylko ręcznie (workflow_dispatch z sekretem repozytorium, poza v1).
7. **Wydanie**: `package.json` z polem `files` (`dist`, `README*`, `LICENSE`, `CHANGELOG.md`); `npm pack --dry-run`
   sprawdzany w CI (brak `test/`, `docs/`, `scripts/`), SemVer, CHANGELOG.

## Konsekwencje
+ Każdy może zainstalować jednym poleceniem i skonfigurować `setup`; brak śladów prywatnych danych autora.
− Dodatkowa praca: CI na 3 systemach, README w dwóch językach, sprawdzenie prywatności przed wydaniem.
