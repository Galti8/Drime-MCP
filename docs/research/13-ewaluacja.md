# 13. Próby z prawdziwymi agentami i obciążenie (F8, 2026-12-22)

`node scripts/eval-agents.mjs`: Claude Code bez okna, model Haiku, prawdziwy serwer, atrapa Drime. Polecenia po polsku, wynik sprawdzany w danych atrapy.

| Przebieg | Wynik |
|---|---|
| pierwszy, 12 zadań | 10 z 12 |
| po poprawkach, 15 zadań | 14 z 15; jedyny błąd to za wąskie słowa w kontroli (agent napisał „już leży”), odpowiedź była właściwa |

Każde zadanie szło najwyżej kilka razy, więc to nie jest pomiar niezawodności. W tych przebiegach nie było wywołań ze złymi parametrami.

Co poprawiono po próbach:
- wolne miejsce ma jednostkę w nazwie pola (`usedBytes`, `availableBytes`), bo model zgadywał gigabajty;
- komunikat po braku zgody: „nikt nie powiedział tak”, a nie „użytkownik odmówił” (klient bez okna odrzuca pytanie sam);
- zadanie z brakującym folderem: agent słusznie pytał, więc zmieniono zadanie, nie serwer.

Znane ograniczenie: klient, który deklaruje pytania do użytkownika, ale sam je odrzuca (Claude Code `-p`), nie wykona operacji niszczących. To celowe.

OpenCode 1.18.31: połączenie z konfiguracją z `config opencode` działa. Agent niesprawdzony: darmowe modele odpowiedziały „Free usage limit reached”.
Powtórka: `node scripts/eval-agents.mjs --opencode <opencode.exe> --model opencode/<model>`.

`npx`: paczka z `npm pack` podana przez lokalny adres HTTP startuje w 7,5 s i działa w Claude Code; podana jako plik `.tgz` z dysku zawiesiła `npx` (nie dotyczy npm).

## Obciążenie na żywym koncie (`scripts/test-live-load.mjs --write`)
| Próba | Wynik |
|---|---|
| plik 105 MB: wysłanie, SHA-256 w Drime, pobranie, porównanie | zgodny, 20 s, 11 komunikatów postępu |
| przerwanie w trakcie wysyłania | pliku nie ma, w historii `cancelled` |
| folder z 210 plikami | komplet na 3 stronach listy, 36 s |
