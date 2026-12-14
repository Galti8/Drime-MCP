# Wzorzec MagicScript (inspiracja użytkownika)

Źródło: MagicScript, runner skryptów dla DaVinci Resolve używany przez autora projektu (`AGENT.md`, `ms.py`,
`magicscript_mcp.py`), przejrzany 2026-12-07.

## Jak działa
- Jeden runner (`ms.cmd`) i katalog skryptów. Agent nie pisze surowych wywołań API: wybiera gotowy, sprawdzony skrypt.
- `ms find <słowa>`: jedno wyszukiwanie po skryptach, narzędziach, kartach „how-to” i pułapkach API, z instrukcją uruchomienia.
- `ms how <id>`: szczegóły (zmienne skryptu, użycie).
- `ms run <id> k=v`: **domyślnie próba (dry run)**; zmiana stanu wymaga `--yes` / `confirm_changes=true`.
- `ms truth <słowo>`: zweryfikowane pułapki API. `ms state`: stan w jednym odczycie.
- Kody wyjścia z podpowiedzią dla agenta (np. 3 = „potrzebne potwierdzenie: powiedz użytkownikowi, co się zmieni”).
- `magicscript_mcp.py`: cienki serwer MCP (stdio) wystawiający tylko te bezpieczne komendy jako `ms_*`,
  z limitem długości odpowiedzi (`MAX_OUT = 12000` znaków) dla słabszych modeli.

## Co przenosimy do Drime MCP
1. **Katalog operacji + wyszukiwarka** (`find`/`how`) zamiast setek narzędzi w kontekście.
2. **Jedno narzędzie wykonujące** z walidacją parametrów względem schematu operacji.
3. **Próba domyślnie dla operacji niszczących**, potwierdzenie jawnym parametrem.
4. **Przepisy (recipes)** = wieloetapowe skrypty (np. upload dowolnego rozmiaru, ścieżka → id, pobranie folderu),
   tak jak skrypty MagicScript ukrywają pułapki API.
5. **Pułapki API** (`truth`) jako dane dostępne agentowi (id vs hash, `/model`, method spoofing, ms w czasie...).
6. **Krótkie odpowiedzi** z limitem i paginacją.
