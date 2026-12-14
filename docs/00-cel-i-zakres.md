# Cel i zakres

## Cel
Serwer MCP, który pozwala agentom (Claude Code, Claude Desktop, OpenCode) wykonywać
wszystkie operacje dostępne w Drime przez tokeny dostępu do API: łatwo i dokładnie.

## Wymagania użytkownika (2026-12-07)
- Obsługa wszystkich funkcji dostępnych przez „Tokeny dostępu do API”.
- Prosty dla agentów model: lista narzędzi, agent wywołuje akcję z kompletnymi parametrami
  (inspiracja: MagicScripts w DaVinci Resolve: katalog skryptów + runner).
- Działanie w Claude i w OpenCode.
- Porządek w dokumentacji od początku do końca.

## Wymagania użytkownika (2026-12-14)
- Projekt publiczny na GitHubie: elastyczny, bez stałych ścieżek (ADR-0010).
- Katalogi lokalne wskazywane przez użytkownika na bieżąco (ADR-0004 v2).
- Zapamiętywanie preferencji, np. „zapisuj zawsze w folderze X” (ADR-0008).
- Skrypt do wpisania sekretów i ochrona tokenu przed agentami z innych sesji (ADR-0007).
- Natychmiastowa informacja zwrotna dla modelu, czy akcja się udała (ADR-0009).

## Zakres v1 (po analizie, szczegóły w plan/PLAN.md)
- 66 operacji z oficjalnego OpenAPI + trasy spoza specyfikacji potwierdzone na żywo (ADR-0006).
- 17 narzędzi MCP: 3 katalogowe (`drime_find`, `drime_describe`, `drime_run`), 12 głównych, 2 pomocnicze
  (`drime_prefs`, `drime_history`) (ADR-0002, 0008, 0009).
- Operacje niszczące ze zgodą (elicitation albo podgląd + `confirm`); pliki lokalne wg ADR-0004 v2 (lista zakazana).
- Token w sejfie systemu, konfiguracja `drime-mcp setup` (ADR-0007); pakiet npm `drime-mcp` na Windows, macOS, Linux.

## Poza zakresem v1
Vault (P4: pominięty), synchronizacja folderów (rclone), wznawianie uploadu między sesjami, OAuth i webhooki,
transport HTTP, trasy zarządzania kontem (token i tak nie ma do nich dostępu), profile wielu kont. Uzasadnienie: plan/PLAN.md §7.
