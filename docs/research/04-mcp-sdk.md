# 04. MCP TypeScript SDK, specyfikacja i dobre praktyki projektowania narzędzi

Stan na: 2026-12-07. Sekcje A, B, F.

Legenda: każdy fakt ma źródło i datę pobrania. Fakty oznaczone **[NIEPOTWIERDZONE]** nie zostały potwierdzone w co najmniej dwóch źródłach albo źródła się różnią. Nic nie instalowano, żadnego serwera nie uruchomiono.

Uwaga metodologiczna: część stron pobierano przez narzędzie WebFetch, które streszcza treść małym modelem. Cytaty i nazwy API podane poniżej pochodzą z tych streszczeń lub z dokumentacji Context7 (`/modelcontextprotocol/typescript-sdk`). Przed kodowaniem zalecam sprawdzić nazwy importów w `node_modules` po instalacji.

---

## Wersje w skrócie

| Składnik | Wersja | Źródło / data |
|---|---|---|
| SDK v2, pakiet `@modelcontextprotocol/server` (npm `latest`) | **2.4.0**, opublikowana 2026-10-23 | https://registry.npmjs.org/@modelcontextprotocol/server (pobrano 2026-12-07) |
| SDK v2, pakiet `@modelcontextprotocol/client` | wersja zbliżona do 2.4.0 [NIEPOTWIERDZONE, nie sprawdzono numeru] | README: https://github.com/modelcontextprotocol/typescript-sdk (pobrano 2026-12-07) |
| SDK v1.x, pakiet `@modelcontextprotocol/sdk` | **1.32.2**, dystrybucja tagiem `latest` w registry, 2026-10-23 | https://registry.npmjs.org/@modelcontextprotocol/sdk (pobrano 2026-12-07); wpis GitHub releases: https://github.com/modelcontextprotocol/typescript-sdk/releases |
| Protokół MCP (najnowszy) | **2026-07-28** | https://modelcontextprotocol.io/specification/latest (pobrano 2026-12-07) |
| Protokół MCP (poprzedni) | 2025-11-25 | https://modelcontextprotocol.io/specification/2026-07-28/changelog (pobrano 2026-12-07) |
| Node.js (`engines` pakietu server 2.4.0) | **>= 20** | registry.npmjs.org/@modelcontextprotocol/server (2026-12-07) |
| zod (zależność server 2.4.0) | **^4.2.0** (brak peerDependencies) | registry.npmjs.org/@modelcontextprotocol/server (2026-12-07) |

**Rekomendacja:** nowy serwer budować na SDK v2 (`@modelcontextprotocol/server` 2.x), Node 20 LTS lub nowszy, zod 4.x. Wersja 1.x jest utrzymywana tylko pod kątem poprawek błędów i bezpieczeństwa, według README (https://github.com/modelcontextprotocol/typescript-sdk, pobrano 2026-12-07).

---

## A. MCP TypeScript SDK

### A1. Pakiety i instalacja

- SDK v2 rozdzielono na pakiety: `@modelcontextprotocol/server` (serwer) i `@modelcontextprotocol/client` (klient). Źródło: README, https://github.com/modelcontextprotocol/typescript-sdk (2026-12-07).
- Pakiet `@modelcontextprotocol/sdk` to v1.x, z tagiem `latest` wskazującym na 1.32.2. Źródło: registry.npmjs.org/@modelcontextprotocol/sdk (2026-12-07).
- Opcjonalne pakiety pośredniczące: `@modelcontextprotocol/node`, `@modelcontextprotocol/express`, `@modelcontextprotocol/fastify`, `@modelcontextprotocol/hono`. Źródło: README (2026-12-07). Dla stdio nie są potrzebne.
- Rekomendowana instalacja: `npm install @modelcontextprotocol/server zod`.

### A2. Wymagania: Node i zod

- Node: `engines.node >= 20` dla `@modelcontextprotocol/server` 2.4.0. README nie podaje wersji Node. Źródło: registry (2026-12-07).
- zod: README pokazuje import `import * as z from 'zod/v4';` i mówi, że schematy narzędzi używają Standard Schema, więc działają też Valibot i ArkType. Źródło: README (2026-12-07).
- Zod v3: README nie wspomina o jej obsłudze w v2. Zależność serwera v2 to `zod ^4.2.0`. Wersja 1.x zależy od `zod ^3.23.8` (wpis 1.x w registry, 2026-12-07; dla 1.32.2 konkretny wpis nie został odczytany [NIEPOTWIERDZONE]).
- Wniosek: używać `zod@^4` i importu z README (`zod/v4`). Czy `import { z } from 'zod'` działa identycznie w zod 4, nie potwierdzono [NIEPOTWIERDZONE].

### A3. Import i minimalny serwer (SDK v2)

Imports wg README (2026-12-07):

```ts
import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
```

Minimalny serwer z jednym narzędziem (szkielet na podstawie przykładów z docs `docs/servers/tools.md` i README; składnia `registerTool(name, config, handler)` potwierdzona):

```ts
const server = new McpServer({ name: 'drime-mcp', version: '0.1.0' });

server.registerTool(
  'drime_ping',
  {
    title: 'Ping Drime',
    description: 'Check that the Drime MCP server is alive. Returns a short status string.',
    inputSchema: z.object({}),
    outputSchema: z.object({ ok: z.boolean() }),
    annotations: { readOnlyHint: true },
  },
  async () => {
    const output = { ok: true };
    return {
      content: [{ type: 'text', text: JSON.stringify(output) }],
      structuredContent: output,
    };
  },
);

await server.connect(new StdioServerTransport());
```

Uwagi:
- Dla narzędzia bez argumentów README/docs pokazują także wariant bez `inputSchema` (`clear-catalog` w docs). Spec 2026-07-28 zaleca dla narzędzi bez parametrów `{ "type": "object", "additionalProperties": false }` (źródło: https://modelcontextprotocol.io/specification/2026-07-28/server/tools.md, 2026-12-07).
- Przykład w docs (`docs/servers/tools.md`) rzuca `throw new Error(...)` w handlerze. Czy SDK zamienia to na wynik `isError: true`, nie potwierdzono w pobranym materiale [NIEPOTWIERDZONE]. Bezpieczniej zwracać jawnie `{ isError: true, content: [...] }`.

### A4. Rejestracja narzędzi i schematy

- Metoda: `server.registerTool(name, config, handler)`. Źródło: docs w Context7 (`/modelcontextprotocol/typescript-sdk`, `docs/servers/tools.md`), 2026-12-07. README v2 używa także tej metody (nie `server.tool`).
- `inputSchema` to obiekt Zod. Z jednego schematu SDK wyprowadza JSON Schema widoczny w `tools/list`, walidację i typy argumentów handlera. Argumenty niezgodne ze schematem zwracają wynik `isError: true`, a handler się nie uruchamia. Źródło: docs (2026-12-07).
- `outputSchema` (Zod) razem z `structuredContent` daje wynik maszynowo czytelny. SDK waliduje `structuredContent` przed wysłaniem. Źródło: docs (2026-12-07).
- Opcjonalne `maxToolInputElements` (domyślnie wyłączone) ogranicza liczbę elementów w argumentach jednego wywołania. Źródło: docs w Context7 (2026-12-07). Warto rozważyć przy dużych tablicach ID.

### A5. Zwracanie wyniku i błędów

- Pola wyniku: `content` (tablica bloków: `text`, `image`, `audio`, `resource_link`, `resource`), `structuredContent` (opcjonalne), `isError` (opcjonalne). Źródło: docs i spec (2026-12-07).
- Spec: jeśli narzędzie ma `outputSchema` i zwraca `structuredContent`, serwer MUSI zwrócić dane zgodne ze schematem. Zalecane (SHOULD): zwrócić też zserializowany JSON w bloku `text`, dla kompatybilności wstecznej. Źródło: https://modelcontextprotocol.io/specification/2026-07-28/server/tools.md (2026-12-07).
- Dwa kanały błędów wg spec: (1) **błąd protokołu** (JSON-RPC error, np. nieznane narzędzie, zły format żądania), (2) **błąd wykonania** (`isError: true`, treść czytelna dla modelu, np. walidacja, błąd API). Dla API zewnętrznego właściwy jest kanał (2). Źródło: spec (2026-12-07).
- Spec zaleca komunikaty błędów z konkretną wskazówką naprawy i przykładem poprawnego wejścia. Źródło: Anthropic, "Writing effective tools for agents" (sekcja F).

### A6. Adnotacje narzędzi

- Pola: `title` (nazwa wyświetlana, nie zmienia działania), `annotations` z polami `readOnlyHint`, `destructiveHint`, `idempotentHint`. Domyślne wartości według schematu SDK (`packages/core/src/schemas.ts`, pobrano 2026-12-07): `readOnlyHint: false`, `destructiveHint: true`, `idempotentHint: false`. `destructiveHint` i `idempotentHint` mają znaczenie tylko przy `readOnlyHint: false`.
- Pole `openWorldHint` (narzędzie wchodzi w interakcję ze światem zewnętrznym): nie znalazłem go w pobranym fragmencie schematu [NIEPOTWIERDZONE]. Przed użyciem sprawdzić w `ToolAnnotationsSchema` po instalacji paczki.
- Ważne: spec wymaga, aby klienty traktowały adnotacje jako nieufne, chyba że pochodzą z zaufanego serwera. Adnotacje nie zmieniają sposobu wykonania. Źródło: spec, sekcja "Tool Safety" (https://modelcontextprotocol.io/specification/latest, 2026-12-07) i docs SDK.
- Wniosek praktyczny dla Drime: operacje zapisu/usuwania oznaczać `readOnlyHint: false`, `destructiveHint: true`. Czy klienty (Claude Code, OpenCode) wykorzystują te adnotacje do pytań o zgodę, nie potwierdzono [NIEPOTWIERDZONE]; zob. sekcje C i E.

### A7. Długie operacje: progress i cancellation

- Progress: klient wysyła `progressToken` w `_meta` żądania. Serwer wysyła `notifications/progress`. W SDK v2: `ctx.mcpReq._meta?.progressToken` i `await ctx.mcpReq.notify({ method: 'notifications/progress', params: { progressToken, progress, total, message } })`. Źródło: docs/servers/logging-progress-cancellation.md w Context7 (2026-12-07).
- Anulowanie: `ctx.mcpReq.signal.aborted` i `ctx.mcpReq.signal.reason`; sprawdzać przed każdą jednostką pracy. W v1 odpowiedniki to `extra.signal` i `extra.sendNotification` (zmiana nazw v1→v2 według przykładu w examples repo, 2026-12-07).
- Spec 2026-07-28: powiadomienia związane z żądaniem (`notifications/progress`, `notifications/message`) idą strumieniem odpowiedzi tego żądania. Źródło: changelog spec (2026-12-07).
- Długie operacje API: lepiej zwrócić wynik częściowy i pozwolić modelowi kontynuować (kursor/strona) niż blokować wywołanie. Zob. sekcja F.

### A8. Logowanie i stdout (pułapka numer 1 dla stdio)

- Na transporcie stdio **stdout jest kanałem protokołu JSON-RPC**. Każdy `console.log` lub `process.stdout.write` poza protokołem psuje komunikację. Logi należy kierować na `console.error` (stderr). Źródło pośrednie: spec 2026-07-28 zaleca logowanie na `stderr` dla stdio (changelog, sekcja Deprecated, 2026-12-07) oraz przykład w docs SDK używający `console.error`.
- W SDK v2 można logować do klienta przez `ctx.mcpReq.log(level, data)` (`notifications/message`). Źródło: docs w Context7 (2026-12-07).
- Spec 2026-07-28 **usuwa** `logging/setLevel` i ustawia poziom logowania per żądanie w `_meta["io.modelcontextprotocol/logLevel"]`; serwer NIE MOŻE wysyłać `notifications/message` bez tego pola. Funkcja Logging jest oznaczona jako Deprecated. Źródło: changelog (2026-12-07). Dla naszego serwera: logi do stderr, a nie do klienta.
- Czy klienty (Claude Code, Claude Desktop, OpenCode) pokazują stderr serwera: Claude Desktop zapisuje stderr do `mcp-server-<nazwa>.log` (źródło: https://modelcontextprotocol.io/docs/develop/connect-local-servers, 2026-12-07). Pozostałe: [NIEPOTWIERDZONE].

### A9. Resources i prompts

- Spec 2026-07-28 definiuje Resources i Prompts jako funkcje serwera (https://modelcontextprotocol.io/specification/latest, 2026-12-07). SDK v2 je obsługuje (README: "resources, tools, and prompts").
- Czy Claude Code, Claude Desktop i OpenCode obsługują resources i prompts od strony klienta: [NIEPOTWIERDZONE]. Nie sprawdzono tego w dokumentacji klientów w tej sesji. Dla Drime nie są potrzebne do MVP; narzędzia są wspólnym mianownikiem.

### A10. Mechanizm listy narzędzi i kolejność

- `tools/list` MUSI zwracać ten sam zbiór dla danego połączenia; może się zmieniać w czasie, z powiadomieniem `notifications/tools/list_changed`. Źródło: spec (2026-12-07).
- Serwery SHOULD zwracać narzędzia w deterministycznej kolejności (poprawia cache klienta i trafienia w prompt cache modelu). Źródło: spec 2026-07-28 (2026-12-07). Dla Drime: sortować rejestrację po nazwie.
- Nazwy narzędzi: 1–128 znaków, dozwolone `A-Za-z0-9_.-`, bez spacji. Klienty agregujące wiele serwerów mogą mieć kolizje nazw; zalecany prefiks serwera (np. `drime_`). Źródło: spec (2026-12-07).

---

## B. Specyfikacja MCP (2026-07-28)

Źródło główne: https://modelcontextprotocol.io/specification/latest i https://modelcontextprotocol.io/specification/2026-07-28/changelog (pobrano 2026-12-07). Schemat: github.com/modelcontextprotocol/specification/blob/main/schema/2026-07-28/schema.ts.

### B1. Zmiany o dużym wpływie (breaking dla implementacji)

1. **Brak sesji protokołu** i nagłówka `Mcp-Session-Id` w Streamable HTTP. Listy nie zależą od połączenia. Stan między wywołaniami trzeba przekazywać jawnie, np. przez uchwyt (handle) zwracany przez narzędzie tworzące.
2. **Brak handshake `initialize` / `notifications/initialized`.** Każde żądanie niesie wersję protokołu i capabilities w `_meta` (`io.modelcontextprotocol/protocolVersion`, `io.modelcontextprotocol/clientCapabilities`). Dodano `server/discover`, który serwer MUSI implementować. Dla stdio może służyć jako sonda kompatybilności.
3. **Wyniki mają pole `resultType`**: `"complete"` albo `"input_required"`.
4. **Elicitation i inne żądania od serwera** zastąpiono wzorcem **MRTR** (Multi Round-Trip Requests): serwer zwraca `resultType: "input_required"` z `inputRequests`, a klient ponawia żądanie z `inputResponses`. Usunięto `notifications/elicitation/complete` i `elicitationId` (wersja 2025-11-25).
5. Usunięto `ping`, `logging/setLevel`, `notifications/roots/list_changed`.
6. **Tasks** przeniesiono do rozszerzenia `io.modelcontextprotocol/tasks` (polling `tasks/get`, `tasks/update`, bez `tasks/list`).
7. Usunięto resumability SSE (`Last-Event-ID`).
8. Kody błędów: `-32000..-32019` do implementacji, `-32020..-32099` zarezerwowane dla specyfikacji. Zmiana numeracji wersji roboczych (np. `UnsupportedProtocolVersion` -32004 → -32022).
9. Zmiana kodu "resource not found" z `-32002` na `-32602`.

Źródło dla punktów 1–9: https://modelcontextprotocol.io/specification/2026-07-28/changelog (2026-12-07).

**Pułapka dla nas:** serwer musi obsługiwać negocjację wersji, a klienty (Claude Code, Desktop, OpenCode) mogą mówić różnymi wersjami. Które klienty używają 2026-07-28, nie potwierdzono [NIEPOTWIERDZONE]. SDK v2 deklaruje obsługę nowej wersji; zgodność wsteczną z 2025-11-25 w SDK v2 należy sprawdzić testem z każdym klientem.

### B2. Narzędzia (wersja 2026-07-28)

Źródło: https://modelcontextprotocol.io/specification/2026-07-28/server/tools.md (2026-12-07).

- Pola definicji narzędzia: `name`, `title`, `description`, `icons`, `inputSchema`, `outputSchema`, `annotations`. Pole `execution` nie pojawiło się w pobranym tekście [NIEPOTWIERDZONE].
- `inputSchema` musi być prawidłowym JSON Schema (nie `null`). Domyślnie 2020-12. Dla narzędzi bez parametrów: `{ "type": "object", "additionalProperties": false }` (zalecane).
- `outputSchema` i `structuredContent`: zmiana w 2026-07-28 (SEP-2106) rozluźnia schematy do dowolnych słów kluczowych JSON Schema 2020-12 i pozwala, by `structuredContent` był dowolną wartością JSON (wcześniej obiektem). Źródło: changelog (2026-12-07).
- Typy treści: `text`, `image`, `audio`, `resource_link` (link do zasobu, z URI, bez gwarancji, że pojawi się w `resources/list`), `resource` (osadzony).
- `x-mcp-header`: dotyczy tylko transportu Streamable HTTP. Dozwolone typy: integer, string, boolean (NIE `number`). Dla stdio można pominąć. Nie oznaczać sekretów.
- Bezpieczeństwo: serwer MUSI walidować wejście, kontrolować dostęp, ograniczać częstotliwość wywołań i sanityzować wyjście. Klient SHOULD prosić o potwierdzenie operacji wrażliwych. Źródło: spec (2026-12-07). Dla Drime: walidacja Zod na wejściu i limity po stronie serwera.
- **Stateful tools** (sekcja niebędąca normatywną): stan między wywołaniami przez jawny uchwyt zwracany przez narzędzie tworzące. Uchwyt musi być nieprzewidywalny (np. UUIDv4), z ograniczonym czasem życia, a jego wygaśnięcie zgłaszać jako błąd wykonania z informacją, co zrobić dalej. Źródło: spec 2026-07-28 (2026-12-07). Dotyczy np. koszyka, kontekstu uploadu, sesji wielokrokowej w Drime, jeśli takie przypadki istnieją.

### B3. Elicitation

- Po zmianie w 2026-07-28 elicitation (prośba o dane od użytkownika w trakcie wywołania) działa przez MRTR (`input_required`). Źródło: changelog i sekcja Tools w spec (2026-12-07).
- Czy klienty (Claude Code, Desktop, OpenCode) obsługują MRTR i elicitation: [NIEPOTWIERDZONE].

### B4. Wsteczna kompatybilność

- Deprecated w 2026-07-28: Roots, Sampling, Logging, transport HTTP+SSE, `includeContext` wartości `thisServer`/`allServers`, rejestracja OAuth DCR (zastępowana przez Client ID Metadata Documents). Źródło: changelog (2026-12-07).
- Okno deprecacji: minimum 12 miesięcy. Źródło: changelog (2026-12-07).

---

## F. Dobre praktyki projektowania narzędzi dla agentów

Główne źródło: Anthropic Engineering, "Writing effective tools for agents", data publikacji **2025-09-11** wg strony (https://www.anthropic.com/engineering/writing-tools-for-agents, pobrano 2026-12-07). Uzupełnienie: spec 2026-07-28 i docs SDK.

### F1. Liczba narzędzi

- Źródło: "Build a few thoughtful tools for specific high-impact workflows ... then scale up. 'More tools don't always lead to better outcomes.'" Artykuł nie podaje twardego limitu liczby narzędzi.
- Konsolidować kroki wieloetapowe w jedno narzędzie (`search_logs` zamiast `read_logs`; `schedule_event` zamiast osobnych list i tworzenia). Źródło: artykuł.
- Limit kontekstu Claude Code: MCP tool search odracza definicje narzędzi (sekcja C). Przy odroczeniu nie ma stałego limitu liczby narzędzi na serwer; obowiązuje budżet kontekstu. Źródło: https://code.claude.com/docs/en/mcp (2026-12-07).
- OpenCode dokumentuje ostrzeżenie: "MCP tools consume model context, so add only the servers you need." Nie znaleziono w dokumentacji mechanizmu odraczania [NIEPOTWIERDZONE]. Zob. sekcja E w pliku 05.

### F2. Nazewnictwo i namespacing

- Grupować narzędzia prefiksem usługi i zasobu, np. `asana_search`, `asana_projects_search` (artykuł). Dla Drime: `drime_<zasób>_<akcja>`.
- Wybór prefiks vs sufiks zależy od wyników własnych ewaluacji (artykuł).
- Spec: nazwy 1–128 znaków, bez spacji (sekcja A10).

### F3. Opisy i parametry

- Opisy pisać "jak dla nowego pracownika": jawnie podawać format zapytań, specyficzne pojęcia i relacje między zasobami (artykuł).
- Nazwy parametrów jednoznaczne: `user_id` zamiast `user` (artykuł).
- Drobne poprawki opisu mogą dać duży zysk (artykuł).

### F4. Format odpowiedzi

- Zwracać sygnał: `name`, `file_type`; pomijać identyfikatory niskiego poziomu (`uuid`, `mime_type`), chyba że są potrzebne do dalszych wywołań (artykuł).
- Rozwiązywać zakodowane ID na nazwy czytelne dla człowieka (artykuł, z uwagą o zmniejszeniu halucynacji).
- Parametr `response_format` z enum `DETAILED` / `CONCISE` (artykuł). Przykład z artykułu: wersja szczegółowa 206 tokenów, zwięzła 72 tokeny. Wersja zwięzła zwykle zwraca ID tylko tam, gdzie są potrzebne, a szczegółowa dodaje wszystkie.
- Rekomendacja: domyślnie `CONCISE`, a `DETAILED` tylko na żądanie.

### F5. Paginacja i obcinanie

- Dla odpowiedzi mogących zająć dużo kontekstu stosować paginację, wybór zakresu, filtry lub obcinanie z sensownymi wartościami domyślnymi (artykuł).
- Przy obcinaniu powiedzieć modelowi, jak zawęzić zapytanie (artykuł).
- Limity Claude Code: domyślnie 25 000 tokenów na wynik narzędzia MCP (artykuł i https://code.claude.com/docs/en/mcp); zob. sekcja C.

### F6. Komunikaty błędów

- Błąd ma opisywać konkretną poprawkę i pokazywać poprawnie sformatowany przykład wejścia, a nie kod ani traceback (artykuł; spec wymaga, by błędy wykonania były czytelne dla modelu).
- Przy błędzie wejścia Zod SDK zwraca `isError: true` z komunikatem walidacji (docs SDK). Warto dodać własne komunikaty dla typowych pomyłek (ID, format daty).

### F7. Ewaluacja

- Prototypować narzędzia w lokalnym serwerze MCP i testować w Claude Code lub Claude Desktop (artykuł).
- Przygotować realistyczne zadania (niektóre wymagające kilkudziesięciu wywołań) z weryfikowalnym wynikiem. Unikać zbyt ścisłych weryfikatorów (artykuł).
- Mierzyć czas, liczbę wywołań, zużycie tokenów i błędy; czytać transkrypcje (artykuł).

### F8. Wzorzec: jedno narzędzie na operację vs katalog + wykonawca

Artykuł nie porównuje tych dwóch wzorców wprost. Poniższa ocena to **analiza własna** na podstawie artykułu, spec i dokumentacji Claude Code, a nie cytat źródła.

| Kryterium | Jedno narzędzie na operację (np. 60–120 narzędzi) | Katalog + jedno narzędzie wykonawcze (`search` + `execute`) |
|---|---|---|
| Koszt kontekstu | Wysoki bez odraczania. Z Claude Code tool search (domyślnie włączony) koszt przy starcie spada do nazw i instrukcji serwera. | Niski: wystarczą 2 narzędzia i odpowiedź `search`. |
| Jakość wyboru narzędzia przez model | Wysoka, jeśli nazwy i opisy są dobre. | Zależy od jakości wyszukiwania i dokumentacji zwracanej przez `search`. |
| Uprawnienia i zgody | Adnotacje i nazwy per narzędzie: łatwe `deny` w OpenCode (`permissions`) i w Claude Code per narzędzie. Zgody mogą być precyzyjne. | Jedno narzędzie `execute` obejmuje wszystko: zgody gorsze, a `destructiveHint` nie mówi nic o konkretnym wywołaniu. |
| Walidacja | Zod per operacja, jasne błędy. | Wejście to zwykle kod lub JSON dowolny: trzeba walidować w środku, co pogarsza bezpieczeństwo. |
| Zgodność z klientami bez odraczania | Słaba przy setkach narzędzi (OpenCode i Desktop mogą ładować wszystkie). | Dobra. |
| Przykład w środowisku | Serwery z wieloma narzędziami per zasób. | Serwer Cloudflare w tej sesji udostępnia `search` i `execute` (opis serwera w instrukcjach MCP, 2026-12-07). |

Zasada pośrednia do rozważenia: **pogrupowanie per zasób, około 15–30 narzędzi, z parametrem `action` (enum) i adnotacjami dla każdej grupy**. Daje to mniej schematów niż jedno narzędzie na operację, a zgody i walidacja pozostają czytelne. Wymaga to testu na prawdziwych zadaniach, bo to rekomendacja nie potwierdzona przez źródło.

**Uwaga o adnotacjach przy grupowaniu:** `readOnlyHint` i `destructiveHint` dotyczą całego narzędzia, więc grupa mieszająca odczyt i usuwanie musi mieć `destructiveHint: true`. To kolejny argument za rozdzieleniem narzędzi `list/get` (read-only) od `create/update/delete` (write).

---

## Źródła (zestawienie)

- https://modelcontextprotocol.io/specification/latest (pobrano 2026-12-07)
- https://modelcontextprotocol.io/specification/2026-07-28/changelog (2026-12-07)
- https://modelcontextprotocol.io/specification/2026-07-28/server/tools.md (2026-12-07)
- https://github.com/modelcontextprotocol/typescript-sdk (README, 2026-12-07)
- https://github.com/modelcontextprotocol/typescript-sdk/releases (2026-12-07; daty bez roku na stronie, rok 2026 wnioskowany z npm)
- https://registry.npmjs.org/@modelcontextprotocol/server (2026-12-07)
- https://registry.npmjs.org/@modelcontextprotocol/sdk (2026-12-07)
- Context7: `/modelcontextprotocol/typescript-sdk` (docs/servers/tools.md, docs/servers/logging-progress-cancellation.md, packages/core/src/schemas.ts) (2026-12-07)
- https://www.anthropic.com/engineering/writing-tools-for-agents (data 2025-09-11 wg strony, 2026-12-07)
- https://code.claude.com/docs/en/mcp (2026-12-07)

Brak potwierdzenia dla: wersja Node w README SDK v2 (podana w npm: >=20), obsługa zod v3 w v2, `openWorldHint`, obsługa resources/prompts/elicitation/MRTR w klientach.
