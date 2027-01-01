#!/usr/bin/env python3
"""Generate shelf thumbnails for the hidden /shelf/ page.

Reads portfolio/shell/public/shelf/posters/<slug>.jpg (local TMDB w342 JPEGs)
and writes 176x264 WebP thumbnails to portfolio/shell/public/shelf/posters/t/.

Usage:
    python3 portfolio/shell/scripts/shelf-thumbs.py [--force]

Requires Python 3 with Pillow built with WebP support. Incremental by default:
a thumbnail is only rebuilt when it is missing or older than its poster.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
SHELF = HERE.parent / "public" / "shelf"
POSTERS = SHELF / "posters"
THUMBS = POSTERS / "t"

SIZE = (176, 264)
QUALITY = 74


def crop_to_ratio(image: Image.Image, ratio: float) -> Image.Image:
    width, height = image.size
    current = width / height
    if abs(current - ratio) < 0.005:
        return image
    if current > ratio:
        new_width = round(height * ratio)
        left = (width - new_width) // 2
        return image.crop((left, 0, left + new_width, height))
    new_height = round(width / ratio)
    top = (height - new_height) // 2
    return image.crop((0, top, width, top + new_height))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--force", action="store_true", help="rebuild every thumbnail")
    args = parser.parse_args()

    if not POSTERS.is_dir():
        print(f"shelf-thumbs: missing posters directory: {POSTERS}", file=sys.stderr)
        return 1
    posters = sorted(POSTERS.glob("*.jpg"))
    if not posters:
        print(f"shelf-thumbs: no posters found in {POSTERS}", file=sys.stderr)
        return 1

    THUMBS.mkdir(parents=True, exist_ok=True)
    ratio = SIZE[0] / SIZE[1]
    built = 0
    skipped = 0
    for poster in posters:
        out = THUMBS / f"{poster.stem}.webp"
        if not args.force and out.exists() and out.stat().st_mtime >= poster.stat().st_mtime:
            skipped += 1
            continue
        with Image.open(poster) as source:
            image = crop_to_ratio(source.convert("RGB"), ratio)
            image = image.resize(SIZE, Image.LANCZOS)
            tmp = out.with_name(out.name + ".tmp")
            image.save(tmp, format="WEBP", quality=QUALITY, method=6)
        tmp.replace(out)
        built += 1

    files = sorted(THUMBS.glob("*.webp"))
    total = sum(f.stat().st_size for f in files)
    missing = [p.stem for p in posters if not (THUMBS / f"{p.stem}.webp").exists()]
    print(
        f"shelf-thumbs: {len(posters)} posters, built {built}, skipped {skipped}, "
        f"{len(files)} webp files, {total / 1024 / 1024:.2f} MB total "
        f"(avg {total / max(len(files), 1) / 1024:.1f} KB)"
    )
    if missing:
        print(f"shelf-thumbs: missing thumbnails for {len(missing)} posters: {missing[:5]}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
