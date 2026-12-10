# Frankie Goal branding

## Canonical paddle mark · 2026-12-09

All brand, favicon, PWA, README, GitHub, and macOS Icon Composer assets are generated from the single hand-cleaned Affinity Studio master (`docs/design/paddle-source.svg`, paired with the handwritten signature lockup `public/brand-logo.svg`). Compared to the earlier generated draft, the handle-hole notch cleanly removes the thin red circular edge slivers where the strap exits.

Regenerate every derived asset with:

```sh
npm run icons:sync
```

### Palette
- **Paddle red**: `#D7282F`
- **Ink (light surfaces)**: `#181917`
- **Paper (app background)**: `#F4F2EE`
- **White (dark surfaces & icon tile)**: `#FFFFFF`

### Optical sizes & asset map
- **Full mark (≥ 48 px)**: `public/frankie-goal-symbol.svg` (light), `-symbol-dark.svg` (dark), `-symbol-mono.svg` (ink), `-symbol-white.svg` (white), `public/goal-icon.svg`, `.github/brand/icon-light.svg`, `.github/brand/icon-dark.svg`, `docs/readme/assets/icon.svg`.
- **Small mark (24–47 px, heart-only blade)**: `public/frankie-goal-symbol-small.svg`, `public/favicon.svg`, `src/app/icon.svg`, `public/favicon-32.png`, `.github/brand/series/goal.svg`.
- **Tiny mark (≤ 23 px, silhouette only)**: `public/frankie-goal-symbol-16.svg`, `public/favicon-16.png` (and the 16 px frame in `favicon.ico`).
- **Lockups**: `public/brand-logo.svg` (in-app masthead), `public/frankie-goal-lockup.svg` (light), `public/frankie-goal-lockup-dark.svg` (dark).
- **App tiles & PWA**: `public/frankie-goal-app-icon.svg`, `public/apple-touch-icon.png`, `src/app/apple-icon.png`, `public/icon-192.png`, `public/icon-512.png`, `docs/readme/assets/icon.png`, `public/site.webmanifest` (`#F4F2EE` background, `#181917` theme).
- **Desktop / Apple Icon Composer**: `src-tauri/icons/AppIcon.icon` (two-group layered Liquid Glass icon with `system-light` / `system-dark` fills and adaptive ink/paper strap) + exported layers in `src-tauri/icons/icon-composer/`, compiled via `xcrun actool` into `src-tauri/icons/Assets.car` and `src-tauri/icons/icon.icns`.

## App style

The app follows the paddle: paper `#f4f2ee` background, ink `#181917` text, heavy tight headings, and paddle red `#D7282F` reserved for brand moments and primary actions. Cards carry a red left edge (`.paddle-card`). The paddle beats live in `src/components/Paddle.tsx` using `/frankie-goal-symbol.svg`.
