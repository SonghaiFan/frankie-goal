# Frankie Goal · Icon Composer layers

Generated from `docs/design/paddle-source.svg` (the hand-cleaned Affinity Studio paddle without handle-hole whiskers). Run `npm run icons:sync` to regenerate.

- `01-background.svg`: opaque white canvas (`#FFFFFF`) for reference; `AppIcon.icon` uses `system-light` / `system-dark` fills natively.
- `02-strap-light.svg` / `02-strap-dark.svg`: hanging strap loop in ink `#181917` (light) and paper `#F4F2EE` (dark).
- `03-paddle.svg`: red `#D7282F` paddle blade with knocked-out `G♥AL` and clean strap notch.

Editable Icon Composer document: `../AppIcon.icon`.
Compiled macOS runtime assets: `../Assets.car` and `../icon.icns` (via `xcrun actool`).
