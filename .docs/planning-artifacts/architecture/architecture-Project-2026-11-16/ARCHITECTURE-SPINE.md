---
name: 'Smart Warehouse Planner'
type: architecture-spine
purpose: build-substrate
altitude: feature
paradigm: 'functional core, imperative shell (pure domain, thin service/API shell; server-authoritative plan aggregate with an append-only move-step log)'
scope: 'The whole app for the core (milestones 1–2: FR-1–FR-40, FR-42, FR-50, FR-51) and the hooks stage 2 builds on'
status: final
created: '2026-11-16'
updated: '2026-12-04'
binds: [FR-1, FR-2, FR-3, FR-4, FR-5, FR-6, FR-7, FR-8, FR-9, FR-10, FR-11, FR-12, FR-13, FR-14, FR-15, FR-16, FR-17, FR-18, FR-19, FR-20, FR-21, FR-22, FR-23, FR-24, FR-25, FR-26, FR-27, FR-28, FR-29, FR-30, FR-31, FR-32, FR-33, FR-34, FR-35, FR-36, FR-37, FR-38, FR-39, FR-40, FR-42, FR-50, FR-51, NFR-1, NFR-2, NFR-3, NFR-4, NFR-5, NFR-6, NFR-7, NFR-8, NFR-9, NFR-10, NFR-11, NFR-12]
sources:
  - .docs/planning-artifacts/prds/prd-Project-2026-11-01/prd.md
  - .docs/planning-artifacts/ux-designs/ux-Project-2026-11-11/DESIGN.md
  - .docs/planning-artifacts/ux-designs/ux-Project-2026-11-11/EXPERIENCE.md
  - .docs/planning-artifacts/architecture/technology.md
  - PRODUCT.md
  - data/answer-key/README.md
companions: []
---

# Architecture Spine: Smart Warehouse Planner

PRD terms (§3 Glossary) and IDs (FR-n, NFR-n, UJ-n) are used verbatim. No `[ASSUMPTION]` remains: the last two (the root `npm run dev` with concurrently, and preview deployments off for the whole project) were confirmed on 2026-11-16.

## Design Paradigm

**Functional core, imperative shell.** All warehouse logic lives in `swp/domain` as pure Python: import checks, classification, pick groups, rules, rounds, the planning copy, outdated status, before/after, move-list order and the wall layout. Everything that does I/O is a thin shell around it. The backend is authoritative for plan state. The frontend renders server views and sends commands.

| Layer | Directory | May import |
| --- | --- | --- |
| domain (pure) | `backend/swp/domain/` | stdlib, pydantic |
| store (persistence) | `backend/swp/store/` | domain, SQLAlchemy |
| app (services, transactions, file readers) | `backend/swp/app/` | domain, store, openpyxl, defusedxml |
| api (HTTP) | `backend/swp/api/` | app, domain (commands and views as wire models) |
| frontend (UI) | `frontend/` | generated API types; HTTP `/api/*` only |

```mermaid
flowchart LR
  FE[frontend · Next.js] -- "HTTP /api/* (same origin)" --> API[swp.api · FastAPI]
  API --> APP[swp.app · services + readers]
  API --> DOM
  APP --> DOM[swp.domain · pure]
  APP --> STORE[swp.store · SQLAlchemy]
  STORE --> DOM
  STORE --> DB[(SQLite local / Supabase Postgres demo)]
```

`import-linter` contracts in CI enforce this table. Only `swp.store` may import SQLAlchemy, and `swp.domain` imports nothing from `swp` outside itself.

## Invariants & Rules

### AD-1: Pure domain [ADOPTED]

- **Binds:** NFR-1, NFR-3, FR-16–FR-29, FR-34, FR-37, FR-38, SM-1
- **Prevents:** rule logic in routers, SQL or React; nondeterminism; two implementations of one fact.
- **Rule:**
  - `swp/domain` imports only the stdlib and pydantic. It does no database, file, network, clock or randomness work, and `uuid4`, `datetime.now` and `random` are banned there through ruff `banned-api`.
  - Time and the user come in as `CommandContext(now, user)`, and settings come from the plan's `analysis` (AD-4). New IDs are derived as `uuid5(command_id, "<kind>:<n>")`, so a retry reproduces the same state.
  - The shared facts have one implementation, in `domain/planning.py`: `current_location`, `is_empty`/occupied, `stock_at`, `aisle_of`, `covering_marks` and `run_baseline` (AD-5). Every other module imports them and never re-derives them. The column of a location (FR-24, FR-42) is defined in the kernel module `domain/columns.py` (AD-15), which also chooses each aisle's layout source; `domain/layout.py` still lays out the wall's runs and cells itself, and a test holds its cell columns equal to the kernel's for every location; the planning copy carries it (`PlanningCopy.columns`), computed once per fold and only when first asked for.
  - The answer-key tests (`backend/tests/domain/`) call the domain directly with `data/answer-key/`.

### AD-2: Two deployables, one origin [ADOPTED]

- **Binds:** all; NFR-2, NFR-5
- **Prevents:** the browser talking to two hosts, logic or DB access split across frontend and backend, and `/api` path mismatches between environments.
- **Rule:**
  - The backend (FastAPI) owns all logic and persistence. The frontend (Next.js) has neither.
  - The browser calls relative `/api/*` paths only. Every FastAPI router is mounted under `/api`, and both rewrites keep the full path: locally, Next.js sends `/api/:path*` to `http://127.0.0.1:8000/api/:path*`; on Vercel, the Services rewrite sends `/api/(.*)` to the backend service (entrypoint `swp.main:app`).
  - The frontend fetches client-side with TanStack Query. No server component, route handler or server action calls the backend.
  - `GET /api/health` runs `SELECT 1`.
  - Fallback, if Vercel Services (Beta) fails: two Vercel projects, with a Next.js rewrite to the backend URL. The contract stays the same.

### AD-3: Server-authoritative plan state and consistent views

- **Binds:** FR-9, FR-10, FR-13–FR-15, FR-20, FR-22–FR-38, FR-42, FR-51
- **Prevents:** the browser and the backend disagreeing about the planning copy; views mixed from two plan versions; the client re-deriving plan logic for previews, counts or search.
- **Rule:**
  - The frontend never computes rules, the planning copy, occupancy, outdated status, before/after counts, move-list order, wall layout, search results or the effect of a move. Plan state is never shown before the server confirms it.
  - **Views.** Every plan view response carries the plan `version` it was computed from. After each confirmed command the client refetches every `['plan', planId]` query. It renders a set of plan queries together only when their versions agree; otherwise it refetches the stale ones (at most 2 times).
  - **Import-scoped data** (the wall layout from AD-15 and the static location columns) is served under `['import', importId]` with an immutable cache, and the refetch after a command leaves it alone.
  - **Plan summary.** `GET /api/plans/{id}` is the plan summary: the plate data, each step's check state and counts, `apply_all_count`, `undo_preview` (AD-5), the current round, and the settings with `settings_editable` (false once the plan has a run or a step, AD-4). The toolbar, flow bar and launcher read only this view, and Settings reads from it whether its numbers can be edited; the client never works that out from runs or moves.
  - **Previews and search.** `GET /api/plans/{id}/moves/preview?part=&from=&to=` returns `{allowed, refusal_message?, effect: new | adds_to_stock | combines_with(n) | removes_move(n), target: empty | occupied | none, target_parts[]}` from `domain.planning` and writes nothing. `target_parts` lists the parts stored at `to` (number, description, class, picks, stock, kept in place), so the drop dialog never computes them. The Manual move dialog and the drop targets use it, and the command checks again on submit. Search is `GET /api/plans/{id}/search?q=`: partial match, Python `casefold`, results in AD-14 order.
  - The backend has no cross-request cache of plan state. A request runs `replay` once and builds everything it returns from that one fold.

### AD-4: Plan aggregate as versioned documents

- **Binds:** FR-2, FR-6, FR-7, FR-9, FR-11, FR-12, FR-18, FR-36, NFR-12
- **Prevents:** plan state spread over tables that drift; two owners of one entity; old plans failing to open after a milestone; FR-2 copying a stale analysis; races between delete and reuse.
- **Rule:**
  - **Plan row.** It holds `id`, `name`, `import_id` (an FK with `ON DELETE RESTRICT`), `created_by/at`, `last_edited_by/at` (NOT NULL; set equal to `created_*` at creation) and `version`, plus two JSON documents:
    - `analysis`: the plan's settings, `period_start` and `period_end`, the movement classes and the pick groups;
    - `state`, validated by `domain.state.PlanState`: the best-location marks (a set of values: `{kind:"aisle",aisle}`, `{kind:"level",level,aisle|null}` or `{kind:"location",location}`), the keep-in-place marks (a set of part numbers), the runs (id, round, created at/by, recommendations, "no space" entries), the step log (AD-5), `next_move_number`, and `recent_commands` (the last 50 `(command_id, result)` pairs).
  - **Derived fields.** `current_round` is derived (the highest run round, or 0) and never stored. `PlanState.new()` is the only constructor.
  - **Import row.** It holds `uploaded_at` (a UTC instant), `data_as_of` (the newest date over **every** data row of the Transactions file, all types included) and `data`: the normalized form, with these parts:
    - `locations` keyed by code;
    - `inventory` merged by `(part, location)` per FR-6, with zero-stock rows kept;
    - `parts` as `{part: the first non-blank description in file order}`;
    - `transactions` reduced to the fields the analysis needs;
    - `virtual_locations`: codes on Issue Part lines that are not in the Locations file, in first-seen order (import schema v2), so FR-33 can refuse a move to them.

    The import is frozen after insert (FR-36). Plan views load the whole import, `transactions` included; that stays within NFR-8, so it is accepted (decided 2026-11-26). Uploaded file bytes are never stored.
  - **Creation.** `app/plans` has the only two creation paths: `create` for New Plan from files (FR-1) and `create_from_import` for New Plan from an existing import (FR-2). Both build the plan through the same helpers, always compute `analysis` from the import with the current `analysis.toml`, and never copy another plan's `analysis` or `state`. `create_from_import` computes the analysis from a plain read of the frozen import and takes the import row lock only for the insert, which re-checks that the import still exists. After creation, everything derived from settings (thresholds in reasons, the period, class limits) reads `plan.analysis`.
  - **Changing the settings** (FR-18, decided 2026-12-03). `analysis` is no longer written once. The command `set_analysis_settings` (AD-6) stores new class limits and a new pick-group minimum in `analysis.settings` and computes `parts` and `pick_groups` again from the frozen import; `period_months`, `period_start` and `period_end` never change, and neither does `analysis.toml`, the import or another plan. Creation and the command compute the analysis through one composition, `domain.analyze.analyze(data, base)`, which is the only caller of the `classify` and `pick_groups` slices. The invariant that replaces "written once": **`analysis` changes only together with `version`, in the same conditional update as `state`, and only while the plan has no run and no step** (`domain.planning.has_work`, the one place that rule is; steps that cancel out count, marks do not). So every run, recommendation and step of a plan was made on the analysis the plan has now, and a reset or the undo of every step on a plan without a run makes the settings changeable again. The stored shape of `analysis` is unchanged (no migration, no upcaster).
  - **Schema evolution.** `state`, `analysis` and `data` each carry `schema_version`. `domain/state_migrations.py` holds one append-only chain of pure upcasters per document. A change to a stored shape adds the next upcaster and a fixture `tests/domain/fixtures/<doc>_v<n>.json` in the same change. The store upcasts on read. A GET never saves (FR-9); the next command writes the current version. Alembic never rewrites JSON contents. Milestone 1 already declares every field above, with defaults.
  - **Deleting.** Delete and the FR-2 create lock the import row. The import is deleted in the same transaction as the last plan that uses it (FR-12).

### AD-5: Moves are an append-only step log, and the planning copy is a fold

- **Binds:** FR-29, FR-31, FR-33, FR-34, FR-35, FR-37, FR-38, FR-51, Move number
- **Prevents:** a stored planning copy that disagrees with the moves; undo that names one move and reverts another; a run-time state that two stories rebuild differently.
- **Rule:**
  - **Steps.** A step is one move as it was made: its move number (from `next_move_number`, never reused), part, from-location, to-location, rule, round, recommendation id (or none), `swap_id` (or none) and `swap_size` (the swap's step count on every step of a drag swap; none otherwise and on steps stored before Story 12.4).
  - **Replay.** The planning copy, the effective moves (FR-34 combination and removal) and the current locations always come from `domain.planning.replay(import, steps)`, which implements FR-34 from its first story. None of them are stored. A combined move shows the number of its first step. `replay` is `StepFold`, the one fold: a command that replays after every step (apply all) adds each step to one fold, whose stock indexes follow the step instead of being built from the whole inventory again (a replay still copies the inventory lines and the outer indexes); every replay it hands out stays a snapshot, and a test holds it equal to a fresh replay, order included (decided 2026-12-05; Apply all on 25,000 locations 7.5 s → about 1.1 s).
  - **Round invariant.** Every step made after run *k* and before the next run or reset has round *k*, and no step with round *k* comes before run *k*. `domain.apply` asserts this.
  - **Run baseline.** `run_baseline(import, steps, k) = replay(import, steps with round < k)` is the planning copy when run *k* was made. It is valid while run *k* has an open recommendation: undoing a step of round *k* leaves the steps with round < *k* untouched, and undoing a step with a lower round outdates them all (AD-7). FR-31's "empty when the run was made" means empty in `run_baseline`.
  - **Undo and reset.** Undo deletes the last step. Its command carries `expected_move_number`; if the last step has a different number, the command is rejected with `command_rejected`. The plan summary's `undo_preview` is built from the last step: `{move_number, part, from_location, to_location, effect: {kind: reverts_move | splits_combined_move | restores_removed_move, move_number}}`. Every Undo surface renders it and nothing else. Reset deletes all steps and runs, sets `next_move_number` to 1 and keeps the marks. Marks and runs are not steps, so undo never reverses them.

### AD-6: Every change is one idempotent, serialized command

- **Binds:** FR-10, FR-18, FR-21, FR-23, FR-30–FR-35, FR-51, FR-52, NFR-8
- **Prevents:** parallel save paths; lost updates and reused move numbers under concurrency; a retry applied twice; the UI reconstructing what a command did.
- **Rule:**
  - **Endpoint and command list.** Plan changes go only through `POST /api/plans/{id}/commands`, with body `{command_id, base_version, type, …}`. The complete list of types (closed: a new one is added here first):
    - marks: `set_best_mark`, `remove_best_mark`, `set_best_marks`, `remove_best_marks` (several marks as one change: a drag over the marking wall; all or nothing, at most 10,000 marks, one `mark_set` or `mark_removed` per mark changed), `clear_best_marks` (Reset: every mark, or with `aisle` every mark that makes a location of that aisle best; a level mark in all aisles is then replaced by one level mark per other aisle with that level; one change, `mark_removed` / `mark_set` per mark changed, a no-op when nothing is removed), `set_keep`, `remove_keep`;
    - runs and recommendations: `run`, `apply`, `apply_all`, `apply_other_location`;
    - moves: `manual_move`, `move_parts`, `put_together`, `swap`, `move_to_categories` (FR-52: a list of 1 to 25,000 `{part, from, to}` category moves as one change; each must take a part that the category check lists, not kept, not in a best location and alone in its location, from its current location to a shelf that is not best, in an aisle that has the part's category, and that holds nothing but the part once the command's moves are made: it is empty before the command, or every part with stock there is moved away from it by the same command, so parts may change places; the other rules are judged on the plan as it is before the command; all or nothing; saved as one manual step per move, in listed order), `cancel_category_moves` (FR-52: the same list shape; each listed move must still be an effective move of the plan with stock at its to-location, and gets one manual step back to its from-location, the last listed first; all or nothing);
    - history: `undo`, `reset`;
    - settings: `set_analysis_settings{fast_min_picks, medium_min_picks, slow_min_picks, pick_group_min_shared_jobs}` (FR-18, AD-4): each a whole number from 1 to 1,000,000 (the bound is on the command, not on stored settings), with fast > medium > slow, else `validation_failed` (422) with `{field, message}` per failing field; refused with `command_rejected` (409, "Reset the plan before you change the settings.") when the plan has a run or a step; the same values as stored are a no-op.

    Commands refer to marks by value and to recommendations by `id`, never by index, number or part.
  - **Result.** The response is `{version, events[]}`. `events` is a closed union built by the domain: `move_made`, `moves_combined`, `move_removed`, `swap_made`, `step_undone`, `recommendations_outdated{count, cause, round}` (`round` is the latest run's, whose recommendations were outdated; the toasts name it), `run_done{round, recommendations, no_space}`, `plan_reset{moves_removed}`, `mark_set`, `mark_removed`, `keep_set`, `keep_removed`, `apply_all_done{applied[], skipped[{number, cause}]}`, `category_moves_done{count, last_move_number, round}` and `category_moves_cancelled{count, last_move_number, round}` (one summary event per command instead of one event per step, so a command of thousands of moves keeps `recent_commands` small), and `settings_changed{parts_reclassified, pick_groups}` (how many parts got another movement class, and how many pick groups the plan has now). A repeated `command_id` returns the stored result. A no-op (setting a mark that already exists, removing one that doesn't) returns 200 with no events and does not bump `version` or `last_edited_*`. `set_best_mark` with a mark that covers no location of the import is refused with `validation_failed` (422) and saves nothing (FR-21).
  - **Service.** `swp.app` reads the plan, runs `domain.apply(state, command, ctx)` and then `domain.recommendations.revalidate`, and saves with `UPDATE … SET state=…, version=version+1 … WHERE id=:id AND version=:read_version`. The import is read once before the write lock (it never changes); `analysis` is read under the lock with `state` and the version, so a command never runs on an analysis older than the version it saves on. `domain.apply` returns a new analysis only for `set_analysis_settings`; the service then sets `analysis=…` in that same `UPDATE`, so settings, analysis, state and version change together or not at all (AD-4). When 0 rows change, it re-reads under the lock, up to 3 times: a concurrent duplicate of the same `command_id` returns its stored result, a version moved past `base_version` is refused with `plan_changed` (below), and only a save that failed without a new version is applied again. SQLite transactions start with `BEGIN IMMEDIATE`; Postgres may also use `SELECT … FOR UPDATE`. Every Postgres transaction opened by `store.db.write_transaction` (commands, New Plan from an existing import, Delete, the category and login-throttle writes, the user insert of Create account and the `demo` seed), not only Delete, sets `SET LOCAL lock_timeout = '3s'`, so a writer that waits longer for a lock fails with 55P03 instead of waiting; commands, New Plan from an import, Delete, the category writes, the login-throttle write that counts an attempt and Create account answer that with `unavailable` (503, AD-11). A Log in that meets a busy lock while counting sets no cookie; a busy lock while clearing the count after a right password logs a warning and logs the user in (AD-18). Demo version answers `unavailable` too when the `demo` row is missing and its seed meets a busy lock. Create account, Log in and Demo version declare 503 in the OpenAPI document. `base_version` is recorded and checked (FR-41, Story 15.1): after the stored result of a repeated `command_id` is looked up and before the command is applied, a `base_version` below the `version` read under the write lock is refused with `plan_changed`, and nothing is saved. A lost race to another save re-reads the version and is refused the same way. The client then reloads, or resends the same command with the new `base_version` so it applies on top of the current state.
  - **Category tables in a command.** `move_to_categories` is judged against the global keyword rules and aisle categories (AD-9). `swp.app` reads both tables once, before the plan's write lock, and hands them to the domain in the command context (`CommandContext.categories`); the domain never reads storage (AD-1). No other command gets them. The list the planner works through (`GET /api/plans/{id}/category-moves`, read-only, one `replay`) and the command judge a move by the same facts in `domain.categories`; the command does not require the move to be the one the list would suggest now, because the list is kept as it was made and not remade after each move. The list is one plan for every part that can move (`domain.category_plan.plan_moves`, pure, no plan types): which parts move is a minimum-cost flow over groups of like parts (their aisle, the aisles of their category, whether their leaving frees their location), so it is exact and costs little for thousands of parts (a part in a location that holds several parts is never a candidate, user decision 2026-12-01); the to-locations are then given in waves (the locations empty now, then the locations the wave before left) and the parts left over change places in pairs and rings. Each row of the view names the parts it waits for (`waits_for`: the parts with stock at its to-location now); the client sends a move together with the open moves it waits for.
  - **Apply all.** It folds over the latest run's recommendations in `number` order. Each one is applied if it is open, its part is not kept in place, and it passes `revalidate` on the intermediate state, with `revalidate` run again after each apply. The whole fold is one transaction and one version bump.
  - **Other writes.** The only other writes are New Plan (`POST /api/plans`, multipart, not idempotent: the client disables submit while it is in flight and never retries it) and Delete (`DELETE /api/plans/{id}`). The global category lists, which are not plan state, are written through their own JSON endpoints (`/api/keyword-rules…`, `PUT /api/aisle-categories/{aisle}`, Epic 13). `PUT /api/keyword-rules/order` carries `base_ids`, the order the client reordered from; if the stored order differs it is refused with `command_rejected` (409) and nothing is written. Category and keyword text is stored through one `normalize_text` (drop Cf characters, NFC, collapse whitespace) and compared by `category_key` (casefold); the Categories picker mirrors it in `categoryKey` to hide categories an aisle already has. Aisle names are only trimmed. GET requests never write (FR-9).

### AD-7: Recommendation identity, status and outdated rules

- **Binds:** FR-23, FR-28–FR-32, FR-34, FR-35, FR-42
- **Prevents:** "applied" having two owners; numbers that differ between the list and the wall; a stale apply hitting a new round's recommendation; two readings of "the rule no longer holds".
- **Rule:**
  - **Identity.** A recommendation has `id = "<run_id>:<n>"` and `number = n`, assigned at run time in AD-14 order (rule 1 for the fast-moving parts, then rule 2, then rule 3, then rule 1 for the medium-moving parts, each in its processing order; so rule 1's numbers are not one block, FR-24, decided 2026-12-04) and never renumbered. "No space" entries are keyed by `(run_id, part)` and have no number. Every view shows the server's `number`. A command naming a recommendation outside the latest run is rejected with `command_rejected`.
  - **Status.** Only `open` and `outdated(cause)` are stored. `applied` is derived from the step log: a recommendation is applied when a step references it, and its view shows that step's effective move. When the part is moved on in the same round, the step combines into one effective move (FR-34) and the recommendation stays applied, showing that move's current to-location (issue 121). If FR-34 has removed that move (the part was moved back), the view shows it as outdated with the derived cause `moved_back`. Undoing the move-back brings it back. "Kept in place" is derived from the keep marks when the view is built and is never a status.
  - **Revalidate.** An open recommendation *r* of run *k* becomes outdated by the **first** of these that is true. Outdated is sticky until the next run, or until the step that caused it is undone:
    1. `moved`: a step of *r*'s part with round *k* exists that doesn't reference *r*.
    2. `filled`: the suggested location is not empty. The cause records the location and the move number that filled it.
    3. `marks`: a mark condition of the rule fails. Rule 1: the suggested location is best, and the from-location is not best or the move is a fast-moving part going to a lower column than the from-location's (`domain.planning.fits_rule_1_from`, the one test of rule 1's from-location side; decided 2026-12-04, FR-24). Rule 2: the from-location is best and the suggested location is not. Rule 3: the from-location is not best, and for a slow-moving or dead-stock part the suggested location is not best.
    4. `partner_aisle` (rule 3): the partner's current aisle is not the suggested location's aisle.

    Nothing else outdates a recommendation. A stored `moved`, `filled` or `partner_aisle` also records `step`: the move number of the log's last step when it was stored, which is the step that made it true, because every command is revalidated.
  - **Undo.** What the `undo` command does to the recommendations depends on the round of the undone step (decided 2026-11-29; before that, every undo did the second):
    1. The step has the latest run's round (it was made after that run): the planning copy goes back to a state the run already allowed. The command stores `open` again on every recommendation of the latest run whose `outdated.step` is the undone step; the undone step's own recommendation is unapplied again, because `applied` is derived. The `revalidate` that follows every command then checks them against the marks as they are now. A cause stored without `step` (before 2026-11-29) is never reopened.
    2. The step has a lower round (it is older than the latest run): that run was made on a planning copy that no longer exists. The command itself (not `revalidate`, which never produces `undo`) stores `outdated(undo)` on every open recommendation of the latest run that no step references, kept parts included, and on the recommendation the undone step referenced.
  - **Runs.** A run deletes every earlier recommendation and "no space" entry that no step references, and keeps the earlier runs' metadata. Only the latest run's recommendations appear in the recommendation tabs. Open recommendations whose part is kept in place show under Kept in place, not under Open or No space, and cannot be applied.
  - **Apply all.** It folds over the latest run's open recommendations and carries no run id (AD-6). `apply_all_done.skipped` lists only the rows the press counted (open and not kept in the stored state before the command) that it then did not apply: outdated by the command's own `revalidate` or by an earlier apply of the fold, with that cause. Rows already outdated or kept before the press are left out (epic-5 retro item 42, decided 2026-12-07). An Apply all with nothing to apply has no `apply_all_done`: it is a no-op with no events and no new version (decided 2026-11-26), unless its own first `revalidate` outdated a row, which it then saves with that `recommendations_outdated` (epic-5 retro item 42). Either way the page and the launcher toast "Nothing applied: the recommendations are outdated or kept in place."
  - **Stored status.** `status` is `outdated` exactly when `outdated` is set: `Recommendation` derives `status` from `outdated` on load and on construction, so a stored row with `status: "outdated"` and no `outdated` loads as open and never fails a plan or an Apply all (epic-5 retro item 42).
  - **Moved back.** Applying a recommendation that has an applied step but no effective move (FR-34 removed it: `moved_back`) is refused as "Recommendation #N is outdated." with cause `moved_back`, the sentence of an outdated row, not "already applied" (epic-5 retro item 42).
  - **Rule-3 loop limit.** FR-26's "already in the aisle of another partner it shares at least as many jobs with" reads that partner's aisle after this run's earlier rule-3 moves, not the pre-run aisle, so a weaker pick group never moves a part away from a stronger partner just moved to it (issue 115).
  - `domain.recommendations.other_locations(data, analysis, state, recommendation_id, replayed=None)` is the only implementation of FR-31's allowed set. It returns `[]` when the recommendation cannot be applied. The "Other location" list and `apply_other_location` both use it. For rule 1 it applies the same `fits_rule_1_from` test as `marks`: a part that sits in a best location is offered only best locations in a lower column than its own.
  - **Purpose of a rule 1 move** (FR-24, FR-28, decided 2026-12-04). Moving a fast-moving part closer to column 1 and filling an empty best location with a medium-moving part (the last step of a run, after rule 3) are rule 1 recommendations: there is no new rule value and no change to the stored plan state. What a rule 1 move is for is derived when the view is built and never stored: `ClassReason.purpose` is `fills_empty_best` for a medium-moving part, `closer_to_column_1` for a fast-moving part whose from-location is best now, else `into_best`; it is null for rule 2. `frontend/lib/copy` words it after the picks (AD-11).

### AD-8: Import is read in the shell, validated in the domain, saved whole

- **Binds:** FR-1, FR-3–FR-7, FR-36, NFR-8
- **Prevents:** a half-saved import; two parsers reading the same cell differently; hostile files on the public demo.
- **Rule:**
  - **Readers (shell).** `swp/app/imports/readers.py` turns bytes into a `RawSheet` (a header plus rows of typed cells: `str | int | Decimal | datetime | date | None`).
    - `.xlsx`: openpyxl with `defusedxml`, read-only and values-only, first worksheet only. A file over 50 MB uncompressed is rejected before it is opened. Reading stops at row `MAX_ROWS_PER_FILE + 1`, after 100 columns and at 1,000 characters per cell. A float becomes `Decimal(repr(f))`.
    - `.csv`: UTF-8 with any BOM stripped (anything else is rejected). The delimiter is whichever of `,` and `;` appears more often in the header row.
    - Any other extension is rejected with the file name.
  - **Validation (domain).** `domain.import_` turns three `RawSheet`s into either a normalized import (AD-4) or every error, per file:
    - **Header and rows.** The header is the first non-blank row. Names are trimmed and case-insensitive, and a duplicated required column is rejected. Fully blank rows are skipped. Error rows are spreadsheet rows, with the header as row 1.
    - **Text.** Text is trimmed, including non-breaking spaces, and keeps its case. Transaction Type matches the four known names ignoring case.
    - **Identifiers** (Part, Location, Aisle, Level, Section, Position, Transaction Code, Warehouse). An integer or integral numeric cell becomes integer text without `.0`; leading zeros already lost in a numeric `.xlsx` cell can't be recovered. A non-integral number is rejected.
    - **Numbers** (Quantity, Walk Path). A numeric cell, or text of the form optional `-`, digits, optional decimal part with `.` or `,`. Thousands separators are rejected. Text that is an optional `-`, one to three digits not starting with `0`, then one `.` or `,` and exactly three digits (`1,234`, `1.500`) is rejected as ambiguous; a leading `0` (`0,125`) stays a decimal, and a three-decimal value is given as a numeric cell or with a trailing zero (`1,2340`) (decided 2026-12-07). Numeric cells keep their value whatever their display format. Quantity must be `≥ 0`.
    - **Dates.** A date cell, or text `YYYY-MM-DD` or `DD.MM.YYYY`, optionally followed by a time. The time and any offset are discarded without conversion. Other formats are rejected as ambiguous. A date before 1900-01-01, or later than the day after the upload day (UTC; the extra day covers time zones ahead of UTC), is rejected (decided 2026-11-28).
    - **Empty and mixed files.** A file with no data rows is rejected. More than one distinct Warehouse value, within a file or across the three files, is rejected.
  - **Errors.** The `import_invalid` details are `[{file_role: locations | inventory | transactions, file_name, status: passed | failed | not_checked, errors: [{row, column, message}] (at most 20), more_count}]`.
  - **Saving.** Nothing is saved unless all three files pass. Then one transaction stores the import, the plan and its analysis.
  - **Import UI.** The screen shows upload progress, then one server step ("Checking files and computing classes and pick groups…"). Cancel is offered only while uploading.

### AD-9: One storage layer, portable schema [ADOPTED]

- **Binds:** NFR-2, NFR-4, NFR-5, NFR-6, NFR-12
- **Prevents:** code that works on SQLite and fails on Postgres; database access outside `swp/store`; migrations and seeding run from two places.
- **Rule:**
  - **Engine.** SQLAlchemy 2.1, sync ORM, with Alembic (`render_as_batch=True`). Only `swp/store` imports SQLAlchemy.
  - **Types.** Portable only: `Uuid` primary keys, `JSON` columns, and a `UtcDateTime` TypeDecorator that returns aware UTC times on both engines. JSON is written only as `Model.model_dump(mode="json")`, replacing the whole value. Decimals use `domain.values.Dec`, serialized as a normalized plain string (`"5"`, `"2.5"`).
  - **Databases.**
    - Local: `DATABASE_URL` defaults to `<backend>/var/swp.db`, resolved from `config.py`'s location, with `var/` created if missing.
    - Demo: Supabase Postgres through the transaction pooler (port 6543, `NullPool`, psycopg `prepare_threshold=None`). A `postgresql://` URL is rewritten to `postgresql+psycopg://`.
    - Migrations use `MIGRATION_DATABASE_URL` (the session pooler, 5432) when it is set.
  - **Migrate and seed.** `swp.app.bootstrap(upgrade, seed)` is the only path that does either. The CLI `swp db upgrade` calls it. The FastAPI lifespan calls it only when `APP_ENV=local`. Migrations are expand-only. The seed writes the `demo` account (FR-50) and then the starter categories from `backend/settings/starter_categories.toml` (FR-47), loaded only when both `keyword_rules` and `aisle_categories` are empty, so it never overwrites the planner's lists. There is no "seeded" marker: when the planner empties both tables, the next bootstrap loads the starter list again.
  - **Tests.** Persistence tests run on SQLite. CI also runs `tests/app` against Postgres 17.

### AD-10: Identity, sessions and feature flags [ADOPTED]

- **Binds:** FR-11, FR-39, FR-40, FR-50, NFR-5, NFR-6
- **Prevents:** milestone 1 and milestone 2 recording users differently; flag drift between the frontend build and the backend; a demo shortcut leaking into a local install; an expired session losing an edit.
- **Rule:**
  - **Flags.** `FEATURE_AUTH` and `FEATURE_DEMO` are backend env vars. The frontend reads them at runtime from `GET /api/session` (`{user | null, feature_auth, feature_demo, max_upload_bytes}`), so there are no `NEXT_PUBLIC_FEATURE_*` vars.
  - **Auth off (milestone 1).** Every request acts as the user `planner`.
  - **Auth on.**
    - Usernames: letters and digits (`str.isalnum`), 1–32 characters, unique by `casefold`, stored as registered. `planner` and `demo` are reserved.
    - Passwords: 4–64 characters and at most 72 UTF-8 bytes, hashed with bcrypt.
    - Session: an HS256 JWT (PyJWT) with `sub` = the user's UUID, in the httpOnly `SameSite=Lax` cookie `swp_session` (`Secure` in production), valid for 30 days. The user is loaded on every request. Logout is `POST /api/auth/logout`.
    - Startup: the backend refuses to start in production with an empty or default `JWT_SECRET`, or when `VERCEL` is set and `APP_ENV` is not.
  - **Page guard.** The client layout calls `/api/session`. Without a user, it sends the visitor to Log in, or to the demo front page when `feature_demo` is on.
  - **Created and edited by.** `created_by` and `last_edited_by` are the username as text, with no FK.
  - **Demo on (public deployment only).** The demo front page and `POST /api/auth/demo` (no password, no throttle, 404 when the flag is off) log the visitor in as `demo`. The seed is idempotent (an integrity error counts as success), does not count toward `MAX_ACCOUNTS`, and takes the password from `DEMO_PASSWORD` (default `demo`).

### AD-11: Error contract and copy ownership

- **Binds:** FR-3–FR-5, FR-12, FR-28, FR-29, FR-39, FR-40, all API
- **Prevents:** each screen inventing its own error parsing and wording; reasons and causes worded differently in the list, the wall and tooltips.
- **Rule:** every API error is `{"error": {"code", "message", "details": []}}` with this closed list of codes in `swp/api/errors.py`:

  | Code | HTTP status | Notes |
  | --- | --- | --- |
  | `import_invalid` | 422 | details: AD-8 |
  | `validation_failed` | 422 | details: `[{field, message}]`; also replaces FastAPI's request-validation errors |
  | `command_rejected` | 409 | |
  | `plan_changed` | 409 | `base_version` is behind the plan's `version` (FR-41); details: `[{current_version, last_edited_by, last_edited_at}]` |
  | `plan_not_found` | 404 | |
  | `not_found` | 404 | |
  | `unauthenticated` | 401 | |
  | `forbidden_origin` | 403 | |
  | `login_locked` | 429 | |
  | `limit_reached` | 413 | for upload size and rows |
  | `limit_reached` | 409 | for plans and accounts |
  | `internal` | 500 | |
  | `unavailable` | 503 | the database is busy; the client retries (AD-12) |

  - **Messages.** The backend writes `message` as final English copy for errors, and never puts a date or time in it.
  - **Other copy.** Recommendation reasons, outdated causes and command events are structured data. They are worded in one frontend module, `frontend/lib/copy`, from the EXPERIENCE.md wording.
  - **Client parsing.** The frontend branches only on `code`. A response without the envelope, such as Vercel's own 413, is treated as `internal`, with the HTTP status in `details`.

### AD-12: Client command flow

- **Binds:** FR-10, FR-12, FR-40, EXPERIENCE.md save and error states
- **Prevents:** commands built on a screen the server no longer matches; endless retries; lost edits on session expiry.
- **Rule:** `frontend/lib/commands` sends one command at a time per plan.
  - **While unconfirmed.** Every plan-changing control is `aria-disabled` with the reason "Saving the last change…". Transient UI that is not plan state may show until the response arrives: the dragged bin, "Running…".
  - **Network error or 502/503/504.** Retry with the same `command_id` after 1, 2, 4 and 8 s, showing "The last change was not saved yet. Trying again." After that, or after a 500: drop the command, refetch, and show "The change was not saved. Try again." For `run`, show the "Run failed" state from EXPERIENCE.md instead.
  - **`unauthenticated`.** Keep the command, go to Log in, and resend it after login.
  - **`plan_changed`** (FR-41). Keep the command, still pending, and ask in a dialog: **Reload plan** drops it and refetches; **Keep going** refetches and resends the same `command_id` with the new `base_version` (the highest version the client has seen). Without an answer, reload.
  - **`plan_not_found`** (from any request). Show "This plan was deleted." and open the saved-plans list (milestone 1: New Plan), but only when the 404 is for the plan on screen. The plan on screen is the id in the path (`/plans/<id>` and below). The request's plan is the one in a GET's query key, or the plan a command was sent for. Two cases are ignored, with no toast and no navigation: a 404 for another plan, and a 404 while no plan is on screen. When the request's plan cannot be told (a query key without a plan id), the rule applies as if it were the plan on screen. Plan GETs pass TanStack's abort signal to `fetch`, so a query that loses its last observer is cancelled instead of answering late; the Locations wall's drag preview does not, because the drop awaits the request its hover started.
  - **Other 4xx.** Drop the command, show `message`, refetch.
  - One TanStack Query error hook applies the same 401/404 rules to GETs.

### AD-13: Generated API types, snake_case on the wire

- **Binds:** all API consumers
- **Prevents:** two command unions; hand-written TypeScript types drifting from the backend.
- **Rule:**
  - **Wire models.** The command union (`swp/domain/commands.py`) and the plan views (`swp/domain/views/`) are the wire models; FastAPI uses them directly. `swp/api/schemas` holds only API-own shapes: session, auth, saved-plans rows and errors.
  - **TypeScript types.** `openapi-typescript` generates `frontend/lib/api/schema.ts` from `swp openapi`. CI regenerates the file and fails on any diff. JSON keys are snake_case, with no case transform.
  - **zod** validates form input only. It never mirrors API shapes.
  - **Tests.** Answer-key test helpers map "apply 1100" to the recommendation `id`. There is no part-based command.

### AD-14: Ordering is owned by the domain

- **Binds:** FR-13, FR-14, FR-20, FR-24–FR-27, FR-38, FR-42, Text order
- **Prevents:** a list re-sorted differently from the rules; `localeCompare` and lexical number sorts.
- **Rule:**
  - **Rule-defined order.** Every rule-defined order (recommendations, "no space", pick groups, the move list, aisles, levels, wall cells, search results) comes from `domain/ordering.py`. That includes rule 1's two orders (FR-24, decided 2026-12-04): the empty best locations by column, lowest first over all aisles, then aisle, level and code (`column_order`), and the fast-moving parts that sit in a best location by highest column first, then most picks, then part number (`farthest_column_order`). Rules 2 and 3 keep location-code order. A run goes `rule_1` (the fast-moving parts), `rule_2`, `rule_3`, `rule_1_fill` (the medium-moving parts, most picks first, into the best locations no earlier move of the run took, in `column_order`; never a part an earlier rule of the run handled, and never a part that is in a pick group; `rule_1` likewise never moves a fast-moving part closer when it shares its aisle with a partner, decided 2026-12-05), all in `domain/rules.py`; the recommendations are numbered in that order (AD-7). Text order is Python `str` comparison by code point. Identifier columns whose values are all digits within an import (Level, Section, Position) sort numerically. The frontend shows these lists in server order.
  - **User-picked table sorts** (FR-13). Text compares with `<`/`>`, never `localeCompare`. Integers compare as numbers. Decimal columns compare by a server-supplied `sort_rank`. Ties keep server order.

### AD-15: Wall layout is a domain view

- **Binds:** FR-14, FR-42, FR-51, EXPERIENCE.md Warehouse wall
- **Prevents:** the frontend parsing location codes; the wall disagreeing with the Locations data.
- **Rule:**
  - **Layout.** `domain/layout.py` builds each aisle's logical cells (run, row, column, gap), including the two-run section split and the end cap's Walk Path. It takes the layout from the Section and Position columns when the Locations file has them; else from the code pattern `<aisle>-<section>-<level>-<position>`; else as one run per level in Walk Path order. A Section/Position or code-pattern grid that would hold more than twice as many cells as the aisle has locations (`MAX_GRID_PER_LOCATION`) counts as unusable and falls to the next source. Virtual locations are never on the wall.
  - **Columns.** The per-aisle choice of that source, and from it the column of every location, live in the kernel module `domain/columns.py` (decided 2026-12-04), so the wall and rule 1 (FR-24) share one definition of a column: `domain/layout.py` is a slice, and `domain/rules.py` and `domain/recommendations.py` cannot import it (AD-1, `backend/.importlinter`). A location's column is its place along the aisle, counted from the aisle's start and on through the second run: in a sectioned aisle the index of its (section, position) among the aisle's distinct pairs in the wall's order, in a Walk Path aisle its index within its level. A test holds this equal to the widths of the earlier runs plus the cell's `column` for every location of each source.
  - **Location references.** Every view refers to a location as `LocationRef {code, aisle, level, section?, position?, is_best}`.
  - **Frontend.** Pixel sizes, crops (a window of N sections, or N positions in the fallback layout) and route lines between logical cells are the frontend's. Deriving cells is not.

### AD-16: Drag and swap expand to steps on the server

- **Binds:** FR-33, FR-34, FR-35, FR-38, FR-51
- **Prevents:** a swap saved as half its moves; a different step order per caller.
- **Rule:**
  - A drop sends one command: `move_parts`, `put_together` or `swap`.
  - The backend expands it into Manual steps in the current round: first each chosen part from → to, then each back-part to → from. The steps of a swap share one `swap_id` and carry the swap's step count as `swap_size`.
  - Everything is one transaction with one version bump. Undo removes one step at a time.
  - A part chosen on both sides of a swap is rejected with `command_rejected`.

### AD-17: Move list is a domain view

- **Binds:** FR-38, UJ-2, UJ-3, SM-6, NFR-9
- **Prevents:** print order or swap marks computed in two places; a stale printout.
- **Rule:** `domain/move_list.py` builds the lines, their order and the swap marks.
  - **Rounds.** The header's "rounds" counts the distinct rounds that have a move. Round numbers are printed as stored, gaps kept, and round 0 is labelled as before the first run.
  - **Swap marks.** A swap group is marked only when it is intact: every step with that `swap_id` is still logged (exactly its `swap_size`; at least two for an older step without it), each is its own effective move, all are in one round, and the moves go both ways between one pair of locations. A cycle made with manual moves, including a swap made with two keyboard Manual moves (no `swap_id`), prints as ordinary Manual lines in Walk Path cycle order.
  - **Print route.** `/plans/{id}/print`; the flow-bar step key stays `move-list`, and `/plans/{id}/move-list` redirects to it. The route fetches its view on mount, renders only after the response arrives, and never reorders. Only the Print button refetches before printing; a browser menu print (Ctrl/⌘+P) prints the view last fetched. The location labels (FR-48) print the same way since 2026-11-30: their Print button refetches the labels and prints only after the new response is rendered, and a failed refetch prints nothing; both views share the flow in `frontend/lib/print`. The header and column heads sit in a repeating `<thead>`. A round band is kept with at least two lines: the band and the round's first two lines share one `break-inside: avoid` `<tbody>`, because Firefox ignores `break-after: avoid` between table rows (checked 2026-12-09). "Page X of Y" comes from an `@page` margin box where the browser draws one; Firefox draws no `@page` margin boxes, so there its own print footer ("Print headers and footers", on by default) numbers the pages as "1 of N", and its header carries the tab title "Move list · <plan>", the URL and the date, which a page cannot turn off (decided 2026-12-09). Black and white, A4 portrait.
  - **Known limit: a move on through a location that already held the part.** When a part moves A→B and then B→C in one round and B already held it, FR-34 keeps two moves and the list can print B→C first; the planner follows the round order on paper. Decided 2026-11-26: documented, not changed.
  - **Generated at.** `generated_at` is the server instant of the request, formatted by the frontend in the viewer's zone as `YYYY-MM-DD HH:MM`. The minute is the finest unit and the plan `version` is not printed, so two printouts made within one minute have identical headers.

### AD-18: Limits on uploads, accounts and the public demo

- **Binds:** FR-1, FR-12, FR-39, FR-50, NFR-5, NFR-7, NFR-8
- **Prevents:** Vercel's 4.5 MB request and response limits failing without explanation; the open demo filling up; one person locking out the demo account.
- **Rule:**
  - **Limits** (env, enforced in `swp.app`):

    | Limit | Default | Applies |
    | --- | --- | --- |
    | `MAX_UPLOAD_BYTES` (one New Plan request) | 4,000,000 | always; one rule on both sides: the three files' bytes added together are at most the limit. The frontend checks it before uploading; `swp.app.limits.ensure_upload_fits` checks it exactly after the form is parsed and before any file is read as a spreadsheet. The `UploadLimit` middleware only stops a body over the limit plus `MULTIPART_ALLOWANCE` (64 KiB for boundaries, part headers, file names and the plan name; 4,065,536 bytes by default, under Vercel's 4.5 MB) before parsing. Both answer 413 `limit_reached` with the same message (decided 2026-12-07, epic-1 retro item 3) |
    | `MAX_ROWS_PER_FILE` | 25,000 | always; a test on a generated max-size import keeps every view under 4 MB |
    | `MAX_PLANS` | 50 | only when `FEATURE_DEMO` is on |
    | `MAX_ACCOUNTS` | 200 | only when `FEATURE_DEMO` is on |

  - **Login throttle.** Each login attempt is counted per casefolded submitted username, whether or not the account exists, before the password is checked, so concurrent requests run at most 5 password checks. A successful login clears the count. After 5 counted attempts, logins for that name are blocked for 60 s with `login_locked`. `POST /api/auth/demo` bypasses the throttle. While `FEATURE_DEMO` is on, Log in as `demo` (casefolded) bypasses it too and neither reads nor writes `login_attempts`: anyone gets a `demo` session without a password, so its password needs no guessing protection, and one shared count would lock `demo` for everyone. Every other name, and `demo` with the flag off, is throttled.
  - **Accepted risks on the demo.** Any visitor can delete any plan, and drive-by sign-ups can fill `MAX_ACCOUNTS`; Demo version still works. While `FEATURE_DEMO` is on, Log in as `demo` runs one bcrypt check per request with no limit.
  - **As built, decided 2026-11-26.**
    - The `demo` account is seeded whether or not `FEATURE_DEMO` is on; `demo_login` seeds it on demand if the row is missing. Production refuses an unset `DEMO_PASSWORD`, an unset or blank `DATABASE_URL` and, with `VERCEL` set, a SQLite `DATABASE_URL`. A seed step skipped on a busy database is retried by `swp db upgrade` (production does not seed on start), a local start or, for `demo`, Demo version.
    - Log out clears the cookie only; the JWT stays valid until it expires. Rotating `JWT_SECRET` revokes every session.
    - Usernames are casefolded, not NFKC-normalised, so look-alike names in other scripts can register.
    - `MAX_PLANS` and `MAX_ACCOUNTS` are count-then-insert and may be overshot slightly under concurrent requests.
    - Five or more concurrent logins with the right password for one account can briefly get `login_locked`; the first success clears the count, unless that clear meets a busy lock: the count row then stays, and a count that had reached 5 keeps the name locked until the lock passes.
  - **As built, decided 2026-11-28.**
    - Log in as `demo` is exempt from the throttle while `FEATURE_DEMO` is on (above); before, five overlapping logins as the published `demo` account locked it for everyone.
    - A busy lock while counting an attempt is `unavailable` (503, no cookie). A busy lock while clearing the count after a right password logs one warning (the driver's cause only, no username or password) and gives the session; the count row stays, and a count that had reached 5 (the right password was the fifth counted attempt) keeps the name locked until the lock passes.
    - Stale unlocked `login_attempts` rows are accepted (Justas): a count below 5 has no time window and is deleted only by a successful login for that name, so names that never log in successfully leave a row. There is no prune rule for them and no migration; only rows whose lock has passed are pruned. A `demo` row left from before is ignored while `FEATURE_DEMO` is on and counts again when the flag is turned off.
    - The Vercel function runs in `arn1` (Stockholm), next to the database, set by `regions` in `vercel.json`; in `iad1` each database call took about 1 s.
    - A busy lock while Create account stores the account is `unavailable` (503, no cookie, no account); before, it was an unhandled 500. The user insert runs in `write_transaction`, so the 3 s `lock_timeout` applies on Postgres.
  - **Known limit: Apply all on very large imports.** Apply all is one request. On a maximum-size import (9,160 recommendations) it did not finish in 3 minutes (Story 12.5), so on Vercel it can hit the function's time limit and fail. The sample data and imports of realistic size finish in seconds. Decided 2026-11-25: documented, not optimized.

### AD-19: Same-origin request guard

- **Binds:** NFR-5, NFR-6, FR-40
- **Prevents:** cross-site requests changing plans, which a cookie alone doesn't stop, and with auth off there is no cookie at all.
- **Rule:**
  - No CORS middleware in any environment.
  - `swp/api` middleware rejects `POST`/`PUT`/`PATCH`/`DELETE` with `forbidden_origin` unless `Sec-Fetch-Site` is `same-origin`, or, when that header is absent, `Origin` matches the request host.
  - Request bodies are `application/json`. Only `POST /api/plans` is multipart.
  - No GET writes. A test (`test_nfr6_cross_site_post_rejected`) proves the guard.

### AD-20: URLs carry what is shown

- **Binds:** FR-8, FR-9, FR-15, FR-42, EXPERIENCE.md navigation and selection
- **Prevents:** each module inventing its own hand-off for "open this location, move or part"; the Back button behaving differently per step.
- **Rule:**
  - **URL.** The URL is the source of what is shown and selected: `/plans/{id}/{step}?aisle=&loc=&rec=&move=&part=`. One helper in `frontend/lib/view-state` builds every such link.
  - **localStorage** keeps only per-plan view state (the last view `swp:plan:<id>:view`, used to fill a bare URL; the wall aisle `swp:plan:<id>:wall`; the wall markers `swp:plan:<id>:wall-markers`; the Best locations mode `swp:best-locations-mode:<id>`) and the Key colours (`swp:colours`). It is read and written inside try/catch. A plan's four keys are removed when the plan is deleted from the saved-plans list and on every `plan_not_found` for that plan, on screen or not (epic-6 retro item 51); the Key colours stay. The colours fall back to memory for the page's life and are applied before first paint by an inline script. It is never sent to the server.
  - **Milestone 1 start.** In milestone 1, `/` redirects to the most recently edited plan, or to `/plans/new`, using the same list endpoint as FR-8.

## Consistency Conventions

| Concern | Convention |
| --- | --- |
| Naming | Glossary terms verbatim: Python snake_case, TS camelCase for local identifiers, PascalCase for types and components. Values: movement class `fast`/`medium`/`slow`/`dead`; rule `rule_1`/`rule_2`/`rule_3`/`manual`; purpose of a rule 1 move `into_best`/`closer_to_column_1`/`fills_empty_best` (derived, never stored); outdated cause `moved`/`filled`/`marks`/`partner_aisle`/`undo` (stored) and `moved_back` (derived). Python package `swp`. API paths are plural nouns under `/api`. Modules avoid the keyword `import` (`import_`). |
| IDs and values | Plan, import, run and user IDs are UUIDs. Recommendation IDs are `<run_id>:<n>`. Part numbers and location codes are text, exactly as normalized at import. Quantities and Walk Path are `Dec`, sent as normalized decimal strings. |
| Dates and times | Every instant is stored in UTC and sent as ISO 8601 with `Z`. Only the frontend formats instants, in the viewer's zone; the upload date shown is the local date of `uploaded_at`. `data_as_of`, `period_start` and `period_end` are plain `YYYY-MM-DD` dates. |
| Errors | AD-11 shape. Domain functions raise `DomainError(code, message, details)`, which only `swp/api` turns into HTTP. |
| Config | Settings in `swp/config.py` (pydantic-settings). The backend starts with zero env vars locally. Analysis settings are in `backend/settings/analysis.toml`, read only by plan creation in `app/plans` (`create` and `create_from_import`); a plan's own class limits and pick-group minimum are changed afterwards with `set_analysis_settings` (AD-6), which never reads or writes the file. Secrets are never committed, and `.env.example` files hold no real values (NFR-6). |
| Logging | The stdlib `logging` to stdout: one line per request (method, path, status, ms), and the full traceback for `internal`. No external log service. |
| Fonts and network | Fonts are self-hosted through `@fontsource` packages, never `next/font/google` or a CDN. The dev scripts set `NEXT_TELEMETRY_DISABLED=1`. The local app makes no runtime network calls (NFR-2). |
| Git-ignored | `backend/var/` (with the SQLite `-wal`/`-shm`/`-journal` files), `data/private/*`, `.env*` except the examples, and the test and Playwright outputs (NFR-4). The scaffold story checks `.gitignore` against this list. |
| Tests | Every test names its FR or NFR (SM-7), e.g. `test_fr26_partner_with_recommendation_waits`. A frontend test of a UX-only behaviour with no FR may carry only its UX-DR (`uxdr47_preview_texts`); SM-7 does not count those. Test locations: domain in `backend/tests/domain`; services and persistence in `backend/tests/app` (SQLite, plus Postgres in CI); HTTP in `backend/tests/api` (TestClient with httpx2); frontend in Vitest; end-to-end in Playwright `frontend/e2e`, with projects `chromium`, `firefox` and `msedge`, each with a move-list print check (NFR-9), on `data/sample/` (SM-2). One timing test, `tests/app/test_nfr8_timing.py`, covers import, run, and a command plus the plan views on `data/sample/`. |
| Data | Only synthetic data in tests, fixtures and seeds (NFR-4). There are two seeds: the demo account and the starter categories (keyword rules and aisle categories drafted from `data/sample/`, loaded only when both category tables are empty). No plan is preloaded (FR-50). |
| Accessibility | UX-owned (DESIGN.md, EXPERIENCE.md, NFR-10). The architecture guarantees that every drag command (AD-16) has a keyboard path through `manual_move`, one part at a time. Those moves carry no `swap_id`, so a swap made from the keyboard prints as plain Manual lines without the swap mark (AD-17). |
| UI copy | English (NFR-11). Wording follows EXPERIENCE.md. Ownership is set in AD-11. |

## Stack

| Name | Version |
| --- | --- |
| Python (pinned in `backend/.python-version`; `requires-python >=3.12,<3.13`) | 3.12 |
| uv | 0.13.8 |
| FastAPI | 0.163.1 |
| python-multipart | 0.0.34 |
| Uvicorn (local server) | 0.54.0 |
| Pydantic / pydantic-settings | 2.14.3 / 2.16.3 |
| SQLAlchemy | 2.1.8 |
| Alembic | 1.20.1 |
| psycopg (binary; Postgres only) | 3.3.9 |
| openpyxl / defusedxml | 3.1.5 / 0.7.1 |
| PyJWT | 2.15.1 |
| bcrypt | 5.0.0 |
| pytest / httpx2 (TestClient) | 9.2.0 / 2.16.2 |
| ruff / import-linter | 0.17.5 / 2.16 |
| Node.js (`engines` 24.x) | 24 LTS |
| Next.js (App Router) | 16.4.6 |
| React | 19.3.1 |
| TypeScript (TS 7 not adopted yet) | 5.9.3 |
| Tailwind CSS | 4.3.5 |
| shadcn/ui CLI (`init -b radix`) | 4.23.0 |
| TanStack Query | 5.107.1 |
| zod (form input only) | 4.6.7 |
| @dnd-kit/core | 6.3.1 |
| uqr (bundled QR encoder, location labels) | 0.1.3 |
| sonner | 2.0.8 |
| lucide-react | 1.73.0 |
| @fontsource/figtree / @fontsource/barlow-semi-condensed | 5.3.0 / 5.3.0 |
| openapi-typescript | 7.13.0 |
| Vitest | 5.1.0 |
| jsqr (QR decoder, tests only) | 1.4.0 |
| Playwright | 1.65.1 |
| concurrently (root dev script) | 10.0.7 |
| Vercel Services (Beta) | `services` key in `vercel.json` |
| Supabase Postgres (public demo only) | hosted; transaction pooler 6543, session pooler 5432 |
| Postgres (CI service container) | 17 |

## Structural Seed

```text
backend/
  pyproject.toml  uv.lock  .python-version  alembic.ini  .importlinter
  settings/analysis.toml         # period, class limits, pick-group minimum a new plan starts with (FR-18)
  var/                           # local SQLite (git-ignored)
  swp/
    domain/                      # pure (AD-1): import_, classify, pick_groups, analyze, rules,
                                 #   planning (replay/apply/run_baseline), recommendations,
                                 #   before_after, move_list, layout, columns, ordering, values,
                                 #   commands, views/, state, state_migrations
    app/                         # services: imports (+ readers), plans, commands, auth,
                                 #   limits, bootstrap
    store/                       # SQLAlchemy models, repositories, types, migrations/
    api/                         # routers (/api), schemas, errors, origin guard, deps
    config.py  cli.py  main.py   # swp db upgrade | swp openapi; FastAPI app
  tests/domain  tests/app  tests/api
frontend/
  app/                           # routes: front page (demo), login, signup, plans,
                                 #   plans/new, plans/[id]/[step], plans/[id]/print
  modules/<step>/                # parts, locations (wall), pick-groups, best-locations,
                                 #   recommendations, before-after, move-list, plans, auth,
                                 #   launcher, categories, labels
  lib/api/schema.ts              # generated (AD-13)
  lib/commands/  lib/copy/  lib/view-state/
  e2e/                           # Playwright
data/                            # existing: sample/, answer-key/, generate_demo_data.py
vercel.json                      # services: frontend + backend (swp.main:app); /api/(.*) → backend; function region arn1
package.json                     # root: `npm run dev` starts both (concurrently)
.github/workflows/               # ci.yml, keep-alive.yml (daily: /api/health from a function in arn1, flags in /api/session, Demo version)
```

```mermaid
erDiagram
  IMPORT ||--|{ PLAN : "import_id FK RESTRICT (FR-2, FR-12)"
  PLAN ||--|| PLAN_ANALYSIS : "analysis JSON"
  PLAN ||--|| PLAN_STATE : "state JSON (AD-4)"
  PLAN_STATE ||--o{ RUN : contains
  RUN ||--o{ RECOMMENDATION : "id run_id:n"
  RUN ||--o{ NO_SPACE : contains
  PLAN_STATE ||--o{ STEP : "move-step log (AD-5)"
  STEP }o--o| RECOMMENDATION : "applies (derives applied)"
  PLAN_STATE ||--o{ BEST_MARK : "set of values"
  PLAN_STATE ||--o{ KEEP_MARK : "set of parts"
  USER ||--o{ LOGIN_ATTEMPT : "throttle (by casefolded name)"
```

`created_by` and `last_edited_by` are username text, with no relation to `USER`.

```mermaid
flowchart TB
  subgraph Local["Local install (NFR-2) · no Docker, no accounts, no network"]
    B1[next dev :3000] -- "rewrite /api/:path*" --> U1[uvicorn swp.main :8000]
    U1 --> S1[(SQLite backend/var/swp.db)]
  end
  subgraph Vercel["Public demo (NFR-5) · Vercel project, main → production"]
    B2[Next.js service] -. "same origin" .- R{{"rewrite /api/(.*)"}}
    R --> F2[FastAPI service · Python 3.12]
    F2 --> P2[(Supabase Postgres · pooler 6543)]
  end
  GH[GitHub Actions] -- "daily keep-alive: health, flags, Demo version" --> F2
```

Environments:

| Env | Settings |
| --- | --- |
| `local` | SQLite. `bootstrap` (migrate and seed) runs in the lifespan. `FEATURE_DEMO` off. `FEATURE_AUTH` follows the milestone. |
| `production` (Vercel) | `APP_ENV=production`; `DATABASE_URL`, `MIGRATION_DATABASE_URL` and `JWT_SECRET` scoped to Production. Milestone 1: `FEATURE_AUTH` and `FEATURE_DEMO` off, so the app opens with no front page. Milestone 2: both on. Before deploying a schema change, run `uv run swp db upgrade` by hand. |

The walking skeleton runs `GET /api/health` and one page locally. Deployment to Vercel is deferred until the user has approved the website (decision 2026-11-19, epics Story 16.1); preview deployments are then turned off for the whole project. CI (GitHub Actions) runs on every push: ruff, import-linter, pytest on SQLite, `tests/app` against Postgres 17, the frontend typecheck, Vitest, and the schema diff (AD-13). Playwright runs locally before each milestone gate.

## Capability → Architecture Map

| Capability / Area | Lives in | Governed by |
| --- | --- | --- |
| New Plan and import checks (FR-1, FR-3–FR-7) | `app/imports` (readers), `domain/import_`, `app/plans.create` | AD-8, AD-4, AD-18 |
| Reuse an import, saved plans, reopen, delete (FR-2, FR-8, FR-9, FR-12) | `app/plans`, `store` | AD-4, AD-6, AD-20 |
| Autosave and who edited (FR-10, FR-11) | `app/commands`, `lib/commands` | AD-6, AD-12, AD-10 |
| Parts, locations, search (FR-13–FR-15) | `domain/views`, `modules/parts`, `modules/locations` | AD-3, AD-14 |
| Classes, pick groups, settings (FR-16–FR-20) | `domain/classify`, `domain/pick_groups`, `domain/analyze` (their composition and the `set_analysis_settings` handler), `modules/settings` | AD-1, AD-4, AD-6 |
| Best-location marks (FR-21, FR-22) | `domain.apply` (mark commands) | AD-6, AD-7 |
| Runs, rules, "no space", reasons (FR-23–FR-28) | `domain/rules`, `domain/columns` (rule 1's columns), `lib/copy` | AD-1, AD-7, AD-11, AD-14, AD-15 |
| Outdated recommendations (FR-29) | `domain/recommendations` | AD-7, AD-5 |
| Apply, Apply all, other location, keep in place (FR-30–FR-32) | `domain.apply`, `domain/recommendations` | AD-6, AD-7 |
| Manual moves, combining, undo, reset (FR-33–FR-35) | `domain/planning` | AD-5, AD-6, AD-3 (preview) |
| Import never changes (FR-36) | `store` (import frozen), `domain/planning` | AD-4, AD-5 |
| Before/after table (FR-37) | `domain/before_after` | AD-3, AD-1 |
| Move list (FR-38) | `domain/move_list`, `frontend/app/plans/[id]/print` | AD-17, AD-14 |
| Accounts, login, Demo version (FR-39, FR-40, FR-50) | `app/auth`, `modules/auth` | AD-10, AD-18, AD-19 |
| Warehouse wall (FR-42) | `domain/layout`, `modules/locations` | AD-15, AD-3, AD-20 |
| Drag to move or swap (FR-51) | `modules/locations`, `domain/drag` (handlers for `move_parts`, `put_together`, `swap`, dispatched by `domain.apply`) | AD-16, AD-5, AD-3 (preview) |
| Stage 2: category check (FR-43–FR-47) and category moves (FR-52) | `domain/categories`, `app/categories`, `store` (global `keyword_rules` and `aisle_categories` tables, starter seed), `api/routers/categories`, `modules/categories` | AD-9, AD-3, AD-6, AD-14 |
| Stage 2: location labels (FR-48) | `domain/labels`, `app/labels`, `api/routers/labels` (plan-scoped `GET /api/plans/{id}/labels`: one label per location and part with stock in the planning copy, each with the part's description; decided 2026-11-28), `modules/labels` (the part number's QR code drawn as inline SVG by the bundled `uqr`; the **Label type** menu draws the same labels as location labels or as part labels, a view choice in `?type=`, decided 2026-12-02) | AD-3, AD-14 |

## Deferred

- **Endpoint fields and view payloads.** Each story sets its own. AD-3, AD-6, AD-11 and AD-13 bind their shape, and the generated types keep both sides in step.
- **How the wall is drawn** (SVG or DOM) and the component breakdown. DESIGN.md and EXPERIENCE.md govern the look; AD-15 governs the data.
- **FR-41 concurrent-edit warning:** built in Story 15.1 (AD-6, AD-11 `plan_changed`, AD-12). There is no whole-plan overwrite.
- **Stage 2.** Storage for keyword rules and aisle categories is decided (Story 13.1, AD-9): they are global tables owned by `swp/store`, not part of any plan's `state`. Their migrations are expand-only; the first stage 2 migration creates only `keyword_rules` (`id`, `position`, `keyword`, `category`, `updated_at`), and `aisle_categories` (`aisle`, `category`) now exists from its own expand-only migration (Story 13.2). The QR library is decided (Story 14.1): `uqr` 0.1.3, bundled, draws each label's QR code as inline SVG with no network call, and `jsqr` 1.4.0 decodes them in tests only. Story 15.1 added the error code `plan_changed` to AD-11 in its own change.
- **Operations the demo doesn't need:** backups, monitoring beyond the keep-alive, Redis, file storage, email, payments, maintenance page. The data is synthetic and the scale is NFR-7.
- **IP-based rate limiting.** Serverless instances share no memory. AD-18's per-username throttle is enough for the demo.

## Upstream Updates

These changes belong in the source documents, not in this spine. All were applied to the PRD and EXPERIENCE.md on 2026-11-16, and PRODUCT.md was updated with the spine:

- **PRD.**
  - FR-29: add the causes `partner_aisle` and `moved_back` (AD-7).
  - UJ-2: a target can still hold other parts after Put together or a swap.
  - FR-41: warn, then apply the command on top of the current state; there is no "whole plan saved".
- **EXPERIENCE.md** (AD-8, AD-12, AD-17, AD-18, AD-20):
  - "Save failed" becomes "edits wait until the last change is saved", with a retry, then a failure message.
  - The import step list becomes upload progress plus one server step, with Cancel only while uploading.
  - New copy: the login lockout, `limit_reached`, the partner-aisle and moved-back causes, the colour fallback ("until you reload or close this page"), and round 0 on paper.
  - "Page X of Y" is best effort.
  - Undo wording for a combined move: "Undo splits move 3".
- **PRODUCT.md** `## Stack`: replace "Undecided" with this stack.
