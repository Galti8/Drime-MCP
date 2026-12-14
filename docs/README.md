# Dokumentacja projektu: mapa i zasady

| Plik / folder | Co zawiera |
|---|---|
| [00-cel-i-zakres.md](00-cel-i-zakres.md) | Cel, wymagania użytkownika, zakres i poza zakresem |
| [research/](research/) | Wyniki analizy źródeł (API Drime, MCP SDK, klienci MCP) |
| [decisions/](decisions/) | Decyzje projektowe (ADR), jedna decyzja na plik |
| [plan/PLAN.md](plan/PLAN.md) | Plan implementacji: kroki, pliki, komendy akceptacji |
| [DZIENNIK.md](DZIENNIK.md) | Dziennik prac: co zrobiono, kiedy, co dalej |

## Zasady porządku
1. Każdy fakt o API ma źródło (URL + data sprawdzenia) w `research/01-zrodla.md`.
2. Fakt niepotwierdzony oznaczamy `[NIEPOTWIERDZONE]` i dopisujemy, jak go sprawdzić.
3. Decyzja = nowy plik `decisions/ADR-NNNN-krotki-tytul.md` (kontekst, decyzja, konsekwencje).
4. Plan zmienia się tylko w `plan/PLAN.md`; każda zmiana stanu trafia do `DZIENNIK.md`.
5. Sekretów (tokenów API) nigdy nie zapisujemy w repo ani w dokumentacji.
