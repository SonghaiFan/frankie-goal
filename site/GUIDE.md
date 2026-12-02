# Frankie Goal story maintenance

The introduction is a separate static story page. English is `/`, Chinese is `/zh/`. The current pass is source-led editorial content, with one genuine app visual opening and one app action. It does not recreate the app's operation.

## Build

```sh
python3 site/build.py --out _site
python3 -m http.server 8352 --bind 127.0.0.1 --directory _site
```

The existing Pages workflow publishes `_site`. No app runtime or model configuration is needed for this build.

## Sources of truth

- `RESEARCH.md`: confirmed / inference / unknown ledger, exact owning branch/revision and provenance boundaries. Research this first when runtime behavior changes.
- `redesign.py`: current EN/Chinese story copy, accessible static figure, one-image opening, source excerpt emission and metadata.
- `landing.css`: reading layout, product image crop, responsive/dark/reduced-motion/focus states.
- `DESIGN.md`: independent design rationale.
- `project.json`: actual app, repository and Pages URLs.
- `build.py`: existing bilingual metadata, approved assets and family navigation; applies the story renderer afterward.

`content.json` and `style.css` are historical compatibility inputs to the original renderer. They are not the current visible article. `landing.json` / `landing.js` belong to the prior walkthrough design and are not loaded by the story.

## Source excerpts

The researched implementation is on `feat/day-by-day-chapters`, currently pinned by `RESEARCH_REVISION` in `redesign.py`. The source is not assumed to exist on `main`, and no unverified remote commit is linked. The builder reads selected code from the pinned local Git object and emits inert `sources/{model,planning,state,ai}.txt`. These contain implementation code only, with no environment file or user data. Before changing the revision, recheck every claim and excerpt against the new owning source.

## Media

The opening references `site/assets/chapters-current.png` (1720×1224) and responsive `chapters-mobile.png` (390×844). Both are authentic earlier manual examples; the caption gives their capture date. The original images remain unmodified; CSS crops away unrelated lower-page/development chrome. Retain approved `docs/readme/assets/frankie.svg` and `public/` product assets.

There is exactly one `main img`. Do not add a screenshot gallery, embedded app, walkthrough tabs, sample task controls or GIF playback below the opening. Existing GIF/capture assets remain provenance/history and are not referenced by the article.

See `ASSET-INVENTORY.md` for original capture recipes and the preserved accidental automatic split request from an earlier capture pass. This source-research story pass does not create/schedule tasks, start focus actions, open the app runtime, or trigger APIs/models. Source inspection is sufficient.

## Review

Build both routes; inspect 1440px desktop and 390/320px phones, light/dark and reduced-motion preferences. Check one main image, zero demo controls, all local source links, app URL, keyboard focus and `#workflow` / `#planning` / `#screens` / `#start` / `#use`. Canonical metadata and language alternates stay aligned. Keep runtime source and unrelated changes untouched. No publication is implied by a successful local build.
