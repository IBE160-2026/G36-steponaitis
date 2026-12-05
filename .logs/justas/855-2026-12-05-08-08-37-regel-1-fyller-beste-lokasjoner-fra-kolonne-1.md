# Regel 1 fyller beste lokasjoner fra kolonne 1

## 2026-12-05 kl. 08:08 — Justas

### Oppgave
Justas meldte at anbefalingene flytter fast movers til beste lokasjoner tilsynelatende tilfeldig, og at mange beste lokasjoner blir stående tomme når det er flere beste lokasjoner enn fast movers. Han ba om at fast movers alltid flyttes nærmere kolonne 1 i stedet for å stå spredt, og at medium movers fyller de beste lokasjonene som blir igjen.

Årsaken var regel 1 (FR-24) slik den var: den ga bare fast movers utenfor beste lokasjoner den første tomme beste lokasjonen i kodeorden, lot fast movers som alt sto i en beste lokasjon være, og rørte aldri medium movers.

### Plan
- Bygget med `bmad-build`. Spec: [spec-rule-1-packs-best-locations-from-column-1.md](../../.docs/implementation-artifacts/spec-rule-1-packs-best-locations-from-column-1.md) (status `done`). Målingene og vurderingen av hvert reviewfunn står der («Implementation Notes», «Review Triage Log»).
- Justas svarte på disse spørsmålene underveis:
  - **Rekkefølge mellom ganger:** «Column first». Kolonne 1 i alle ganger fylles før kolonne 2 i noen gang.
  - **Medium movers som alt står nær kolonne 1:** «Leave them». Anbefalinger flytter bare til tomme lokasjoner, så en medium mover som står der, blir stående.
  - **Specen:** «Approve and build» (ca. 1 850 tokens, over målet på 1 600).
  - **Når medium movers fyller:** «After rule 3». Første bygg fylte rett etter fast movers; da falt regel 3 fra 19 flytt til 0 i runde 1 på demodataene.
  - **Etter review, med målinger:** «Column first, partners kept». Jeg anbefalte gang for gang (100 av 127 plukkgrupper samlet); Justas valgte kolonne først med vern av partnere (59 av 127).
  - **Deler som flyttes flere ganger:** «Yes, accept it».
- En byggeagent implementerte specen i to omganger. Tre uavhengige reviewere leste diffen. Etter funnene deres målte jeg varianter av regelen på demodataene, spurte Justas, og gjorde de siste endringene selv.

Valg jeg (Claude) tok uten å spørre:
- En kolonne er lokasjonens plass langs gangen slik veggen viser den (seksjon, så posisjon), talt videre gjennom den nederste raden av seksjoner. Innenfor en kolonne går rekkefølgen etter gang, så nivå.
- Flyttene for fast movers i beste lokasjoner og for medium movers er regel 1-anbefalinger. Det er ingen ny regelverdi og ingen endring i lagret plan.
- Grunnen på en regel 1-anbefaling sier hva flyttet er til: «· closer to column 1» og «· fills an empty best location».
- Regel 1-båndet på Recommendations heter nå «Best locations filled from column 1».
- Etter at reviewerne hadde lest diffen, ble koden rettet på stedet i stedet for å tilbakestilles og bygges på nytt, og det ble ikke kjørt en ny reviewrunde på de siste endringene (partnervern, grunn-teksten, raskere Apply all). De er dekket av nye tester og hele testporten.

### Resultat
Committet lokalt som `83223ab` («feat(rules): Rule 1 packs best locations from column 1; medium movers fill the rest»). Ikke pushet.

- **Regel 1 nå** (`backend/swp/domain/rules.py`): de tomme beste lokasjonene tilbys etter kolonne, lavest først, på tvers av gangene.
  1. Fast movers utenfor beste lokasjoner, flest plukk først. Den som ikke får plass, står som «no space», som før.
  2. Fast movers i en beste lokasjon flyttes til en lavere kolonne, den som står lengst ute først. En del som står i samme gang som en plukkgruppe-partner, blir stående.
  3. Etter regel 2 og regel 3 i samme kjøring fyller medium movers utenfor beste lokasjoner det som er igjen, flest plukk først. Bare medium movers som ikke er i noen plukkgruppe, tas med; regel 3 tar seg av de andre.
- **Kjørerekkefølge og nummer:** regel 1 (fast), regel 2, regel 3, regel 1 (medium). Regel 1-båndet har derfor to blokker med nummer.
- **Utdatert og Other location:** en regel 1-anbefaling blir utdatert (`marks`) når til-lokasjonen ikke lenger er best, eller fra-lokasjonen er best og flyttet ikke er en fast mover til en lavere kolonne. «Other location» følger samme test.
- **Kolonne:** ny kjernemodul `backend/swp/domain/columns.py`, delt med veggens layout. En test holder kolonnen lik veggens kolonne for hver lokasjon.
- **Apply all** leste hele stegloggen for hver anbefaling etter hvert steg. Nå indekseres rundens steg én gang per kontroll. Målt på demodataene med README-merkene (gang A + nivå 1): 0,6 s og 0,8 s for runde 1 og 2, mot 1,5 s for runde 1 før denne endringen. Ny tidstest: `test_nfr8_fr24_apply_all_with_closer_and_fill_moves_within_budget`.
- **Målt på demodataene** (gang A + nivå 1 best, kjør og Apply all til ingenting er igjen; 127 plukkgrupper, 9 samlet ved start):

  | | Plukkgrupper samlet | Flytt | Deler flyttet 2–3 ganger |
  |---|---|---|---|
  | Gammel regel | 89 | 446 | 0 |
  | Ny regel (valgt) | 59 | 660 | 42 |

  Runde 1 gir 416 anbefalinger: 53 fast inn i beste, 11 nærmere kolonne 1, 272 regel 2, 21 regel 3, 59 medium som fyller. Alle 144 tomme beste lokasjoner får en anbefaling.
- **Dokumenter:** FR-24, FR-27, FR-28, FR-29, FR-31 og ordlista i PRD; AD-1, AD-7, AD-14 og AD-15 i `ARCHITECTURE-SPINE.md`; `epics.md`; `EXPERIENCE.md`, `DESIGN.md` og `PRODUCT.md`. SVG-skissene viser fortsatt det gamle båndnavnet.
- **Fasit-datasettet** (`data/answer-key/`) er ikke rørt og gir samme forventede resultat i kjøring 1–3.
- **UJ-1-testen** (`frontend/e2e/user-journeys.spec.ts`, steg 9): hver tomme lokasjon i gang A er nå mål for en anbefaling, så testen tar målet til den siste åpne anbefalingen for det manuelle flyttet.

Verifisert på den endelige koden:
- `npm test`: 1 508 bestått og 2 hoppet over (pytest), 934 bestått (Vitest).
- `npm run lint:py`, `ruff format --check`, `npm run lint:imports`, `npm run lint`, `npm run typecheck`, `npm run trace`: rene.
- `npm run e2e`: 680 bestått, 0 feilet, 0 ustabile, 0 hoppet over i fire nettlesere. Første kjøring, før testrettingen, hadde UJ-1 feilet i alle fire.
- Pushet til `main` etter at Justas ba om det. CI-kjøring 47492713592 er grønn i alle fire jobber, også «tests/app on Postgres 17»; punktet om Postgres under er løst.

### Åpne punkter
- Justas ser i appen at resultatet er som ønsket: kjør anbefalingene på en plan, Apply all, og se på Locations-veggen at fast movers står fra kolonne 1 og at medium movers har fylt beste lokasjoner.
- Testene mot Postgres er ikke kjørt (lokalt kjøres SQLite); se etter at CI blir grønn etter push.
- Grunnen «closer to column 1» viser ingen tall, og ingen visning viser kolonnenummer; avgjør om grunnen skal vise kolonnen fra og til (for eksempel «column 14 → 3»).
- Etter en kjøring er hver tomme beste lokasjon mål for en anbefaling, så et valg i «Other location» for regel 1 gjør alltid en annen anbefaling utdatert; avgjør om lista skal merke slike lokasjoner.
- Before/after-tabellen har ingen måling av det regel 1 nå gjør (tomme beste lokasjoner, hvor nær kolonne 1 fast movers står), og «pick groups together» blir lavere enn med den gamle regelen; avgjør om tabellen skal få en slik måling.
- Apply all på en import i største størrelse (25 000 lokasjoner) tar 7,5 s (18 s før denne endringen), langt over 1 s i NFR-8; ført i `deferred-work.md`.

## 2026-12-05 kl. 10:00 — Justas

### Oppgave
Justas skrev «all works fine» om den nye regel 1 og ba om å rette de fire siste åpne punktene: kolonnetall i grunnen «closer to column 1», merking i «Other location» av lokasjoner en annen anbefaling går til, en måling av regel 1 i Before/after, og Apply all på en import i største størrelse.

### Plan
- Bygget med `bmad-build`. Spec: [spec-rule-1-follow-ups.md](../../.docs/implementation-artifacts/spec-rule-1-follow-ups.md) (status `done`). Justas godkjente specen med «Approve and build».
- En byggeagent på Fable laget backend og backend-testene og stoppet på en bruksgrense. Justas byttet til Opus, og økten sjekket det agenten hadde gjort og bygget resten selv.
- Tre uavhengige reviewere leste diffen; funnene er vurdert ett for ett i specens «Review Triage Log».
- Justas besluttet at kolonneoverskriften «Fast-moving, average column» beholdes («keep the name»), og ba om push når alt var ferdig.

Valg jeg (Claude) tok uten å spørre:
- Når en anvendt «closer»-flytting etterpå er flyttet videre for hånd til en kolonne lenger ut, viser grunnen ingen kolonnetall.
- Gjennomsnittet sendes alltid med én desimal («4.0», ikke «4»).
- Grensen for Apply all på 25 000 lokasjoner er 3 s, ikke 1 s; NFR-8 gjelder demodataene. Det står nå i PRD (A-21).

### Resultat
Committet som `2650123` («feat(rules): Show rule 1's columns, mark targeted locations, measure rule 1 in Before/after») og pushet.

- **Grunnen:** «… closer to column 1 (column 14 → 3)», med kolonnetallene i fet skrift.
- **Other location:** en lokasjon som en annen åpen anbefaling går til, sier «#212 goes here» på skjermen og for skjermleser. Lista og hva et valg gjør er ellers uendret.
- **Before/after:** to nye kolonner, «Empty best locations» og «Fast-moving, average column» (én desimal, strek når det ikke finnes noen), per gang og totalt.
- **Apply all:** planleggingskopiens lagerindekser følger hvert steg i stedet for å bygges på nytt fra hele lageret. 400 anbefalinger på 25 000 lokasjoner: ca. 1,1 s (var 7,5 s). På demodataene 0,6–0,8 s.

Verifisert på den endelige koden:
- `npm test`: 1 525 bestått og 2 hoppet over (pytest), 936 bestått (Vitest).
- Lint, formatering, importkontrakter, typecheck og `npm run trace`: rene.
- `npm run e2e`: 684 bestått, 0 feilet, 0 ustabile, 0 hoppet over i fire nettlesere.
- Den nye testen som holder den stegvise foldingen lik en ny replay, feiler på to bevisst innførte feil.

De fire åpne punktene fra forrige økt er løst, og punktet om at Justas skulle se resultatet i appen er bekreftet (se `issues.md`).

Etter push feilet CI-kjøring 47501957044 i frontend-jobben: kommentaren til `Average` i den genererte `frontend/lib/api/schema.ts` var ikke generert på nytt etter at jeg endret docstringen. Bare kommentaren var forskjellig. Rettet i `70ff1b6`; de andre tre jobbene (også Postgres 17 og e2e) var grønne.
CI-kjøring 47502969631 etter rettingen er grønn i alle fire jobber; punktet om Postgres under er løst.

### Åpne punkter
- Testene mot Postgres er ikke kjørt for `2650123` (lokalt kjøres SQLite); se etter at CI blir grønn etter push.
