# Gangnavn med kategorier i Locations og Best locations

## 2026-12-01 kl. 17:18 — Justas

### Oppgave
Justas ba om at gangene i **Locations** og **Best locations** merkes med gangens kategorier, på formen «Aisle x (xxx, xxx)». Forrige økt gjorde det samme på Categories-sidene; se [flytt-deler-til-kategorier](864-2026-11-30-21-08-00-flytt-deler-til-kategorier.md).

### Plan
- Gjenbruke teksten fra Categories-sidene (`aisleWithCategories`, `categoriesInBrackets` i `frontend/lib/copy`) og lesingen `GET /api/plans/{id}/aisle-categories`. Ingen endring i backend.
- Flytte lesingen fra `modules/categories` til felles kode, siden en modul ikke kan importere en annen (ESLint-regelen for vertikale snitt).
- Tolkninger jeg valgte uten å spørre (står som åpent punkt):
  - Navnet «Aisle A (Filters, Fluids)» står i overskriften over veggen for den åpne gangen, i begge stegene.
  - I Locations får hvert kort i Whole warehouse en linje med kategoriene, og Open as list navngir kategoriene i gangens linje.
  - Gangfilteret i begge listene viser «A (Filters, Fluids)».
  - Gangfanene (A–I) er ikke endret: de har fast størrelse og viser bare bokstaven.
- Oppdatere tester og dokumenter, og kjøre portene.

### Resultat
Commit `a1d5045` «feat(locations): name aisles with their categories in Locations and Best locations» (26 filer), pushet til `main` (`ca7a348..a1d5045`) kl. 17:18 etter at Justas ba om «push now».

Oppførsel nå:
- **Locations, One aisle:** overskriften over veggen er «Aisle A (Filters, Fluids)». En gang uten kategorier heter bare «Aisle A».
- **Locations, Whole warehouse:** hvert gangkort har kategoriene på en egen linje under tallene («Filters, Fluids»).
- **Locations, Open as list:** linja for hver gang er «Aisle A (Filters, Fluids) · 80.7% occupied · …», og gangfilteret viser «A (Filters, Fluids)».
- **Best locations:** overskriften over merkeveggen er «Aisle A (Filters, Fluids)», og gangfilteret i Open as list viser «A (Filters, Fluids)».
- Flere kategorier står i serverens rekkefølge (alfabetisk), f.eks. «Aisle D (Electrical, Ignition, Sensors)».
- En kategori som legges til på Categories-siden, vises i Locations med en gang, uten ny lasting.
- Kategoriene er ikke en del av planens versjon. Siden tegner gangnavnet alene til kategoriene er hentet, og hvis hentingen feiler.

Kode:
- Ny `frontend/lib/api/aisle-categories.ts`: lesingen (`usePlanAisleCategories`, `CATEGORIES_KEY`) flyttet hit fra `modules/categories/api.ts`, som nå eksporterer den videre; ny `useAisleCategoryNames`.
- Ny `frontend/components/common/aisle-name.tsx` (overskriften i begge veggene).
- Endret: `modules/locations/` (`locations-wall.tsx`, `aisle-mode.tsx`, `warehouse-view.tsx`, `locations-page.tsx`), `modules/best-locations/` (`marking-wall.tsx`, `best-locations-page.tsx`), `components/common/locations-table.tsx`, `lib/copy` (`aisleOptionLabel`, `aisleCardCategories`).

Tester:
- Enhetstester (6 nye): `fr45_fr42_the_open_aisle_is_named_with_its_categories` (`wall.test.tsx`), `fr45_fr42_a_card_lists_the_aisles_categories` (`warehouse.test.tsx`), `fr45_fr14_the_list_names_each_aisle_with_its_categories` og `fr45_aisle_category_names_follow_the_server_list` (`locations.test.tsx`), `fr45_fr21_the_marking_wall_names_the_open_aisle_with_its_categories` og `fr45_fr21_list_mode_aisle_filter_names_the_categories` (`best-locations-wall.test.tsx`).
- E2E: ny `frontend/e2e/aisle-names.spec.ts` (2 tester per nettleser); `categories.spec.ts` sjekker at en ny kategori vises i Locations.
- To gamle e2e-sjekker av ganglinja (`locations-table.spec.ts`, `views-follow-planning-copy.spec.ts`) bruker nå `aisleOccupancyLine` i `e2e/support/plan-api.ts`, som godtar linja med eller uten kategorier. Grunnen er at andre spesifikasjoner endrer kategoriene på gang F–I mens de kjører.

Dokumenter: PRD (ny konsekvens i FR-45) og `.memlog.md`; `EXPERIENCE.md` (Open aisle, Whole warehouse) og `.memlog.md`; `epics.md` (Story 13.2); `epic-13-context.md`.

Verifisert:
- `npm run test:web`: 864 bestått. `npm run lint`, `npm run typecheck` og `npm run trace` rene (FR-45: 49 tester).
- E2E i Chromium for de berørte spesifikasjonene (`aisle-names`, `categories`, `locations-table`, `views-follow-planning-copy`): 12 bestått. Første kjøring feilet på min egen nye test, som ventet kategoriene til gang D i feil rekkefølge; rettet i testen.
- Sidene er sett på skjermbilder i Chromium (vegg, Whole warehouse, liste, merkevegg).
- Hele e2e-porten (`npm run e2e`, fire nettlesere) var ikke ferdig da det ble pushet: 87 tester bestått og ingen feilet på det tidspunktet. Se åpent punkt.
- Ikke kjørt: `npm run test:py` og Python-lint (ingen endring i backend), `npm run e2e:production`.

### Åpne punkter
- Justas bekrefter plasseringen av gangnavnene: overskriften over veggen, kortene i Whole warehouse, linjene og gangfilteret i listene. Gangfanene viser fortsatt bare bokstaven; si fra hvis kategoriene skal stå der også.
- Hele e2e-porten (fire nettlesere) og CI for `a1d5045` var ikke ferdige da det ble pushet; resultatet må kontrolleres.
