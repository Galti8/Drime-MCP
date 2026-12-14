# Źródła

Kopie lokalne (stan na dzień pobrania) leżą w [snapshots/](snapshots/). Przy zmianach w API
porównujemy nowy plik z kopią (`diff`), zamiast ufać pamięci.

| # | Źródło | Co zawiera | Wiarygodność | Sprawdzono |
|---|---|---|---|---|
| S1 | https://docs.drime.cloud/openapi.yaml → `snapshots/openapi-2026-12-07.yaml` | Oficjalna specyfikacja OpenAPI 3.0.0, 66 operacji, base URL, schematy | Wysoka, ale część operacji opisano z ruchu przeglądarki („HAR”, „Observed”) | 2026-12-07 |
| S2 | https://docs.drime.cloud/llms.txt → `snapshots/llms-2026-12-07.txt` | Indeks stron dokumentacji (Mintlify) | Wysoka | 2026-12-07 |
| S3 | https://docs.drime.cloud/llms-full.txt → `snapshots/llms-full-2026-12-07.txt` | Pełna treść dokumentacji: strony endpointów (linie 1–6685), przewodniki (6686–8184) | Wysoka | 2026-12-07 |
| S4 | https://docs.drime.cloud/authentication | Tokeny osobiste: tworzenie, uprawnienia (All / Read Only / Restricted), brak wygasania, błędy 401/403 | Wysoka | 2026-12-07 |
| S5 | https://docs.drime.cloud/oauth/scopes | Zakresy i trasy, które otwierają, w tym wiele tras spoza OpenAPI | Wysoka | 2026-12-07 |
| S6 | https://docs.drime.cloud/oauth/errors-and-limits | Komunikaty błędów API, limity zapytań | Wysoka | 2026-12-07 |
| S7 | https://docs.drime.cloud/concepts | id vs hash, file_hash (SHA-256), czasy, workspaceId=0 | Wysoka | 2026-12-07 |
| S8 | https://docs.drime.cloud/uploads-guide | Trzy ścieżki uploadu, próg 5 MB | Wysoka | 2026-12-07 |
| S9 | https://docs.drime.cloud/errors, https://docs.drime.cloud/api-reference/introduction | Kody HTTP, format błędów, paginacja, 429 | Wysoka | 2026-12-07 |
| S10 | https://rclone.org/drime/ + kod `backend/drime` w github.com/rclone/rclone | Działający klient Tier 1 (od rclone v1.73) | Wysoka (kod w produkcji) | analiza: [06-rclone-backend.md](06-rclone-backend.md) |
| S11 | https://drime.cloud/blog-posts/drime-now-supports-native-rclone-integration | Zapowiedź integracji rclone | Średnia (marketing) | 2026-12-07 |
| S12 | Klienty i integracje osób trzecich | Endpointy spoza specyfikacji | Różna | analiza: [08-istniejace-klienty.md](08-istniejace-klienty.md) |
| S13 | Publiczny JS aplikacji https://app.drime.cloud | Trasy używane przez aplikację webową | Średnia (wnioskowanie z kodu) | analiza: [09-frontend-endpointy.md](09-frontend-endpointy.md) |
| S14 | MagicScript (runner skryptów dla DaVinci Resolve, używany przez autora) | Wzorzec find/how/run, który użytkownik chce powtórzyć | Wysoka (własny system użytkownika) | [10-wzorzec-magicscript.md](10-wzorzec-magicscript.md) |
