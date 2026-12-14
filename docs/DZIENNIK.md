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
- **Następny krok:** odpowiedzi użytkownika na pytania P1–P6 (PLAN §2) i akceptacja ADR, potem F0.
