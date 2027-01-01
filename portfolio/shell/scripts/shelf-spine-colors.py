#!/usr/bin/env python3
"""Assign each film on the hidden /shelf/ page one of 16 archival jacket swatches.

Reads local 176x264 poster thumbnails (portfolio/shell/public/shelf/posters/t/*.webp)
and film metadata (portfolio/shell/scripts/shelf-posters.json), computes each poster's
dominant hue / lightness / saturation with Pillow (ignoring near-black and near-white
pixels), and deterministically maps every slug onto 16 curated jacket swatches (ids
0..9, a..f):

  * 9 deep matte tones   (warm bone title ink #ECE6DA)
  * 4 muted cloth mid-tones (dark ink #181512)
  * 3 warm linen stocks  (dark ink #181512)

Every swatch pair is verified to meet WCAG contrast >= 5.5:1 (asserted at build time).
Pre-1975 and bright posters are biased toward the linen stocks so archival shelves keep
a warm rhythm instead of turning into dark blocks or a neon rainbow.

Usage:
    python3 portfolio/shell/scripts/shelf-spine-colors.py [--force]

Writes portfolio/shell/scripts/shelf-spine-colors.json deterministically (no timestamps;
rerunning writes identical bytes). `--force` recomputes everything (the default also
recomputes; 563 tiny thumbs take ~1-2s, so no cache file is kept in the repo).

Overrides:
    Optional portfolio/shell/scripts/shelf-spine-colors-overrides.json, either a flat
    object {"slug": "3"} or {"overrides": {"slug": "3"}}. Each value is a swatch id
    ("0".."9", "a".."f") or a #rrggbb hex colour (snapped to the nearest swatch bg).
    Unknown slugs are reported and ignored; invalid values fail loudly.
"""
from __future__ import annotations

import argparse
import colorsys
import hashlib
import json
import math
import sys
import time
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
SHELF = HERE.parent / "public" / "shelf"
THUMBS = SHELF / "posters" / "t"
POSTERS_JSON = HERE / "shelf-posters.json"
OVERRIDES_JSON = HERE / "shelf-spine-colors-overrides.json"
OUT_JSON = HERE / "shelf-spine-colors.json"

BONE = "#ECE6DA"
INK = "#181512"
MIN_CONTRAST = 5.5
MAX_SHARE = 0.25  # no single swatch may own more than ~25% of films

# 16 curated archival jacket swatches: 9 deep matte, 4 muted cloth, 3 warm linen.
SWATCHES = [
    # --- 9 deep matte tones (bone text) ---
    {"id": "0", "name": "oxblood", "family": "deep", "bg": "#4A2024", "fg": BONE},
    {"id": "1", "name": "forest", "family": "deep", "bg": "#22382C", "fg": BONE},
    {"id": "2", "name": "navy", "family": "deep", "bg": "#1E2A42", "fg": BONE},
    {"id": "3", "name": "charcoal", "family": "deep", "bg": "#2C2925", "fg": BONE},
    {"id": "4", "name": "bottle teal", "family": "deep", "bg": "#17393A", "fg": BONE},
    {"id": "5", "name": "plum", "family": "deep", "bg": "#3A2338", "fg": BONE},
    {"id": "6", "name": "olive", "family": "deep", "bg": "#3C3920", "fg": BONE},
    {"id": "7", "name": "rust", "family": "deep", "bg": "#4D2B1E", "fg": BONE},
    {"id": "8", "name": "slate", "family": "deep", "bg": "#27333F", "fg": BONE},
    # --- 4 muted cloth mid-tones (dark ink) ---
    {"id": "9", "name": "dusty blue", "family": "cloth", "bg": "#8C9BA6", "fg": INK},
    {"id": "a", "name": "sage", "family": "cloth", "bg": "#929B80", "fg": INK},
    {"id": "b", "name": "terracotta", "family": "cloth", "bg": "#BC8A6C", "fg": INK},
    {"id": "c", "name": "ochre", "family": "cloth", "bg": "#B39A63", "fg": INK},
    # --- 3 warm linen / Criterion stocks (dark ink) ---
    {"id": "d", "name": "cream linen", "family": "linen", "bg": "#E4D8BE", "fg": INK},
    {"id": "e", "name": "sand linen", "family": "linen", "bg": "#D2BE9B", "fg": INK},
    {"id": "f", "name": "flax", "family": "linen", "bg": "#C8BFAC", "fg": INK},
]
BY_ID = {s["id"]: s for s in SWATCHES}

# Hue family -> candidate swatch ids by tier. Families keep a hue coherent: deep tone
# leads, cloth/linen alternatives stay close in temperature.
HUE_FAMILIES = {
    "red": {"deep": ["0", "7"], "cloth": ["b"], "linen": ["e"]},
    "orange": {"deep": ["7", "0"], "cloth": ["b", "c"], "linen": ["e", "d"]},
    "yellow": {"deep": ["6"], "cloth": ["c", "b"], "linen": ["e", "d"]},
    "green": {"deep": ["1", "6"], "cloth": ["a"], "linen": ["f", "d"]},
    "teal": {"deep": ["4", "1"], "cloth": ["a", "9"], "linen": ["f", "e"]},
    "blue": {"deep": ["2", "8"], "cloth": ["9"], "linen": ["f", "d"]},
    "violet": {"deep": ["5", "0"], "cloth": ["9"], "linen": ["f", "e"]},
    "neutral": {"deep": ["3", "8"], "cloth": ["c", "9"], "linen": ["d", "f"]},
}


def hex_to_rgb(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    return int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16)


def relative_luminance(hex_color: str) -> float:
    def channel(c: int) -> float:
        s = c / 255.0
        return s / 12.92 if s <= 0.04045 else ((s + 0.055) / 1.055) ** 2.4

    r, g, b = hex_to_rgb(hex_color)
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)


def contrast_ratio(fg: str, bg: str) -> float:
    l1, l2 = relative_luminance(fg), relative_luminance(bg)
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


def _hash_unit(*parts: object) -> float:
    digest = hashlib.sha256("|".join(str(p) for p in parts).encode("utf-8")).digest()
    return int.from_bytes(digest[:8], "big") / 2**64


def _hash_int(*parts: object) -> int:
    digest = hashlib.sha256("|".join(str(p) for p in parts).encode("utf-8")).digest()
    return int.from_bytes(digest[:8], "big")


def analyse_poster(path: Path) -> dict:
    """Return dominant hue (deg), saturation, value, bright fraction, valid fraction."""
    with Image.open(path) as source:
        image = source.convert("RGB").resize((44, 66), Image.LANCZOS)
    pixels = list(image.getdata())
    total = len(pixels)

    # Circular hue mean weighted by saturation, plus lightness/brightness stats.
    sin_sum = 0.0
    cos_sum = 0.0
    weight_sum = 0.0
    sat_sum = 0.0
    val_sum = 0.0
    bright = 0
    valid = 0
    for r, g, b in pixels:
        h, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
        val_sum += v
        if v > 0.62:
            bright += 1
        # Ignore near-black, blown-out near-white, and achromatic pixels for hue.
        if v < 0.10 or v > 0.95:
            continue
        if s < 0.10:
            valid += 1
            sat_sum += s
            continue
        valid += 1
        sat_sum += s
        w = s * (0.35 + 0.65 * (1.0 - abs(v - 0.5) * 1.4))
        angle = h * 2.0 * math.pi
        sin_sum += math.sin(angle) * w
        cos_sum += math.cos(angle) * w
        weight_sum += w

    mean_v = val_sum / total
    bright_frac = bright / total
    mean_s = sat_sum / max(valid, 1)
    if weight_sum <= 0.0 or math.hypot(sin_sum, cos_sum) < 1e-6:
        hue = 0.0
        mean_s = 0.0
    else:
        hue = math.degrees(math.atan2(sin_sum, cos_sum)) % 360.0
    return {
        "hue": hue,
        "sat": mean_s,
        "val": mean_v,
        "bright": bright_frac,
        "valid": valid / total,
    }


def hue_family(hue: float) -> str:
    if hue >= 345.0 or hue < 20.0:
        return "red"
    if hue < 45.0:
        return "orange"
    if hue < 75.0:
        return "yellow"
    if hue < 165.0:
        return "green"
    if hue < 200.0:
        return "teal"
    if hue < 260.0:
        return "blue"
    return "violet"


def choose_tier(features: dict, year: int | None, slug: str, salt: int) -> str:
    roll = _hash_unit(salt, slug, "tier")
    pre_1975 = year is not None and year < 1975
    bright = features["val"] >= 0.57 or features["bright"] >= 0.45
    if pre_1975:
        lin_p, cloth_p = 0.62, 0.20
    elif bright:
        lin_p, cloth_p = 0.45, 0.30
    else:
        lin_p, cloth_p = 0.12, 0.28
    if roll < lin_p:
        return "linen"
    if roll < lin_p + cloth_p:
        return "cloth"
    return "deep"


def assign_swatch(slug: str, features: dict, year: int | None, salt: int) -> str:
    if features["valid"] < 0.05 or features["sat"] < 0.20:
        family = "neutral"
    else:
        family = hue_family(features["hue"])
    tier = choose_tier(features, year, slug, salt)
    candidates = HUE_FAMILIES[family][tier]
    return candidates[_hash_int(salt, slug, "pick") % len(candidates)]


def nearest_swatch(hex_color: str) -> str:
    r, g, b = hex_to_rgb(hex_color)
    best_id = SWATCHES[0]["id"]
    best_dist = float("inf")
    for swatch in SWATCHES:
        sr, sg, sb = hex_to_rgb(swatch["bg"])
        # Weighted RGB distance (green matters most visually).
        dist = 2 * (r - sr) ** 2 + 4 * (g - sg) ** 2 + 3 * (b - sb) ** 2
        if dist < best_dist:
            best_dist = dist
            best_id = swatch["id"]
    return best_id


def load_overrides() -> dict[str, str]:
    if not OVERRIDES_JSON.exists():
        return {}
    raw = json.loads(OVERRIDES_JSON.read_text(encoding="utf-8"))
    mapping = raw.get("overrides", raw) if isinstance(raw, dict) else {}
    resolved: dict[str, str] = {}
    for slug, value in mapping.items():
        if slug.startswith("_"):
            continue
        if not isinstance(value, str):
            raise ValueError(f"override for {slug!r} must be a swatch id or #hex string")
        key = value.strip().lower()
        if key in BY_ID:
            resolved[slug] = key
        elif key.startswith("#") and len(key) == 7:
            try:
                hex_to_rgb(key)
            except ValueError as exc:
                raise ValueError(f"override for {slug!r} has an invalid hex colour: {value!r}") from exc
            resolved[slug] = nearest_swatch(key)
        else:
            raise ValueError(f"override for {slug!r} is not a swatch id (0-9,a-f) or #rrggbb: {value!r}")
    return resolved


def build() -> tuple[dict, dict[str, dict]]:
    data = json.loads(POSTERS_JSON.read_text(encoding="utf-8"))
    films_meta = data["films"]
    slugs = sorted(films_meta)

    features: dict[str, dict] = {}
    missing: list[str] = []
    for slug in slugs:
        thumb = THUMBS / f"{slug}.webp"
        if not thumb.exists():
            missing.append(slug)
            continue
        features[slug] = analyse_poster(thumb)
    if missing:
        raise SystemExit(f"shelf-spine-colors: missing thumbnails for {len(missing)} slugs: {missing[:5]}")

    years = {slug: (films_meta[slug].get("year") or None) for slug in slugs}
    overrides = load_overrides()
    unknown_overrides = sorted(set(overrides) - set(slugs))
    for slug in unknown_overrides:
        print(f"shelf-spine-colors: warning: override slug not in shelf-posters.json: {slug}", file=sys.stderr)

    # Deterministic re-roll of the tier/pick salt until no swatch exceeds MAX_SHARE and
    # every swatch is represented. Same inputs => same salt => identical JSON bytes.
    films: dict[str, str] = {}
    salt_used = 0
    for salt in range(128):
        films = {slug: assign_swatch(slug, features[slug], years[slug], salt) for slug in slugs}
        counts = {s["id"]: 0 for s in SWATCHES}
        for swatch_id in films.values():
            counts[swatch_id] += 1
        if min(counts.values()) > 0 and max(counts.values()) / len(slugs) <= MAX_SHARE:
            salt_used = salt
            break
    else:
        raise SystemExit("shelf-spine-colors: could not balance swatch distribution within 128 salts")

    for slug, swatch_id in overrides.items():
        if slug in films:
            films[slug] = swatch_id

    counts = {s["id"]: 0 for s in SWATCHES}
    for swatch_id in films.values():
        counts[swatch_id] += 1
    if max(counts.values()) / len(slugs) > MAX_SHARE + 0.01:
        print(
            "shelf-spine-colors: warning: overrides push a swatch above 25% share",
            file=sys.stderr,
        )

    swatches_out = []
    for swatch in SWATCHES:
        ratio = contrast_ratio(swatch["fg"], swatch["bg"])
        if ratio < MIN_CONTRAST:
            raise SystemExit(
                f"shelf-spine-colors: swatch {swatch['id']} contrast {ratio:.2f} < {MIN_CONTRAST}"
            )
        swatches_out.append(
            {
                "id": swatch["id"],
                "name": swatch["name"],
                "family": swatch["family"],
                "bg": swatch["bg"],
                "fg": swatch["fg"],
                "contrast": round(ratio, 2),
            }
        )

    payload = {
        "_notice": (
            "Generated by portfolio/shell/scripts/shelf-spine-colors.py from local poster "
            "thumbs; deterministic. 16 archival jacket swatches (0-9 deep matte, "
            "9,a,b,c muted cloth, d,e,f warm linen), all WCAG >= 5.5:1. "
            "films maps slug -> swatch id; optional overrides may be set in "
            "shelf-spine-colors-overrides.json."
        ),
        "_palette_salt": salt_used,
        "swatches": swatches_out,
        "films": films,
        "overrides": {slug: swatch_id for slug, swatch_id in sorted(overrides.items()) if slug in films},
    }
    stats = {"counts": counts, "salt": salt_used, "total": len(films)}
    return payload, stats


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--force", action="store_true", help="recompute everything (also the default)")
    parser.parse_args()

    started = time.time()
    payload, stats = build()
    OUT_JSON.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    swatches = payload["swatches"]
    counts = stats["counts"]
    total = stats["total"]
    print(f"shelf-spine-colors: mapped {total} films, {len(swatches)} swatches, salt {stats['salt']}")
    print(f"{'id':<3} {'family':<6} {'name':<13} {'bg':<8} {'fg':<8} {'contrast':>8} {'count':>6} {'share':>6}")
    for sw in swatches:
        count = counts[sw["id"]]
        assert sw["contrast"] >= MIN_CONTRAST, sw
        print(
            f"{sw['id']:<3} {sw['family']:<6} {sw['name']:<13} {sw['bg']:<8} {sw['fg']:<8} "
            f"{sw['contrast']:>7.2f}:1 {count:>6} {count / total * 100:>5.1f}%"
        )
    family_totals = {}
    for sw in swatches:
        family_totals[sw["family"]] = family_totals.get(sw["family"], 0) + counts[sw["id"]]
    print("by family:", ", ".join(f"{k} {v} ({v / total * 100:.1f}%)" for k, v in family_totals.items()))
    max_share = max(counts.values()) / total * 100
    print(f"max swatch share: {max_share:.1f}% (limit {MAX_SHARE * 100:.0f}%), min contrast: "
          f"{min(sw['contrast'] for sw in swatches):.2f}:1")
    if payload["overrides"]:
        print(f"overrides applied: {len(payload['overrides'])}")
    print(f"wrote {OUT_JSON} ({OUT_JSON.stat().st_size} bytes) in {time.time() - started:.2f}s")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
