# Manuelt flytt følger reglene for dra og slipp

## 2026-11-29 kl. 11:38 — Justas

### Oppgave
Justas ba om at et manuelt flytt skal følge de samme reglene som når en del dras til en annen lokasjon: er lokasjonen opptatt, skal appen spørre om delene skal bytte plass (**Swap**) eller legges sammen (**Put together**); er lokasjonen tom, skal flyttet bare utføres. Det skal gjelde alle manuelle flytt i appen.

### Plan
- Kartlegge hvor manuelle flytt lages: alle går gjennom den delte dialogen `ManualMoveDialog` (**Manual move…** i delpanelet, i anbefalingsdetaljen og i veggens festede tooltip). Dialogen sendte alltid `manual_move`, som på en opptatt lokasjon bare la delen ved siden av det som sto der.
- Serveren har allerede kommandoene `swap` og `put_together` fra dra og slipp (FR-51) og forhåndsvisningen sier om målet er opptatt og hvilke deler som står der. Ingen endring i backend.
- Flytte spørsmålet for opptatt lokasjon (tittel, avkryssing av deler som flyttes tilbake, kept-in-place-advarsel, Swap / Put together / Cancel) fra `modules/locations/drag/` til `components/common/`, slik at dra og slipp og manuelt flytt bruker samme kode.
- Vise spørsmålet inne i Manual move-dialogen i stedet for **Move** når målet er opptatt.
- Oppdatere tester (Vitest, e2e) og dokumentene (PRD, UX, epics, README), og kjøre alle portene.
- Forrige økt: [869 undo-uten-ny-kjoring](869-2026-11-29-10-21-49-undo-uten-ny-kjoring.md).

### Resultat
Commit `c0ef98c` (kode, tester og dokumenter), pushet til `main`; se nederst i Resultat.

Oppførsel nå:
- **Tom til-lokasjon:** som før. **Move** (eller `Enter` i feltet) sender `manual_move` med en gang.
- **Opptatt til-lokasjon:** **Move** er byttet ut med spørsmålet «`<til>` is occupied» med **Swap**, **Put together** og **Cancel**. Står det flere deler på målet, vises «Parts to move back to `<fra>`» med én avkryssing per del (alle krysset av unntatt delen som flyttes). Er en del i byttet kept in place, vises advarselen «… is kept in place. Swap anyway?». Swap sender `swap`, Put together sender `put_together`, Cancel lukker uten å sende noe.
- `Enter` i feltet svarer aldri på spørsmålet (ingen av knappene er standard, som i dra-dialogen): fokus flyttes til første avkryssing, ellers til selve spørsmålet, og `Tab` går til **Swap**.
- Toastene er de samme som ved dra: «Swapped A ↔ B · 2 manual moves, round 0.» og «Moved … (Manual, round 0).», begge med **Undo** for det siste flyttet.
- Linjen under feltet for en opptatt lokasjon sier nå «to an occupied location: 9723950 is there» (før: «… stays there too», som ikke stemmer ved et bytte).

Avgrensninger (bevisste valg):
- Manuelt flytt flytter bare den ene delen dialogen ble åpnet for. Dra-dialogens liste «Parts to move from …» (flere deler på fra-lokasjonen) vises ikke i Manual move-dialogen.
- **Other location ▾** er ikke endret: det er en anbefaling som brukes på en annen lokasjon fra serverens tillatte liste (FR-31), ikke et manuelt flytt.
- Kommandoen `manual_move` på serveren er uendret og legger fortsatt delen ved siden av det som står der (fasitsteg 4 bruker den).

Kode:
- Ny `frontend/components/common/occupied-choice.tsx`: `OccupiedDialogBody` med hjelpefunksjonene (`chosenParts`, `swapReason`, `putTogetherReason`, `partBothWays`, `initialBackParts`, `keptInSwap`), `PartCheckboxes`, `useCheckedParts`, `checkedInOrder` og `swapToast`, flyttet fra `modules/locations/drag/` (`occupied-dialog.tsx`, `drop-popover.tsx`, `drag.ts`). Dra-filene importerer nå derfra; `occupied-dialog.tsx` er bare popover-innpakningen, `drop-popover.tsx` bare popover-skallet.
- `frontend/components/common/manual-move-dialog.tsx`: `asksOccupied(preview)`, `OccupiedChoice` (spørsmålet inne i dialogen), felles `send` for `manual_move`, `swap` og `put_together`, og ny tekst i `effectLine`.

Tester:
- `frontend/tests/manual-move.test.tsx`: ny `fr51_an_allowed_move_to_an_occupied_location_asks_swap_or_put_together`, og oppdatert tekst i `fr33_effect_line_for_each_effect_and_target`.
- `frontend/tests/drag.test.tsx`: bare importstier.
- `frontend/e2e/manual-move.spec.ts`: ny `uj1 fr51 a manual move to an occupied location asks swap or put together` (bytte med bare tastatur, Put together, Cancel uten endring, og et mål med to deler der én velges bort fra byttet).

Dokumenter: PRD (FR-33, ordlisten Swap, FR-51 Put together) og `.memlog.md`; `EXPERIENCE.md` (Manual move dialog, Drop dialog-raden) og `.memlog.md`; `epics.md` (FR-33, UX-DR26); `epic-4-context.md`; `README.md` (demosteg 8).

Verifisert: `npm test` (pytest 1279 bestått, 2 hoppet over som før; Vitest 808 bestått); `npm run lint:py`, `ruff format --check`, `npm run lint:imports` (5 kontrakter holdt), `npm run lint`, `npm run typecheck` og `npm run trace` rene; `npm run e2e` (chromium, firefox, msedge) 459 bestått, 0 feilet, 0 flaky, 0 hoppet over. Dialogen er også sett på skjermbilder i begge tilstander (én del på målet; to deler med kept-in-place-advarsel).

**Commit og push (kl. 11:45):** Justas ba meg committe og pushe. `c0ef98c` «feat(manual-move): a manual move to an occupied location asks Swap or Put together» inneholder kode, tester og dokumenter (17 filer) og er pushet til `main` (`2598d46..c0ef98c`), sammen med loggcommiten.

**CI (kl. 12:01):** kjøring 46253475956 (`c0ef98c`) og 46253492593 (`fb43f6e`, med loggen) er grønne i alle fire jobber: Python på SQLite, `tests/app` på Postgres 17, frontend og Playwright i Chromium.

### Åpne punkter
Ingen.
