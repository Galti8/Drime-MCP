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

## Zakres v1 (po analizie, szczegóły w plan/PLAN.md)
- 66 operacji z oficjalnego OpenAPI + trasy spoza specyfikacji potwierdzone na żywo (ADR-0006).
- 15 narzędzi MCP: 3 katalogowe (`drime_find`, `drime_describe`, `drime_run`) + 12 głównych (ADR-0002).
- Operacje niszczące z podglądem i potwierdzeniem; pliki lokalne tylko w dozwolonych katalogach (ADR-0004).

## Poza zakresem v1
Odszyfrowywanie vault, synchronizacja folderów (rclone), wznawianie uploadu między sesjami, OAuth i webhooki,
transport HTTP, trasy zarządzania kontem (token i tak nie ma do nich dostępu). Uzasadnienie: plan/PLAN.md §7.
