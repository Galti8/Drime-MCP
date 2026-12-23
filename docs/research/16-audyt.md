# Audyt kodu i logiki (2026-12-22)

Trzy niezależne modele czytały kod z commita `5ee6ae3`, każdy inną część: Sonnet 5.6 (bezpieczeństwo, wykonywanie operacji, współbieżność),
DeepSeek V4 Pro (przepisy, strony, HTTP, pliki lokalne), MiniMax M4 (narzędzia, rejestr, wyszukiwanie, instalacja, zgodność z ADR).
Do tego własne próby: losowe strony w konwerterze Markdown, czysta instalacja paczki, testy na żywym koncie. Każde znalezisko sprawdzono w kodzie, zanim coś zmieniono.
Testy regresji: `test/audit.test.ts`, `test/pages.test.ts`, `test/guard.test.ts`.

## Mocne i słabe strony

Mocne (wskazane niezależnie przez co najmniej dwa modele): każdy zapis jest odczytywany z powrotem; nic nie jest zastępowane po cichu; token nie wychodzi poza jedno miejsce;
ścieżki lokalne są sprawdzane po rozwiązaniu linków i skrótów; pobieranie zapisuje plik dopiero, gdy jest cały.

Słabe: wszystko, co polega na „sprawdź, potem zrób”, zależy od tego, że nikt inny nie zapisuje w tej samej chwili (w jednym procesie już naprawione);
ochrona plików jest listą zakazów; konwerter stron jest własny i najbardziej złożony w całym projekcie; wydanie publiczne nie jest gotowe.

## Naprawione

| Co mogło się stać | Kto znalazł |
|---|---|
| Dwa równoległe wysłania pliku o tej samej nazwie: drugi po cichu zastępował pierwszy | Sonnet, DeepSeek |
| Dwie równoległe zmiany strony: pierwsza ginęła | Sonnet |
| Strona zmieniona, ale odczyt kontrolny się nie udał: odpowiedź „failed”, ryzyko powtórki i duplikatu; `undo` przestawało działać | Sonnet, DeepSeek |
| Nieudany zapis strony kasował poprzednią kopię do cofnięcia | Sonnet |
| Folder docelowy z innego workspace'u niż podany w wywołaniu: wpis znikał z obu | Sonnet |
| Zgoda na usunięcie pliku A działała dla pliku B o tej samej nazwie, wielkości i dacie | Sonnet, MiniMax |
| Lista do usunięcia zmieniła się, gdy pytanie czekało na odpowiedź: stara zgoda obejmowała nową listę | Sonnet |
| Zaproszenie osoby do pliku bez pytania człowieka (możliwe polecenie ukryte w treści pliku) | Sonnet |
| Usunięcie, które się udało mimo błędu 502, zgłaszane jako porażka | Sonnet |
| Opróżnienie kosza „jednego workspace'u” obejmowało wszystkie | Sonnet, MiniMax |
| `drime_run` przenosił i kopiował bez sprawdzania zajętych nazw | MiniMax |
| „usuń Annę z pliku” podpowiadało usunięcie pliku | MiniMax |
| Sejf i członkowie workspace'u: agent dostawał listę wszystkich operacji zamiast odpowiedzi, że się nie da | MiniMax |
| „Nie ma takiego pliku” na podstawie jednej strony wyników | MiniMax |
| Bardzo długa strona w jednej odpowiedzi (teraz części po 40 000 znaków) | MiniMax |
| Odebranie dostępu bez odczytu kontrolnego; brak odpowiedzi na „kto ma dostęp” (`drime_info`: `sharedWith`, `hasLink`) | MiniMax, własne |
| Luki w ochronie plików: `*.env`, `*.pfx`, `*.ppk`, dane Command Code, Gemini, Cursor, Thunderbird; zapis do `.gitconfig`, `.git`, folderów programów i modułów PowerShell | Sonnet |
| Plik zablokowany przez inny program przerywał wysyłanie folderu bez wyjaśnienia; mały plik zmieniony w trakcie był wysyłany | Sonnet, DeepSeek |
| Nieudane przeniesienie z nową nazwą zostawiało nazwę tymczasową | DeepSeek |
| Skrzyżowane znaczniki HTML na stronie przesuwały formatowanie; identyfikator w tytule strony brany za jej numer; nazwa „CON .txt” | DeepSeek |
| `prefs.json` ze znacznikiem BOM; brak modułu sejfu systemowego blokował też zapis tokenu do pliku; nieistniejący domyślny workspace bez rady | Sonnet, MiniMax |
| Nieaktualny opis notatek w README | MiniMax |
| Konwerter stron: kod obok kodu, `!` przed linkiem, `#` na końcu nagłówka, adresy, puste bloki, zagnieżdżone listy | własne |

Konwerter: z losowych, złośliwych stron 41% wracało inaczej, a 5% ze zmienionymi słowami. Teraz 0,3% wraca inaczej (numer początkowy w środku listy, który i tak nie jest widoczny), a słów nie gubi żadna z ponad 60 000.

## Odrzucone

- Zgoda człowieka na zmianę `uploadFolder` i `workspaceId`: agent ma je zmieniać na prośbę użytkownika (wymaganie).
- Ukrywanie adresów e-mail: bez nich nie da się powiedzieć, komu coś udostępniono.
- Zgoda człowieka na zwykły link: narzędzie jest oznaczone jako wymagające uwagi, adres jest nie do odgadnięcia i trafia tylko do rozmowy.
- `edits` bez `updatedAt` (DeepSeek): zmiana i tak działa na świeżo wczytanej stronie.
- Uszkodzone preferencje zatrzymują też odczyty: celowo, bo mogą ograniczać dostęp do plików.

## Zostaje

- Dwie osobne sesje mogą się zderzyć przy tej samej nazwie albo stronie w tej samej chwili: Drime nie ma blokady.
- Klient, który nie umie zapytać człowieka: model może sam potwierdzić zaraz po podglądzie.
- Lista chronionych miejsc nigdy nie będzie pełna; pełną ochronę daje `localAccess` w trybie `allowlist`.
- Zaproszenia i zmiana uprawnień bez odczytu kontrolnego, dopóki nie sprawdzimy ich na prawdziwej osobie.
- `notes.trash` i `notes.restoreVersion` nie sprawdzają, czy strona jest zablokowana.
- Kopia ponad 50 folderów jest porównywana częściowo (odpowiedź to mówi).
- ADR-0006 (`source` i `confidence` przy operacjach) nie jest wdrożony; `workspaces.delete` nie był próbowany na żywo.
- F9: `private: true`, budowanie przed publikacją, CI, `privacy-check`, `CHANGELOG.md`.

## Druga runda (2026-12-23, po Drime Skills i Drime workflow)

Ci sami recenzenci (Sonnet 5.6, DeepSeek V4 Pro, MiniMax M4), kod z commita `2971dc0`. Testy: `test/workflows.test.ts`, `test/widths.test.ts`, `test/skills.test.ts`.

| Naprawione | Kto znalazł |
|---|---|
| Bardzo długi workflow miał pusty podgląd, a mimo to dało się go zapisać z `confirm` | Sonnet |
| Skopiowanie całego folderu z innego workspace'u nie uruchamiało workflow z warunkiem na pliki | DeepSeek |
| Nazwy folderów z dysku trafiały do `next`, czyli tam, gdzie agent szuka poleceń | Sonnet |
| Tworzenie tabeli cofało to, co ktoś dopisał na stronie w ciągu tych kilku sekund | Sonnet |
| Filmy dodane po etapie 1 mogły zostać pominięte (teraz `cameInMeanwhile` na końcu i wyraźna rada po drodze) | Sonnet |
| Jeden zepsuty workflow zabierał przypomnienia pozostałym; własny przebieg zasłaniał cudzy niedokończony | Sonnet, DeepSeek |
| Plik poprawiony ręcznie (pusta linia, wielka litera w nagłówku) po cichu tracił warunki; nieznane warunki są teraz pokazywane | MiniMax |
| Podłączanie napisów, które nic nie zmieniło, uruchamiało workflow; przebieg sprzed miesięcy był ciągle ogłaszany (teraz 7 dni) | Sonnet, MiniMax |
| Wiersz tabeli dłuższy niż 20 000 znaków blokował dalsze czytanie | DeepSeek |
| Niejasne opisy (`when`, `guide`), brak dwóch narzędzi na liście w README | MiniMax |

Odrzucone: nazwy różniące się tylko wielkością liter lub akcentem to jedna czynność (celowo, zastąpienie pokazuje poprzednią treść); `## ` w pliku zawsze zaczyna etap (opisane w `guide/workflows.md`).

Zostaje: „zapisz dopiero po zgodzie” w etapie workflow to polecenie dla agenta, a nie blokada w serwerze. Blokadą jest pytanie klienta przy `drime_page_write` i `drime_table_write`. Strony mają `undo`, tabele tylko poprzednie wartości w odpowiedzi.

## Trzecia runda: audyt Opus 5.6 i końcowy audyt (Sonnet 5.6, MiniMax), 2026-12-23

Zakres końcowego audytu: zmiany od `8e6c04a`.

| Znalezisko | Rozstrzygnięcie |
|---|---|
| Zapis tabeli wykonany, ale z odpowiedzią 5xx, był zgłaszany jako nieudany, a `undo` cofało starszą zmianę (Sonnet, potwierdzone) | Po niejasnym błędzie serwer odczytuje tabelę i ustala, co się stało; test |
| Błąd przy jednym filmie kończył `drime_subtitles`, a reszta podłączała się dalej za plecami odpowiedzi (MiniMax) | Film trafia do `failed`, inne idą dalej; po błędzie nic nowego nie rusza; test |
| Nieodczytana transkrypcja wyglądała jak film bez słów (MiniMax) | `textUnknown` i ostrzeżenie; test |
| `files.verifyIntegrity` zapisuje sumę w pliku, a omijało `writeWorkspaces` (MiniMax) | Teraz jest zapisem; test limitu obejmuje je sam |
| Powód błędu jednego pliku napisów był dopisywany do wszystkich (MiniMax) | Każdy plik ma swój |
| Po przekroczeniu czasu przeglądarka była zabijana zamiast zamykana (MiniMax) | Zamykana zawsze |
| Zabezpieczenie `undo` strony „odwrócone” (MiniMax, wysokie) | Nietrafione: źle odczytany warunek, test w `audit.test.ts` |
| Usunięcie komentarza spoza limitu przez cudzy numer (Sonnet) | Nietrafione: podgląd szuka komentarza na liście tego pliku |
| Pliki udostępnione przez innych liczą się jako przestrzeń osobista | Znane, opisane w README |
| Mały plik: chwila między sprawdzeniem nazwy a wysłaniem | Znane, Drime nie ma blokady, opisane w README |
