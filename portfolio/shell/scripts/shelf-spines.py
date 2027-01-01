#!/usr/bin/env python3
"""Bake the slim /shelf/ film spines to portfolio/shell/public/shelf/spines/<slug>.webp.

Implements the round-67 SPINE recipe (case 22x216 CSS px, baked at 3x = 66x648 WebP q82):

  * Background: full-height strip cut from the local 342x513 poster poster at the
    case ratio (66:648), scored across 1% horizontal steps: calmest 40% by edge
    energy in the title zone (y 42-174 CSS), then most colour and closest to the
    poster's main colours, avoiding near-black strips when a lighter one exists.
    Gaussian blur (sigma 15 at bake scale), title-zone 45% blend towards the zone
    mean with 20 CSS px soft ends, OKLCH chroma x1.15 (max), OKLCH L floor 0.22
    (B&W posters stay neutral), plastic highlight/edge, #0D0D0F case frame
    (1px sides, 2px top, 3px bottom CSS) and a left outer hairline.
  * Title: rotated 90 degrees clockwise (reads top to bottom), centred at y=108
    CSS. Optical area sizing: with a = length / thickness,
        thickness = min(11, sqrt(AREA_K / a)) CSS px,
        length    = a * thickness, capped at 132 CSS px,
    rejected if thickness < 6.5 CSS px (so usable a is roughly 4..20.3).
    Source order (automatic): (1) English / no-language one-line logo a >= 4;
    (2) stacked English / no-language logo split at clear empty rows and re-set
    on one line keeping the lines' relative heights; (3) baked type. A verified
    original-language Latin variant (or any forced variant) is used through the
    overrides file's `candidate` key, because the logo manifest has no
    original_language field and auto-picking translations (Czech, Portuguese,
    Turkish, French...) produced wrong-language spines.
    Rejected: solid badges (alpha fill > 72%), taglines / credit lines, tiny
    unreadable logos.
  * Baked type: uppercase, 9.5-10.5 CSS px, tracking 0.04em, same 132 CSS cap,
    subtitle shortened before shrinking, never below 9 CSS px. Libre Caslon
    Text before 1960, Jost Medium from 1960. Long titles that still do not fit
    at 9px wrap into two vertical lines at 9px (width stays inside the case).
  * Ink: the logo's own colour when >= 85% of opaque pixels share one hue and it
    passes 4.5:1, otherwise #F3EEE2 or #14110E whichever contrasts more against
    the worst 5% luminance of the background under the title and year zones.
    If neither reaches 4.5:1 the strip lightness in those zones is shifted until
    one does. The chosen ink is asserted at >= 4.5:1 for every spine.
  * Year: upright 4 digits at y=204 CSS, 9 CSS px Sofia Sans Extra Condensed,
    same ink, baked into the image. Liked dot / paper slip are page CSS.

Fonts are read from the gitignored build cache
`portfolio/probes/shelf-spine-fonts/` (sofia-sans-extra-condensed.ttf converted
from the public woff2 with fontTools; LibreCaslonText.ttf and Jost.ttf are the
OFL variable TTFs from google/fonts). Raw logos are read from the gitignored
`portfolio/probes/shelf-logos-cache/` manifest cache; nothing raw ships.

Overrides: `portfolio/shell/scripts/shelf-spines-overrides.json`

    {
      "overrides": {
        "<slug>": {
          "candidate": 1,        // optional int: manifest candidate index to use
          "strip": 0.42,         // optional float 0..1: strip position across poster
          "ink": "#F3EEE2",      // optional "#rrggbb": force title+year ink
          "forceType": true,     // optional bool: skip logos, use baked type
          "title": "Short Name"  // optional str: text for baked type only
        }
      }
    }

Only overrides that are genuinely needed are kept in this file. `strip` is a
fraction of the available horizontal travel (0 = left edge, 1 = right edge).
"candidate" forces the manifest variant; if it fails the logo rules the spine
falls back to baked type. "ink" is still contrast-checked (background zones
shift if needed).

Placeholders: `portfolio/shell/scripts/shelf-spine-placeholders.json` (and the
`films` map of `shelf-spine-colors.json`, kept valid for the current generator)
are written on --all: films maps slug -> one of the 16 existing swatch ids
(0-9,a-f; nearest weighted-RGB swatch to the mean colour of the final baked
strip background, excluding frame/lettering). Format:

    {"_notice": "...", "swatches": [...16 as before...], "films": {"slug": "a", ...}}

`swatches` keeps the 16 archival jacket swatches (id/name/family/bg/fg/contrast)
so consumers can keep validating contrast; `films` is the placeholder mapping.
NOTE: rerunning shelf-spine-colors.py regenerates its old poster-hue mapping and
overwrites shelf-spine-colors.json; consume shelf-spine-placeholders.json (or do
not rerun the old palette script) once the spines are mounted.

Usage:
    python3 portfolio/shell/scripts/shelf-spines.py --pilot [--qa-dir DIR]
    python3 portfolio/shell/scripts/shelf-spines.py --slug parasite-2019 ...
    python3 portfolio/shell/scripts/shelf-spines.py --all [--qa-dir DIR]
    python3 portfolio/shell/scripts/shelf-spines.py --sheets [--qa-dir DIR]

Requires Python 3 + Pillow + numpy (system Python has both).
"""
from __future__ import annotations

import argparse
import json
import math
import sys
import time
import warnings
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

Image.MAX_IMAGE_PIXELS = None
warnings.filterwarnings("ignore", category=Image.DecompressionBombWarning)

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
SHELF = HERE.parent / "public" / "shelf"
POSTERS = SHELF / "posters"
OUT_DIR = SHELF / "spines"
FONT_CACHE = ROOT / "portfolio" / "probes" / "shelf-spine-fonts"
LOGOS_JSON = HERE / "shelf-logo-candidates.json"
POSTERS_JSON = HERE / "shelf-posters.json"
OVERRIDES_JSON = HERE / "shelf-spines-overrides.json"
PLACEHOLDERS_JSON = HERE / "shelf-spine-placeholders.json"
COLORS_JSON = HERE / "shelf-spine-colors.json"
DEFAULT_QA_DIR = ROOT / "portfolio" / "probes" / "shelf-spines-qa"

# --- Geometry (CSS px -> bake px at 3x) -------------------------------------
SCALE = 3
W, H = 22 * SCALE, 216 * SCALE  # 66 x 648
FRAME_SIDE, FRAME_TOP, FRAME_BOTTOM = 1 * SCALE, 2 * SCALE, 3 * SCALE
TITLE_Y = 108 * SCALE  # 324
YEAR_Y = 204 * SCALE  # 612
TITLE_ZONE_CSS = (42, 174)
TITLE_ZONE = (TITLE_ZONE_CSS[0] * SCALE, TITLE_ZONE_CSS[1] * SCALE)  # 126..522
ZONE_SOFT = 20 * SCALE  # 60
ZONE_BLEND = 0.45

AREA_K = 850.0  # optical area constant (owner: lower to 720 if titles feel loud)
MAX_THICK_CSS = 11.0
MAX_LEN_CSS = 132.0
MIN_THICK_CSS = 6.5
MIN_ASPECT = 4.0
FILL_MAX = 0.72

BLUR_SIGMA = 15.0  # bake px (~5 CSS px); brief allows 10..18
CHROMA_GAIN = 1.15
L_FLOOR = 0.22
NEUTRAL_CHROMA = 0.020  # poster mean OKLCH chroma below this = B&W (stay neutral)

PAPER_HEX = "#F3EEE2"
DARK_HEX = "#14110E"
PAPER_RGB = (243, 238, 226)
DARK_RGB = (20, 17, 14)
FRAME_RGB = np.array([13, 13, 15], dtype=np.float64) / 255.0

# Contrast zones in bake pixels (inside the frame): title zone + year zone.
TITLE_RECT = (6, 60, TITLE_ZONE[0], TITLE_ZONE[1])
YEAR_RECT = (9, 57, 592, 632)

# 16 placeholder swatches (must stay identical to shelf-spine-colors.json).
SWATCHES = [
    {"id": "0", "name": "oxblood", "family": "deep", "bg": "#4A2024", "fg": "#ECE6DA"},
    {"id": "1", "name": "forest", "family": "deep", "bg": "#22382C", "fg": "#ECE6DA"},
    {"id": "2", "name": "navy", "family": "deep", "bg": "#1E2A42", "fg": "#ECE6DA"},
    {"id": "3", "name": "charcoal", "family": "deep", "bg": "#2C2925", "fg": "#ECE6DA"},
    {"id": "4", "name": "bottle teal", "family": "deep", "bg": "#17393A", "fg": "#ECE6DA"},
    {"id": "5", "name": "plum", "family": "deep", "bg": "#3A2338", "fg": "#ECE6DA"},
    {"id": "6", "name": "olive", "family": "deep", "bg": "#3C3920", "fg": "#ECE6DA"},
    {"id": "7", "name": "rust", "family": "deep", "bg": "#4D2B1E", "fg": "#ECE6DA"},
    {"id": "8", "name": "slate", "family": "deep", "bg": "#27333F", "fg": "#ECE6DA"},
    {"id": "9", "name": "dusty blue", "family": "cloth", "bg": "#8C9BA6", "fg": "#181512"},
    {"id": "a", "name": "sage", "family": "cloth", "bg": "#929B80", "fg": "#181512"},
    {"id": "b", "name": "terracotta", "family": "cloth", "bg": "#BC8A6C", "fg": "#181512"},
    {"id": "c", "name": "ochre", "family": "cloth", "bg": "#B39A63", "fg": "#181512"},
    {"id": "d", "name": "cream linen", "family": "linen", "bg": "#E4D8BE", "fg": "#181512"},
    {"id": "e", "name": "sand linen", "family": "linen", "bg": "#D2BE9B", "fg": "#181512"},
    {"id": "f", "name": "flax", "family": "linen", "bg": "#C8BFAC", "fg": "#181512"},
]

NON_LATIN_LANGS = {
    "zh", "zh-cn", "zh-tw", "ja", "ko", "ru", "uk", "be", "bg", "sr", "mk", "kk",
    "ky", "mn", "he", "ar", "fa", "ur", "ps", "el", "hi", "bn", "pa", "gu", "mr",
    "ta", "te", "kn", "ml", "si", "ne", "th", "lo", "km", "my", "ka", "hy", "am",
    "ti", "om", "yi", "dv", "ug", "bo", "dz",
}
ENGLISH_LANGS = {None, "", "en", "xx", "unknown"}

PILOT_SLUGS = [
    # 10 with logos already fetched
    "parasite-2019", "pulp-fiction", "la-la-land", "the-grand-budapest-hotel",
    "alien", "interstellar", "get-out-2017", "moonlight-2016",
    "blade-runner-2049", "hereditary",
    # dark, pale, B&W, stacked-logo, very long title, no-logo, solid
    "the-monkey-2025", "the-lighthouse-2019", "persona", "adaptation",
    "where-the-white-cranes-dance-2024", "bummer", "the-witch-2015",
    "home-alone-2-lost-in-new-york", "uzumaki", "la-haine",
    "2046", "atomic-blonde", "500-days-of-summer",
    "demon-slayer-kimetsu-no-yaiba-the-movie-mugen",
]


# ============================================================================
# Colour science
# ============================================================================

def srgb_to_linear(c: np.ndarray) -> np.ndarray:
    c = np.asarray(c, dtype=np.float64)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(c: np.ndarray) -> np.ndarray:
    c = np.clip(np.asarray(c, dtype=np.float64), 0.0, 1.0)
    return np.where(c <= 0.0031308, 12.92 * c, 1.055 * np.power(c, 1 / 2.4) - 0.055)


def srgb_to_oklab(rgb: np.ndarray) -> np.ndarray:
    """rgb: (..., 3) in 0..1 sRGB -> OKLab (L, a, b)."""
    lin = srgb_to_linear(rgb)
    r, g, b = lin[..., 0], lin[..., 1], lin[..., 2]
    l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
    m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
    s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
    l_ = np.cbrt(l)
    m_ = np.cbrt(m)
    s_ = np.cbrt(s)
    L = 0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_
    a = 1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_
    bb = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_
    return np.stack([L, a, bb], axis=-1)


def oklab_to_srgb(lab: np.ndarray) -> np.ndarray:
    L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
    l_ = L + 0.3963377774 * a + 0.2158037573 * b
    m_ = L - 0.1055613458 * a - 0.0638541728 * b
    s_ = L - 0.0894841775 * a - 1.2914855480 * b
    l = l_ * l_ * l_
    m = m_ * m_ * m_
    s = s_ * s_ * s_
    r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
    g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
    bb = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
    return linear_to_srgb(np.stack([r, g, bb], axis=-1))


def wcag_luminance(rgb: np.ndarray) -> np.ndarray:
    """rgb (...,3) in 0..1 sRGB -> WCAG relative luminance."""
    lin = srgb_to_linear(rgb)
    return 0.2126 * lin[..., 0] + 0.7152 * lin[..., 1] + 0.0722 * lin[..., 2]


def contrast_ratio(l1: float, l2: float) -> float:
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


def hex_to_rgb(value: str) -> tuple[int, int, int]:
    value = value.strip().lstrip("#")
    return int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16)


def rgb_to_hex(rgb) -> str:
    return "#%02X%02X%02X" % tuple(int(round(max(0, min(255, c)))) for c in rgb)


def smoothstep(t: np.ndarray) -> np.ndarray:
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


# ============================================================================
# Poster analysis and background
# ============================================================================

def main_colours_oklab(lab: np.ndarray, k: int = 4) -> np.ndarray:
    """Deterministic small k-means over a coarse grid of poster OKLab pixels."""
    Hh, Ww = lab.shape[:2]
    gy, gx = 9, 6
    ys = np.linspace(0, Hh, gy + 1).astype(int)
    xs = np.linspace(0, Ww, gx + 1).astype(int)
    cells = []
    for iy in range(gy):
        for ix in range(gx):
            block = lab[ys[iy]:ys[iy + 1], xs[ix]:xs[ix + 1]]
            if block.size:
                cells.append(block.reshape(-1, 3).mean(axis=0))
    pts = np.stack(cells)  # (54,3)
    idx = np.unique(np.linspace(0, len(pts) - 1, k).astype(int))
    centroids = pts[idx].copy()
    kk = len(centroids)
    for _ in range(16):
        d2 = ((pts[:, None, :] - centroids[None, :, :]) ** 2).sum(axis=2)
        labels = d2.argmin(axis=1)
        new = centroids.copy()
        for j in range(kk):
            sel = pts[labels == j]
            if len(sel):
                new[j] = sel.mean(axis=0)
        if np.allclose(new, centroids, atol=1e-6):
            break
        centroids = new
    d2 = ((pts[:, None, :] - centroids[None, :, :]) ** 2).sum(axis=2)
    labels = d2.argmin(axis=1)
    weights = np.array([(labels == j).mean() for j in range(kk)])
    keep = weights >= 0.05
    if keep.any():
        centroids = centroids[keep]
        weights = weights[keep]
    return centroids, weights


def choose_strip(poster_lab: np.ndarray, poster_ok: np.ndarray, neutral: bool) -> tuple[int, dict]:
    """Score 1% horizontal steps of the full-height strip; return (x, info)."""
    Hp, Wp = poster_lab.shape[:2]
    cw = int(round(Hp * W / H))  # ~52 px for the 342x513 poster
    max_x = Wp - cw
    L = poster_lab[..., 0]
    C = np.hypot(poster_lab[..., 1], poster_lab[..., 2])
    # Title-zone rows mapped back onto the poster.
    rz0 = int(round(TITLE_ZONE_CSS[0] / 216.0 * Hp))
    rz1 = int(round(TITLE_ZONE_CSS[1] / 216.0 * Hp))
    centroids, _ = main_colours_oklab(poster_lab)

    cands = []
    for i in range(101):
        x = int(round(i / 100.0 * max_x))
        cropL = L[:, x:x + cw]
        # Edge energy in the title zone (horizontal + vertical luminance gradients).
        z = cropL[rz0:rz1]
        ex = np.abs(np.diff(z, axis=1)).mean() if z.shape[1] > 1 else 0.0
        ey = np.abs(np.diff(z, axis=0)).mean() if z.shape[0] > 1 else 0.0
        edge = float(ex + ey)
        cropLab = poster_lab[:, x:x + cw]
        mean_lab = cropLab.reshape(-1, 3).mean(axis=0)
        chroma = float(C[:, x:x + cw].mean())
        mean_l = float(cropL.mean())
        dist = float(np.sqrt(((centroids - mean_lab) ** 2).sum(axis=1)).min())
        # colour concentration: share of pixels with noticeable chroma
        vivid = float((C[:, x:x + cw] > 0.04).mean())
        cands.append({
            "i": i, "x": x, "edge": edge, "chroma": chroma, "dist": dist,
            "mean_l": mean_l, "vivid": vivid,
            "near_black": mean_l < 0.13,
        })

    calm_order = sorted(range(len(cands)), key=lambda j: (cands[j]["edge"], cands[j]["i"]))
    n_calm = max(1, int(math.ceil(0.40 * len(cands))))
    calm = [cands[j] for j in calm_order[:n_calm]]

    nonblack = [c for c in calm if not c["near_black"]]
    pool = nonblack if nonblack else calm

    chromas = np.array([c["chroma"] for c in pool])
    dists = np.array([c["dist"] for c in pool])
    c_norm = (chromas - chromas.min()) / (chromas.max() - chromas.min() + 1e-9)
    d_norm = (dists - dists.min()) / (dists.max() - dists.min() + 1e-9)
    if neutral:
        scores = 1.0 - d_norm
    else:
        scores = 0.55 * c_norm + 0.45 * (1.0 - d_norm)
    best_j = int(np.argmax(scores))
    best = pool[best_j]
    info = {
        "strip_pct": best["i"], "strip_x": best["x"],
        "edge": round(best["edge"], 5), "chroma": round(best["chroma"], 4),
        "main_dist": round(best["dist"], 4), "mean_l": round(best["mean_l"], 4),
        "calm_count": n_calm, "near_black_pool": len(nonblack) == 0,
        "neutral": neutral,
    }
    return best["x"], info


def render_background(slug: str, override: dict | None, poster_cache: dict | None = None) -> dict:
    """Return background strip, base info, poster meta and layout helpers."""
    override = override or {}
    poster_path = POSTERS / f"{slug}.jpg"
    with Image.open(poster_path) as im:
        poster = im.convert("RGB")
    poster_np = np.asarray(poster, dtype=np.float64) / 255.0
    poster_lab = srgb_to_oklab(poster_np)
    mean_chroma = float(np.hypot(poster_lab[..., 1], poster_lab[..., 2]).mean())
    neutral = mean_chroma < NEUTRAL_CHROMA

    Hp, Wp = poster_np.shape[:2]
    cw = int(round(Hp * W / H))
    max_x = Wp - cw
    if "strip" in override and override["strip"] is not None:
        frac = float(override["strip"])
        if not (0.0 <= frac <= 1.0):
            raise ValueError(f"{slug}: override strip must be in 0..1, got {frac!r}")
        x = int(round(frac * max_x))
        strip_info = {"strip_pct": int(round(frac * 100)), "strip_x": x, "override": True}
    else:
        x, strip_info = choose_strip(poster_lab, None, neutral)

    crop = poster.crop((x, 0, x + cw, Hp)).resize((W, H), Image.LANCZOS)
    blurred = crop.filter(ImageFilter.GaussianBlur(radius=BLUR_SIGMA))
    arr = np.asarray(blurred, dtype=np.float64) / 255.0

    # Title-zone blend towards its own mean colour, 45%, 20 CSS px soft ends.
    y0, y1 = TITLE_ZONE
    zone_mean = arr[y0:y1].reshape(-1, 3).mean(axis=0)
    ys = np.arange(H, dtype=np.float64)
    w = np.zeros(H, dtype=np.float64)
    soft = float(ZONE_SOFT)
    top = (ys >= y0) & (ys < y0 + soft)
    mid = (ys >= y0 + soft) & (ys <= y1 - soft)
    bot = (ys > y1 - soft) & (ys <= y1)
    w[top] = ZONE_BLEND * smoothstep((ys[top] - y0) / soft)
    w[mid] = ZONE_BLEND
    w[bot] = ZONE_BLEND * smoothstep((y1 - ys[bot]) / soft)
    arr = arr * (1.0 - w[:, None, None]) + zone_mean[None, None, :] * w[:, None, None]

    # Tone: chroma x1.15 (B&W stays neutral), OKLCH L floor 0.22.
    lab = srgb_to_oklab(arr)
    if neutral:
        lab[..., 1] = 0.0
        lab[..., 2] = 0.0
    else:
        lab[..., 1] *= CHROMA_GAIN
        lab[..., 2] *= CHROMA_GAIN
    lab[..., 0] = np.maximum(lab[..., 0], L_FLOOR)
    strip_arr = oklab_to_srgb(lab)

    info = {
        "poster_neutral": neutral,
        "poster_mean_chroma": round(mean_chroma, 4),
        "strip": {**strip_info},
    }
    return {"strip_arr": strip_arr, "info": info, "poster_path": poster_path}


def apply_lightness_shift(strip_arr: np.ndarray, delta: float, mask: np.ndarray) -> np.ndarray:
    lab = srgb_to_oklab(strip_arr)
    lab[..., 0] = np.clip(lab[..., 0] + delta * mask, 0.0, 1.0)
    return oklab_to_srgb(lab)


def zone_mask() -> np.ndarray:
    """Feathered mask covering the title zone (full width) and year zone."""
    ys = np.arange(H, dtype=np.float64)
    m = np.zeros(H, dtype=np.float64)
    y0, y1 = TITLE_ZONE
    soft = float(ZONE_SOFT)
    # Full weight over title zone; feather 60 px outside/inside so no seam shows.
    top = (ys >= y0 - soft) & (ys < y0)
    inner_top = (ys >= y0) & (ys < y0 + soft)
    core = (ys >= y0 + soft) & (ys <= y1 - soft)
    inner_bot = (ys > y1 - soft) & (ys <= y1)
    bot = (ys > y1) & (ys <= y1 + soft)
    m[top] = smoothstep((ys[top] - (y0 - soft)) / soft)
    m[inner_top] = 1.0
    m[core] = 1.0
    m[inner_bot] = 1.0
    m[bot] = 1.0 - smoothstep((ys[bot] - y1) / soft)
    full = np.repeat(m[:, None], W, axis=1)
    # Year zone: solid band around the year with a short feather.
    yc = YEAR_Y
    half = 26.0
    feather = 16.0
    ym = np.zeros(H, dtype=np.float64)
    ymask = (ys >= yc - half - feather) & (ys <= yc + half + feather)
    t = (ys[ymask] - (yc - half - feather)) / feather
    up = smoothstep(t)
    t2 = ((yc + half + feather) - ys[ymask]) / feather
    down = smoothstep(t2)
    ym[ymask] = np.minimum(up, down)
    ymask2 = (ys >= yc - half) & (ys <= yc + half)
    ym[ymask2] = 1.0
    full = np.maximum(full, np.repeat(ym[:, None], W, axis=1))
    return full


def finalize_background(strip_arr: np.ndarray) -> np.ndarray:
    """Apply plastic overlays, case frame and left hairline to content strip."""
    arr = strip_arr.copy()

    # Left highlight ~2 CSS px (~4 CSS px from left edge = bake x 12..17),
    # white 14%, fading out at both ends.
    hl_w = 2 * SCALE  # 6 px
    hl_x0 = 4 * SCALE  # 12
    ys = np.arange(H, dtype=np.float64)
    fade = 32.0
    vfade = np.minimum(smoothstep(ys / fade), smoothstep((H - 1 - ys) / fade))
    # soft horizontal shoulders (1 px feather)
    xs = np.arange(W, dtype=np.float64)
    xprof = np.clip((xs - hl_x0 + 1) / 2.0, 0, 1) * np.clip((hl_x0 + hl_w - xs) / 2.0, 0, 1)
    ha = 0.14 * vfade[:, None] * xprof[None, :]
    arr = arr * (1.0 - ha[:, :, None]) + ha[:, :, None]

    # Right inner edge 3 CSS px black 28% (x 54..62).
    x0 = W - FRAME_SIDE - 3 * SCALE  # 54
    arr[:, x0:W - FRAME_SIDE, :] *= (1.0 - 0.28)

    # Case frame #0D0D0F: 1px sides, 2px top, 3px bottom CSS.
    arr[:FRAME_TOP, :, :] = FRAME_RGB
    arr[H - FRAME_BOTTOM:, :, :] = FRAME_RGB
    arr[:, :FRAME_SIDE, :] = FRAME_RGB
    arr[:, W - FRAME_SIDE:, :] = FRAME_RGB

    # Left outer hairline white 10% (over the frame edge).
    hair_w = SCALE  # 1 CSS px
    arr[:, :hair_w, :] = arr[:, :hair_w, :] * 0.90 + 0.10
    return np.clip(arr, 0.0, 1.0)


# ============================================================================
# Logo analysis and selection
# ============================================================================

_ASSET_CACHE: dict[str, dict] = {}


def load_rgba(path: Path) -> np.ndarray:
    with Image.open(path) as im:
        im = im.convert("RGBA")
        # Avoid massive working arrays for a couple of 30k-px wide logos.
        if im.width * im.height > 24_000_000:
            im.thumbnail((3000, 3000), Image.LANCZOS)
        return np.asarray(im)


def find_lines(alpha: np.ndarray) -> tuple[list[tuple[int, int]], list[tuple[int, int]]]:
    """Row bands with ink, merging stylistic cuts; returns (lines, ignored_noise)."""
    Hh, Ww = alpha.shape
    rows = (alpha > 32).any(axis=1)
    runs = []
    start = None
    for i, v in enumerate(rows):
        if v and start is None:
            start = i
        elif not v and start is not None:
            runs.append([start, i])
            start = None
    if start is not None:
        runs.append([start, Hh])
    merged = []
    for r in runs:
        if merged and r[0] - merged[-1][1] <= 0.03 * Hh:
            merged[-1][1] = r[1]
        else:
            merged.append(r)
    lines = []
    noise = []
    for a, b in merged:
        h = b - a
        cols = (alpha[a:b] > 16).any(axis=0)
        if not cols.any():
            continue
        xs = np.where(cols)[0]
        width = xs[-1] - xs[0] + 1
        if h < 0.035 * Hh and width < 0.20 * Ww:
            noise.append((a, b))
            continue
        # A wide, very thin band is a credit/tagline line.
        if h < 0.045 * Hh and width >= 0.35 * Ww:
            noise.append((a, b))
            continue
        lines.append((a, b))
    return lines, noise


def trim_alpha_box(arr: np.ndarray, y0: int, y1: int) -> np.ndarray | None:
    alpha = arr[y0:y1, :, 3]
    ys, xs = np.where(alpha > 16)
    if len(ys) == 0:
        return None
    ya, yb = ys.min(), ys.max() + 1
    xa, xb = xs.min(), xs.max() + 1
    return arr[y0 + ya:y0 + yb, xa:xb]


def analyse_candidate(path: Path) -> dict:
    key = str(path)
    if key in _ASSET_CACHE:
        return _ASSET_CACHE[key]
    result = {"ok": False, "reason": None}
    if not path.exists():
        result["reason"] = "missing_file"
        _ASSET_CACHE[key] = result
        return result
    try:
        src = load_rgba(path)
    except Exception as exc:  # noqa: BLE001
        result["reason"] = f"load_error:{exc}"
        _ASSET_CACHE[key] = result
        return result
    alpha = src[..., 3]
    ys, xs = np.where(alpha > 16)
    if len(ys) == 0:
        result["reason"] = "empty"
        _ASSET_CACHE[key] = result
        return result
    trimmed = src[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    a = trimmed[..., 3]
    Hh, Ww = a.shape
    fill = float((a > 128).mean())
    if fill > FILL_MAX:
        result.update(reason=f"solid_fill_{fill:.2f}", fill=fill)
        _ASSET_CACHE[key] = result
        return result
    # Solid panel / badge behind lettering (e.g. a coloured bar carrying cut-out
    # letters): rows mostly opaque across the full width.
    row_cov = (a > 128).mean(axis=1)
    if float((row_cov > 0.90).mean()) > 0.25:
        result.update(reason=f"solid_panel_{float((row_cov > 0.90).mean()):.2f}", fill=fill)
        _ASSET_CACHE[key] = result
        return result
    lines, noise = find_lines(a)
    if len(lines) == 0:
        result["reason"] = "no_lines"
        _ASSET_CACHE[key] = result
        return result
    if len(lines) > 4:
        result["reason"] = f"too_many_lines_{len(lines)}"
        _ASSET_CACHE[key] = result
        return result
    heights = [b - a2 for a2, b in lines]
    hmax = max(heights)
    # Reject taglines / credits: a minor wide band much smaller than the main line.
    if len(lines) > 1:
        for (a2, b2), h in zip(lines, heights):
            if h < 0.22 * hmax:
                cols = (trimmed[a2:b2, :, 3] > 16).any(axis=0)
                xs2 = np.where(cols)[0]
                if len(xs2) and (xs2[-1] - xs2[0] + 1) >= 0.35 * Ww:
                    result["reason"] = f"tagline_band_{h / hmax:.2f}"
                    _ASSET_CACHE[key] = result
                    return result
    if len(lines) == 1:
        a2, b2 = lines[0]
        cropped = trim_alpha_box(trimmed, a2, b2)
        if cropped is None:
            result["reason"] = "empty_line"
            _ASSET_CACHE[key] = result
            return result
        ca = cropped[..., 3]
        HH, WW = ca.shape
        asp = WW / HH if HH else 0
        fill2 = float((ca > 128).mean())
        if fill2 > FILL_MAX:
            result.update(reason=f"solid_fill_{fill2:.2f}", fill=fill2)
            _ASSET_CACHE[key] = result
            return result
        if asp < MIN_ASPECT:
            result.update(reason=f"aspect_{asp:.2f}", aspect=asp, fill=fill2)
            _ASSET_CACHE[key] = result
            return result
        result.update(ok=True, mode="one-line", arr=cropped, aspect=asp, fill=fill2,
                      original_aspect=Ww / Hh)
        _ASSET_CACHE[key] = result
        return result

    # Stacked logo: split at clear empty rows and re-set on one line, keeping the
    # lines' relative heights (same pixel scale, bottom aligned, small word gap).
    parts = []
    for a2, b2 in lines:
        p = trim_alpha_box(trimmed, a2, b2)
        if p is None:
            continue
        parts.append(p)
    if len(parts) < 2:
        result["reason"] = "stacked_no_parts"
        _ASSET_CACHE[key] = result
        return result
    gap = int(round(0.30 * hmax))
    max_h = max(p.shape[0] for p in parts)
    total_w = sum(p.shape[1] for p in parts) + gap * (len(parts) - 1)
    canvas = np.zeros((max_h, total_w, 4), dtype=np.uint8)
    cur = 0
    for p in parts:
        ph, pw = p.shape[:2]
        yoff = max_h - ph
        canvas[yoff:yoff + ph, cur:cur + pw] = p
        cur += pw + gap
    # trim once more
    ca = canvas[..., 3]
    ys2, xs2 = np.where(ca > 16)
    canvas = canvas[ys2.min():ys2.max() + 1, xs2.min():xs2.max() + 1]
    HH, WW = canvas.shape[:2]
    asp = WW / HH
    fill2 = float((canvas[..., 3] > 128).mean())
    if fill2 > FILL_MAX:
        result.update(reason=f"solid_fill_{fill2:.2f}", fill=fill2)
        _ASSET_CACHE[key] = result
        return result
    if asp < MIN_ASPECT:
        result.update(reason=f"reset_aspect_{asp:.2f}", aspect=asp, fill=fill2)
        _ASSET_CACHE[key] = result
        return result
    result.update(ok=True, mode="stacked-reset", arr=canvas, aspect=asp, fill=fill2,
                  original_aspect=Ww / Hh, lines=len(parts))
    _ASSET_CACHE[key] = result
    return result


def optical_size(aspect: float) -> tuple[float, float] | None:
    """Return (thickness_css, length_css) or None when rejected."""
    if aspect < MIN_ASPECT:
        return None
    thickness = min(MAX_THICK_CSS, math.sqrt(AREA_K / aspect))
    length = aspect * thickness
    if length > MAX_LEN_CSS:
        length = MAX_LEN_CSS
        thickness = length / aspect
    if thickness < MIN_THICK_CSS:
        return None
    return thickness, length


def logo_own_ink(arr: np.ndarray) -> tuple[int, int, int] | None:
    """Return the logo's own single-hue colour when >=85% opaque pixels share it."""
    alpha = arr[..., 3].astype(np.float64) / 255.0
    opaque = arr[..., 3] >= 128
    if opaque.sum() < 80:
        return None
    rgb = arr[..., :3][opaque].astype(np.float64) / 255.0
    w = alpha[opaque]
    lab = srgb_to_oklab(rgb)
    C = np.hypot(lab[:, 1], lab[:, 2])
    hue = np.degrees(np.arctan2(lab[:, 2], lab[:, 1])) % 360.0
    colored = C >= 0.025
    if w[colored].sum() < 0.60 * w.sum():
        return None
    bins = 24
    idx = (hue[colored] / (360.0 / bins)).astype(int) % bins
    hist = np.zeros(bins)
    wcol = w[colored]
    Ccol = C[colored]
    np.add.at(hist, idx, wcol)
    peak = int(np.argmax(hist))
    win_bins = {(peak - 1) % bins, peak, (peak + 1) % bins}
    in_win = np.isin(idx, list(win_bins))
    window_w = float(wcol[in_win].sum())
    share = window_w / float(w.sum())
    if share < 0.85:
        return None
    ww = wcol[in_win]
    if float(np.average(Ccol[in_win], weights=ww)) < 0.035:
        return None
    # Reject near-transparent anti-alias artefacts: the hue pixels must be solid.
    if float(np.average(arr[..., 3][opaque][colored][in_win], weights=ww)) < 180:
        return None
    sel = rgb[colored][in_win]
    # Work in linear light for a stable representative colour.
    lin = srgb_to_linear(sel)
    mean_lin = np.average(lin, axis=0, weights=ww)
    mean_srgb = linear_to_srgb(mean_lin)
    out = tuple(int(round(float(c) * 255)) for c in mean_srgb)
    return out  # type: ignore[return-value]


def select_logo(slug: str, cands: list[dict], override: dict, cache_dir: Path) -> dict | None:
    """Apply the source order and rejection rules; return chosen logo info or None."""
    if override.get("forceType"):
        return None
    forced_idx = override.get("candidate")
    if forced_idx is not None:
        indices = [int(forced_idx)]
        if not (0 <= indices[0] < len(cands)):
            raise ValueError(f"{slug}: override candidate {forced_idx} out of range")
        for idx in indices:
            cand = cands[idx]
            res = analyse_candidate(cache_dir / cand["file"])
            if not res.get("ok"):
                continue
            sz = optical_size(res["aspect"])
            if sz is None:
                continue
            return _logo_result(idx, cand, res, sz, forced=True)
        return None

    def lang_ok(lang, english: bool):
        l = (lang or "").lower()
        if l in NON_LATIN_LANGS:
            return False
        if english:
            return l in ENGLISH_LANGS
        if not allow_non_en:
            return False
        return l not in ENGLISH_LANGS

    # English / no-language candidates are tried automatically. Other-language
    # candidates are only used through an explicit per-slug "candidate" override
    # (verified original-language Latin lettering): the manifest has no
    # original_language field, and auto-picking e.g. Czech or Portuguese
    # translations produced wrong-language spines in the first full bake.
    passes = [
        ("one-line", True),
        ("stacked-reset", True),
    ]
    for want_mode, english in passes:
        for idx, cand in enumerate(cands):
            if not lang_ok(cand.get("lang"), english):
                continue
            res = analyse_candidate(cache_dir / cand["file"])
            if not res.get("ok") or res.get("mode") != want_mode:
                continue
            sz = optical_size(res["aspect"])
            if sz is None:
                continue
            # Fallback order: one-line first regardless manifest kind.
            return _logo_result(idx, cand, res, sz, forced=False)
    return None


def _logo_result(idx: int, cand: dict, res: dict, size: tuple[float, float], forced: bool) -> dict:
    thickness, length = size
    return {
        "idx": idx,
        "cand": cand,
        "arr": res["arr"],
        "aspect": res["aspect"],
        "mode": res["mode"],
        "fill": res["fill"],
        "thickness_css": thickness,
        "length_css": length,
        "forced": forced,
        "lang": cand.get("lang"),
    }


# ============================================================================
# Baked type
# ============================================================================

_FONT_CACHE: dict[tuple, ImageFont.FreeTypeFont] = {}


def get_font(kind: str, px: int):
    key = (kind, px)
    if key in _FONT_CACHE:
        return _FONT_CACHE[key]
    if kind == "caslon":
        f = ImageFont.truetype(str(FONT_CACHE / "LibreCaslonText.ttf"), px)
        try:
            f.set_variation_by_name("Regular")
        except Exception:  # noqa: BLE001
            pass
    elif kind == "jost":
        f = ImageFont.truetype(str(FONT_CACHE / "Jost.ttf"), px)
        try:
            f.set_variation_by_name("Medium")
        except Exception:  # noqa: BLE001
            pass
    elif kind == "sofia":
        f = ImageFont.truetype(str(FONT_CACHE / "sofia-sans-extra-condensed.ttf"), px)
        try:
            f.set_variation_by_name("SemiBold")
        except Exception:  # noqa: BLE001
            pass
    else:
        raise ValueError(kind)
    _FONT_CACHE[key] = f
    return f


def render_text_mask(text: str, kind: str, size_css: float, tracking_em: float = 0.04,
                     ss: int = 2) -> np.ndarray:
    """Render letter-spaced text at bake resolution as float alpha (0..1)."""
    font_px = max(1, int(round(size_css * SCALE * ss)))
    font = get_font(kind, font_px)
    tracking = tracking_em * font_px
    widths = [font.getlength(ch) for ch in text]
    total = sum(widths) + tracking * max(0, len(text) - 1)
    asc, desc = font.getmetrics()
    pad = font_px
    img = Image.new("L", (int(math.ceil(total)) + pad * 2, int(asc + desc) + pad * 2), 0)
    draw = ImageDraw.Draw(img)
    x = float(pad)
    base = float(pad + asc)
    for ch, cw in zip(text, widths):
        draw.text((x, base), ch, font=font, fill=255, anchor="ls")
        x += cw + tracking
    bbox = img.getbbox()
    if bbox is None:
        return np.zeros((1, 1), dtype=np.float64)
    img = img.crop(bbox)
    w2 = max(1, int(round(img.width / ss)))
    h2 = max(1, int(round(img.height / ss)))
    img = img.resize((w2, h2), Image.LANCZOS)
    return np.asarray(img, dtype=np.float64) / 255.0


def split_subtitle(title: str) -> str | None:
    """Return the main-title prefix before a subtitle separator, if useful."""
    best = None
    for sep in (": ", " - ", " — ", " – ", " – "):
        i = title.find(sep)
        if i > 1:
            if best is None or i < best[0]:
                best = (i, title[:i].strip())
    if best and len(best[1]) >= 2:
        return best[1]
    return None


MAX_TYPE_LEN = MAX_LEN_CSS * SCALE  # 396 bake px


def layout_baked_type(title: str, year: int) -> dict:
    """Choose font/text/size/lines for baked type."""
    kind = "caslon" if year < 1960 else "jost"
    full = " ".join(title.upper().split())
    sub = split_subtitle(full)
    texts = [full] + ([sub] if sub and sub != full else [])

    def fits(text, size, maxlen=MAX_TYPE_LEN):
        m = render_text_mask(text, kind, size)
        return m.shape[1] <= maxlen, m

    # Try preferred 10.5 first (full, then subtitle-shortened before shrinking).
    sizes = [round(10.5 - 0.1 * i, 1) for i in range(16)]  # 10.5 .. 9.0
    for text in texts:
        ok, mask = fits(text, sizes[0])
        if ok:
            return {"kind": kind, "text": text, "size": sizes[0], "lines": [mask],
                    "shortened": text != full}
    # Shrink at 0.1 steps; keep the full title until 9.5, then allow subtitle.
    chosen_text = full
    chosen_size = None
    chosen_mask = None
    for size in sizes[1:]:
        ok, mask = fits(full, size)
        if ok:
            chosen_text, chosen_size, chosen_mask = full, size, mask
            break
    if chosen_mask is None and sub and sub != full:
        for size in sizes:
            if size < 9.5:
                continue
            ok, mask = fits(sub, size)
            if ok:
                chosen_text, chosen_size, chosen_mask = sub, size, mask
                break
    if chosen_mask is not None:
        return {"kind": kind, "text": chosen_text, "size": chosen_size,
                "lines": [chosen_mask], "shortened": chosen_text != full}

    # Still too long at 9px: wrap into two vertical lines at 9px if possible.
    def wrap(text, size, maxlen=MAX_TYPE_LEN):
        words = text.split()
        if len(words) < 2:
            return None
        best = None
        for cut in range(1, len(words)):
            l1 = " ".join(words[:cut])
            l2 = " ".join(words[cut:])
            m1 = render_text_mask(l1, kind, size)
            m2 = render_text_mask(l2, kind, size)
            if m1.shape[1] <= maxlen and m2.shape[1] <= maxlen:
                diff = abs(m1.shape[1] - m2.shape[1])
                if best is None or diff < best[0]:
                    best = (diff, l1, l2, m1, m2)
        return best

    for text in texts:
        best = wrap(text, 9.0)
        if best:
            _, l1, l2, m1, m2 = best
            return {"kind": kind, "text": text, "size": 9.0, "lines": [m1, m2],
                    "wrapped": True, "shortened": text != full}

    # Last resort (no spaces, e.g. a single long word): keep 9px, allow slight overflow.
    mask = render_text_mask(full, kind, 9.0)
    return {"kind": kind, "text": full, "size": 9.0, "lines": [mask],
            "shortened": False, "overflow": True}


# ============================================================================
# Lettering placement
# ============================================================================

def paste_max(mask_full: np.ndarray, mask: np.ndarray, left: int, top: int) -> None:
    mh, mw = mask.shape
    x0 = max(0, left)
    y0 = max(0, top)
    x1 = min(W, left + mw)
    y1 = min(H, top + mh)
    if x0 >= x1 or y0 >= y1:
        return
    sub = mask[y0 - top:y1 - top, x0 - left:x1 - left]
    mask_full[y0:y1, x0:x1] = np.maximum(mask_full[y0:y1, x0:x1], sub)


def compose_logo_mask(logo: dict) -> np.ndarray:
    thickness_css = logo["thickness_css"]
    length_css = logo["length_css"]
    tw = max(1, int(round(thickness_css * SCALE)))
    th = max(1, int(round(length_css * SCALE)))
    alpha = np.clip((logo["arr"][..., 3].astype(np.float64)), 0, 255).astype(np.uint8)
    im = Image.fromarray(alpha).resize((th, tw), Image.LANCZOS)
    im = im.transpose(Image.Transpose.ROTATE_270)  # 90 deg clockwise
    mask = np.asarray(im, dtype=np.float64) / 255.0
    full = np.zeros((H, W), dtype=np.float64)
    mh, mw = mask.shape[:2]
    left = int(round(W / 2.0 - mw / 2.0))
    top = int(round(TITLE_Y - mh / 2.0))
    paste_max(full, mask, left, top)
    return full


def compose_type_mask(layout: dict) -> np.ndarray:
    """Place one or two rotated lines of baked type centred at y=108 CSS."""
    full = np.zeros((H, W), dtype=np.float64)
    masks = []
    for m in layout["lines"]:
        im = Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8))
        im = im.transpose(Image.Transpose.ROTATE_270)
        masks.append(np.asarray(im, dtype=np.float64) / 255.0)
    if len(masks) == 1:
        mk = masks[0]
        left = int(round(W / 2.0 - mk.shape[1] / 2.0))
        top = int(round(TITLE_Y - mk.shape[0] / 2.0))
        paste_max(full, mk, left, top)
    else:
        # Rotated 90 deg clockwise, the block's first line becomes the RIGHT
        # column (top of a horizontal block maps to the right edge), so place
        # the lines right-to-left: line 1 rightmost, line 2 to its left.
        gap = 5  # bake px between two lines (~1.7 CSS)
        total_w = sum(mk.shape[1] for mk in masks) + gap * (len(masks) - 1)
        left = int(round(W / 2.0 - total_w / 2.0))
        for mk in reversed(masks):
            top = int(round(TITLE_Y - mk.shape[0] / 2.0))
            paste_max(full, mk, left, top)
            left += mk.shape[1] + gap
    return full


def compose_year_mask(year: int) -> np.ndarray:
    text = f"{year:d}"
    m = render_text_mask(text, "sofia", 9.0, tracking_em=0.015, ss=2)
    im = Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8))
    arr = np.asarray(im, dtype=np.float64) / 255.0
    # Cap very wide years inside the content box.
    max_w = W - 2 * FRAME_SIDE - 4
    if arr.shape[1] > max_w:
        im = im.resize((max_w, arr.shape[0]), Image.LANCZOS)
        arr = np.asarray(im, dtype=np.float64) / 255.0
    full = np.zeros((H, W), dtype=np.float64)
    left = int(round(W / 2.0 - arr.shape[1] / 2.0))
    top = int(round(YEAR_Y - arr.shape[0] / 2.0))
    paste_max(full, arr, left, top)
    return full


# ============================================================================
# Contrast and ink
# ============================================================================

def bg_zone_stats(bg: np.ndarray) -> list[tuple[float, float]]:
    stats = []
    for (x0, x1, y0, y1) in (TITLE_RECT, YEAR_RECT):
        px = bg[y0:y1, x0:x1].reshape(-1, 3)
        lum = wcag_luminance(px)
        stats.append((float(np.percentile(lum, 5)), float(np.percentile(lum, 95))))
    return stats


def worst_contrast(fg_rgb: tuple[int, int, int], stats: list[tuple[float, float]]) -> float:
    fl = float(wcag_luminance(np.array(fg_rgb, dtype=np.float64) / 255.0))
    worst = 999.0
    for p5, p95 in stats:
        worst = min(worst, contrast_ratio(fl, p5), contrast_ratio(fl, p95))
    return worst


def choose_ink_and_bg(strip_arr: np.ndarray, logo_own: tuple[int, int, int] | None,
                      override: dict, slug: str) -> tuple[np.ndarray, tuple[int, int, int], str, float, float]:
    """Return (final_bg, ink_rgb, ink_source, contrast, shifted_legacy)."""
    force_ink = override.get("ink")
    if force_ink is not None:
        ink_rgb = hex_to_rgb(str(force_ink))
        ink_source = "override"
    elif logo_own is not None:
        ink_rgb = logo_own
        ink_source = "logo"
    else:
        ink_rgb = None  # decided below
        ink_source = ""

    bg = finalize_background(strip_arr)
    stats = bg_zone_stats(bg)

    if ink_rgb is not None:
        c = worst_contrast(ink_rgb, stats)
        if c >= 4.5:
            return bg, ink_rgb, ink_source, c, 0.0
        # Forced / own colour failed: for own colour fall back to paper/dark;
        # for override ink, shift the background lightness to make it pass.
        if ink_source == "logo":
            ink_rgb = None
        else:
            bg2, c2, delta = shift_until_pass(strip_arr, ink_rgb, override, slug)
            return bg2, ink_rgb, ink_source, c2, delta

    if ink_rgb is None:
        c_paper = worst_contrast(PAPER_RGB, stats)
        c_dark = worst_contrast(DARK_RGB, stats)
        if c_paper >= c_dark:
            ink_rgb, ink_source = PAPER_RGB, "paper"
            c = c_paper
        else:
            ink_rgb, ink_source = DARK_RGB, "dark"
            c = c_dark
    if c >= 4.5:
        return bg, ink_rgb, ink_source, c, 0.0
    bg2, c2, delta = shift_until_pass(strip_arr, ink_rgb, override, slug)
    return bg2, ink_rgb, ink_source, c2, delta


def shift_until_pass(strip_arr: np.ndarray, ink_rgb: tuple[int, int, int],
                     override: dict, slug: str) -> tuple[np.ndarray, float, float]:
    mask = zone_mask()
    fg_lum = float(wcag_luminance(np.array(ink_rgb, dtype=np.float64) / 255.0))
    direction = 1.0 if fg_lum < 0.18 else -1.0
    last = None
    for step in range(1, 61):
        delta = direction * step * 0.01
        cand_strip = apply_lightness_shift(strip_arr, delta, mask)
        bg = finalize_background(cand_strip)
        c = worst_contrast(ink_rgb, bg_zone_stats(bg))
        last = (bg, c)
        if c >= 4.55:
            return bg, c, delta
    assert last is not None
    if last[1] < 4.5:
        raise AssertionError(f"{slug}: could not reach 4.5:1 contrast for ink {rgb_to_hex(ink_rgb)} (got {last[1]:.2f})")
    return last[0], last[1], direction * 0.60


# ============================================================================
# Placeholder swatch
# ============================================================================

def nearest_swatch(rgb: tuple[float, float, float]) -> str:
    r, g, b = rgb
    best_id = SWATCHES[0]["id"]
    best = float("inf")
    for sw in SWATCHES:
        sr, sg, sb = hex_to_rgb(sw["bg"])
        dist = 2 * (r - sr) ** 2 + 4 * (g - sg) ** 2 + 3 * (b - sb) ** 2
        if dist < best:
            best = dist
            best_id = sw["id"]
    return best_id


# ============================================================================
# Bake one spine
# ============================================================================

def bake_one(slug: str, meta: dict, cand_manifest: dict, cache_dir: Path,
             override: dict, out_path: Path, write: bool = True) -> dict:
    year = int(meta.get("year") or 0)
    title = str(meta.get("title") or slug)
    if override.get("title"):
        title = str(override["title"])
    cands = cand_manifest.get("candidates", [])

    bg_info = render_background(slug, override)
    strip_arr = bg_info["strip_arr"]

    # Logo selection.
    logo = None
    logo_reason = "no_candidates"
    if not override.get("forceType"):
        logo = select_logo(slug, cands, override, cache_dir)
        if logo is None:
            logo_reason = "all_rejected"
    else:
        logo_reason = "forceType"

    if logo is not None:
        own = logo_own_ink(logo["arr"])
        if own is not None:
            # Placeholder / contrast check happens after ink selection.
            pass
    else:
        own = None

    bg, ink_rgb, ink_source, contrast, bg_shift = choose_ink_and_bg(strip_arr, own, override, slug)
    if contrast < 4.5:
        raise AssertionError(f"{slug}: contrast {contrast:.2f} < 4.5")

    # Lettering masks.
    if logo is not None:
        title_mask = compose_logo_mask(logo)
        layout = None
    else:
        layout = layout_baked_type(title, year)
        title_mask = compose_type_mask(layout)
    year_mask = compose_year_mask(year)
    letter_a = np.maximum(title_mask, year_mask)
    final = bg * (1.0 - letter_a[:, :, None]) + (np.array(ink_rgb, dtype=np.float64) / 255.0)[None, None, :] * letter_a[:, :, None]
    final = np.clip(final, 0.0, 1.0)

    # Placeholder swatch from the final strip mean colour (content area, pre-lettering).
    content = bg[FRAME_TOP:H - FRAME_BOTTOM, FRAME_SIDE:W - FRAME_SIDE].reshape(-1, 3)
    mean_rgb = content.mean(axis=0) * 255.0
    sw = nearest_swatch(tuple(mean_rgb))

    img = Image.fromarray((final * 255.0 + 0.5).astype(np.uint8))
    if write:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        img.save(out_path, "WEBP", quality=82, method=6)
    size_bytes = out_path.stat().st_size if out_path.exists() else 0

    record = {
        "slug": slug,
        "title": title,
        "year": year,
        "source": "logo" if logo is not None else "type",
        "logo_mode": logo["mode"] if logo else None,
        "logo_reason": None if logo is not None else logo_reason,
        "candidate": logo["idx"] if logo else None,
        "candidate_lang": logo["lang"] if logo else None,
        "candidate_kind": logo["cand"].get("kind") if logo else None,
        "candidate_forced": bool(logo["forced"]) if logo else False,
        "aspect": round(logo["aspect"], 2) if logo else None,
        "thickness_css": round(logo["thickness_css"], 2) if logo else None,
        "length_css": round(logo["length_css"], 2) if logo else None,
        "type_font": layout["kind"] if layout else None,
        "type_text": layout["text"] if layout else None,
        "type_size_css": layout["size"] if layout else None,
        "type_lines": len(layout["lines"]) if layout else None,
        "type_shortened": bool(layout.get("shortened")) if layout else False,
        "type_wrapped": bool(layout.get("wrapped")) if layout else False,
        "type_overflow": bool(layout.get("overflow")) if layout else False,
        "ink": rgb_to_hex(ink_rgb),
        "ink_source": ink_source,
        "contrast": round(contrast, 2),
        "bg_shifted": bg_shift != 0.0,
        "bg_shift": round(bg_shift, 3),
        "override_keys": sorted(k for k in override.keys()),
        "swatch": sw,
        "strip_pct": bg_info["info"]["strip"]["strip_pct"],
        "poster_neutral": bg_info["info"]["poster_neutral"],
        "bytes": size_bytes,
    }
    return record


# ============================================================================
# Manifest helpers, overrides, placeholders
# ============================================================================

def load_overrides() -> dict:
    if not OVERRIDES_JSON.exists():
        return {}
    raw = json.loads(OVERRIDES_JSON.read_text(encoding="utf-8"))
    ov = raw.get("overrides", raw) if isinstance(raw, dict) else {}
    out = {}
    for slug, val in ov.items():
        if slug.startswith("_"):
            continue
        if not isinstance(val, dict):
            raise ValueError(f"override for {slug} must be an object")
        out[slug] = val
    return out


def load_all_data():
    posters = json.loads(POSTERS_JSON.read_text(encoding="utf-8"))["films"]
    cand_doc = json.loads(LOGOS_JSON.read_text(encoding="utf-8"))
    cands = cand_doc["films"]
    cache_dir = Path(cand_doc.get("cache_dir", "portfolio/probes/shelf-logos-cache"))
    if not cache_dir.is_absolute():
        cache_dir = ROOT / cache_dir
    overrides = load_overrides()
    return posters, cands, cache_dir, overrides


def write_placeholders(records: dict[str, dict], qa_dir: Path | None = None) -> dict:
    """Write shelf-spine-placeholders.json and sync shelf-spine-colors.json films map."""
    films = {slug: rec["swatch"] for slug, rec in sorted(records.items())}
    colors = json.loads(COLORS_JSON.read_text(encoding="utf-8"))
    swatches_out = colors["swatches"]
    payload = {
        "_notice": (
            "Placeholder swatches for the baked /shelf/ spines; generated by "
            "portfolio/shell/scripts/shelf-spines.py. films maps slug -> swatch id "
            "(0-9,a-f) = nearest of the 16 archival jacket swatches to the mean colour "
            "of the final baked strip background (frame excluded). Keep swatches in "
            "sync with shelf-spine-colors.json. Re-running shelf-spine-colors.py "
            "overwrites its films map with the old poster-hue palette; consume this "
            "file once the spines are mounted."
        ),
        "swatches": swatches_out,
        "films": films,
    }
    PLACEHOLDERS_JSON.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    # Keep shelf-spine-colors.json valid for the current generator with matching data-sp.
    colors["films"] = films
    colors["_notice"] = (
        "Generated by portfolio/shell/scripts/shelf-spine-colors.py from local poster "
        "thumbs; deterministic. 16 archival jacket swatches (0-9 deep matte, "
        "9,a,b,c muted cloth, d,e,f warm linen), all WCAG >= 5.5:1. films maps slug -> "
        "swatch id. NOTE: films map was refreshed by shelf-spines.py to the nearest "
        "swatch of the baked spine strip mean colour; shelf-spine-placeholders.json "
        "holds the same mapping. Re-running shelf-spine-colors.py restores the old "
        "poster-hue mapping."
    )
    COLORS_JSON.write_text(json.dumps(colors, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return payload


# ============================================================================
# Pilot composites and contact sheets
# ============================================================================

def load_shelf_order(posters: dict, cands: dict) -> list[tuple[str, list[str]]]:
    """Return [(shelf_id, [slugs...]), ...] in current page shelf order."""
    index = SHELF / "index.html"
    groups: list[tuple[str, list[str]]] = []
    seen = set()
    if index.exists():
        import re
        html = index.read_text(encoding="utf-8")
        # Sections in shelf view: top4 hero items + rating shelves + free crate.
        for m in re.finditer(r'<section class="shelf[^"]*" id="([^"]+)"[^>]*>(.*?)</section>', html, re.S):
            sid, body = m.group(1), m.group(2)
            slugs = []
            for lm in re.finditer(r'<li id="([^"]+)" class="film[^"]*"', body):
                sl = lm.group(1)
                if sl in posters and sl not in seen:
                    slugs.append(sl)
                    seen.add(sl)
            if slugs:
                groups.append((sid, slugs))
    # Any films not found in index (e.g. ordered differently) append alphabetically.
    rest = sorted(s for s in posters if s not in seen)
    if rest:
        groups.append(("other", rest))
    return groups


def draw_face_case(canvas: Image.Image, poster_path: Path, x: int, y: int, scale: int) -> None:
    """Draw a face-out 147x216 CSS case (poster 139x208 inside a 4px frame)."""
    w, h = 147 * scale, 216 * scale
    shell = Image.new("RGB", (w, h), (14, 13, 12))
    d = ImageDraw.Draw(shell)
    # frame / hinge on the left
    d.rectangle([0, 0, 4 * scale - 1, h - 1], fill=(10, 9, 9))
    hinge_w = 7 * scale
    for i in range(hinge_w):
        t = i / max(1, hinge_w - 1)
        c = int(7 + 17 * t)
        d.line([(4 * scale + i, 4 * scale), (4 * scale + i, h - 4 * scale)], fill=(c, c, max(0, c - 1)))
    with Image.open(poster_path) as im:
        cov = ImageOps.fit(im.convert("RGB"), (139 * scale, 208 * scale), Image.LANCZOS)
    shell.paste(cov, (4 * scale, 4 * scale))
    # subtle top-left gloss
    gloss = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(gloss)
    gd.polygon([(4 * scale, 4 * scale), (int(w * 0.55), 4 * scale), (4 * scale, int(h * 0.6))],
               fill=(255, 255, 255, 16))
    shell = Image.alpha_composite(shell.convert("RGBA"), gloss).convert("RGB")
    # drop shadow
    sh = Image.new("RGBA", (w + 12 * scale, h + 12 * scale), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.rectangle([4 * scale, 5 * scale, w + 4 * scale, h + 6 * scale], fill=(0, 0, 0, 130))
    sh = sh.filter(ImageFilter.GaussianBlur(3 * scale))
    canvas.paste(sh, (x - 4 * scale, y - 3 * scale), sh)
    canvas.paste(shell, (x, y))


def compose_shelf(entries: list[tuple], scale: int, posters: dict) -> Image.Image:
    """entries: [('spine', slug, liked?, note?) | ('face', slug), ...]."""
    gap = 2  # CSS gap between spines
    face_gap = 6
    widths = []
    for e in entries:
        if e[0] == "spine":
            widths.append(22)
        else:
            widths.append(147)
    total_w = sum(widths) + gap * (len(entries) - 1) + face_gap * sum(1 for e in entries if e[0] == "face")
    pad = 12
    bay_h = 224
    board_h = 20
    margin_top = 10
    cw = (total_w + pad * 2) * scale
    ch = (margin_top + bay_h + board_h + 6) * scale
    canvas = Image.new("RGB", (cw, ch), (17, 15, 13))  # wall #110F0D
    d = ImageDraw.Draw(canvas)
    # cabinet back behind shelf bay
    d.rectangle([6 * scale, 0, cw - 6 * scale, (margin_top + bay_h) * scale], fill=(24, 21, 18))

    x = pad
    y_base = margin_top + bay_h  # bottom line where items rest
    for e, w in zip(entries, widths):
        if e[0] == "spine":
            slug, liked, note = e[1], e[2] if len(e) > 2 else False, e[3] if len(e) > 3 else False
            p = OUT_DIR / f"{slug}.webp"
            with Image.open(p) as im:
                sp = im.convert("RGB").resize((22 * scale, 216 * scale), Image.LANCZOS)
            # shadow under spine
            sh = Image.new("RGBA", ((22 + 8) * scale, (216 + 8) * scale), (0, 0, 0, 0))
            sd = ImageDraw.Draw(sh)
            sd.rectangle([4 * scale, 4 * scale, (22 + 4) * scale, (216 + 4) * scale], fill=(0, 0, 0, 110))
            sh = sh.filter(ImageFilter.GaussianBlur(2 * scale))
            canvas.paste(sh, ((x - 4) * scale, (y_base - 216 - 2) * scale), sh)
            canvas.paste(sp, (x * scale, (y_base - 216) * scale))
            # CSS marks: liked dot (5px #C94232 at y 10 with 1px paper ring), note slip
            if liked:
                cx = (x + 11) * scale
                cy = (y_base - 216 + 10) * scale
                r = 2.5 * scale
                dd = ImageDraw.Draw(canvas)
                dd.ellipse([cx - r - scale * 0.5, cy - r - scale * 0.5, cx + r + scale * 0.5, cy + r + scale * 0.5],
                           fill=(230, 222, 200))
                dd.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(201, 66, 50))
            if note:
                sx = (x + 22 - 7 - 8) * scale
                sy = (y_base - 216 - 6) * scale
                d2 = ImageDraw.Draw(canvas)
                d2.rectangle([sx, sy, sx + 8 * scale, sy + 14 * scale], fill=(228, 216, 190))
            x += 22 + gap
        else:
            slug = e[1]
            x += face_gap
            draw_face_case(canvas, POSTERS / f"{slug}.jpg", x * scale, (y_base - 216) * scale, scale)
            x += 147 + gap

    # walnut board (#2B231C top / #3D3127 lip)
    by = y_base * scale
    d.rectangle([0, by, cw, by + 1 * scale], fill=(90, 73, 58))  # hi line
    d.rectangle([0, by + 1 * scale, cw, by + 7 * scale], fill=(43, 35, 28))  # #2B231C
    d.rectangle([0, by + 7 * scale, cw, by + 17 * scale], fill=(61, 49, 39))  # #3D3127
    d.rectangle([0, by + 17 * scale, cw, ch], fill=(12, 10, 9))
    return canvas


def render_pilot(posters: dict, qa_dir: Path) -> None:
    qa_dir.mkdir(parents=True, exist_ok=True)
    entries = []
    liked = {"parasite-2019", "la-la-land", "moonlight-2016", "get-out-2017"}
    notes = {"hereditary", "persona", "where-the-white-cranes-dance-2024"}
    for i, slug in enumerate(PILOT_SLUGS):
        if i == 8:
            entries.append(("face", "parasite-2019"))
        if i == 17:
            entries.append(("face", "get-out-2017"))
        entries.append(("spine", slug, slug in liked, slug in notes))
    for scale, name in ((1, "pilot-1x.png"), (2, "pilot-2x.png")):
        img = compose_shelf(entries, scale, posters)
        img.save(qa_dir / name)
        print(f"pilot: wrote {qa_dir / name} ({img.width}x{img.height})")


def render_contact_sheets(posters: dict, cands: dict, records: dict, qa_dir: Path,
                          per_sheet: int = 40, cols: int = 20) -> list[Path]:
    """Render 2x contact sheets of all baked spines in shelf order."""
    qa_dir.mkdir(parents=True, exist_ok=True)
    # Old contact sheets removed first.
    for old in qa_dir.glob("contact-*.png"):
        old.unlink()
    groups = load_shelf_order(posters, cands)
    ordered = []
    for sid, slugs in groups:
        for sl in slugs:
            ordered.append((sid, sl))
    # ensure all 563 included exactly once
    seen = {sl for _, sl in ordered}
    for sl in sorted(posters):
        if sl not in seen:
            ordered.append(("other", sl))
    s = 2  # 2x display: 44 x 432
    sw, sh = 22 * s, 216 * s
    gapx, gapy, label_h = 10, 34, 30
    cell_w = sw + gapx
    row_h = sh + label_h + gapy
    files = []
    label_font = None
    try:
        label_font = ImageFont.truetype(str(FONT_CACHE / "sofia-sans-extra-condensed.ttf"), 17)
    except Exception:  # noqa: BLE001
        label_font = ImageFont.load_default()
    for si in range(0, len(ordered), per_sheet):
        chunk = ordered[si:si + per_sheet]
        rows = math.ceil(len(chunk) / cols)
        width = cols * cell_w + gapx * 2
        height = rows * row_h + 20
        sheet = Image.new("RGB", (width, height), (24, 21, 18))
        d = ImageDraw.Draw(sheet)
        for j, (sid, slug) in enumerate(chunk):
            r, c = divmod(j, cols)
            x = gapx * 2 + c * cell_w
            y = 14 + r * row_h
            d.text((x, 0 + r * row_h), f"{si + j + 1} {slug[:26]}", font=label_font, fill=(210, 200, 185))
            p = OUT_DIR / f"{slug}.webp"
            with Image.open(p) as im:
                sp = im.convert("RGB").resize((sw, sh), Image.LANCZOS)
            sheet.paste(sp, (x, y))
            rec = records.get(slug)
            if rec:
                tag = f"{rec['source'][0].upper()}:{rec['ink_source'][0]}" if rec["source"] == "logo" else f"T:{rec['type_size_css']}"
                d.text((x, y + sh + 3), tag, font=label_font, fill=(130, 125, 115))
        fn = qa_dir / f"contact-{si // per_sheet + 1:02d}.png"
        sheet.save(fn)
        files.append(fn)
        print(f"sheet: {fn.name} ({len(chunk)} spines, {width}x{height})")
    return files


# ============================================================================
# Summary
# ============================================================================

def summarize(records: dict[str, dict], cands: dict) -> dict:
    vals = list(records.values())
    n = len(vals)
    sizes = [v["bytes"] for v in vals]
    contrasts = sorted(v["contrast"] for v in vals)
    src = {}
    ink_src = {}
    for v in vals:
        if v["source"] == "logo":
            key = "stacked-reset" if v["logo_mode"] == "stacked-reset" else "one-line"
            if v["candidate_forced"]:
                key = "override"
        else:
            key = "type"
        src[key] = src.get(key, 0) + 1
        ink_src[v["ink_source"]] = ink_src.get(v["ink_source"], 0) + 1
    vals_sorted = sorted(contrasts)
    median = vals_sorted[len(vals_sorted) // 2] if n else 0
    total = sum(sizes)
    return {
        "count": n,
        "sources": src,
        "ink_sources": ink_src,
        "bytes_mean": round(total / n, 1) if n else 0,
        "bytes_max": max(sizes) if sizes else 0,
        "bytes_total": total,
        "bytes_total_kb": round(total / 1024, 1),
        "contrast_min": min(contrasts) if contrasts else 0,
        "contrast_median": median,
        "contrast_p10": vals_sorted[int(0.10 * (n - 1))] if n else 0,
        "contrast_max": max(contrasts) if contrasts else 0,
        "type_count": sum(1 for v in vals if v["source"] == "type"),
        "type_wrapped": sum(1 for v in vals if v.get("type_wrapped")),
        "type_overflow": sum(1 for v in vals if v.get("type_overflow")),
        "type_shortened": sum(1 for v in vals if v.get("type_shortened")),
        "bg_shifted": sum(1 for v in vals if v.get("bg_shifted")),
        "neutral_posters": sum(1 for v in vals if v.get("poster_neutral")),
        "overrides_used": sorted(
            s for s in records
            if records[s].get("candidate_forced") or records[s].get("override_keys")
            or records[s]["ink_source"] == "override"
        ),
    }


def main() -> int:
    global OUT_DIR
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--pilot", action="store_true", help="bake the 24-film pilot and render shelf composites")
    ap.add_argument("--all", action="store_true", help="bake all 563, write placeholders, contact sheets and report")
    ap.add_argument("--slug", nargs="+", help="bake only these slugs")
    ap.add_argument("--sheets", action="store_true", help="render contact sheets for all baked spines")
    ap.add_argument("--qa-dir", default=str(DEFAULT_QA_DIR))
    ap.add_argument("--out-dir", default=str(OUT_DIR))
    args = ap.parse_args()

    OUT_DIR = Path(args.out_dir)
    qa_dir = Path(args.qa_dir)
    posts, cands, cache_dir, overrides = load_all_data()
    # keep overrides only for known slugs (fail loudly on typos)
    for s in overrides:
        if s not in posts:
            raise SystemExit(f"unknown override slug: {s}")

    started = time.time()
    records_path = qa_dir / "spine-bake-records.json"
    prior = {}
    if records_path.exists():
        try:
            prior = {r["slug"]: r for r in json.loads(records_path.read_text(encoding="utf-8"))}
        except Exception:  # noqa: BLE001
            prior = {}

    def bake_list(slugs: list[str]) -> dict[str, dict]:
        out = {}
        for i, slug in enumerate(slugs):
            if slug not in posts:
                raise SystemExit(f"unknown slug: {slug}")
            if slug not in cands:
                raise SystemExit(f"slug missing from logo manifest: {slug}")
            rec = bake_one(slug, posts[slug], cands[slug], cache_dir, overrides.get(slug, {}),
                           OUT_DIR / f"{slug}.webp", write=True)
            out[slug] = rec
            if (i + 1) % 50 == 0:
                print(f"baked {i + 1}/{len(slugs)} ...", flush=True)
        return out

    if args.pilot or args.slug:
        slugs = PILOT_SLUGS if args.pilot else args.slug
        recs = bake_list(slugs)
        records = dict(prior)
        records.update(recs)
        if args.pilot:
            render_pilot(posts, qa_dir)
        qa_dir.mkdir(parents=True, exist_ok=True)
        records_path.write_text(json.dumps(list(records.values()), indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
        for s in slugs:
            r = recs[s]
            extra = (f"logo#{r['candidate']} {r['logo_mode']} a={r['aspect']} "
                     f"t={r['thickness_css']} l={r['length_css']}") if r["source"] == "logo" else (
                f"type {r['type_font']} {r['type_size_css']}px lines={r['type_lines']} short={r['type_shortened']} wrap={r['type_wrapped']} text={r['type_text']!r}")
            print(f"  {s}: {extra} | ink {r['ink']} ({r['ink_source']}) c={r['contrast']} sw={r['swatch']} {r['bytes']}B strip={r['strip_pct']}%")
        print(f"done {len(slugs)} spine(s) in {time.time() - started:.1f}s")
        if not args.all:
            return 0

    if args.all:
        slugs = sorted(posts)
        recs = bake_list(slugs)
        records = recs
        # Placeholders
        payload = write_placeholders(records)
        print(f"placeholders: wrote {PLACEHOLDERS_JSON} and synced {COLORS_JSON} ({len(payload['films'])} films)")
        qa_dir.mkdir(parents=True, exist_ok=True)
        records_path.write_text(json.dumps([records[s] for s in sorted(records)], indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
        # Contact sheets
        files = render_contact_sheets(posts, cands, records, qa_dir)
        summary = summarize(records, cands)
        # Limits
        if summary["bytes_mean"] > 4500:
            print(f"WARN: mean bytes {summary['bytes_mean']} > 4500", file=sys.stderr)
        if summary["bytes_max"] > 9000:
            print(f"WARN: max bytes {summary['bytes_max']} > 9000", file=sys.stderr)
        if summary["bytes_total"] > 2_600_000:
            print(f"WARN: total bytes {summary['bytes_total']} > 2.6 MB", file=sys.stderr)
        if summary["contrast_min"] < 4.5:
            raise AssertionError(f"contrast below 4.5: {summary['contrast_min']}")
        (qa_dir / "spine-bake-summary.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
        print("SUMMARY:", json.dumps(summary, indent=2))
        print(f"contact sheets: {len(files)} in {qa_dir}")
        print(f"total time {time.time() - started:.1f}s")
        return 0

    if args.sheets:
        recs = {}
        if records_path.exists():
            recs = {r["slug"]: r for r in json.loads(records_path.read_text(encoding="utf-8"))}
        render_contact_sheets(posts, cands, recs, qa_dir)
        return 0

    ap.print_help()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
