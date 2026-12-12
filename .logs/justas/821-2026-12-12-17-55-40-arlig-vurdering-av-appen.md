# Ærlig vurdering av appen

## 2026-12-12 kl. 17:55 — Justas

### Oppgave
Justas ba om en ærlig vurdering av hele applikasjonen: vanskelighetsgrad, funksjonalitet, kodekvalitet, bruk av KI-verktøy og helhetsinntrykk.

### Plan
- Lese README, GOAL.md, `.docs/ki-bruk-og-kvalitetssikring.md`, `issues.md` og `deferred-work.md`.
- Se på deler av kjernekoden: `domain/recommendations.py`, `app/commands.py`, `store/plans.py`, `wall-grid.tsx`, `lib/copy`.
- Kjøre alle statiske sjekker, testene og `npm run trace`, og sjekke `/api/health` på den offentlige siden.

### Resultat
- Alt er grønt: ruff, ruff format, import-linter, ESLint og tsc. pytest ga 1581 bestått og 2 hoppet over, Vitest 1093 bestått. `npm run trace` er OK, og NFR-3 og NFR-4 mangler test, slik dokumentet sier.
- Den offentlige `/api/health` svarte 200 på 3,3 s (kaldstart).
- E2E ble ikke kjørt, og ingen klikket seg gjennom brukergrensesnittet. Ingen kode ble endret.
- Tall: om lag 30 000 linjer kildekode (4 400 av dem er generert `schema.ts`), om lag 83 000 linjer tester, om lag 86 000 ord i planleggingsdokumentene, 761 commits (335 av dem fra 21. til 23. nov.) og om lag 1 100 krav-ID-er i kommentarene i kildekoden.
- Vurderingen i korte trekk:
  - **Sterkt:** svært høy vanskelighetsgrad og et stort omfang for IBE160. Arkitekturen er ryddig: lagene håndheves, og kjernen er en steglogg med replay og angring, optimistisk samtidighetskontroll og idempotente kommandoer. Sporbarheten fra krav til test er god, og KI-dokumentet er åpent om hvordan KI ble brukt.
  - **Svakt:** det er veldig mye dokumentasjon, og kommentarene er fulle av krav-ID-er. Flere filer er over 900 linjer. README-en leses som en driftsmanual. Det er en risiko å måtte forklare kode agenten skrev muntlig. KI-dokumentet skriver «gruppen» om én person, og 78 av 115 specs ble godkjent av agenten selv.

### Åpne punkter
- Forbered en muntlig gjennomgang av kjernen (`domain/recommendations.py`, `domain/planning.py`, `app/commands.py`), slik at du kan forklare reglene, replay og samtidighetskontrollen uten hjelp.
- Vurder en kort inngang for sensor øverst i README (3 steg: åpne demo, last opp `data/sample/`, kjør → bruk), og flytt deploy- og hemmelighetsdetaljene lenger ned.

## 2026-12-12 kl. 18:05 — Justas

### Oppgave
Justas ba om den korte innledningen for sensor øverst i README (åpent punkt fra vurderingen over).

### Plan
- Hente knappenavn og stegnavn fra koden (`frontend/lib/view-state/steps.ts`, `frontend/e2e/sm2-flow.spec.ts`, `frontend/e2e/new-plan.spec.ts`), slik at teksten stemmer med grensesnittet.
- Legge en ny seksjon foran «Applikasjon» uten å endre resten av README.

### Resultat
- `README.md` har fått seksjonen «Kom i gang (for sensor)» med tre steg: Demo version, New Plan med filene fra `data/sample/`, og deretter Best locations → Recommendations (Run recommendations, Apply) → Move list. Seksjonen lenker også til KI-dokumentet.
- README-endringen er committet som `bdaf155` og pushet til `origin/main` sammen med de to loggcommitene før den. CI og deploy ble ikke fulgt opp. Ingenting ble kjørt i nettleseren.
- Deploy-detaljene ble ikke flyttet. Ingen andre seksjoner ble endret.

### Åpne punkter
Ingen nye.

## 2026-12-12 kl. 18:33 — Justas

### Oppgave
Justas ba om to ting: en tabell over vurderingskriteriene for del 1 med hvor hvert kriterium kan sjekkes, og skjermbilder av appen i README. Bakgrunnen var en sammenligning med de andre IBE160-repoene: 38 av 83 grupper har skjermbilder i README, og G74 har en vurderingsmatrise.

### Plan
- Kriteriene og vektene er hentet fra faglærerens tilbakemelding på briefen (sensorveiledningen for del 1, sju kriterier). Hver lenke er sjekket mot en fil som finnes.
- Skjermbildene tas med et eget Playwright-oppsett som ikke er en del av e2e-porten. Det bygger produksjonsappen, slår på innlogging og demo og går gjennom sensorstegene på `data/sample/`.

### Resultat
- `.docs/ki-bruk-og-kvalitetssikring.md` har fått seksjonen «Vurderingskriteriene for del 1»: sju kriterier med vekt, hvor hvert kan sjekkes og kjente begrensninger.
- Retting av min egen vurdering tidligere i dag: README-en *er* kjørt av en person utenfor gruppen fra en ren checkout (5. des., SM-2, logg 852). Tabellen sier dette.
- Skjermbildene er tatt med det nye skriptet `npm run screenshots`, som bruker `frontend/playwright.screenshots.config.ts` og `frontend/screenshots/readme.spec.ts` og skriver sju PNG-er til `.docs/screenshots/` (01 forside … 07 etiketter). Alle er sett over. Skriptet bruker vanlig Playwright-`test`, ikke e2e-fixturen som logger inn som en testbruker. Det åpner sidene med en referrer fra appen, fordi demoen ellers sender en side som åpnes utenfra til forsiden (spec-landing-page-never-skipped). Serveren går i APP_ENV=local med FEATURE_AUTH og FEATURE_DEMO på, mot `backend/var/e2e.db`.
- README: under «Kom i gang (for sensor)» står en rad med tre bilder (02, 04 og 06), en lenke til mappa og en lenke til kriterieseksjonen.
- `npm run lint` og `npm run typecheck` er grønne, og Vitest plukker ikke opp skjermbildeskriptet (det tar bare med `tests/**`).
- Endringene er ukommittert: README, KI-dokumentet, `package.json`, de to nye filene i `frontend/` og `.docs/screenshots/`.

### Åpne punkter
Ingen nye.
- Tillegg (Justas ba om det): to nye skjermbilder i samme skript. `08-category-check.png` viser kategorisjekken: 1 355 deler ligger utenfor gangens kategorier. `09-overview-settings.png` viser hele oversikten med Settings-seksjonen, tatt etter første kjøring, så innstillingene står som «Read-only» med knappen «View settings». README-lista over skjermbilder er oppdatert. Lint og typecheck er grønne. Alt er committet som `de0de1a` og pushet til `origin/main` sammen med loggcommitene `c28414c` og `df9015a`.
