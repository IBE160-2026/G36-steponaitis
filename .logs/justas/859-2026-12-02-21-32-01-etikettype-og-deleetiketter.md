# Etikettype: plasseringsetiketter eller deleetiketter

## 2026-12-02 kl. 21:32 — Justas

### Oppgave
Justas ba om en knapp «Label Type» ved siden av Print på etikettsiden. Den skal la planleggeren velge mellom plasseringsetiketter og deleetiketter. En deleetikett har en kort delebeskrivelse øverst i halvfet, større skrift, delenummeret i litt mindre skrift under, og QR-koden for delenummeret nederst.

### Plan
- Backend: `GET /api/plans/{id}/labels` sender delens beskrivelse med hver etikett.
- Frontend: en menyknapp ved siden av Print (samme menytype som planmenyen og «⋯»-menyen), og et nytt etikettkort for deleetiketter. Valget ligger i URL-en.
- Måle i nettleseren at beskrivelsene får plass, oppdatere tester og dokumenter, og kjøre portene.
- Ingen spec: gjort direkte, som de siste øktene. Forrige økt på samme side: [860 etiketter-kode-og-qr-pa-en-linje](860-2026-12-02-21-09-44-etiketter-kode-og-qr-pa-en-linje.md).

Tolkninger jeg valgte uten å spørre (står som åpent punkt):
- Deleetikettene er de samme etikettene som plasseringsetikettene, i samme rekkefølge: én per plass og del med beholdning i den valgte gangen. En del som står på to plasser i gangen, får to like deleetiketter.
- Gangvelgeren gjelder også deleetiketter.
- Beskrivelsen står på inntil to linjer; en lengre beskrivelse ender med ellipse.
- Plasseringskoden står ikke på en deleetikett.

### Resultat
Committet som `03eb378` og pushet til `origin/main` etter at Justas ba om «commit and push».

- **Knappen:** «Label type ▾» (sekundær knapp) står til høyre for Print. Den åpner en meny med «Location labels» og «Part labels»; den som vises, har hake. Print er fortsatt eneste primærknapp. Ny fil `frontend/modules/labels/label-type-menu.tsx`.
- **Valget ligger i URL-en:** `?aisle=A&type=part`; plasseringsetiketter er standard og har ingen `type`. Valget beholdes når gangen byttes og etter omlasting, og det endrer aldri planen. Overskriften sier «Part labels · Aisle A».
- **Deleetiketten** (`frontend/modules/labels/labels-page.tsx`): beskrivelsen i 13 pt halvfet øverst, delenummeret i 11 pt under, QR-koden på 22 mm nederst. Kortet er 42 mm høyt, 3 per rad, altså 18 per A4-side. En del uten beskrivelse får ingen beskrivelseslinje.
- **Backend:** `Label` har fått feltet `description` (`backend/swp/domain/labels.py`); `frontend/lib/api/schema.ts` er generert på nytt med `npm run gen:api`.
- **Tekst:** feilmeldingen ved mislykket henting er nå «The labels could not be loaded.» (var «The location labels could not be loaded.»), siden siden viser to typer.
- **Målt i chromium, firefox og webkit:** ingen av de 1 584 etikettene i demodataene (alle ni ganger) får beskrivelsen kuttet, og ingenting går utenfor kortet. Demobeskrivelsene er 25 til 51 tegn.
- **Tester:** nye `test_fr48_labels_carry_the_parts_description` (pytest), `fr48_label_type_button_is_next_to_print_and_part_labels_are_a_view_choice` og `fr48_part_label_shows_description_then_part_number_then_the_qr_code` (Vitest, QR-koden dekodes med jsQR), og e2e-testen `uj2 nfr9 fr48 label type chooses part labels: description, part number and QR code`.
- **Dokumenter:** FR-48 og ordlisten («Part label») i `prd.md` med ny linje i `.memlog.md`, FR-48-linjen, Epic 14 og Story 14.1 i `epics.md`, og FR-48-raden i arkitektur-spinen.
- **Verifisert på det committede treet:** `npm run test:py` 1365 bestått og 2 hoppet over; `npm run test:web` 878 av 878; ruff, ruff format, import-linter (5 kontrakter), ESLint, tsc og `npm run trace` rene; `npm run e2e -- labels-print user-journeys -g "labels|uj2|label type"` 32 av 32 bestått i chromium, firefox, msedge og webkit. Skjermbilder av menyen og en rad deleetiketter er sett med øynene.
- **Ikke kjørt lokalt:** hele e2e-porten (`npm run e2e` uten filter). CI kjører hele e2e-settet i Chromium.
- **CI:** kjøring 46964383194 på `03eb378` er grønn i alle fire jobber: Frontend, Python, tests/app på Postgres 17 og End-to-end (Chromium). GitHub startet kjøringen selv ved push.
- `sprint-status.yaml` er ikke rørt: Story 14.1 står som `done`.

### Åpne punkter
- Justas skriver ut deleetiketter for en gang og ser at oppsettet er som ønsket, og at QR-koden skannes til delenummeret (Story 14.1, FR-48).
- Justas bekrefter eller endrer tolkningene: én deleetikett per plass og del i den valgte gangen (en del på to plasser får to like etiketter), og beskrivelsen på inntil to linjer.

## 2026-12-02 kl. 21:46 — Justas

### Oppgave
Justas meldte tilbake etter at begge etikettendringene var pushet og deployet: «everything works fine».

### Plan
- Lukke punktene som ventet på Justas' sjekk, i denne loggen og i [860 etiketter-kode-og-qr-pa-en-linje](860-2026-12-02-21-09-44-etiketter-kode-og-qr-pa-en-linje.md).

### Resultat
- Loggcommiten med CI-resultatet ble pushet etter at Justas skrev «push»; `origin/main` står på `d4cb77c`.
- **Bekreftet av Justas i økten:** «everything works fine». Min lesning (Claude): det dekker de fire punktene som ventet på ham, og alt beholdes som bygget:
  - plasseringsetiketten med kode og QR-kode på én linje, og høyden på 26 mm;
  - deleetiketten med beskrivelse, delenummer og QR-kode;
  - én deleetikett per plass og del i den valgte gangen, og beskrivelsen på inntil to linjer.
- Justas sa ikke uttrykkelig at han skrev ut og skannet; punktene om utskrift er lukket på grunnlag av setningen over.
- De fire punktene er lukket i `issues.md`. Story 14.1 står som `done`.

### Åpne punkter
- Ingen nye. Fortsatt åpent fra 860: tidstesten `test_nfr8_command_plus_views_under_1_s` og budsjettet i CI.
