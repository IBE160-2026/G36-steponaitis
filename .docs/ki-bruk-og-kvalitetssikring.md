# KI-bruk og kvalitetssikring — G36 Smart Warehouse Planner

Dette dokumentet viser hvordan KI ble brukt til å lage applikasjonen, og hvordan koden ble kvalitetssikret (IBE160, del 1 av mappen: «Dokumentasjon må vise hvordan KI ble brukt, og hvordan studentene har kvalitetssikret koden»). Alt som står her kan etterprøves i repoet; lenkene peker til kildene.

- Applikasjonen: https://g36steponaitis.vercel.app (Demo version, eller Log in med `demo` / `demo`)
- Slik kjører du den lokalt og alle sjekkene: [README.md](../README.md)

## Kort om applikasjonen

Smart Warehouse Planner leser tre eksportfiler fra et reservedelslager (lokasjoner, beholdning og transaksjoner), klassifiserer delene etter hvor ofte de plukkes, finner deler som plukkes sammen, og foreslår flyttinger med en begrunnelse for hver. Forslagene kommer fra faste regler i koden: appen bruker ingen KI når den kjører (krav NFR-3), KI ble bare brukt til å utvikle den. Planleggeren bestemmer selv: alt skjer i en planleggingskopi som kan angres, og resultatet er en utskrivbar flytteliste. Den offentlige demoen inneholder bare syntetiske data fra `data/sample/`; ekte firmadata er aldri brukt i repoet eller på nett.

## Hvilke KI-verktøy som ble brukt

| Verktøy | Brukt til |
| --- | --- |
| **Claude Code** (Anthropic, Claude Opus) i terminalen | All kode, alle tester og all dokumentasjon er skrevet av KI-agenten etter krav og beslutninger fra gruppen. |
| **BMad Method** (skills i `.claude/skills/`, installert i `_bmad/`) | En strukturert arbeidsflyt med faste roller og maler: markedsundersøkelse (deep recon), product brief, PRD, UX-design, arkitektur, epics og stories, sprintplan, bygging (`bmad-build`), kodegjennomgang og retrospektiv. |
| **Underagenter** (subagents) | Uavhengige gjennomganger av hver endring, sammenstilling av epic-kontekst og en autonom byggekjøring av epic 1–15 ([GOAL.md](../GOAL.md), [runbook](implementation-artifacts/autonomous-run.md)). |
| **impeccable** (design-skill) | UX-konsepter, skjermdesign og et designsystem ([DESIGN.md](planning-artifacts/ux-designs/ux-Project-2026-11-11/DESIGN.md)). |
| **Playwright** styrt av agenten | End-to-end-tester i fire nettlesermotorer og visuell kontroll av sider og utskrift. |

Prosjektets regler for agenten står i [AGENTS.md](../AGENTS.md) (lagdeling, testnavn, nettleserkrav, datapolicy, når en story kan settes til «done»). [CLAUDE.md](../CLAUDE.md) krever i tillegg en sesjonslogg etter hver økt.

## Hvordan KI ble brukt — prosessen

Hver fase ga et dokument som neste fase bygget på. Gruppen tok beslutningene; KI-agenten skrev utkast, stilte spørsmål om det som var uklart, og bygget det som var vedtatt.

| Når (2026) | Fase | Resultat |
| --- | --- | --- |
| sep.–okt. | Idé og product brief, tilbakemelding fra faglærer | [brief.md](planning-artifacts/briefs/brief-Project-2026-09-27/brief.md), [tilbakemelding](planning-artifacts/briefs/brief-Project-2026-09-27/tilbakemelding-product-brief.md) (godkjent med justeringer 6. okt.) |
| 28. okt. | Konkurrentanalyse (deep recon) | Brief oppdatert med funnene |
| 2. nov. | PRD med nummererte krav (FR/NFR) og målbare suksesskriterier | [prd.md](planning-artifacts/prds/prd-Project-2026-11-01/prd.md), [tilbakemelding](planning-artifacts/prds/prd-Project-2026-11-01/tilbakemelding-prd.md) |
| 11.–16. nov. | Fasit-datasett, UX-konsepter, design og opplevelse | [EXPERIENCE.md](planning-artifacts/ux-designs/ux-Project-2026-11-11/EXPERIENCE.md), [DESIGN.md](planning-artifacts/ux-designs/ux-Project-2026-11-11/DESIGN.md), `data/answer-key/` |
| 16. nov. | Arkitektur | [ARCHITECTURE-SPINE.md](planning-artifacts/architecture/architecture-Project-2026-11-16/ARCHITECTURE-SPINE.md) |
| 17.–19. nov. | 16 epics med 77 stories, sprintplan | [epics.md](planning-artifacts/epics/epics-Project-2026-11-17/epics.md), [sprint-status.yaml](implementation-artifacts/sprint-status.yaml) |
| 21.–24. nov. | Autonom bygging av epic 1–15: én story per runde, hver bygget av en ny underagent, med retrospektiv etter hver epic (epic 13–15: kategorier, etiketter, samtidighet) | Én spec og én logg per story |
| 25.–28. nov. | Epic 16: produksjon på Vercel med innlogging | Offentlig URL |
| 28. nov.–10. des. | Retrospektiv-tiltak, gjennomgang av alle åpne punkter, testing fra gruppen og rettinger | [issue-triage](implementation-artifacts/issue-triage-2026-11-26.md), [deferred-work.md](implementation-artifacts/deferred-work.md) |

Slik ble én endring laget (`bmad-build`):

1. **Spec først.** Agenten undersøker koden og skriver en kort spec med *Intent* (problem og tilnærming), grenser, kanttilfeller og akseptansekriterier. Det som bare et menneske kan avgjøre, blir et åpent spørsmål til gruppen. Når specen er godkjent, er Intent-delen låst (`<frozen-after-approval>`) og kan bare endres av et menneske. Under den autonome byggingen av epic 1–15 godkjente agenten selv specen og stilte ingen spørsmål underveis, og små endringer uten åpne spørsmål gikk rett til bygging (se punkt 7). Det finnes 115 slike specs i [implementation-artifacts](implementation-artifacts/).
2. **Implementering med tester** navngitt etter kravet de dekker (`test_fr17_…`, `it("fr21_…")`, `uj1 …`).
3. **Uavhengig gjennomgang** (se under), så retting og et nytt sjekkløp.
4. **Commit, logg og push.** Hver økt ender i en sesjonslogg i [.logs/justas/](../.logs/justas/) (over 175 logger) med oppgave, plan, resultat og åpne punkter; åpne punkter samles i [issues.md](../.logs/justas/issues.md).

## Hvordan koden ble kvalitetssikret

### 1. Krav som kan testes, og sporbarhet

PRD-en gir hvert krav en ID (FR-1 … FR-52, NFR-1 …). Testene bærer ID-en i navnet, og `npm run trace` skriver ut hvert krav med testene som dekker det og feiler hvis et kjernekrav mangler test. Status 10. des.: alle 43 kjerne-FR-er har minst én test. To NFR-er har ingen automatisk test, og `npm run trace` melder dem: NFR-3 (ingen KI ved kjøring) og NFR-4 (bare syntetiske data i repoet). De sikres i stedet ved at ingen KI-bibliotek finnes blant avhengighetene, og ved at `data/private/`, databasefiler og `.env` er git-ignorert.

### 2. Uavhengig KI-gjennomgang av hver endring

Etter hver endring startet agenten egne gjennomgangsagenter som ikke fikk se agentens egen begrunnelse, bare koden. Små endringer fikk en «blind hunter» (hva er galt eller mangler); større endringer fikk i tillegg en kanttilfelle-jeger og en som leter etter det som ikke er verifisert. Hvert funn ble sjekket mot koden og fikk en dom (high / medium / low / false), og ble rettet, utsatt med begrunnelse eller avvist med motbevis. Dommene står i *Review Triage Log* i hver spec; utsatte funn står i [deferred-work.md](implementation-artifacts/deferred-work.md).

Eksempel (10. des., [spec](implementation-artifacts/spec-demo-version-asks-before-switching.md)): gjennomgangen fant at dialogteksten «Your own plans stay saved.» ga feil bilde, fordi planene er felles for alle brukere. Gruppen valgte ny tekst før endringen ble levert.

### 3. Automatiske tester

| Nivå | Verktøy | Omfang (10. des. 2026) |
| --- | --- | --- |
| Backend (domene, lagring, API) | pytest | 1 583 tester, hvorav 2 bare kjører mot Postgres og hoppes over på SQLite |
| Frontend (logikk og komponenter) | Vitest | 1 093 tester |
| End-to-end (brukerreiser i nettleseren) | Playwright | 192 tester × 4 nettlesere (Chromium, Firefox, Edge, WebKit/Safari) = 768, med krav om 0 feilet, 0 ustabile og 0 hoppet over |
| Fasit | `backend/tests/domain/test_answer_key.py` | Alle 20 trinn i et fasit-scenario, flyttelista og sluttilstanden mot håndlagde svar i `data/answer-key/` |
| Ytelse (NFR-8) | `backend/tests/app/test_nfr8_timing.py` | Import under 10 s, en kjøring under 5 s, en kommando med visninger under 1 s |
| Produksjon | `npm run e2e:production`, `npm run e2e:public` | Innlogging, Demo version og sikker cookie i produksjonsmodus lokalt, og mot den offentlige siden (kjøres for hånd etter en deploy, ikke i CI) |

### 4. Statiske sjekker og arkitekturregler

Ruff (lint og formatering) for Python, ESLint og TypeScript-typesjekk for frontend, og **import-linter**, som håndhever lagdelingen `api > app > store > domain` (for eksempel at domenelaget aldri importerer databasekode). CI sammenligner også API-skjemaet (OpenAPI) med frontendens typer.

### 5. CI på hver push

[.github/workflows/ci.yml](../.github/workflows/ci.yml) kjører på hver push de statiske sjekkene, pytest og Vitest, app-lagets backend-tester også mot Postgres 17, og end-to-end i Chromium. De fire nettleserne og testene mot den offentlige siden kjøres lokalt. Under den autonome byggingen var regelen at rød CI får inntil 20 rettingsforsøk, hvert logget i [issues.md](../.logs/justas/issues.md); etter det stopper kjøringen og et menneske tar over. CI ble rød tre ganger og var grønn igjen etter ett eller to forsøk hver gang. En daglig [keep-alive](../.github/workflows/keep-alive.yml) sjekker at den offentlige siden, databasen, innloggingen og Demo version virker.

### 6. Retrospektiv etter hver epic

16 retrospektiver ([eksempel](implementation-artifacts/epic-16-retro-2026-11-28.md)) gikk gjennom spec, diff, commits og status for epicen og ga 126 tiltak. Alle er lukket og sporet i `sprint-status.yaml`: 109 ble gjennomført, og 17 ble frafalt med begrunnelse (feltet `resolution`). Før siste epic ble alle åpne punkter gått gjennom samlet ([issue-triage](implementation-artifacts/issue-triage-2026-11-26.md)).

### 7. Mennesket i løkka

- **Godkjenning av specs.** Epic 1–15 (78 av 115 specs) ble bygget autonomt etter en [runbook](implementation-artifacts/autonomous-run.md) som gruppen satte opp: agenten godkjente selv hver spec, og gruppen gikk gjennom resultatet etter kjøringen. Av de 37 specene som kom etterpå (epic 16 og senere rettinger), ventet 24 på gruppens godkjenning før bygging. De 13 andre var små endringer uten åpne spørsmål, der agenten la fram det ferdige resultatet for gruppen i stedet for specen.
- Gruppen tok produktbeslutningene; beslutningene står med dato i specene, EXPERIENCE.md og loggene.
- En story med et akseptansekriterium som bare et menneske kan sjekke (skanne QR-kode med telefon, se over en utskrift, la en annen person følge README-en), blir stående i `review` til forfatteren har bekreftet det i en logg.
- Gruppen testet alle funksjonene i appen selv før levering.

### 8. Data og sikkerhet

Bare syntetiske data (`data/generate_demo_data.py`); de gamle firmafilene er aldri brukt eller committet. Hemmeligheter ligger bare i Vercel, aldri i repoet. Produksjonen nekter å starte uten nødvendige hemmeligheter, låser et brukernavn i ett minutt etter fem mislykkede innlogginger (unntatt `demo` mens Demo version er på, fordi Demo version gir samme tilgang uten passord) og bruker en sikker øktcookie (se README, «Accounts, secrets and the public demo»).

## Tall

Per 10. des. 2026.

| | |
| --- | --- |
| Commits | over 750 |
| Epics / stories | 16 / 77, alle «done» |
| Specs | 115 |
| Retrospektiver / tiltak | 16 / 126 (109 gjennomført, 17 frafalt) |
| Sesjonslogger | over 175 |
| Automatiske tester | 1 583 (pytest) + 1 093 (Vitest) + 768 (Playwright) |

## Kjente begrensninger

- Testene viser at appen gjør det kravene sier, på syntetiske data. Den er ikke prøvd på et ekte lager.
- Ytelsestestene (NFR-8) er tidsmålinger og kan feile på en maskin som er under tung last; de består når de kjøres alene og i CI.
- Utsatte funn fra gjennomgangene står i [deferred-work.md](implementation-artifacts/deferred-work.md).
