# 15. Faza F0: próba SDK v2 i pomiar klientów (2026-12-14)

Autor: Opus. Kod: `src/index.ts`, `src/server.ts`, `src/mcp/context.ts`, `src/config/dirs.ts`; testy: `test/*.test.ts`
(26 testów, `npm test`).

## SDK: co zmieniło się od researchu (research/04, research/11)
| Fakt | Źródło | Skutek |
|---|---|---|
| `@modelcontextprotocol/server` i `client` są w wersji **2.5.0** (research: 2.4.0) i obsługują protokół **2026-07-28** obok 2025-11-25 | `npm view`, README pakietu | research/11 („SDK tylko do 2025-11-25”) jest nieaktualne od 2.5.0 |
| `server.connect(new StdioServerTransport())` obsługuje **tylko** stary protokół; oba protokoły daje `serveStdio(factory)` z `@modelcontextprotocol/server/stdio` (fabryka dostaje `era`) | dokumentacja SDK „support-2026-07-28”, test: klient z `versionNegotiation: auto` wrócił do starego protokołu przy `connect` | `src/index.ts` używa `serveStdio` |
| Elicitation: stary protokół = `ctx.mcpReq.elicitInput(...)` (serwer pyta klienta); 2026-07-28 = handler zwraca `inputRequired({inputRequests})`, klient pyta człowieka i **wywołuje narzędzie ponownie** z `ctx.mcpReq.inputResponses` | typy SDK, dokumentacja, test `sdk.test.ts` | jeden pomocnik `confirmWithUser` dla obu; w 2026-07-28 handler operacji niszczącej działa dwa razy: podgląd w pierwszym przebiegu, wykonanie dopiero w drugim |
| Możliwości i tożsamość klienta: stary protokół = `server.server.getClientCapabilities()` z `initialize`; 2026-07-28 = koperta `ctx.mcpReq.envelope` w każdym żądaniu | typy SDK | `clientView()` w `src/mcp/context.ts` |
| Błąd typów SDK 2.5.0: `RequestMetaEnvelope` opublikowany jako `{}` | `dist/*.d.mts` | lokalny typ z komentarzem `shortcut:` do usunięcia po poprawce SDK |
| Postęp: `ctx.mcpReq.notify({method: 'notifications/progress', …})` z `ctx.mcpReq._meta.progressToken`; anulowanie: `ctx.mcpReq.signal` | dokumentacja, test | działa w obu protokołach |
| Wyjątkowo w testach: dla 2026-07-28 nie ma transportu w pamięci; test uruchamia osobny proces przez stdio | dokumentacja SDK | `test/fixtures/probe-server.ts` |

Wynik testu (`test/sdk.test.ts`, oba protokoły, prawdziwy proces stdio): `structuredContent` zgodny z `outputSchema`
i z blokiem tekstowym; powiadomienia postępu 1, 2, 3; anulowanie zatrzymuje handler; „tak” → akcja; „nie”, „anuluj”,
„tak” z `confirm: false` → odrzucone; klient bez elicitation → `unsupported` (wtedy podgląd + `confirm`).

## Pomiar klientów
| Klient | Protokół | Deklarowane możliwości | Limit czasu wywołania | Jak zmierzono |
|---|---|---|---|---|
| OpenCode 1.18.31, format płaski | 2025-11-25 | `roots` (**bez elicitation**) | wg `timeout` (bez ustawienia 5 s, research/11) | `opencode mcp list` z izolowaną konfiguracją (`XDG_CONFIG_HOME`), stderr serwera przez skrypt pośredni |
| OpenCode 1.18.31, format `mcp.servers` z `protocol: auto` i `2026-07-28` | 2025-11-25 (ustawienie bez efektu w tej wersji) | `roots` | `timeout.execution` | jw. |
| Claude Code 2.1.322 | **nie zmierzono**: CLI bez ważnego logowania („Failed to authenticate”) | dokumentacja: deklaruje elicitation (form i url), w trybie interaktywnym okno pytania | stdio: domyślnie ok. 28 h (`MCP_TOOL_TIMEOUT`), bez limitu per żądanie; `timeout` w konfiguracji serwera to twardy limit, `progress` go nie wydłuża | dokumentacja code.claude.com (env-vars, mcp, errors) |
| Claude Desktop | **nie zmierzono** | — | — | do F7 |

Skutki dla planu:
- W OpenCode 1.18.31 operacje niszczące działają w trybie „podgląd, potem `confirm: true`” (ADR-0004 pkt 1, gałąź bez elicitation).
- W Claude Code nie ustawiać krótkiego `timeout` dla drime: limit jest twardy i postęp go nie przedłuża.
- Serwer zapisuje na stderr protokół, nazwę klienta i deklarowane możliwości przy połączeniu (diagnostyka konfiguracji).

## Do zrobienia ręcznie (użytkownik)
Claude Code: po `npm run build` dodać serwer do nowej sesji, wywołać `drime_status` i odczytać pole `client`
(protokół, elicitation). Claude Desktop: to samo w F7.
