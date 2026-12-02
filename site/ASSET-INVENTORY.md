# Landing asset inventory and design audit

Design read: product landing for actual app users, paddle-red action workspace, built with existing static Python/CSS pipeline.

Redesign: preserve brand, routes, bilingual content and functionality; recompose hero and evidence sections. DESIGN_VARIANCE 7, MOTION_INTENSITY 3, VISUAL_DENSITY 3. Motion is opt-in recorded interaction only.

Visual hammer: The existing paddle mark and current chapter-to-day interface.

## Collected actual media

| Source | Dimensions | Provenance |
| --- | --- | --- |
| `site/assets/calendar-current.png` | 1468 × 1247 | Existing real capture; see GUIDE.md for recipe and original date |
| `site/assets/chapters-current.png` | 1720 × 1224 | Current manual/bundled-data capture, 2026-12-02 |
| `site/assets/focus-current.png` | 1468 × 1247 | Existing real capture; see GUIDE.md for recipe and original date |
| `site/assets/home-2026-12.png` | 1720 × 1224 | Current manual/bundled-data capture, 2026-12-02 |
| `site/assets/home-current.png` | 1468 × 1247 | Existing real capture; see GUIDE.md for recipe and original date |
| `site/assets/next-current.png` | 1468 × 1247 | Existing real capture; see GUIDE.md for recipe and original date |
| `site/assets/plan-current.png` | 1720 × 1224 | Current manual/bundled-data capture, 2026-12-02 |
| `site/assets/planning-current.png` | 1468 × 1247 | Existing real capture; see GUIDE.md for recipe and original date |

## Icons and brand

Approved family signature: `docs/readme/assets/frankie.svg`. Product icons and lockups remain in public/ (native Brain: Design/Brand/). Reuse these originals, do not redraw the mark.

## Demonstration

New demo.gif samples actual manual goal creation and adding an explicitly 30-minute action. No generated AI answer is included.

## Structure and preservation

One claim and primary action, one large product screen, 3–4 visual value chapters, compact technical/storage details. Preserve canonical/alternate metadata, EN and zh/, navigation anchor targets, keyboard focus, and existing explanatory interactions.

## Source and freshness

Existing GUIDE.md and AUDIT.md map captures to owning app sources. Historical screenshots remain linked accurately; screen refresh never overwrites approved README banner assets.

Current source and live app now use Frankie Goal, chapter/level flow and paddle red (#D7282F). Old franklin-goal/capacity-planning copy is retired from visible landing. Fresh screenshots use explicitly marked manual examples.

Capture correction: opening the plan with an unspecified-duration manual task automatically initiated splitting. Navigated away, deleted that demo, excluded those frames/results; charge not verified. Subsequent capture uses explicit 30-minute manual task (canBreakDown returns false at ≤60min), with no AI result. Focus-start also calls a model, so it was not clicked. New sample removed after capture.

## Final capture/build checks

Bilingual static build succeeds. Local asset and anchor targets verified for both languages. Content-hashed CSS/JS references prevent stale prior landing assets. Initial and changed hash links expand ancestor guide details. Desktop/mobile/dark browser review performed through the shared hub.

`site/assets/demo.gif`: encoded from real browser interaction frames collected 2026-12-02 with ffmpeg palette optimization; 960px wide. Opt-in playback with still/reduced-motion fallback.

## Dedicated Goal pass: additional mobile evidence

`site/assets/chapters-mobile.png` (390 × 844) is a fresh actual local-app capture from 2026-12-02. The app ran at `127.0.0.1:8352`; the isolated browser origin had no existing goals. Created “演示：完成一个小作品集” through the explicit manual button, then added “演示：选出三个作品 30分钟” through the local add-checkpoint form. No Enter key was used in the goal-generation textarea; the plan route and focus action were never opened. Source handlers `manual()` and `addStep()` in `src/app/page.tsx` were inspected before the capture; both only update the local store. The source file is unmodified; CSS selects the useful chapter/checkpoint area and excludes development toolbar chrome. The local-only demo was removed after capture.

## Source-researched story pass

The current story uses only `chapters-current.png` and the responsive `chapters-mobile.png` as its single opening image. Other screenshots and GIFs remain historical source material, but the page does not reference or load them. `RESEARCH.md` records the exact feature-branch source revision and the difference between implementation notes, historical capture and live deployment. This story pass made no new app mutations, API requests or model calls. The earlier automatic-split incident above remains part of the provenance record.
