# ADR-0001: TypeScript na Node.js z oficjalnym MCP SDK v2

Status: proponowana (2026-12-07), poprawiona po F0 (2026-12-14): SDK 2.5, `serveStdio`, Node ≥ 22.

## Kontekst
- Serwer ma działać lokalnie (stdio) w Claude Code, Claude Desktop (Windows) i OpenCode.
- Na komputerze deweloperskim są Node 24.16 i Python 3.12; użytkownicy publicznej wersji będą mieli różne systemy.
- Upload dużych plików wymaga strumieni, współbieżnych PUT części i obliczania SHA-256 w locie.
- Oficjalne SDK TypeScript (zweryfikowane `npm view` + tarball, 2026-12-07, [research/11](../research/11-recenzja-researchu.md)):
  v2 `@modelcontextprotocol/server` 2.4.0 (dist-tag latest, Node ≥ 20, `zod ^4.2.0`) i v1 `@modelcontextprotocol/sdk` 1.32.2
  (tylko poprawki). Oba mówią protokołem do 2025-11-25.
- Aktualizacja F0 (2026-12-14, [research/15](../research/15-proba-f0.md)): SDK v2 jest w wersji 2.5.0 i obsługuje
  także protokół 2026-07-28, ale tylko przez `serveStdio`. Node 20 nie ma wsparcia od 2026-04-30.

## Decyzja
TypeScript kompilowany `tsc` do `dist/`, uruchamiany `node dist/index.js`. Pakiety produkcyjne: `@modelcontextprotocol/server`
(2.5.x, przypięta wersja minor, wejście przez `serveStdio` dla obu protokołów), `zod` 4 i `@napi-rs/keyring` (sejf systemowy, ADR-0007). HTTP: wbudowany `fetch`, `node:stream`, `node:crypto`. Testy: wbudowany `node:test`
uruchamiany bezpośrednio na plikach `.ts` (usuwanie typów w Node; importy z rozszerzeniem `.ts`, które `tsc` przepisuje
na `.js` dzięki `rewriteRelativeImportExtensions`; `erasableSyntaxOnly`) + `@modelcontextprotocol/client` jako devDependency. Żadnych innych zależności produkcyjnych bez osobnego ADR. Wymagany Node ≥ 22 (Node 20 bez wsparcia), testowane 22/24/26 (ADR-0010). TypeScript 7.
Plan awaryjny: jeśli v2 okaże się niezgodny z którymś klientem w teście F0, przejście na `@modelcontextprotocol/sdk` 1.32.x
(API `registerTool` jest w obu, zmiana dotyczy importów).

## Konsekwencje
+ Typy chronią mapowanie ~70–150 operacji, schematy zod służą naraz do walidacji i do opisu dla agenta.
+ Jeden runtime dla wszystkich klientów; zależności deweloperskie tylko `typescript`, `@types/node`, klient MCP do testów.
− Krok budowania (`npm run build`); konfiguracje klientów wskazują `dist/index.js`.
Alternatywa odrzucona: Python + FastMCP (dobry, ale drugi ekosystem obok OpenCode/Node i słabsze strumieniowanie uploadu bez bibliotek).
