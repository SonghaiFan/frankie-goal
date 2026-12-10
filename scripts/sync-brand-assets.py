#!/usr/bin/env python3
"""Sync all Frankie Goal brand, favicon, PWA, README, GitHub, and Icon Composer assets.

Single source of truth:
  - docs/design/paddle-source.svg  (hand-cleaned Affinity Studio paddle without handle-hole whiskers)
  - public/brand-logo.svg          (handwritten Frankie signature + cleaned paddle lockup)

Outputs:
  - Icon Composer bundle: src-tauri/icons/AppIcon.icon/ + src-tauri/icons/icon-composer/
  - Compiled Apple icon assets: src-tauri/icons/Assets.car + src-tauri/icons/icon.icns
  - Tauri desktop icons (ICO, PNGs, Windows/iOS/Android)
  - Optical-size web SVGs, favicons (16/32/ICO), Apple touch icon, PWA 192/512 PNGs
  - Lockups (light/dark), GitHub brand assets, README icon assets, Tauri splash screen
"""

from __future__ import annotations

import json
import math
import re
import shutil
import subprocess
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.svgLib.path import parse_path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SOURCE_SVG = ROOT / "docs" / "design" / "paddle-source.svg"
BRAND_LOGO_SVG = ROOT / "public" / "brand-logo.svg"
ICTOOL = Path("/Applications/Icon Composer.app/Contents/Executables/ictool")

RED = "#D7282F"
INK = "#181917"
PAPER = "#F4F2EE"
WHITE = "#FFFFFF"


def mat_mul(m1: tuple[float, ...], m2: tuple[float, ...]) -> tuple[float, ...]:
    a1, b1, c1, d1, e1, f1 = m1
    a2, b2, c2, d2, e2, f2 = m2
    return (
        a1 * a2 + c1 * b2,
        b1 * a2 + d1 * b2,
        a1 * c2 + c1 * d2,
        b1 * c2 + d1 * d2,
        a1 * e2 + c1 * f2 + e1,
        b1 * e2 + d1 * f2 + f1,
    )


def parse_matrix(s: str | None) -> tuple[float, ...]:
    m = re.search(r"matrix\(([^)]+)\)", s or "")
    if not m:
        return (1.0, 0.0, 0.0, 1.0, 0.0, 0.0)
    vals = [float(x) for x in m.group(1).split(",")]
    return tuple(vals)


def fmt_num(v: float) -> str:
    s = f"{v:.2f}".rstrip("0").rstrip(".")
    return "0" if s == "-0" else s


def transform_path_d(d_str: str, mat: tuple[float, ...]) -> str:
    pen = SVGPathPen(None, ntos=fmt_num)
    parse_path(d_str, TransformPen(pen, mat))
    return pen.getCommands()


def bounds_of(d_strs: list[str], mat: tuple[float, ...]) -> tuple[float, float, float, float]:
    bp = BoundsPen(None)
    for d_str in d_strs:
        parse_path(d_str, TransformPen(bp, mat))
    assert bp.bounds is not None
    return bp.bounds


def extract_master_parts() -> dict[str, object]:
    """Extract exact Affinity Studio paths & subpaths without redrawing."""
    tree = ET.parse(SOURCE_SVG)
    root = tree.getroot()
    raw_paths: list[tuple[str, str, tuple[float, ...]]] = []

    def walk(el: ET.Element, mat: tuple[float, ...]) -> None:
        if el.get("transform"):
            mat = mat_mul(mat, parse_matrix(el.get("transform")))
        if el.tag.split("}")[-1] == "path":
            raw_paths.append((el.get("style", ""), el.get("d", ""), mat))
        for ch in el:
            walk(ch, mat)

    walk(root, (1.0, 0.0, 0.0, 1.0, 0.0, 0.0))
    if len(raw_paths) != 3:
        raise RuntimeError(f"Expected 3 paths in {SOURCE_SVG}, found {len(raw_paths)}")

    a_counter_d, a_counter_mat = raw_paths[0][1], raw_paths[0][2]
    paddle_d, paddle_mat = raw_paths[1][1], raw_paths[1][2]
    strap_d, strap_mat = raw_paths[2][1], raw_paths[2][2]

    # Split paddle compound path into its 5 subpaths:
    # 0: outer paddle silhouette (with clean handle-hole strap notch)
    # 1: G, 2: L, 3: heart, 4: A outer
    paddle_subs = [s.strip() for s in re.split(r"(?=M)", paddle_d.strip()) if s.strip()]
    if len(paddle_subs) != 5:
        raise RuntimeError(f"Expected 5 subpaths in paddle body, found {len(paddle_subs)}")

    # Compute overall bounds in canvas space
    pb = bounds_of([paddle_d], paddle_mat)
    sb = bounds_of([strap_d], strap_mat)
    overall = (
        min(pb[0], sb[0]),
        min(pb[1], sb[1]),
        max(pb[2], sb[2]),
        max(pb[3], sb[3]),
    )

    return {
        "a_counter": (a_counter_d, a_counter_mat),
        "paddle_subs": [(s, paddle_mat) for s in paddle_subs],
        "strap": (strap_d, strap_mat),
        "overall_bounds": overall,
    }


def make_fit_matrix(
    bounds: tuple[float, float, float, float],
    box: float = 256.0,
    envelope: float = 224.0,
    offset_y: float = 0.0,
) -> tuple[float, ...]:
    x0, y0, x1, y1 = bounds
    w = x1 - x0
    h = y1 - y0
    s = envelope / max(w, h)
    cx = (x0 + x1) / 2.0
    cy = (y0 + y1) / 2.0
    tx = box / 2.0 - cx * s
    ty = box / 2.0 - cy * s + offset_y
    return (s, 0.0, 0.0, s, tx, ty)


def build_variant_paths(parts: dict[str, object], variant: str, envelope: float) -> tuple[str, str]:
    """Return (paddle_compound_d, strap_d) normalized into 256x256."""
    overall = parts["overall_bounds"]
    paddle_subs = parts["paddle_subs"]
    a_counter_d, a_counter_mat = parts["a_counter"]
    strap_d, strap_mat = parts["strap"]

    if variant == "tiny":
        # Tiny 16px: silhouette only (outer paddle + clean notch) fitted generously
        outer_d, outer_mat = paddle_subs[0]
        outer_bounds = bounds_of([outer_d], outer_mat)
        fit = make_fit_matrix(outer_bounds, envelope=envelope)
        p_d = transform_path_d(outer_d, mat_mul(fit, outer_mat))
        return p_d, ""

    fit = make_fit_matrix(overall, envelope=envelope)

    if variant == "full":
        all_paddle = [
            transform_path_d(d_str, mat_mul(fit, m)) for d_str, m in paddle_subs
        ] + [transform_path_d(a_counter_d, mat_mul(fit, a_counter_mat))]
        s_d = transform_path_d(strap_d, mat_mul(fit, strap_mat))
        return "".join(all_paddle), s_d

    if variant == "small":
        # Small 24-47px: exact cleaned outer silhouette + enlarged centered heart knockout + strap.
        outer_d, outer_mat = paddle_subs[0]
        g_d, g_mat = paddle_subs[1]
        l_d, l_mat = paddle_subs[2]
        heart_d, heart_mat = paddle_subs[3]

        # Find center of lettering span (G..L) and heart center in normalized 256 space
        fit_paddle = mat_mul(fit, outer_mat)
        gl_bounds = bounds_of([g_d, l_d], fit_paddle)
        h_bounds = bounds_of([heart_d], fit_paddle)
        # Optical center of the blade sits slightly closer to the neck than raw G..L midpoint
        blade_cx = (gl_bounds[0] + gl_bounds[2]) / 2.0 - 5.5
        blade_cy = (gl_bounds[1] + gl_bounds[3]) / 2.0 + 2.0
        h_cx = (h_bounds[0] + h_bounds[2]) / 2.0
        h_cy = (h_bounds[1] + h_bounds[3]) / 2.0

        # Scale heart 1.48x about its center, then place at blade optical center
        k = 1.48
        heart_adjust = (k, 0.0, 0.0, k, blade_cx - h_cx * k, blade_cy - h_cy * k)

        outer_norm = transform_path_d(outer_d, fit_paddle)
        heart_norm = transform_path_d(heart_d, mat_mul(heart_adjust, fit_paddle))
        s_d = transform_path_d(strap_d, mat_mul(fit, strap_mat))
        return outer_norm + heart_norm, s_d

    raise ValueError(f"Unknown variant: {variant}")


def render_svg(
    elements: list[str],
    *,
    viewbox: str = "0 0 256 256",
    size: int | None = None,
    title: str | None = "Frankie Goal",
    bg: str | None = None,
    rx: int = 0,
) -> str:
    dims = f' width="{size}" height="{size}"' if size else ""
    aria = f' role="img" aria-label="{title}"' if title else ""
    title_el = f"<title>{title}</title>" if title else ""
    bg_el = ""
    if bg:
        rx_attr = f' rx="{rx}"' if rx else ""
        bg_el = f'<rect width="256" height="256"{rx_attr} fill="{bg}"/>'
    body = "".join(elements)
    return f'<svg xmlns="http://www.w3.org/2000/svg"{dims} viewBox="{viewbox}"{aria}>{title_el}{bg_el}{body}</svg>\n'


def path_el(d_str: str, fill: str, evenodd: bool = True) -> str:
    if not d_str:
        return ""
    fr = ' fill-rule="evenodd"' if evenodd else ""
    return f'<path d="{d_str}" fill="{fill}"{fr}/>'


def build_lockup_svgs() -> tuple[str, str]:
    """Generate clean light & dark lockup SVGs directly from public/brand-logo.svg."""
    raw = BRAND_LOGO_SVG.read_text("utf-8")
    # Light lockup: normalize stroke:black -> #181917 for palette consistency
    light = raw.replace("stroke:black;", f"stroke:{INK};")
    # Dark lockup: signature stroke -> #FFFFFF, strap fill -> #FFFFFF, keep paddle red #D7282F
    dark = raw.replace("stroke:black;", f"stroke:{WHITE};").replace(
        "fill:rgb(24,25,23);", f"fill:{WHITE};"
    )
    return light, dark


def run_cmd(args: list[str], cwd: Path = ROOT) -> None:
    res = subprocess.run(args, cwd=cwd, text=True, capture_output=True)
    if res.returncode != 0:
        raise RuntimeError(
            f"Command failed ({res.returncode}): {' '.join(args)}\n{res.stdout}\n{res.stderr}"
        )


def write_icon_composer_bundle(parts: dict[str, object]) -> None:
    """Create src-tauri/icons/AppIcon.icon and src-tauri/icons/icon-composer layers."""
    icons_dir = ROOT / "src-tauri" / "icons"
    composer_dir = icons_dir / "icon-composer"
    bundle_dir = icons_dir / "AppIcon.icon"
    assets_dir = bundle_dir / "Assets"

    composer_dir.mkdir(parents=True, exist_ok=True)
    assets_dir.mkdir(parents=True, exist_ok=True)

    # Optical sizing for macOS/iOS app icon canvas: ~82% span (210 of 256)
    paddle_d, strap_d = build_variant_paths(parts, "full", envelope=210.0)

    bg_svg = render_svg([], size=1024, title=None, bg=WHITE)
    paddle_svg = render_svg([path_el(paddle_d, RED)], size=1024, title=None)
    strap_light_svg = render_svg([path_el(strap_d, INK)], size=1024, title=None)
    strap_dark_svg = render_svg([path_el(strap_d, PAPER)], size=1024, title=None)

    (composer_dir / "01-background.svg").write_text(bg_svg, "utf-8")
    (composer_dir / "02-strap-light.svg").write_text(strap_light_svg, "utf-8")
    (composer_dir / "02-strap-dark.svg").write_text(strap_dark_svg, "utf-8")
    (composer_dir / "03-paddle.svg").write_text(paddle_svg, "utf-8")

    (assets_dir / "02-strap-light.svg").write_text(strap_light_svg, "utf-8")
    (assets_dir / "02-strap-dark.svg").write_text(strap_dark_svg, "utf-8")
    (assets_dir / "03-paddle.svg").write_text(paddle_svg, "utf-8")

    # Icon Composer document: top group first (paddle above strap)
    icon_json = {
        "fill-specializations": [
            {"value": "system-light"},
            {"appearance": "dark", "value": "system-dark"},
        ],
        "groups": [
            {
                "name": "Goal Paddle",
                "layers": [
                    {
                        "image-name": "03-paddle.svg",
                        "name": "03-paddle",
                        "glass": True,
                    }
                ],
                "lighting": "combined",
                "shadow": {"kind": "neutral", "opacity": 0.45},
                "specular": True,
            },
            {
                "name": "Hanging Strap",
                "layers": [
                    {
                        "image-name": "02-strap-light.svg",
                        "name": "02-strap-light",
                        "glass": True,
                        "hidden-specializations": [
                            {"value": False},
                            {"appearance": "dark", "value": True},
                        ],
                    },
                    {
                        "image-name": "02-strap-dark.svg",
                        "name": "02-strap-dark",
                        "glass": True,
                        "hidden-specializations": [
                            {"value": True},
                            {"appearance": "dark", "value": False},
                        ],
                    },
                ],
                "lighting": "combined",
                "shadow": {"kind": "neutral", "opacity": 0.35},
                "specular": True,
            },
        ],
        "supported-platforms": {
            "circles": ["watchOS"],
            "squares": "shared",
        },
    }
    (bundle_dir / "icon.json").write_text(json.dumps(icon_json, indent=2) + "\n", "utf-8")

    (composer_dir / "README.md").write_text(
        """# Frankie Goal · Icon Composer layers

Generated from `docs/design/paddle-source.svg` (the hand-cleaned Affinity Studio paddle without handle-hole whiskers). Run `npm run icons:sync` to regenerate.

- `01-background.svg`: opaque white canvas (`#FFFFFF`) for reference; `AppIcon.icon` uses `system-light` / `system-dark` fills natively.
- `02-strap-light.svg` / `02-strap-dark.svg`: hanging strap loop in ink `#181917` (light) and paper `#F4F2EE` (dark).
- `03-paddle.svg`: red `#D7282F` paddle blade with knocked-out `G♥AL` and clean strap notch.

Editable Icon Composer document: `../AppIcon.icon`.
Compiled macOS runtime assets: `../Assets.car` and `../icon.icns` (via `xcrun actool`).
""",
        "utf-8",
    )

    # Export preview PNGs and compile native macOS Assets.car + AppIcon.icns
    if ICTOOL.is_file():
        run_cmd(
            [
                str(ICTOOL),
                str(bundle_dir),
                "--export-image",
                "--output-file",
                str(icons_dir / "frankie-goal-app-icon.png"),
                "--platform",
                "macOS",
                "--rendition",
                "Default",
                "--width",
                "1024",
                "--height",
                "1024",
                "--scale",
                "1",
            ]
        )
        run_cmd(
            [
                str(ICTOOL),
                str(bundle_dir),
                "--export-image",
                "--output-file",
                str(icons_dir / "frankie-goal-app-icon-dark.png"),
                "--platform",
                "macOS",
                "--rendition",
                "Dark",
                "--width",
                "1024",
                "--height",
                "1024",
                "--scale",
                "1",
            ]
        )

    with tempfile.TemporaryDirectory(prefix="frankie-goal-actool-") as tmp:
        tmp_path = Path(tmp)
        run_cmd(
            [
                "xcrun",
                "actool",
                str(bundle_dir),
                "--compile",
                str(tmp_path),
                "--output-format",
                "human-readable-text",
                "--notices",
                "--warnings",
                "--errors",
                "--output-partial-info-plist",
                str(tmp_path / "Info.plist"),
                "--app-icon",
                "AppIcon",
                "--include-all-app-icons",
                "--enable-on-demand-resources",
                "NO",
                "--development-region",
                "en",
                "--target-device",
                "mac",
                "--minimum-deployment-target",
                "14.0",
                "--platform",
                "macosx",
            ]
        )
        shutil.copy2(tmp_path / "Assets.car", icons_dir / "Assets.car")
        shutil.copy2(tmp_path / "AppIcon.icns", icons_dir / "icon.icns")


def rasterize_svg_via_tauri(svg_path: Path, sizes: list[int], out_dir: Path) -> None:
    tauri_cli = ROOT / "node_modules" / "@tauri-apps" / "cli" / "tauri.js"
    args = [
        "node",
        str(tauri_cli),
        "icon",
        str(svg_path),
        "--output",
        str(out_dir),
    ]
    for s in sizes:
        args.extend(["--png", str(s)])
    run_cmd(args)


def update_splash_html(paddle_d: str, strap_d: str) -> None:
    splash_path = ROOT / "src-tauri" / "dist" / "index.html"
    inline_svg = (
        '<svg class="mark" viewBox="0 0 256 256" width="68" height="68" aria-hidden="true">'
        f'<path d="{paddle_d}" fill="{RED}" fill-rule="evenodd"/>'
        f'<path d="{strap_d}" fill="{INK}" fill-rule="evenodd"/>'
        "</svg>"
    )
    html = f"""<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Frankie Goal</title>
    <style>
      :root {{ color-scheme: light; }}
      html, body {{
        margin: 0;
        height: 100%;
        background: #f4f2ee;
        color: #181917;
        font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif;
        display: grid;
        place-items: center;
      }}
      .wrap {{
        display: grid;
        justify-items: center;
        gap: 12px;
      }}
      .mark {{
        animation: gentle-bob 1.5s ease-in-out infinite;
      }}
      p {{
        margin: 0;
        font-size: 13px;
        letter-spacing: 0.02em;
        color: rgba(24, 25, 23, 0.54);
      }}
      @keyframes gentle-bob {{
        0%, 100% {{ transform: translateY(0); opacity: 0.92; }}
        50% {{ transform: translateY(-3px); opacity: 1; }}
      }}
      @media (prefers-reduced-motion: reduce) {{
        .mark {{ animation: none; }}
      }}
    </style>
  </head>
  <body>
    <div class="wrap">
      {inline_svg}
      <p>正在启动 Frankie Goal…</p>
    </div>
  </body>
</html>
"""
    splash_path.write_text(html, "utf-8")


def main() -> None:
    parts = extract_master_parts()

    # Optical variants
    full_p, full_s = build_variant_paths(parts, "full", envelope=228.0)
    tile_p, tile_s = build_variant_paths(parts, "full", envelope=210.0)
    small_p, small_s = build_variant_paths(parts, "small", envelope=230.0)
    tiny_p, _ = build_variant_paths(parts, "tiny", envelope=234.0)

    pub = ROOT / "public"
    app_dir = ROOT / "src" / "app"
    gh = ROOT / ".github" / "brand"
    readme_assets = ROOT / "docs" / "readme" / "assets"
    icons_dir = ROOT / "src-tauri" / "icons"

    # 1. Core SVG symbols
    symbol_light = render_svg([path_el(full_p, RED), path_el(full_s, INK)])
    symbol_dark = render_svg([path_el(full_p, RED), path_el(full_s, WHITE)])
    symbol_mono = render_svg([path_el(full_p, INK), path_el(full_s, INK)])
    symbol_white = render_svg([path_el(full_p, WHITE), path_el(full_s, WHITE)])
    symbol_small = render_svg([path_el(small_p, RED), path_el(small_s, INK)])
    symbol_tiny = render_svg([path_el(tiny_p, RED)])

    app_icon_svg = render_svg([path_el(tile_p, RED), path_el(tile_s, INK)], bg=WHITE)
    favicon_svg = render_svg([path_el(small_p, RED), path_el(small_s, INK)], bg=WHITE, rx=32)
    favicon_tiny_svg = render_svg([path_el(tiny_p, RED)], bg=WHITE, rx=32)
    series_tile_svg = render_svg([path_el(small_p, RED), path_el(small_s, INK)], bg=WHITE, rx=36)

    (pub / "frankie-goal-symbol.svg").write_text(symbol_light, "utf-8")
    (pub / "frankie-goal-symbol-dark.svg").write_text(symbol_dark, "utf-8")
    (pub / "frankie-goal-symbol-mono.svg").write_text(symbol_mono, "utf-8")
    (pub / "frankie-goal-symbol-white.svg").write_text(symbol_white, "utf-8")
    (pub / "frankie-goal-symbol-small.svg").write_text(symbol_small, "utf-8")
    (pub / "frankie-goal-symbol-16.svg").write_text(symbol_tiny, "utf-8")
    (pub / "goal-icon.svg").write_text(symbol_light, "utf-8")
    (pub / "frankie-goal-app-icon.svg").write_text(app_icon_svg, "utf-8")
    (pub / "favicon.svg").write_text(favicon_svg, "utf-8")
    (app_dir / "icon.svg").write_text(favicon_svg, "utf-8")

    # 2. Lockups (light + dark from canonical brand-logo.svg)
    lockup_light, lockup_dark = build_lockup_svgs()
    (pub / "frankie-goal-lockup.svg").write_text(lockup_light, "utf-8")
    (pub / "frankie-goal-lockup-dark.svg").write_text(lockup_dark, "utf-8")

    # 3. GitHub & README brand assets
    (gh / "icon-light.svg").write_text(symbol_light, "utf-8")
    (gh / "icon-dark.svg").write_text(symbol_dark, "utf-8")
    (gh / "series" / "goal.svg").write_text(series_tile_svg, "utf-8")
    (readme_assets / "icon.svg").write_text(symbol_light, "utf-8")

    # 4. Rasterize web PNGs & multi-size ICO via Tauri's resvg rasterizer
    with tempfile.TemporaryDirectory(prefix="frankie-goal-icons-") as tmp:
        tmp_dir = Path(tmp)
        full_dir = tmp_dir / "full"
        small_dir = tmp_dir / "small"
        tiny_dir = tmp_dir / "tiny"
        full_dir.mkdir()
        small_dir.mkdir()
        tiny_dir.mkdir()

        tmp_app_svg = tmp_dir / "app-icon.svg"
        tmp_small_svg = tmp_dir / "favicon-small.svg"
        tmp_tiny_svg = tmp_dir / "favicon-tiny.svg"
        tmp_app_svg.write_text(app_icon_svg, "utf-8")
        tmp_small_svg.write_text(
            render_svg([path_el(small_p, RED), path_el(small_s, INK)], bg=WHITE), "utf-8"
        )
        tmp_tiny_svg.write_text(render_svg([path_el(tiny_p, RED)], bg=WHITE), "utf-8")

        rasterize_svg_via_tauri(tmp_app_svg, [512, 192, 180, 48], full_dir)
        rasterize_svg_via_tauri(tmp_small_svg, [32], small_dir)
        rasterize_svg_via_tauri(tmp_tiny_svg, [16], tiny_dir)

        shutil.copy2(full_dir / "512x512.png", pub / "icon-512.png")
        shutil.copy2(full_dir / "512x512.png", readme_assets / "icon.png")
        shutil.copy2(full_dir / "192x192.png", pub / "icon-192.png")
        shutil.copy2(full_dir / "180x180.png", pub / "apple-touch-icon.png")
        shutil.copy2(full_dir / "180x180.png", app_dir / "apple-icon.png")
        shutil.copy2(small_dir / "32x32.png", pub / "favicon-32.png")
        shutil.copy2(tiny_dir / "16x16.png", pub / "favicon-16.png")

        # Multi-resolution favicon.ico combining optical sizes (16 tiny, 32 small, 48 full)
        im16 = Image.open(tiny_dir / "16x16.png").convert("RGBA")
        im32 = Image.open(small_dir / "32x32.png").convert("RGBA")
        im48 = Image.open(full_dir / "48x48.png").convert("RGBA")
        im48.save(
            pub / "favicon.ico",
            format="ICO",
            sizes=[(48, 48), (32, 32), (16, 16)],
            append_images=[im32, im16],
        )
        shutil.copy2(pub / "favicon.ico", app_dir / "favicon.ico")

        # Generate full Tauri icon set (Windows/Linux/iOS/Android PNGs & ICO) from clean white-tile SVG
        tauri_cli = ROOT / "node_modules" / "@tauri-apps" / "cli" / "tauri.js"
        run_cmd(
            [
                "node",
                str(tauri_cli),
                "icon",
                str(tmp_app_svg),
                "--output",
                str(icons_dir),
                "--ios-color",
                "#FFFFFF",
            ]
        )

    # 5. Build Icon Composer bundle & overwrite icon.icns + Assets.car with native Apple actool build
    write_icon_composer_bundle(parts)

    # 6. Update Tauri splash screen with exact canonical paddle
    update_splash_html(full_p, full_s)

    print("Synced all Frankie Goal brand assets, favicons, and Icon Composer bundle.")


if __name__ == "__main__":
    main()
