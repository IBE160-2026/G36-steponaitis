# Tilgjengelig merking per nivå

## 2026-12-08 kl. 21:14 — Justas

### Oppgave
Justas spurte hva som gjensto, og ba deretter om å bygge retro-punkt 87 fra epic 10 (`epic-10-retro-item-87-make-level-mode-marking-accessible-one-r`). Det dekker R6, V1, V2, V4 og V5.
- R6: nivåknappene i Level-modus ga ett tabulatorstopp per løp × nivå, med like navn i begge løp.
- V1, V2 og V5: tester for tabulatorrekkefølgen, for at teksten bytter fra Mark til Unmark, og for verktøytipset over modusvelgeren.
- V4: holde «Remove mark» tilbake mens neste gang lastes.

### Plan
- Spesifikasjon: [spec-epic-10-retro-item-87-level-mode-marking-accessible.md](../../.docs/implementation-artifacts/spec-epic-10-retro-item-87-level-mode-marking-accessible.md).
- V4 var allerede løst i `7480b96`: merkelista med Remove forsvant, og Reset holdes tilbake mens gangen åpnes. `fr21_no_marking_while_the_chosen_aisle_loads` dekker det, så ingenting ble bygget.
- Justas valgte «bare test» for V5, altså å beholde det Story 10.7 godtok.
- Justas valgte å beholde spesifikasjonen samlet (ca. 1650 tokens).
- Bygget med bmad-build: underagent, deretter review med tre lag.

### Resultat
- Commit `601e430`. Endringene:
  - Nivåknappene er nå én vertikal verktøylinje («Level marks in aisle A») med ett tabulatorstopp, som husker knappen som sist hadde fokus.
  - ↓/↑ flytter på tvers av løp og stopper i endene. Home og End går til første og siste knapp.
  - Hver knapp har nå et navn med løpets seksjoner, for eksempel «Mark level 1 in aisle A, sections 01–10» eller «…, section 07».
  - En gang med gangsti (`walk_path`) har ingen seksjoner, så knappene der beholder den enkle teksten.
- Tester:
  - Vitest: nye `uxdr47_retro87_…`/`nfr10_retro87_…` i `tests/best-locations-wall.test.tsx`.
  - e2e: «uj1 step 4 retro87 …» i `best-locations-wall.spec.ts` når nivåknappene og cellene med Tab og piltaster, ikke `.focus()`. Testen sjekker Mark→Unmark i tooltip og beskrivelse, og V5 (Esc skjuler tipset, og «Level» kan klikkes etterpå).
  - `user-journeys.spec.ts` (uj1 fr1, uj3 fr41) godtar nå seksjonene i knappenavnene.
- Review: tre lag, 15 rader.
  - 6 rettet, blant dem `user-journeys.spec.ts`, som ellers ville feilet porten, og Firefox-stoppet i e2e.
  - 1 utsatt til `deferred-work.md`: i Firefox er veggens rullefelt et eget tabulatorstopp når veggen er høyere enn feltet. Det var slik fra før punkt 87.
  - 6 avvist, 2 ikke reelle.
- Sjekker: Vitest 1066 bestått; tsc, ESLint og trace rene.
- Porten `npm run e2e -- best-locations user-journeys` i fire nettlesere:
  - Første kjøring (bare best-locations): 35 bestått, 1 feilet. Det var Firefox-stoppet i rullefeltet, funnet med en midlertidig feilsøkingstest som er slettet.
  - Etter rettelsene: 84 bestått (0 feilet, flaky, hoppet over).
- Backend er urørt, så pytest ble ikke kjørt.

### Åpne punkter
- 1 retro-punkt gjenstår: #93 (fargelageret i epic 11).
- I Firefox er veggens rullefelt (`[data-wall-scroll]`) et eget tabulatorstopp når veggen er høyere enn feltet. Det gjelder også Locations-veggen. Avgjør om det skal fjernes (`tabIndex={-1}` fjerner Firefox' tastaturrulling av feltet). Se `deferred-work.md`.
- Hele e2e-suiten er fortsatt ikke kjørt etter punktene 50–87. Det punktet står allerede i `issues.md`.
