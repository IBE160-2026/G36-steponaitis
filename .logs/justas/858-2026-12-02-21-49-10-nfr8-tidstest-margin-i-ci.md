# NFR-8-tidstesten: mer margin i CI

## 2026-12-02 kl. 21:49 — Justas

### Oppgave
Justas ba om å løse det siste åpne punktet fra dagens økter og pushe: tidstesten `test_nfr8_command_plus_views_under_1_s` feilet igjen i CI på Postgres 17, og det måtte avgjøres om budsjettet i CI skal ha mer margin. Punktet kom fra [860 etiketter-kode-og-qr-pa-en-linje](860-2026-12-02-21-09-44-etiketter-kode-og-qr-pa-en-linje.md).

### Plan
- Måle handlingen lokalt for å se om appen er blitt tregere, eller om det er CI-maskinen.
- Hvis det er maskinen: gi budsjettet en faktor bare der `CI` er satt, og la 1 s stå ellers.

### Resultat
- **Målt lokalt (SQLite):** fem forsøk på 0,33 til 0,37 s, likt med det testen har dokumentert før. Appen er ikke blitt tregere. I CI-kjøring 46960438564 tok alle fem forsøk 1,14 til 1,39 s, på en commit uten backend-endringer. Det er altså maskinen som var treg gjennom hele testen, og da hjelper det ikke å telle det raskeste forsøket.
- **Endring** (`backend/tests/app/test_nfr8_timing.py`, commit `c4b930b`): der miljøvariabelen `CI` er satt, er budsjettet for handling pluss visninger 2 s (`CI_ACTION_FACTOR = 2.0`). Ellers er det fortsatt 1 s, som NFR-8 sier for en vanlig bærbar. De fem forsøkene er beholdt. Budsjettene for import (10 s) og kjøring (5 s) er ikke endret.
- Ny test `test_nfr8_action_budget_is_1_s_and_doubled_only_on_ci`.
- **Begrunnelse:** NFR-8 gjelder «a typical laptop». En delt CI-maskin er to til tre ganger tregere, så 2 s der fanger fortsatt en reell forverring: en handling som tar 1 s på en bærbar, tar godt over 2 s i CI.
- **Verifisert:** `pytest tests/app/test_nfr8_timing.py` 5 bestått både uten og med `CI=true`; ruff, ruff format og `npm run trace` rene. Hele `npm run test:py` er ikke kjørt på nytt lokalt; endringen rører bare denne testfila, og CI kjører alt.
- **CI:** pushet til `origin/main` (`2c90339`); kjøring 46967556529 er grønn i alle fire jobber, også «tests/app on Postgres 17».
- Punktet er lukket i `issues.md`. Dette endrer beslutningen fra 2026-11-29 («budsjettet er fortsatt 1 s» overalt, `6b6b546`).

### Åpne punkter
Ingen.
