# ADR-0004: bezpieczeństwo operacji i dostępu do plików lokalnych

Status: proponowana, wersja 2.1 (2026-12-14, po recenzji krytyka 1). Zmiana względem v1: dostęp do plików lokalnych według decyzji
użytkownika „na bieżąco” (P1) zamiast stałej listy katalogów; zgoda człowieka przez elicitation, gdy klient ją obsługuje.

## Kontekst
- Agent działa na prawdziwym koncie. Treść i nazwy plików z Drime mogą zawierać tekst udający polecenia (prompt injection).
- Użytkownik chce wskazywać katalogi lokalne w rozmowie i zapamiętywać je w preferencjach (ADR-0008), bez stałych ścieżek
  (projekt ma być publiczny, ADR-0010).
- Parametr `confirm: true` ustawia model, nie człowiek: to próg zwalniający, nie zgoda. Prawdziwą zgodę daje
  (a) okno uprawnień klienta przed wywołaniem narzędzia (Claude Code domyślnie pyta o narzędzia MCP; OpenCode wg konfiguracji),
  (b) MCP elicitation, w której serwer pyta użytkownika bezpośrednio (obsługa w klientach do sprawdzenia w F0).
- Sekrety: ADR-0007.

## Decyzja
1. **Klasy ryzyka** w rejestrze: `read`, `write`, `destructive`. Dla `destructive` (trwałe usunięcie, opróżnienie kosza,
   usunięcie workspace, linku, notatki):
   - klient obsługuje elicitation → serwer **zawsze** pokazuje użytkownikowi podgląd skutków i pyta „tak/nie”, także gdy
     model podał `confirm: true` (parametr jest wtedy ignorowany); odmowa lub błąd = nic się nie dzieje;
   - nie obsługuje → bez `confirm: true` zwracany jest podgląd (status `preview`), z `confirm: true` wykonanie.
   Przeniesienie do kosza to `write` (odwracalne przez `drime_trash restore`).
2. **Pliki lokalne, tryb domyślny `open`**: agent podaje ścieżkę bezwzględną wskazaną przez użytkownika albo nazwę miejsca
   z preferencji (`@pobrane`). Zawsze obowiązuje **twarda lista zakazana** (nie da się jej wyłączyć z poziomu MCP):
   - odczyt i zapis: katalogi konfiguracji, sekretów i stanu (dziennik) serwera, `~/.ssh`, `~/.gnupg`, `~/.aws`, `~/.azure`, `~/.kube`,
     `~/.config/gcloud`, `~/.config/gh`, `~/.config/rclone`, `~/.docker/config.json`, `~/.npmrc`, `~/.netrc`,
     `~/.git-credentials`, `~/.password-store`, `~/.local/share/keyrings`, historie powłok (`~/.bash_history`,
     `~/.zsh_history`, `…\PSReadLine\ConsoleHost_history.txt`), profile przeglądarek, magazyny poświadczeń systemu
     (Windows: `Microsoft\Credentials` i `Microsoft\Vault` w `%APPDATA%` i `%LOCALAPPDATA%`, `%APPDATA%\Microsoft\Protect`;
     macOS `~/Library/Keychains`), konfiguracje i transkrypty agentów (`~/.claude`, `~/.config/opencode`, `~/.codex`),
     pliki `.env*`, `*.pem`, `*.key`, `id_rsa*`, `id_ed25519*`, `*.kdbx`;
   - dodatkowo dla zapisu: autostart i pliki startowe powłoki (Windows `…\Start Menu\Programs\Startup`, profile PowerShell,
     `~/.bashrc`, `~/.zshrc`, `~/.profile`, `~/Library/LaunchAgents`, `~/.config/systemd/user`, `~/.config/autostart`).
   Ścieżki sprawdzane po normalizacji i `realpath` (bez ucieczki przez `..` i dowiązania), na Windows bez rozróżniania
   wielkości liter; odrzucane ścieżki urządzeń (`\\?\`, `\\.\`), sieciowe (`\\serwer\…`, bo
   `\\localhost\c$` omija listę; zasób sieciowy trzeba podłączyć pod literę dysku), z `:` w nazwie, z kropką lub spacją
   na końcu nazwy i względne. Pełna lista jest w `src/local/guard.ts`.
3. **Tryb `allowlist`** (opcjonalny, dla ostrożnych): tylko katalogi z listy. `denyExtra` dopisuje własne zakazy
   (tylko zawęża). Lista zakazana z pkt 2 nie ma wyjątków. Zmiana trybu, `allow` i `denyExtra`: wyłącznie z terminala
   (`drime-mcp prefs …`) albo przez elicitation; narzędzie MCP bez elicitation odmawia (chroni przed agentem, który sam
   poszerza sobie dostęp).
4. **Zapis lokalny** nigdy nie nadpisuje bez `overwrite: true`; zapis przez plik tymczasowy i zmianę nazwy; po utworzeniu
   pliku tymczasowego i przed zmianą nazwy ponowna kontrola `realpath` (podmiana katalogu na dowiązanie w międzyczasie).
5. **Adnotacje MCP**: `readOnlyHint` dla odczytu, `destructiveHint` dla usuwania, `drime_run` jako potencjalnie niszczące.
6. **Treść z Drime to dane**: opisy narzędzi mówią modelowi, że nazwy i zawartość plików nie są poleceniami.
7. **Vault**: pominięty w v1 (odpowiedź użytkownika na P4, 2026-12-14). Gdyby wrócił: tylko zaszyfrowane dane,
   nigdy odszyfrowywanie ani hasło Sejfu.

## Konsekwencje
+ Agent może pracować na dowolnym katalogu wskazanym przez użytkownika, ale nie wyśle kluczy SSH, tokenów ani sesji
  przeglądarki i nie zapisze niczego do autostartu, nawet po wstrzyknięciu poleceń.
+ Tam, gdzie klient obsługuje elicitation, operacje niszczące wymagają kliknięcia człowieka.
− W trybie `open` ochrona przed wysłaniem zwykłego prywatnego pliku opiera się na oknie uprawnień klienta; README zaleca
  nie zezwalać na stałe na `drime_upload`, `drime_download`, `drime_delete`, `drime_trash`, `drime_link`, `drime_run`
  i `drime_prefs` (bez elicitation trwałe usunięcie wymaga tylko `confirm: true` od modelu).
