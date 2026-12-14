# 05. Klienty MCP: Claude Code, Claude Desktop (Windows), OpenCode

Stan na: 2026-12-07. Sekcje C, D, E. Plik ze specyfikacją i SDK: `04-mcp-sdk.md` w tym samym katalogu.

Legenda: każdy fakt ma źródło i datę pobrania. **[NIEPOTWIERDZONE]** oznacza, że fakt nie został potwierdzony albo źródła się różnią. Nic nie instalowano, żadnej konfiguracji nie zmieniono.

Założenia przykładów: serwer uruchamiany poleceniem `node "C:\path\to\drime-mcp\dist\index.js"`, token w zmiennej `DRIME_API_TOKEN`. Ścieżka zawiera spacje, więc w JSON musi być w cudzysłowie lub w tablicy `args`.

---

## C. Claude Code

Źródło główne: https://code.claude.com/docs/en/mcp (pobrano 2026-12-07), jeśli nie podano inaczej.

### C1. Dodawanie serwera stdio przez CLI

Składnia (potwierdzona przykładem z docs):

```
claude mcp add [options] <name> -- <command> [args...]
```

- `--scope` / `-s`: `local` (domyślnie), `project`, `user`.
- `--env` / `-e`: `KEY=value`, można podać wielokrotnie.
- `--transport stdio`: jawnie podać transport.
- `--`: wszystko po nim trafia do serwera bez zmian.
- Pułapka: jeśli nazwa serwera stoi zaraz po `--env`, CLI potraktuje ją jak kolejną parę `KEY=value` i odrzuci. Rozwiązanie: dodać `--transport stdio` przed nazwą (potwierdzone w docs).

Przykład dla zakresu user (wartość tokena wpisać samemu, nie w czacie; w tym przykładzie to placeholder):

```powershell
claude mcp add --transport stdio --scope user --env DRIME_API_TOKEN=WPISZ_TOKEN drime -- node "C:\path\to\drime-mcp\dist\index.js"
```

Uwaga: taki zapis trafia do pliku konfiguracyjnego jawnym tekstem i do historii shella. Preferowany jest wariant z `.mcp.json` i `${DRIME_API_TOKEN}` (C2).

Windows: w pobranym fragmencie docs nie ma wzmianki o `cmd /c npx` [NIEPOTWIERDZONE]. Przy uruchamianiu przez `node` z pełną ścieżką nie jest to potrzebne. Claude Desktop w przykładzie z filesystem server używa `"command": "npx"` na Windows bez `cmd /c` (https://modelcontextprotocol.io/docs/develop/connect-local-servers, 2026-12-07).

### C2. Plik `.mcp.json` (zakres project)

Format (potwierdzony przykładem z docs, 2026-12-07):

```json
{
  "mcpServers": {
    "drime": {
      "type": "stdio",
      "command": "node",
      "args": ["C:/path/to/drime-mcp/dist/index.js"],
      "env": {
        "DRIME_API_TOKEN": "${DRIME_API_TOKEN}"
      }
    }
  }
}
```

Zasady z docs:
- `type`: `http` (lub `streamable-http`), `sse` (przestarzały), `ws`, `stdio`. Wpis z `url` bez `type` jest odrzucany.
- `${VAR}` rozwija się do wartości zmiennej, `${VAR:-domyslna}` ma wartość domyślną. Brakująca zmienna bez domyślnej: Claude Code ostrzega i ładuje serwer z dosłownym tekstem `${VAR}`. Pusty string traktowany jest jak ustawiony.
- Serwery z `.mcp.json` w zakresie project wymagają zatwierdzenia w trybie interaktywnym przed załadowaniem.
- Ścieżka z ukośnikami `/` działa w `args` na Windows. Wariant z `\\` też, ale wymaga podwójnego escape w JSON.

Tokena nie wpisywać do pliku. `${DRIME_API_TOKEN}` rozwija się z zmiennej środowiskowej systemu, więc trzeba ją ustawić w środowisku Windows przed startem Claude Code.

### C3. Zakresy (scope) i pierwszeństwo

| Zakres | Gdzie działa | Gdzie zapisane |
|---|---|---|
| local (domyślny) | tylko bieżący projekt, prywatnie | `~/.claude.json`, pod ścieżką projektu |
| project | bieżący projekt, współdzielone przez git | `.mcp.json` w katalogu projektu |
| user | wszystkie projekty, prywatnie | `~/.claude.json` |

Pierwszeństwo (od najwyższego): local, project, user, serwery z pluginów, konektory claude.ai. Przy tej samej nazwie w kilku miejscach wygrywa **cały wpis** z najwyższego źródła, pola nie są scalane. Organizacyjne `managedMcpServers` mają wyższe pierwszeństwo od wszystkich. Źródło: docs (2026-12-07).

Zalecenie: zakres `user` dla osobistego serwera Drime (dostępny we wszystkich projektach), a token z `${DRIME_API_TOKEN}`. Czy `${VAR}` rozwija się także we wpisach zakresu user (w `~/.claude.json`), nie potwierdzono [NIEPOTWIERDZONE]. Jeśli nie, użyć `.mcp.json` w projekcie.

### C4. Limity wyniku narzędzia

Źródło: sekcja "MCP output limits and warnings" w https://code.claude.com/docs/en/mcp (2026-12-07).

- **`MAX_MCP_OUTPUT_TOKENS`**: domyślny limit **25 000 tokenów** na wynik narzędzia MCP. Zmiana w powłoce przed startem Claude Code (w PowerShell: `$env:MAX_MCP_OUTPUT_TOKENS = "50000"`; w bashu `export`).
- Próg ostrzeżenia w przeglądarce transkryptu: **10 000 tokenów** (stały).
- Zapis na dysk: wynik tekstowy dłuższy niż **50 000 znaków** (bez obrazów) jest zapisywany do pliku i w rozmowie zostaje odwołanie. Ustawienie `MAX_MCP_OUTPUT_TOKENS` tego progu nie zmienia.
- Dla własnego serwera: w `tools/list` można ustawić `_meta["anthropic/maxResultSizeChars"]`, co podnosi próg dla danego narzędzia, z twardym sufitem **500 000 znaków**. Dotyczy tekstu; obrazy nadal podlegają `MAX_MCP_OUTPUT_TOKENS`.

Wniosek dla Drime: paginować listy (`limit`, `cursor`), a nie podnosić limitów.

### C5. Odroczone narzędzia (MCP tool search)

Źródło: sekcja "Scale with MCP tool search" (2026-12-07).

- Domyślnie włączone. Definicje narzędzi są odraczane; przy starcie ładowane są tylko nazwy narzędzi i instrukcje serwera.
- Brak stałego limitu liczby narzędzi na serwer; praktyczny limit to budżet kontekstu.
- Zmienna `ENABLE_TOOL_SEARCH`:
  - `auto` (tryb progowy): narzędzia ładowane od razu, dopóki ich definicje mieszczą się w 10% okna kontekstu; powyżej tego progu włącza się odraczanie.
  - `auto:N`: próg w procentach, np. `auto:5`.
  - `false`: wyłącza tool search.
- Narzędzia bez odraczania: w konfiguracji serwera `"alwaysLoad": true` (wszystkie narzędzia serwera ładowane od razu) albo `"alwaysLoad": false` (wszystkie za wyszukiwaniem). Wymaga Claude Code v2.1.287 lub nowszego.
- Autorzy serwerów: opis narzędzia ładowanego przez wyszukiwanie może mieć do **16 384 znaków** (od v2.1.296; wcześniej 2048). Źródło: docs (2026-12-07).

### C6. Timeouty

| Zmienna / pole | Znaczenie | Domyślnie | Źródło |
|---|---|---|---|
| `MCP_TIMEOUT` | start serwera, ms (np. `10000`) | nie podano w pobranym fragmencie [NIEPOTWIERDZONE] | docs (2026-12-07) |
| `MCP_TOOL_TIMEOUT` | limit jednego wywołania narzędzia, ms | "około 28 godzin" (docs) | docs (2026-12-07) |
| pole `timeout` w wpisie serwera (`.mcp.json`) | nadpisuje `MCP_TOOL_TIMEOUT` dla tego serwera, ms; wartości poniżej 1000 ignorowane | brak | docs (2026-12-07) |
| `CLAUDE_CODE_MCP_TOOL_IDLE_TIMEOUT` | limit bezczynności; 0 wyłącza | 5 min (HTTP/SSE/WS), 30 min (stdio) | docs (2026-12-07) |

Przykład wpisu z własnym timeoutem (dla długich operacji Drime):

```json
{
  "mcpServers": {
    "drime": {
      "type": "stdio",
      "command": "node",
      "args": ["C:/path/to/drime-mcp/dist/index.js"],
      "env": { "DRIME_API_TOKEN": "${DRIME_API_TOKEN}" },
      "timeout": 120000
    }
  }
}
```

### C7. Adnotacje, outputSchema, progress w Claude Code

- Czy Claude Code wykorzystuje `outputSchema`, `structuredContent`, adnotacje (`readOnlyHint`, `destructiveHint`) do zgód i prezentacji: docs nie opisują tego w pobranym materiale [NIEPOTWIERDZONE].
- Progress notifications: nie potwierdzono obsługi w pobranym fragmencie [NIEPOTWIERDZONE].

---

## D. Claude Desktop (Windows)

Źródło: https://modelcontextprotocol.io/docs/develop/connect-local-servers (pobrano 2026-12-07), jeśli nie podano inaczej.

### D1. Ścieżka pliku konfiguracyjnego

- Windows: `%APPDATA%\Claude\claude_desktop_config.json`. W Eksploratorze: `C:\Users\<użytkownik>\AppData\Roaming\Claude\claude_desktop_config.json`.
- Otwarcie: Ustawienia → Developer → "Edit Config".
- Po zapisie: pełne zamknięcie Claude Desktop i ponowne uruchomienie (docs).

### D2. Format wpisu serwera

```json
{
  "mcpServers": {
    "drime": {
      "command": "node",
      "args": [
        "C:\\path\\to\\drime-mcp\\dist\\index.js"
      ],
      "env": {
        "DRIME_API_TOKEN": "WPISZ_TOKEN"
      }
    }
  }
}
```

- Ścieżki w `args` absolutne, z podwójnymi ukośnikami wstecznymi w JSON (docs podają taki zapis dla Windows).
- Pole `env` jest obsługiwane (docs, sekcja ENOENT i `APPDATA`).
- Rozwijanie `${DRIME_API_TOKEN}` w `claude_desktop_config.json`: nie potwierdzono w dokumentacji [NIEPOTWIERDZONE]. Dlatego przykład ma wartość wpisaną wprost.
- **Uwaga bezpieczeństwa:** token w tym pliku jest zapisany jawnym tekstem w profilu użytkownika. Plik nie powinien trafić do repozytorium. Nie wklejać prawdziwego tokena w czacie.

### D3. Wymagania środowiska

- Docs filesystem server wymaga Node.js 24 lub nowszego. Dotyczy tego konkretnego pakietu, a nie SDK. Nasz serwer wymaga Node >= 20 (pakiet `@modelcontextprotocol/server`, zob. `04-mcp-sdk.md`).
- Jeśli serwer nie startuje, a w logu widać `${APPDATA}` w ścieżce, docs zalecają dodać `"env": { "APPDATA": "C:\\Users\\<user>\\AppData\\Roaming" }`.
- npm: docs zalecają globalną instalację npm, gdy `npx` zawodzi. Nie dotyczy `node <ścieżka>`.

### D4. Logi i diagnostyka

- Katalog logów: `%APPDATA%\Claude\logs`.
- `mcp.log`: połączenia i błędy połączeń MCP.
- `mcp-server-<NAZWA>.log`: stderr serwera. Dlatego logi serwera idą na stderr (zob. `04-mcp-sdk.md`, A8).
- Podgląd w PowerShell: `type "$env:AppData\Claude\logs\mcp*.log"` (docs).

### D5. Pakiet `.mcpb` (dawniej DXT)

Źródło: https://github.com/modelcontextprotocol/mcpb (pobrano 2026-12-07).

- `.mcpb` to archiwum zip z lokalnym serwerem i `manifest.json`. Pozwala instalować serwer w Claude Desktop jednym kliknięciem. Projekt przemianowany z DXT na MCPB; CLI to `mcpb`.
- Instalacja CLI: `npm install -g @anthropic-ai/mcpb`. Potem `mcpb init` (tworzy `manifest.json`) i `mcpb pack` (tworzy plik `.mcpb`).
- `manifest.json`: jedynym wymaganym plikiem jest manifest. Typy serwera: `node`, `python`, `binary`, `uv` (wg strony). Pole `server.entry_point` dla Node.
- Szczegóły `mcp_config` (`${__dirname}`), `user_config` (wartości wrażliwe, np. token, wpisywane przez użytkownika w UI) i `manifest_version`: nie potwierdzono w pobranym materiale [NIEPOTWIERDZONE]. Źródło do sprawdzenia: `MANIFEST.md` w repozytorium mcpb.
- Ocena: dla osobistego serwera z jednym tokenem wystarczy wpis JSON z D2. `.mcpb` ma sens przy dystrybucji innym osobom lub gdy token ma być wpisywany w UI Desktopa.

### D6. Co wspiera Desktop

- Narzędzia: tak (przykład w docs: lista narzędzi w "Manage connectors").
- Adnotacje, `outputSchema`, resources, prompts, elicitation: nie potwierdzono [NIEPOTWIERDZONE] dla Desktopa.

---

## E. OpenCode

Źródło główne: https://opencode.ai/docs/mcp-servers/ oraz https://opencode.ai/docs/config (pobrano 2026-12-07).

**Ważna rozbieżność:** aktualna dokumentacja (pobrana 2026-12-07) opisuje format z zagnieżdżeniem `mcp.servers`, polami `type: "local"`, `command` (tablica), `environment`, `disabled` i `timeout` jako obiekt, oraz uprawnieniami `permissions`. Format z pytania (`"mcp"` bez `servers`, `enabled`, `timeout` jako liczba, `tools: {"nazwa_*": false}`) nie został znaleziony w obecnej dokumentacji. Może to być starsza wersja OpenCode albo zmieniona dokumentacja [NIEPOTWIERDZONE]. Przed edycją sprawdzić wersję zainstalowanego OpenCode i przetestować na jednym serwerze.

### E1. Lokalizacja konfiguracji

- Globalna: `~/.config/opencode/opencode.json` (lub `.jsonc`). Dokumentacja podaje tylko ścieżkę `~/.config/opencode/opencode.json(c)` (2026-12-07).
- Na Windows `~` to katalog profilu, czyli `C:\Users\<użytkownik>\.config\opencode\opencode.json`. Wariant `%USERPROFILE%` nie został potwierdzony w dokumentacji [NIEPOTWIERDZONE]. Katalog `~/.config/opencode/bridge` używany przez bridge z konfiguracji użytkownika potwierdza, że ta ścieżka działa na tym komputerze.
- Projektowa: `opencode.json` lub `opencode.jsonc` w katalogu projektu albo w `.opencode/`.
- Systemowa: `%ProgramData%\opencode` (docs).

### E2. Format serwera lokalnego (aktualna dokumentacja)

Źródło: https://opencode.ai/docs/mcp-servers/ (2026-12-07).

```jsonc
{
  "mcp": {
    "servers": {
      "drime": {
        "type": "local",
        "command": [
          "node",
          "C:\\path\\to\\drime-mcp\\dist\\index.js"
        ],
        "environment": {
          "DRIME_API_TOKEN": "{env:DRIME_API_TOKEN}"
        },
        "disabled": false,
        "timeout": {
          "startup": 30000,
          "catalog": 30000,
          "execution": 43200000
        }
      }
    }
  }
}
```

Zasady z dokumentacji:
- Klucz `type`: wymagany, wartość `"local"`.
- `command`: wymagany, tablica: plik wykonywalny i argumenty osobno.
- `environment` (nie `env`): zmienne dodawane do środowiska procesu. Flaga CLI `--env` jest osobna.
- Sekrety: składnia `{env:NAZWA}`. Składnia `$NAZWA` w stringach JSON nie jest rozwijana.
- `disabled`: `true` zachowuje wpis, ale nie łączy serwera. Klucza `enabled` dla lokalnych serwerów w dokumentacji nie ma.
- `timeout`: obiekt z kluczami `startup` (domyślnie 30 s), `catalog` (30 s), `execution` (12 h), w milisekundach, dodatnie liczby całkowite. Wartości domyślne można ustawić w `mcp.timeout`.
- Opcjonalne pola dla lokalnych: `cwd`, `codemode`, `protocol`, `pool`. Dla serwera sprawdzanego pod kątem nowszej rewizji protokołu (2026-07-28) docs wspominają `"protocol": "legacy"` dla starszych serwerów, aby uniknąć dodatkowego procesu do sondowania [NIEPOTWIERDZONE co do pełnej semantyki].

**Starszy format wg pytania (nie potwierdzony w aktualnej dokumentacji):**

```jsonc
{
  "mcp": {
    "drime": {
      "type": "local",
      "command": ["node", "C:\\path\\to\\drime-mcp\\dist\\index.js"],
      "environment": { "DRIME_API_TOKEN": "{env:DRIME_API_TOKEN}" },
      "enabled": true,
      "timeout": 300000
    }
  }
}
```

Nie używać bez sprawdzenia wersji OpenCode.

### E3. Wyłączanie pojedynczych narzędzi

Aktualna dokumentacja nie zawiera klucza `tools` ani wzorca `"nazwa_*": false` dla lokalnych serwerów. Kontrola dostępu idzie przez `permissions`, z polami `action`, `resource`, `effect`. Dopasowanie po znormalizowanej nazwie `<serwer>_<narzędzie>` (źródło: docs, 2026-12-07):

```jsonc
{
  "permissions": [
    {
      "action": "drime_*",
      "resource": "*",
      "effect": "deny"
    }
  ]
}
```

- Wpis ten ukrywa narzędzia serwera `drime` bez rozłączania serwera. Format tablicy `permissions` wynika ze streszczenia docs; przed użyciem zweryfikować w dokumentacji albo schemacie konfiguracji [NIEPOTWIERDZONE co do dokładnej struktury].
- Dla ograniczenia do tylko-odczytu można zablokować wzorce zapisu (np. `drime_*_delete`), zakładając konwencję nazw z `04-mcp-sdk.md` (F2). Nazwy narzędzi muszą być przewidywalne.
- `"codemode": false` wystawia narzędzia serwera bezpośrednio na liście narzędzi, zamiast przez Code Mode (docs).

### E4. Ostrzeżenia o kontekście

- Docs: "MCP tools consume model context, so add only the servers you need." (2026-12-07).
- Nie znaleziono w dokumentacji progu ostrzeżenia dotyczącego liczby narzędzi [NIEPOTWIERDZONE] ani mechanizmu odraczania definicji narzędzi odpowiednika Claude Code. Zakładać, że OpenCode ładuje wszystkie narzędzia serwera do kontekstu. Stąd rekomendacja z `04-mcp-sdk.md` (F8): grupować narzędzia.

### E5. Obsługa funkcji protokołu w OpenCode

- Narzędzia (`tools/call`): obsługiwane (przykład serwera w docs).
- `outputSchema` / `structuredContent`: [NIEPOTWIERDZONE].
- Adnotacje (`readOnlyHint` itd.): [NIEPOTWIERDZONE]. Do zgód używana jest sekcja `permissions`, a nie adnotacje (wg docs).
- Resources i prompts: [NIEPOTWIERDZONE].
- Progress i cancellation: [NIEPOTWIERDZONE].

---

## Podsumowanie przykładów (do wklejenia po weryfikacji)

Wszystkie przykłady zakładają zmienną `DRIME_API_TOKEN` ustawioną w systemie Windows. Nie zapisywać prawdziwego tokena w plikach repozytorium.

| Klient | Plik | Uwagi |
|---|---|---|
| Claude Code (projekt) | `<katalog-projektu>\.mcp.json` | `${DRIME_API_TOKEN}` rozwijane; wymaga zatwierdzenia przy pierwszym uruchomieniu |
| Claude Code (user) | przez `claude mcp add --scope user`, wpis w `~/.claude.json` | token jawnie w pliku; `${VAR}` w tym zakresie nie potwierdzone |
| Claude Desktop | `%APPDATA%\Claude\claude_desktop_config.json` | token jawnie; restart po zapisie |
| OpenCode | `~/.config/opencode/opencode.json` | `{env:DRIME_API_TOKEN}`; sprawdzić wersję i format `mcp.servers` |

Źródła (pobrano 2026-12-07):
- https://code.claude.com/docs/en/mcp
- https://modelcontextprotocol.io/docs/develop/connect-local-servers
- https://github.com/modelcontextprotocol/mcpb
- https://opencode.ai/docs/mcp-servers/
- https://opencode.ai/docs/config
- https://modelcontextprotocol.io/specification/2026-07-28/changelog (dla logów na stderr i logowania)
