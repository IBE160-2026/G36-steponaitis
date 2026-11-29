# Veggens lokasjonsdialog: klikk virker i Safari, og Show recommendation blir på siden

## 2026-11-29 kl. 16:53 — Justas

### Oppgave
Justas meldte at i Locations, når han klikker på en del på veggen og får opp boksen med informasjon, virker verken **Manual move…** eller **Show recommendation** nederst i boksen. Han ba om at Manual move skal virke som i Pick groups, og at Show recommendation skal føre til beskrivelsen av anbefalingen, som alltid står nederst på samme side.

### Plan
- Finne boksen: det er veggens festede tooltip (`WallTooltip`, en ikke-modal dialog) i One aisle, med Manual move… (den delte `ManualMoveDialog`, samme som i delpanelet i Pick groups) og Show recommendation #n (en lenke til Recommendations-steget).
- Gjenskape feilen før noe endres. E2e-porten (Chromium, Firefox, Edge) dekker begge handlingene og var grønn, så feilen måtte ligge i en nettleser porten ikke kjører. Installerte Playwright WebKit (Safaris motor) og kjørte en midlertidig test med ekte museklikk.
- Rette årsaken, og gjøre Show recommendation om til en handling på samme side.
- Oppdatere tester og planleggingsdokumenter, og kjøre alle portene.
- Forrige økt om manuelt flytt: [868 manuelt-flytt-som-dra-og-slipp](868-2026-11-29-11-38-30-manuelt-flytt-som-dra-og-slipp.md).

### Resultat
Ikke committet (Justas har ikke bedt om commit); endringene ligger i arbeidskopien.

**Årsak (gjenskapt i WebKit, ikke i Chromium):** Safari gir ikke en knapp eller lenke fokus ved museklikk. Ved musetrykket gikk fokus derfor fra dialogen til selve siden, veggen tolket det som «fokus forlot dialogen» og lukket den, og klikket traff ingenting. Det rammet alt i den festede boksen: Manual move…, Show recommendation og dellinjene. Manual move i delpanelet (Pick groups) har ingen slik lukking og virket derfor.

**Rettet:**
- Den festede dialogen er nå selv fokuserbar (`tabIndex={-1}`, `frontend/components/common/wall/wall-tooltip.tsx`). I Safari havner klikkets fokus da på dialogen i stedet for på siden, så den blir stående og klikket lander. Manual move… åpner samme dialog som i Pick groups, med lokasjonen som fra-lokasjon. Et klikk på vanlig tekst i boksen lukker den heller ikke lenger.
- **Show recommendation #n** er nå en knapp som blir på Locations-siden: den velger det flyttet (`?rec=`), ruller til linjen for flyttet i skuffen «Moves touching aisle» under veggen og gir den fokus (delen, fra → til, status, Apply · Other location ▾ · Keep in place). Den festede boksen lukkes. Før åpnet den Recommendations-steget.
- Unntak som er beholdt: en anbefaling som er brukt på en lokasjon i en annen gang, kan berøre en celle uten å være blant gangens flytt; bare da åpnes Recommendations-steget som før.

Kode: `wall-tooltip.tsx` (fokuserbar dialog, knapp i stedet for lenke, `onShowRecommendation`), `wall-grid.tsx` (`onShowRecommendation` erstatter `recommendationHref`), `frontend/modules/locations/aisle-mode.tsx` (`showRecommendation`, `selectMove(..., "dialog")`), `frontend/modules/locations/moves-drawer.tsx` (`scrollTo.reveal`: linjen for valgt flytt ruller inn og får fokus).

Tester: `frontend/tests/wall-tooltip.test.tsx` og `wall-moves.test.tsx` oppdatert (dialogen har `tabindex="-1"`, Show recommendation er knapp, linjen i skuffen er fokuserbar). `frontend/e2e/locations-wall.spec.ts`: testen heter nå «uj1 a location link pins its dialog and Show recommendation shows that move in the drawer» og sjekker URL, fokus, at linjen er i synsfeltet og at boksen lukkes; den sjekker fortsatt at `?tab=&rec=` på Recommendations-steget åpner raden.

Dokumenter: `EXPERIENCE.md` (festet dialog) og `.memlog.md`, `epics.md` (UX-DR43, Story 10.3), `epic-10-context.md`.

Verifisert:
- WebKit før rettelsen: den midlertidige testen feilet (boksen borte etter musetrykk); etter rettelsen besto den, og hele `locations-wall.spec.ts` besto i WebKit og Chromium (38 bestått). Skjermbilde sett: siden står på skuffen med flyttet og knappene.
- `npm test` (pytest 1279 bestått, 2 hoppet over som før; Vitest 808 bestått); `npm run lint:py`, `ruff format --check`, `npm run lint:imports` (5 kontrakter holdt), `npm run lint`, `npm run typecheck` og `npm run trace` rene.
- `npm run e2e` (chromium, firefox, msedge): 459 bestått, 0 feilet, 0 flaky, 0 hoppet over.
- Den midlertidige testen og den midlertidige WebKit-konfigurasjonen er slettet. WebKit er fortsatt installert lokalt i Playwright-cachen.

Ikke sjekket: jeg har ikke kjørt appen i ekte Safari, bare i Playwrights WebKit. At Justas bruker Safari er en slutning fra at feilen bare lot seg gjenskape der.

Bifunn: hele e2e-suiten kjørt én gang i WebKit før rettelsen ga 144 bestått og 10 feilet. To var denne feilen. De åtte andre er ikke undersøkt nærmere: sju venter fokus på et element etter klikk eller Tab (`app-shell.spec.ts:92`, `launcher.spec.ts:127`, `locations-table.spec.ts:19`, `manual-move.spec.ts:58`, `:192`, `:340`, `recommendations-page.spec.ts:222`), som Safari håndterer annerledes, og `new-plan.spec.ts:38` holder igjen opplastingen med `page.route` og kom aldri til Overview (andre tester som lager plan gjennom siden besto i WebKit).

### Åpne punkter
- Justas bekrefter i nettleseren han bruker at Manual move… og Show recommendation i boksen på veggen virker.
- E2e-porten har ingen Safari/WebKit-kjøring, og denne feilen kan bare gjenskapes der. Avgjør om et `webkit`-prosjekt skal inn i `playwright.config.ts` (krever `playwright install webkit` hos alle og oppdatert portbeskrivelse i `AGENTS.md`).
- Åtte e2e-tester feiler i WebKit av andre grunner (liste i loggen). Ikke undersøkt om noen av dem er feil brukeren merker i Safari; `new-plan.spec.ts:38` (import av eksempelfilene) bør prøves for hånd i Safari.
