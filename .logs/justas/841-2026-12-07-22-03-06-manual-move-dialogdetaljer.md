# Manual move-dialogdetaljer

## 2026-12-07 kl. 22:03 — Justas

### Oppgave
Justas ba om å pushe arbeidet med retro-punkt 30 og bygge retro-punkt 32 fra epic 4: fem småfeil i Manual move-dialogen.
1. En avvisning vises to ganger.
2. `sentWith` blir hengende ved «busy».
3. Dialogen sender ikke den koden forhåndsvisningen sjekket.
4. Kombinert-toasten mangler delenummer.
5. Virtuelle lokasjoner skilles på store og små bokstaver.

### Plan
- Pushet `51c6d93` og loggen `d860f5b` til `main`.
- Bygget med `bmad-build` (dispatch): [spec-epic-4-retro-item-32-manual-move-dialog-details.md](../../.docs/implementation-artifacts/spec-epic-4-retro-item-32-manual-move-dialog-details.md).
- Beslutninger (Justas):
  - Alle fem bygges samlet.
  - En avvist Move vises bare inline, uten toast.
  - Etter første review: Swap og Put together beholder toasten, fordi serveren kan avvise dem av grunner forhåndsvisningen aldri viser.
- Den beslutningen kom etter første review. Derfor ble koden rullet tilbake, specen endret og bygget på nytt (loop 1), og så kjørte en ny review med tre lag.

### Resultat
- `74b7798` fix(manual-move):
  - Valget `quietRejection` på `sendWithEvents` bestemmes når avvisningen kommer. Dialogen er stille bare for Move og bare mens den er åpen.
  - Busy-gjenoppretting med compare-and-set.
  - Én målkode for forhåndsvisning og sending.
  - Kombinert-toasten viser delen: «Combined into one move: 0100 G-14-04-02 → A-02-01-01 (Manual).».
  - En virtuell lokasjon matches uavhengig av store og små bokstaver, men bare for koder som ikke er i Locations-fila.
  - `epics.md`, `EXPERIENCE.md` og `epic-4-context.md` er oppdatert. Retro-punktet er satt til `done` i `sprint-status.yaml`.
- Review: første runde ga en intensjonsglipp (Swap/Put together), som Justas avgjorde. Andre runde fant en regresjon, som er rettet: en ekte hylle kunne bli avvist som virtuell når Transactions hadde samme kode med andre bokstaver. Alle funn står i specen.
- Sjekker:
  - pytest: 1570 bestått, 2 hoppet over;
  - ruff, format, import-linter og trace: rene;
  - Vitest: 974 bestått; tsc og ESLint: rene;
  - `npm run e2e -- manual-move drag` i alle fire nettlesere: 56 bestått, 0 feilet, flaky eller hoppet over.
  - Hele e2e-suiten er ikke kjørt.
- Ikke pushet.

### Åpne punkter
- 9 retro-punkter står fortsatt åpne; ført på det eksisterende punktet i `issues.md`.
