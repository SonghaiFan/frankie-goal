# Frankie Goal: source research for the story page

Researched 2026-12-02 by the dedicated Goal owner. Owning source: branch `feat/day-by-day-chapters`, revision `739a2311f08a5dc647d747aea3b9f73fff7bdf9b`. No locally known remote ref contains that commit, so this research does not claim it is published or deployed. The build emits only small selected, inert source excerpts from this exact revision as local `.txt` references; it does not link these claims to `main`. This pass inspected local owning source only. No app was launched, no goals or tasks were created/scheduled, and no API or model requests were made. Source links below are repository paths; line references describe the current inspected checkout, not a deployment guarantee.

## Confirmed ledger

| Finding | Owning evidence | Boundary for the public story |
| --- | --- | --- |
| The current model is a goal containing chapters (`PlanPhase`), with ordered, recursively splittable checkpoints (`PlanStep.children`). | `src/features/goals/types.ts:16-36,60-97`; `src/lib/days.ts:34-91,338-348` | Describe the hierarchy. Do not resurrect the older phase/window/Gantt product model. |
| Preparing a goal opens its first chapter and locks the rest. Closing/skipping a current chapter opens the next locked chapter. | `src/lib/days.ts:338-348`; `src/lib/store.ts`, `closeChapter` | Describe progressive chapter detail as implementation behavior, not a proven psychological benefit. |
| Today's items retain references to their goal, checkpoint and chapter. They are selected leaves of the existing tree plus recurrence occurrences. | `src/lib/goal-data.ts:4-30`; `src/lib/days.ts:251-271` | A daily list is connected to the existing plan rather than a separate AI-authored to-do list. |
| New one-off work is visited depth-first in checkpoint order. Already-pending leaves are skipped. A large/unknown-duration leaf blocks selection for splitting, up to a depth cap. | `src/lib/days.ts:19-39,205-231`; `src/components/AutoDay.tsx:20-72` | Explain ordered selection. This is not a general dependency DAG scheduler. |
| The daily effort budget subtracts existing non-stale items and due recurrence effort, with a minimum of ten minutes. Selection always takes at least one eligible leaf and may exceed the budget by that leaf. | `src/lib/days.ts:193-231` | Say effort budget guides how much work is selected. Do not claim a strict ceiling, clock-time scheduling, or guaranteed capacity fit. |
| Budget/weekday defaults can be inferred from goal wording; default is 30 minutes per day when no better source is available. | `src/lib/defaults.ts:13-39`; `src/lib/days.ts:338-347` | Avoid promising perfect natural-language understanding or user-customizable controls that were not inspected. |
| Unfinished one-off items carry forward. Missed recurring occurrences are marked skipped; habit rules calculate future/makeup occurrences. Stale carryovers move behind fresh work. | `src/lib/days.ts:103-160,181-201`; `src/lib/scheduler.ts:133-210`; `src/lib/next-action.ts:6-10` | Explain different treatment for one-off work and repeats. No productivity-science claim. |
| Ordering is represented by list order, chapter state and tree traversal. Current task types have no `dependsOn` field. | `src/features/goals/types.ts`; `src/lib/goal-data.ts`; `src/lib/next-action.ts` | Do not claim arbitrary prerequisite graphs, project-management dependency resolution or critical paths. |
| Work history is derived from current task records grouped by quarter/month/week/day. Store actions can toggle, delete and discard records. | `src/components/History.tsx:13-72`; `src/lib/store.ts`, `toggleTask` / `discardTasks` / `deletePlan` | This is derived history, not an immutable event log, audit trail or event-sourced architecture. |
| Zustand persists plans/tasks/language and reconciliation state to browser localStorage. The storage event rehydrates other tabs. | `src/lib/store.ts:174-197` | Browser-local persistence and same-origin tab coordination are supported. This is not cross-device cloud sync. |
| Export is JSON. Import validates version/data and replaces the workspace after confirmation. Backups use version 2. | `src/components/DataControls.tsx:14-55`; `src/lib/goal-data.ts`, `BACKUP_VERSION` / `parseBackup`; `src/lib/store.ts:168-172` | Describe portable backups and replacement honestly. Do not suggest merging or encryption. |
| Manual goal creation and manual checkpoints update the local store. Explicit goal generation posts goal/language/context to `/api/goals`; validated completion is streamed back as NDJSON. | `src/app/page.tsx:61-129`; `src/features/goals/client.ts`; `src/app/api/goals/route.ts:7-83` | Manual entry is available, but this does not mean planning is guaranteed never to invoke AI. |
| Planning can automatically call `/api/split` when it meets large/unknown work. Failed splitting falls back to the unsplit work. Chapter opening/extension can send chapter/path/history context. | `src/components/AutoDay.tsx:20-72`; `src/features/goals/day-client.ts:59-84` | Explicitly explain automatic network boundary; do not call all AI use individually opt-in. |
| The focus-start action calls `/api/focus` with title/description/started state and falls back to local text on failure. | `src/components/NextAction.tsx:97-113`; `src/features/goals/day-client.ts:47-57` | Do not present focus as a purely offline action. No new requests needed for this story. |
| AI endpoints use server-side OpenRouter configuration. Goal generation asks for chapters and first-chapter checkpoints; structured endpoints collect JSON. | `src/features/goals/server/ai.ts:12-27`; `src/features/goals/server/generate.ts:69-161`; `src/features/goals/server/openrouter.ts:55-82` | Describe separation of model-authored content and deterministic schedule/state code. Do not promise a particular hosted model, uptime, cost or retention policy. |
| The app uses Next.js/React, TypeScript, Zustand and Tailwind; the separate introduction is built with Python and native CSS. | `package.json`; `site/build.py`; `site/redesign.py` | Technology story may name these actual foundations without making performance claims. |

## Inferences, labelled and limited

- The chapter/current-state design can be read as progressive disclosure: later structure remains visible while present work receives detail. This interpretation follows the types and transition code; it is not evidence about the founder's motives or measured user outcomes.
- Retaining goal/chapter/checkpoint references makes it possible to explain why a daily item exists. The public page can discuss this architectural consequence without promising universal task traceability after arbitrary imports/deletions.
- Separating content generation from date/order rules makes those rules inspectable. This is an engineering observation, not a claim that model output or planning estimates are correct.

## Unknown / not claimed

- Real-world productivity improvement, reduced anxiety, habit formation, scientific effectiveness, retention or engagement metrics.
- Author/founder motives beyond documented decisions; no invented origin story.
- Current deployed service credentials, model availability, charges, provider data retention and live end-to-end behavior. No network verification was performed in this research pass.
- Encryption, cloud sync, multi-user collaboration, external-calendar integration, a complete dependency graph, immutable events or a hard daily capacity guarantee.

## Conflicting or historical material

`docs/planning-model.md` is useful decision history but includes superseded sections. Its newer tree discussion and current source agree that daily one-off work is selected from checkpoint leaves; an older section still describes daily AI-generated content. Current source owns the public claim. Older November screenshot guides refer to removed window/calendar editing behavior and are not used as current evidence.

## Media provenance

The opening uses existing authentic captures only: desktop `chapters-current.png`, responsive phone `chapters-mobile.png`. Neither is edited. A CSS crop excludes unrelated lower-page/development chrome. The original earlier asset collection had an accidental automatic split request on an unspecified-duration task; its response was excluded and charge remains unverified, as preserved in `ASSET-INVENTORY.md`. This story pass made no new calls or app mutations. GIF assets remain in the repository as provenance/history but are not loaded or offered by the story page.

## Editorial outline

1. A single real app view and app entry establish the product.
2. Explain the chapter/checkpoint hierarchy and the retained link from a day's work to its goal, with one static semantic model figure.
3. Explain ordered daily selection, effort budgets, carryover and recurrence. State the limits of the scheduling model.
4. Explain local persistence/derived history and the actual AI/network boundary, with direct source references.

## Implementation outcome

The rebuilt story has exactly one `<img>` within `<main>` (the responsive authentic opening). Below it are reading columns, one static semantic domain figure, and source links. There are no walkthrough tabs, demo controls, forms, GIF loading or application/model requests. The retained historical GIF source is not referenced by the page.
