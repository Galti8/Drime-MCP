# ADR-0006: trasy spoza OpenAPI tylko po weryfikacji na żywo

Status: **przyjęta** (2026-12-14: odpowiedź użytkownika na P5 „dodawać dopiero po teście na koncie”).

## Kontekst
Tokeny sięgają tras, których specyfikacja nie opisuje [research/02 §3]. Opisy tych tras pochodzą z kodu osób trzecich
[research/08] i z publicznego JS aplikacji [research/09], z różną pewnością. Specyfikacja OpenAPI też ma pozycje
opisane z ruchu przeglądarki („HAR”, „Observed”).

## Decyzja
1. Każda operacja w rejestrze ma `source` (`openapi`, `docs`, `rclone`, `client:<nazwa>`, `frontend`) i `confidence`:
   `documented` (OpenAPI/strony), `verified-live` (nasz test na koncie użytkownika), `observed` (tylko kod innych).
2. Do narzędzi trafiają operacje `documented` i `verified-live`. Operacje `observed` są w dokumentacji projektu
   (research/12) jako kandydaci, dopóki skrypt weryfikujący nie potwierdzi ich na żywo.
3. Weryfikacja: najpierw tylko zapytania do odczytu (GET, POST do odczytu); trasy zapisu testowane wyłącznie
   w folderze testowym i za zgodą użytkownika.
4. Rejestr generowany wstępnie ze snapshotu OpenAPI, potem edytowany ręcznie; test kontraktowy pilnuje zgodności
   metody, ścieżki i nazw parametrów z najnowszym snapshotem oraz pokrycia 66/66 (lub jawnego wykluczenia z powodem).

## Konsekwencje
+ Agent nie dostaje narzędzi, które mogą nie działać albo działać inaczej niż opis.
− Pełne „wszystkie funkcje” osiągamy etapami: najpierw 66 udokumentowanych, potem zweryfikowane dodatki.
