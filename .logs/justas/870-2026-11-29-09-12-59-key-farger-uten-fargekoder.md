# Key-farger: ingen fargekoder, åtte forskjellige farger

## 2026-11-29 kl. 09:12 — Justas

### Oppgave
Justas mente at fargepopoveren i Key viser for mye: fargekoder skal ikke vises, og all informasjon om fargekoder skulle fjernes. Antall fargevalg skulle være det samme (åtte), men valgene skulle være helt forskjellige farger, ikke åtte nyanser som ligner på hverandre.

### Plan
- Fjerne alt som viser eller ber om en fargekode i popoveren: hex-feltet «Colour code», feilteksten «Enter a colour as #RRGGBB» og hex-koden i Default-brikken.
- Bytte de åtte nyansene per oppføring med åtte forskjellige farger: oppføringens egen standardfarge først, deretter de samme sju i alle popovere (oransje, brun, lime, teal, cyan, magenta, rosa).
- Min tolkning: nettleserens egen fargevelger beholdes (nå merket «Other colour»), siden den velger en farge og ikke viser en kode i appen. Advarslene (kontrast og ΔE) er ikke fargekoder og er uendret.
- Oppdatere enhetstester, e2e og planleggingsdokumentene, og kjøre hele e2e-porten.
- Forrige økt: [871 launcher-rec-kolonne-uten-handlinger](871-2026-11-29-08-15-16-launcher-rec-kolonne-uten-handlinger.md).

### Resultat
Commit `a1ef281` (pushet, se nederst i Resultat).

- `frontend/lib/colours/presets.ts`: ny `SHARED_PRESETS` (`#D87015` oransje, `#B28253` brun, `#73991B` lime, `#169D94` teal, `#1795CC` cyan, `#D160C8` magenta, `#EC5683` rosa). `COLOUR_PRESETS[oppføring]` er nå standardfargen pluss disse sju. Fargene er regnet ut slik at hver av de sju består kontrastsjekken for alle seks oppføringer (luminans ca. 0,26), og slik at alle forhåndsvalg er minst ΔE 30 fra hverandre og fra de fem andre standardfargene. Med de andre fargene på standard gir derfor ingen forhåndsvalg en advarsel.
- `frontend/components/common/wall/colour-popover.tsx`: hex-feltet, feilteksten og `text`/`onText` er fjernet. Default-brikken viser bare fargeprikken og «Default». Fargevelgeren står under den med teksten «Other colour». Fokus starter på gjeldende forhåndsvalg, eller på det første når fargen ikke er et av de åtte (før: hex-feltet). Advarslene er knyttet til fargevelgeren med `aria-describedby`.
- `frontend/lib/copy/index.ts`: radioene heter «Default», «Orange», «Brown», «Lime», «Teal», «Cyan», «Magenta», «Pink» (før «Slow-moving shade 3 of 8»); gruppen heter «Slow-moving colours»; fargevelgeren «Slow-moving, other colour». `COLOUR_CODE_LABEL`, `HEX_INVALID`, `presetName` og `COLOUR_PRESET_COUNT` er fjernet.
- Tester: `frontend/tests/fr42_colours.test.ts` (standard først og de sju delte, ΔE ≥ 30 innbyrdes og mot andre standardfarger, hver delt farge består alle oppføringers sjekk), `frontend/tests/fr42_key_colour_popover.test.tsx` (ny test: popoveren har ingen fargekode og ikke noe tekstfelt), `frontend/e2e/key-colours.spec.ts`, `frontend/e2e/user-journeys.spec.ts` (UJ-4 velger Teal; feilstien bruker fargevelgeren) og `frontend/e2e/support/colours.ts` (`TEAL` erstatter `SHADE_6`).
- Planleggingsdokumenter: `DESIGN.md` (`colour-presets`, `default-chip`, ny `picker` i stedet for `hex-field`, komponentteksten, og en linje om at components sheet 1 fortsatt tegner den gamle popoveren), `EXPERIENCE.md` (popoverbeskrivelsen, UJ-4 og avklaring 9), `epics.md` (UX-DR49, Story 11.1 og 11.3) og `epic-11-context.md`. `spec-11-1` og `spec-11-3` er ikke endret (historikk).
- Popoveren er sett på skjermbilder i Chromium (Slow-moving, Best location, Selected og en mørk farge med advarsel).

Verifisert: `npm run test:web` 807 bestått; `npm run typecheck` og `npm run lint` rene; `npm run e2e` (chromium, firefox, msedge) 456 bestått, 0 feilet, 0 flaky, 0 hoppet over. Backend er ikke endret, så pytest og Python-lint ble ikke kjørt.

Merknad fra testingen: Playwright i Firefox krasjet siden på `radios.evaluateAll(...)` i den nye testen (tre av tre ganger). Sjekken av radionavnene bruker nå `toHaveAccessibleName` per radio, og testen består i alle tre nettlesere.

**Bare åtte farger (kl. 09:35):** Justas svarte på det åpne punktet: «make it simple. only eight colors to be selected». Fargevelgeren er fjernet, så de åtte forhåndsvalgene er de eneste fargene som kan velges.

- `colour-popover.tsx`: `<input type="color">` og teksten «Other colour» er borte. Popoveren har nå tittel, åtte farger, Default-brikken, eventuell advarsel, **Reset this colour** og **Done**. Advarslene er knyttet til radiogruppen med `aria-describedby`. `lib/copy`: `OTHER_COLOUR_LABEL` og `colourPickerName` er fjernet.
- En farge som er lagret i nettleseren fra før og ikke er en av de åtte (for eksempel en gammel nyanse) tegnes fortsatt. Popoveren åpner da uten avkrysset valg, med fokus på det første, og fargen blir stående til en annen velges. Kontrastadvarsler kan nå bare komme for en slik gammel farge; «look alike»-advarselen kommer når to oppføringer får samme eller lignende farge.
- Tester: enhetstesten sjekker at popoveren ikke har fargevelger, tekstfelt eller fargekode. `key-colours.spec.ts` legger en mørk farge i `localStorage` for å teste advarsel og «ingen avkrysset». UJ-4-feilstien i `user-journeys.spec.ts` setter Fast-moving til Orange og prøver Orange for Slow-moving («Fast-moving and Slow-moving look alike (ΔE 0). …»).
- Dokumenter: `DESIGN.md` (`choices` i stedet for `picker`), `EXPERIENCE.md` (popoveren og UJ-4-feilstien), `epics.md` (UX-DR49, Story 11.3), `epic-11-context.md`, og én setning i PRD FR-42 om at fargevelgeren har åtte faste farger og ingen annen måte å velge eller skrive en farge på.

Verifisert på nytt: `npm run test:web` 807 bestått; `npm run typecheck` og `npm run lint` rene; `npm run e2e` (chromium, firefox, msedge) 456 bestått, 0 feilet, 0 flaky, 0 hoppet over. Fortsatt ikke committet.

Lukker punktet om fargevelgeren i `issues.md`.

**Commit, push og CI (kl. 09:46):** Justas ba meg committe og pushe. Kode, tester og dokumenter er én commit, `a1ef281`, på `main` (én commit fordi `fr42_colours.test.ts` leser forhåndsvalgene fra `DESIGN.md`). `617fd96..a1ef281` er pushet til `main`, med loggcommitene. CI-kjøring 46243550794 er grønn i alle fire jobber: Python på SQLite, `tests/app` på Postgres 17, frontend og Playwright i Chromium.

### Åpne punkter
Ingen.
