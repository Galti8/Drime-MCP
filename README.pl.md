# Drime MCP

**Claude, ChatGPT i OpenCode pracują na Twoim dysku [Drime](https://drime.cloud).** Mówisz, czego potrzebujesz, a agent znajduje, wysyła, porządkuje i udostępnia pliki, pisze strony, wypełnia tabele i podłącza napisy do filmów.

[![Licencja: MIT](https://img.shields.io/badge/licencja-MIT-blue)](LICENSE) ![Node 22+](https://img.shields.io/badge/node-22%2B-brightgreen) [![MCP](https://img.shields.io/badge/MCP-serwer-orange)](https://modelcontextprotocol.io)

[English](README.md) · [Instalacja](#instalacja) · [Niech zainstaluje agent](#niech-zainstaluje-agent) · [Narzędzia](#narzędzia) · [Bezpieczeństwo](#bezpieczeństwo)

> Projekt nieoficjalny. Drime go nie tworzy ani nie wspiera.

![Strona w Drime zrobiona przez agenta: tabela filmów, tabela do odhaczania i kolorowe ramki z liczbami](docs/images/page.jpg)

*Przykładowa strona, tak jak widzi ją sam agent dzięki `drime_page_look`.*

## Co go wyróżnia

- **Sprawdza swoją pracę.** Po każdej zmianie odczytuje dane z Drime i mówi agentowi, czy naprawdę się udało. Gdy Drime nie daje takiej możliwości, mówi to wprost.
- **Pyta, zanim coś zniszczy.** Usuwanie to przeniesienie do kosza. Usunięcie na zawsze wymaga Twojej zgody.
- **Nie zastępuje plików po cichu.** Gdy nazwa jest zajęta, zatrzymuje się i pyta.
- **Token nie trafia do czatu.** Leży w sejfie systemowym, nie w pliku konfiguracji.
- **Uczy się Twoich sposobów.** Raz tłumaczysz czynność, zapisujesz ją jako skill, a potem wystarczy nazwa.

## Co można powiedzieć

- „Wyślij raport.pdf do /Projekty/2026 i daj link ważny 7 dni.”
- „Pobierz folder Zdjęcia.” Trafi jako ZIP do systemowego folderu Pobrane.
- „Od teraz zapisuj pobrane pliki w D:\Praca.” albo „…tylko tym razem.”
- „Zrób stronę z tabelą wszystkich filmów z tego folderu i polami do odhaczania.”
- „Podłącz napisy do filmów i powiedz, w których są błędy.”
- „Przywróć umowa.docx z kosza.”
- „Co zajmuje najwięcej miejsca?” · „Co wczoraj zmieniłeś w Drime?”

Gdy pliku nie ma w domyślnym workspace'ie, agent pyta, zanim zajrzy do pozostałych.

## Instalacja

Potrzebujesz [Node.js](https://nodejs.org) 22 lub nowszego i programu [Git](https://git-scm.com). Pakietu nie ma jeszcze w npm, więc używaj kopii tego repozytorium.

### Niech zainstaluje agent

Wklej to do Claude Code, Codex albo innego agenta, który może uruchamiać polecenia:

> Zainstaluj serwer MCP z https://github.com/Galti8/Drime-MCP. Trzymaj się dokładnie jego pliku llms-install.md. Token wpiszę samodzielnie.

### Samodzielnie

1. Pobierz kod do folderu, który zostanie na swoim miejscu:

   ```sh
   git clone https://github.com/Galti8/Drime-MCP.git
   ```

2. W Drime otwórz **Ustawienia → Developers → API access tokens** i utwórz token tylko dla tego serwera. Daj mu takie uprawnienia, jakie mają mieć agenci; na początek dobre jest *Read Only*.
3. Wpisz token. Za pierwszym razem ten krok także buduje serwer. Wpisywany tekst jest niewidoczny.
   - Windows: kliknij dwukrotnie `scripts\setup.cmd`
   - macOS, Linux: `sh scripts/setup.sh`

   Nigdy nie wklejaj tokenu do rozmowy z agentem.
4. Na końcu zobaczysz gotowe konfiguracje. Swoją możesz wypisać ponownie w folderze `Drime-MCP`:

   | Program | Polecenie | Gdzie to wpisać |
   |---|---|---|
   | Claude Code | `node dist/index.js config claude-code` | uruchom wypisane polecenie w terminalu |
   | Claude Desktop | `node dist/index.js config claude-desktop` | `claude_desktop_config.json` (Settings → Developer → Edit Config) |
   | ChatGPT na komputerze, Codex | `node dist/index.js config chatgpt` | `~/.codex/config.toml` |
   | OpenCode | `node dist/index.js config opencode` | `opencode.json` |

5. Zacznij nową sesję (aplikację na komputerze zamknij i otwórz) i napisz: *„Sprawdź stan Drime”*.

Aktualizacja: `git pull`, `npm ci`, `npm run build` i ponowne uruchomienie programu.

Sprawdzone na Windows z Claude Code, OpenCode 1.18 (samo połączenie) i Command Code (nie uruchamia serwerów, których ścieżka zawiera spację). Jeszcze niesprawdzone: Claude Desktop, ChatGPT, macOS i Linux; [napisz](https://github.com/Galti8/Drime-MCP/issues), jak poszło. ChatGPT w przeglądarce go nie użyje, bo łączy się tylko z serwerami w internecie.

## Narzędzia

| Narzędzie | Co robi |
|---|---|
| `drime_status` | połączenie, konto, workspace'y, wolne miejsce, preferencje |
| `drime_list`, `drime_search`, `drime_info` | przeglądanie |
| `drime_mkdir`, `drime_upload`, `drime_download` | foldery i pliki w obie strony, także całe foldery |
| `drime_move`, `drime_copy` | także zmiana nazwy, także między workspace'ami |
| `drime_delete`, `drime_trash` | kosz, przywracanie, usuwanie na zawsze |
| `drime_link` | linki publiczne z hasłem, datą końca i blokadą pobierania |
| `drime_page_read`, `drime_page_write`, `drime_page_copy` | strony razem z wyglądem jako Markdown: ramki, kolumny, tabele, kolory, ikona, okładka; cofanie; kopiowanie między workspace'ami. Stan strony sprzed ostatniej zmiany zostaje na Twoim komputerze w `state/pages` |
| `drime_page_look` | obraz strony, żeby agent widział też jej wygląd; `preview` w `drime_page_write` pokazuje nowy układ przed zapisem. Rysuje go na Twoim komputerze niewidoczny Chrome, Edge albo Chromium, bez sieci i bez Twojego logowania. Bardzo podobny do aplikacji Drime (jasny motyw), ale nie identyczny |
| `drime_films`, `drime_subtitles` | filmy z folderu z datami, długością, wypowiadanym tekstem (z napisów; z transkrypcji Drime tylko po Twojej zgodzie) i błędami w napisach; podłączanie plików .srt/.vtt do właściwych filmów |
| `drime_table_read`, `drime_table_write` | tabele (bazy) na stronach: odczyt, odhaczanie, wypełnianie, nowe wiersze (także tylko brakujące), kolumny i tabele. `undo` cofa ostatni zapis i odmawia, gdy ktoś zmienił później te same komórki |
| `drime_comments` | komentarze na stronach: wątki z odpowiedziami, dodawanie, odpowiadanie, rozwiązywanie i otwieranie; każdy zapis jest sprawdzany odczytem |
| `drime_skill` | **Drime Skills**, Twoje własne czynności: raz tłumaczysz, jak coś robić, agent to zapisuje, a potem wystarczy nazwa |
| `drime_workflow` | **Drime workflow**: etapy, które ruszają same po określonej pracy, np. „po dodaniu filmów w workspace X sprawdź ich podsumowanie”. Opis niżej |
| `drime_prefs`, `drime_history` | Twoje ustawienia; zmiany zrobione przez serwer w ostatnich 30 dniach |
| `drime_find`, `drime_describe`, `drime_run` | cała reszta: udostępnianie osobom, tagi, komentarze, wersje, notatki, workspace'y, konwersja, śledzenie |

### Drime Skills i Drime workflow

To zwykłe pliki Markdown w folderze ustawień (pokazuje go `drime_status`), w `skills` i `workflows`. Zapis następuje dopiero po Twojej zgodzie, a pliki możesz też edytować i przekazywać ręcznie.

- **Skill** to czynność, o którą prosisz po nazwie. **Workflow** ma warunki (workspace, folder, rodzaj pracy, rodzaj plików) i etapy. Gdy praca wykonana przez ten serwer pasuje, odpowiedź przypomina agentowi pierwszy etap, a każdy odhaczony etap podaje następny. Niedokończony workflow czeka na kolejną sesję.
- Serwer widzi tylko pracę wykonaną przez siebie, a nie to, co ludzie robią w aplikacji Drime.
- Nie musisz niczego pisać: powiedz, co ma się dziać i kiedy. Serwer ma dla agenta instrukcję i wzory, do przeczytania także tutaj (po angielsku): [skills](guide/skills.md), [workflow](guide/workflows.md), [wzory](guide/templates).

Część funkcji używa adresów, których Drime nie opisuje w dokumentacji. Każdą sprawdzono na prawdziwym koncie, ale Drime może je zmienić bez uprzedzenia.

## Bezpieczeństwo

Co Cię chroni:

- Plików z tokenami, kluczy SSH, profili przeglądarek i podobnych miejsc nie da się wysłać, cokolwiek usłyszy agent.
- Tekst z plików jest oznaczany jako dane, żeby agent nie wziął ukrytych w nim poleceń za Twoje. To zmniejsza ryzyko, ale go nie usuwa.
- **Zapis tylko tam, gdzie pozwolisz.** Powiedz *„niech agenci zapisują tylko w workspace Firma”* (`writeWorkspaces`): zmiany gdzie indziej są odrzucane, zanim cokolwiek zostanie wysłane, a odczyt działa dalej. Poszerzyć to możesz tylko Ty. Pliki udostępnione Ci przez inne osoby liczą się jako Twoja przestrzeń osobista.
- Pobieranie nie utworzy plików, których słuchają agenci i edytory, np. `CLAUDE.md`, `.mcp.json` ani niczego w `.claude`, `.vscode`, `.github`.
- Hasła i tokeny są usuwane z odpowiedzi i z historii.

Czego to nie załatwia:

- Na Windows i Linuksie inny program działający na Twoim koncie może odczytać sejf systemowy. Używaj osobnego tokenu z małymi uprawnieniami, a w razie wątpliwości usuń go w Drime.
- `DRIME_API_TOKEN` działa, ale może go odczytać każdy program. Służy tylko do automatyzacji.

W swoim kliencie nie zezwalaj na stałe na te narzędzia, żeby widzieć każde wywołanie: `drime_upload`, `drime_download`, `drime_delete`, `drime_trash`, `drime_link`,
`drime_run`, `drime_prefs`, `drime_skill`, `drime_workflow`. Na stronach i w tabelach `undo` cofa tylko ostatnią zmianę: gdy pracują tam inni, zostaw pytanie także przy `drime_page_write`, `drime_table_write` i `drime_comments`.

Aby Claude Code nie zaglądał do plików tego serwera, dopisz do `~/.claude/settings.json` (ścieżki dla Windows; na macOS `~/Library/Application Support/drime-mcp`, na Linuksie `~/.config/drime-mcp` i `~/.local/state/drime-mcp`):

```json
{ "permissions": { "deny": ["Read(~/.drime-mcp/**)", "Edit(~/.drime-mcp/**)"] } }
```

## Ograniczenia

- Jedno wysłanie folderu to najwyżej 5000 plików i folderów. Zawsze powstaje nowy folder, nigdy nie miesza się z istniejącym.
- Kopie folderów są sprawdzane w pierwszych 50 podfolderach; odpowiedź mówi, gdy to nie było wszystko.
- Strony: to, czego nie da się zapisać w Markdownie (bazy danych, wzmianki, osadzone pliki), widać jako `[[keep n]]` i zostaje bez zmian. Obrazów i plików wewnątrz strony nie da się wysłać z dysku.
- Sejf Drime (Vault) i członkowie workspace'u nie są obsługiwani.
- Dwie sesje, które w tej samej chwili wysyłają plik o tej samej nazwie do tego samego folderu, nadal mogą go sobie zastąpić: Drime nie ma blokady.

## Polecenia

`node dist/index.js` oraz `status`, `prefs`, `history`, `doctor` (sprawdza komputer i połączenie z Drime, niczego tam nie zmienia), `logout` (usuwa token). Przy problemach zacznij od `doctor`.

## Rozwój

`npm ci`, `npm run build`, `npm test`. Testy używają atrapy Drime. Skrypty `scripts/test-live*.mjs` zapisują na prawdziwym koncie we własnym folderze i na końcu go usuwają;
`scripts/eval-agents.mjs` zleca prawdziwemu agentowi codzienne zadania na atrapie. Notatki i decyzje są w [docs/](docs/README.md).

Licencja MIT.
