# Dziennik prac

## 2026-12-07
- Założono strukturę dokumentacji (README, cel i zakres, research, decisions, plan).
- Przerwa (limit użycia), wznowienie tego samego dnia.
- Research: pobrano oficjalne `openapi.yaml` (66 operacji), `llms.txt`, `llms-full.txt` do `research/snapshots/`.
  Napisano research 01, 02, 03 (katalog wygenerowany skryptem), 10.
- 5 agentów równolegle: 06 rclone (Sonnet), 04+05 MCP i klienci, 07 docs vs OpenAPI, 08 klienty osób trzecich,
  09 trasy z JS aplikacji (Haiku). Wszystko zrecenzowane w research/11:
  - poprawiono: SDK obsługują protokół tylko do 2025-11-25 (spec 2026-07-28 istnieje, ale nie w SDK);
  - potwierdzono: nowy format OpenCode `mcp.servers` (stary płaski przestarzały, działa w 1.18.31 użytkownika);
    domyślny limit 5 s w formacie płaskim (pułapka);
  - rozstrzygnięto 3 sprzeczności 07 vs rclone na korzyść rclone (pobieranie, override PUT).
- Decyzje ADR 0001–0006 (status: proponowane).
- Plan 1.0 w `plan/PLAN.md`: architektura, 15 narzędzi, algorytmy (ścieżki, upload, download, podgląd), fazy F0–F7
  z komendami akceptacji i wykonawcami, testy, ryzyka.
- Następny krok (wtedy): odpowiedzi na P1–P6.

## 2026-12-14
- Odpowiedzi użytkownika: P1 katalogi na bieżąco, P2 token jest, P3–P5 wymagały wyjaśnienia, P6 tak.
  Nowe wymagania: publikacja na GitHubie bez stałych ścieżek, preferencje, sejf na sekrety, informacja zwrotna.
- `git init` (zastępcza tożsamość `drime-mcp-dev`), `.gitignore` (m.in. `docs/private/`, `docs/research/snapshots/`:
  dokumentacja Drime ma licencję „Proprietary”), `.gitattributes` (LF; `.cmd`/`.ps1` CRLF).
- Usunięto dane osobiste z dokumentacji (ścieżki domowe i projektu, ścieżki scratchpad, lokalna konfiguracja).
- Sprawdzono npm: `@napi-rs/keyring` 2.1.3 (aktywny), `keytar` 7.9.0 (archiwalny), nazwa `drime-mcp` wolna.
- ADR-0004 v2; nowe ADR-0007 (sekrety), 0008 (preferencje), 0009 (wynik i weryfikacja), 0010 (publikacja);
  uzupełnione 0001, 0002, 0005. Plan 1.1 (17 narzędzi, fazy F0–F9).
- Recenzja planu: krytyk 1 `minimaxai/minimax-m3`, krytyk 2 `gpt-6-luna` (comm-delegate, tylko odczyt);
  wyniki w research/14.
- Krytyk 1 (`minimaxai/minimax-m3`): pierwsza próba przekroczyła 40 min bez raportu (za długa lista lektur),
  druga z budżetem 20 wywołań: WARNING, 26 uwag (2 HIGH) i 10 propozycji cięć. 2 uwagi częściowo błędne
  (`verify-integrity` jest w OpenAPI; `deleted_at` jest w typach rclone). Decyzje w research/14 → plan 1.2.
- Krytyk 2 (`gpt-6-luna`): poprawki krytyka 1 naniesione (jedna niepełna), 5 nowych uwag (4 MEDIUM, 1 LOW),
  wszystkie przyjęte → plan 1.3 (research/14 #27–31).
- Odpowiedzi użytkownika po wyjaśnieniu: P3 tak (folder testowy tworzony i usuwany przez sondy), P4 Vault pominięty
  w v1, P5 trasy spoza OpenAPI dopiero po teście na koncie (ADR-0006 przyjęta).
- **Następny krok:** F0 (szkielet, próba SDK v2, pomiar klientów).
