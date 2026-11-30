# Frankie Goal branding

Selected artwork installed 2026-11-27. Source: `visual-review/2026-11-25/icon-redesign/selected/goal/symbol.svg` (SHA256 `14e979bd6c36c530c7e87b0b7c81e5f9dde10e7ce22c1f740534c614b8ebe9b1`).

Use `/frankie-goal-lockup.svg` on light surfaces and `/frankie-goal-lockup-dark.svg` on dark surfaces. Original Frankie signature and outlined product lettering are retained. `/favicon.svg`, PNG/ICO, Apple touch icon and `site.webmanifest` share the app icon. Theme color: `#000000`. Cards remains unchanged; pending Werewolf Wi-Fi refinement is excluded. No deployment is implied.

## Paddle mark · 2026-11-30

The target symbol is replaced by an original flat paddle: diagonal red blade with "G♥AL" knocked out (the heart stands in for the O), round handle hole, and a hanging strap. Generator: `visual-review/2026-11-30/goal-paddle/build.py` (`--apply` rewrites the files below).

- Accent red `#D7282F` on the paddle; strap is ink `#181917` on light surfaces, white on dark. Lettering is a transparent knockout, so it takes the background colour.
- `frankie-goal-symbol.svg` (light) / `-symbol-dark.svg` (dark): full mark, use at 48 px and up.
- `frankie-goal-symbol-small.svg`: heart instead of lettering, 24–47 px (favicon.svg, series strip).
- `frankie-goal-symbol-16.svg`: chunky silhouette with hole, no strap, 23 px and below (favicon-16, ICO 16).
- `frankie-goal-symbol-mono.svg` / `-symbol-white.svg`: one-colour ink / white.
- App icon, Apple touch icon and 192/512 PNGs: full mark on a white tile.

## App style · 2026-11-30

The app now follows the paddle: paper `#f4f2ee` background, ink `#181917` text, heavy tight headings, and paddle red only on brand moments and the one primary action (AI 拆解目标, 先做 5 分钟 / 这项已完成). Cards carry a red left edge (`.paddle-card`). Copy leans on the 拍板 pun with light, self-aimed dark humour; the paddle swats procrastination, never the user.

The paddle beats live in `src/components/Paddle.tsx`: swat + 「啪！」 on starting, a G♥AL stamp on completion, the paddle hanging up on 今天先到这里. Each beat is one quip in a polite live region, never blocks the flow, and is static under reduced motion. The nav shows today's swat count (local only).

## Contextual presentation · 2026-11-27

The application’s existing typography and layout take priority. Keep native product lettering, the original Frankie signature where it already belongs, and the selected app icon for favicon/home-screen use. Do not replace in-app headings with the generic outlined family lockup when the styles conflict. The stored lockups are optional standalone brand assets, not mandatory header components. Introduction pages retain their own existing typography.
