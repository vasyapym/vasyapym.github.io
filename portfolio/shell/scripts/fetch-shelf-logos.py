#!/usr/bin/env python3
"""Harvest TMDB title-logo candidates for the shelf spines.

For each film in `portfolio/shell/scripts/shelf-posters.json` this reads TMDB
logos (API first, falling back to the public TMDB images page through
r.jina.ai when the API host resets TLS from this machine), downloads up to a
handful of variants into the gitignored build cache
`portfolio/probes/shelf-logos-cache/raw/<slug>/<n>-<hash>.png`, trims each
image to its visible bounds, measures its shape, and keeps up to four
candidates per film in `portfolio/shell/scripts/shelf-logo-candidates.json`.

Status per film: `one-line`, `stacked`, `solid`, `none` (TMDB truly has no
usable PNG logo), or `error` (network / parse failure, safe to retry).

Usage:
    python3 portfolio/shell/scripts/fetch-shelf-logos.py
    python3 portfolio/shell/scripts/fetch-shelf-logos.py <slug> [<slug> ...]
    python3 portfolio/shell/scripts/fetch-shelf-logos.py --slug parasite-2019
    python3 portfolio/shell/scripts/fetch-shelf-logos.py --limit 5 --workers 4
    python3 portfolio/shell/scripts/fetch-shelf-logos.py --force <slug>

Requires Python 3 + Pillow. TMDB token from TMDB_READ_TOKEN or
~/.config/tmdb_read_token (optional; the web fallback works without it).
"""
from __future__ import annotations

import argparse
import collections
import concurrent.futures
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
POSTERS_JSON = HERE / "shelf-posters.json"
CANDIDATES_JSON = HERE / "shelf-logo-candidates.json"
LEGACY_JSON = HERE / "shelf-logos.json"
OLD_PUBLIC_LOGOS = HERE.parent / "public" / "shelf" / "logos"
CACHE_DIR = ROOT / "portfolio" / "probes" / "shelf-logos-cache"
RAW_DIR = CACHE_DIR / "raw"
LEGACY_SEEDS_JSON = CACHE_DIR / "legacy-seeds.json"
TOKEN_FILE = Path.home() / ".config" / "tmdb_read_token"

UA = "shelf-logo-harvest/1.0"
JINA_BASE = "https://r.jina.ai/http://www.themoviedb.org/movie"
WESERV = "https://images.weserv.nl/?url="
CURL = "/usr/bin/curl" if Path("/usr/bin/curl").exists() else "curl"
MAX_KEEP = 4
MAX_SOURCES_PER_PAGE = 4
MAX_TOTAL_SOURCES = 8
TRIM_ALPHA = 16
OPAQUE_ALPHA = 128
SOLID_FILL = 0.72
ONE_LINE_ASPECT = 4.0

KIND_RANK = {"one-line": 0, "stacked": 1, "solid": 2}
LANG_RANK = {"en": 0, None: 1, "xx": 1, "unknown": 1}

# HTTP helper ---------------------------------------------------------------


def token() -> str:
    t = os.environ.get("TMDB_READ_TOKEN", "").strip()
    if not t and TOKEN_FILE.exists():
        t = TOKEN_FILE.read_text(encoding="utf-8").strip()
    return t


def http(url: str, headers: dict | None = None, timeout: int = 30,
         tries: int = 4, backoff: float = 1.2) -> bytes:
    last: Exception | None = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, **(headers or {})})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            last = e
            if i < tries - 1:
                time.sleep(backoff * (i + 1))
    raise last  # type: ignore[misc]


def curl_get(url: str, timeout: int = 45) -> bytes:
    """GET through the system curl (its TLS path reaches image.tmdb.org here)."""
    cmd = [CURL, "-sS", "-L", "--compressed", "-m", str(timeout), "-A", UA, url]
    try:
        p = subprocess.run(cmd, capture_output=True, timeout=timeout + 8)
    except Exception as e:  # noqa: BLE001
        raise RuntimeError(f"curl: {e}") from e
    if p.returncode != 0 or not p.stdout:
        msg = p.stderr.decode("utf-8", "ignore").strip()[:200]
        raise RuntimeError(f"curl exit {p.returncode}: {msg}")
    return p.stdout


# r.jina.ai allows 20 requests per 60s per IP; stay just under it.
JINA_LIMIT = 18
JINA_WINDOW = 61.0
_jina_lock = threading.Lock()
_jina_times: collections.deque[float] = collections.deque()


def jina_throttle() -> None:
    while True:
        with _jina_lock:
            now = time.time()
            while _jina_times and now - _jina_times[0] > JINA_WINDOW:
                _jina_times.popleft()
            if len(_jina_times) < JINA_LIMIT:
                _jina_times.append(now)
                return
            wait = JINA_WINDOW - (now - _jina_times[0]) + 0.35
        time.sleep(max(0.1, min(wait, 4.0)))


# API availability circuit breaker ------------------------------------------

_api_lock = threading.Lock()
_api_state = {"ok": False, "down_until": 0.0, "probed": False}
# The API sometimes works for a few calls before resetting TLS. Try it, then
# back off for a while so the web fallback does not pay a TLS timeout per film.

def api_should_try() -> bool:
    now = time.time()
    with _api_lock:
        if _api_state["ok"]:
            return True
        if now < _api_state["down_until"]:
            return False
        # Reserve a probe slot.
        _api_state["down_until"] = now + 45
        return True


def api_mark(ok: bool) -> None:
    with _api_lock:
        _api_state["probed"] = True
        _api_state["ok"] = ok
        _api_state["down_until"] = 0.0 if ok else time.time() + 120


# Image analysis ------------------------------------------------------------

def count_line_bands(alpha: Image.Image) -> int:
    """Count separated horizontal ink bands (rows with any visible alpha)."""
    w, h = alpha.size
    if h == 0 or w == 0:
        return 0
    # Average each row into one column pixel: cheap and robust for gaps.
    rows = list(alpha.resize((1, h), Image.BOX).getdata())
    occupied = [v > 1 for v in rows]
    min_gap = max(3, round(h * 0.04))
    min_band = max(2, round(h * 0.05))
    bands: list[tuple[int, int]] = []
    start: int | None = None
    gap = 0
    for y, occ in enumerate(occupied):
        if occ:
            if start is None:
                start = y
            gap = 0
        else:
            if start is not None:
                gap += 1
                if gap >= min_gap:
                    end = y - gap + 1
                    bands.append((start, end))
                    start = None
                    gap = 0
    if start is not None:
        bands.append((start, h - (gap if gap else 0)))
    return sum(1 for a, b in bands if b - a >= min_band)


def analyze_image(data: bytes) -> dict | None:
    """Trim transparent borders and measure shape + ink fill."""
    try:
        with Image.open(io.BytesIO(data)) as raw:
            raw.load()
            im = raw.convert("RGBA")
    except Exception:  # noqa: BLE001
        return None
    alpha = im.getchannel("A")
    mask = alpha.point(lambda v: 255 if v > TRIM_ALPHA else 0)
    bbox = mask.getbbox()
    if not bbox:
        return None
    x0, y0, x1, y1 = bbox
    crop = im.crop(bbox)
    w, h = crop.size
    if w <= 0 or h <= 0:
        return None
    a = crop.getchannel("A")
    hist = a.histogram()
    opaque = sum(hist[OPAQUE_ALPHA + 1:])
    fill = opaque / (w * h)
    aspect = max(w, h) / min(w, h)
    bands = count_line_bands(a)
    if fill > SOLID_FILL:
        kind = "solid"
    elif aspect >= ONE_LINE_ASPECT and bands <= 1:
        kind = "one-line"
    else:
        kind = "stacked"
    return {
        "width": w, "height": h,
        "aspect": round(aspect, 2),
        "fill": round(fill, 3),
        "kind": kind,
        "_x0": x0, "_y0": y0, "_x1": x1, "_y1": y1,
        "_bands": bands,
    }


def ensure_png(data: bytes) -> bytes:
    """Return PNG bytes (TMDB occasionally serves WebP)."""
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return data
    with Image.open(io.BytesIO(data)) as im:
        out = io.BytesIO()
        im.convert("RGBA").save(out, "PNG")
        return out.getvalue()


# Hashing / cache naming ----------------------------------------------------

def hash_path(file_path: str) -> str:
    fp = "/" + file_path.lstrip("/")
    return hashlib.sha1(fp.encode("utf-8")).hexdigest()[:8]


def find_cached(slug: str, h: str) -> Path | None:
    d = RAW_DIR / slug
    if not d.exists():
        return None
    matches = sorted(d.glob(f"*-{h}.png"))
    return matches[0] if matches else None


# Downloading ---------------------------------------------------------------

def download_image(file_path: str) -> bytes:
    fp = "/" + file_path.lstrip("/")
    errors: list[str] = []
    # 1) original file straight from TMDB's image host through system curl.
    try:
        return curl_get(f"https://image.tmdb.org/t/p/original{fp}", timeout=60)
    except Exception as e:  # noqa: BLE001
        errors.append(f"direct: {e}")
    # 2) image proxy fallback, capped at 1600px and never upscaled.
    encoded = urllib.parse.quote(f"image.tmdb.org/t/p/original{fp}", safe="")
    resize = "&w=1600&h=1600&fit=inside&we=1&output=png"
    for host in (WESERV, "https://wsrv.nl/?url="):
        try:
            return curl_get(f"{host}{encoded}{resize}", timeout=60)
        except Exception as e:  # noqa: BLE001
            errors.append(f"proxy: {e}")
    raise RuntimeError("; ".join(errors) or "download failed")


# Source listing: TMDB API --------------------------------------------------

def api_logos(tmdb_id: int, tok: str) -> list[dict]:
    """Query both the en/ru/null subset and all languages; merge by path."""
    headers = {"Authorization": f"Bearer {tok}", "Accept": "application/json"}
    merged: dict[str, dict] = {}
    errors: list[str] = []
    for query in ("?include_image_language=en,ru,null", ""):
        url = f"https://api.themoviedb.org/3/movie/{tmdb_id}/images{query}"
        try:
            data = json.loads(http(url, headers, timeout=12, tries=2, backoff=1.0).decode("utf-8"))
        except Exception as e:  # noqa: BLE001
            if not merged:
                raise
            errors.append(f"all-langs: {e}")
            continue
        for l in data.get("logos") or []:
            fp = l.get("file_path") or ""
            if not fp:
                continue
            lang = l.get("iso_639_1")
            if lang == "xx":
                lang = None
            item = {
                "file_path": fp if fp.startswith("/") else "/" + fp,
                "lang": lang,
                "votes": round(float(l.get("vote_average") or 0), 2),
                "width": int(l.get("width") or 0),
                "height": int(l.get("height") or 0),
                "source": "tmdb-api",
            }
            prev = merged.get(item["file_path"])
            if prev is None or (item["votes"], item["width"] * item["height"]) > (
                prev["votes"], prev["width"] * prev["height"]
            ):
                merged[item["file_path"]] = item
    return list(merged.values())


# Source listing: TMDB web page through r.jina.ai ---------------------------

LOGO_URL_RE = re.compile(
    r"https?://(?:image\.tmdb\.org|image\.themoviedb\.org|media\.themoviedb\.org)"
    r"/t/p/original/([A-Za-z0-9_-]+\.(?:png|webp|svg))",
    re.IGNORECASE,
)
TAB_RE = re.compile(
    r"\[[^\]\n]+?\s+(\d+)\]\((https?://www\.themoviedb\.org/movie/[^)\s]*image_language=([a-z]{2}))\)"
)
NO_LOGO_RE = re.compile(r"\*\*0 logos?\*\*", re.IGNORECASE)


def fetch_web_page(tmdb_id: int, lang: str | None, stats: dict) -> str:
    url = f"{JINA_BASE}/{tmdb_id}/images/logos"
    if lang:
        url += f"?image_language={lang}"
    t0 = time.time()
    for attempt in range(2):
        jina_throttle()
        try:
            text = http(url, timeout=45, tries=3, backoff=2.0).decode("utf-8", "ignore")
            break
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt == 0:
                time.sleep(8)
                continue
            raise
    if "Target URL returned error 404" in text or text.startswith("Title: Page Not Found"):
        raise RuntimeError("tmdb web 404: movie page not found")
    stats["pages"] += 1
    stats["page_s"] = stats.get("page_s", 0.0) + (time.time() - t0)
    return text


def parse_web_page(text: str) -> tuple[list[str], dict[str, int]]:
    seen: dict[str, None] = {}
    for m in LOGO_URL_RE.finditer(text):
        name = m.group(1)
        if name.lower().endswith(".svg"):
            continue
        seen.setdefault("/" + name, None)
    tabs: dict[str, int] = {}
    for m in TAB_RE.finditer(text):
        count = int(m.group(1))
        code = m.group(3)
        tabs[code] = max(tabs.get(code, 0), count)
    return list(seen.keys()), tabs


# Candidate assembly --------------------------------------------------------

def source_order_key(src: dict) -> tuple:
    lang = src.get("lang")
    return (LANG_RANK.get(lang, 2), -(src.get("votes") or 0),
            -((src.get("width") or 0) * (src.get("height") or 0)))


def process_film(slug: str, tmdb_id: int, tok: str, legacy: list[dict],
                 img_pool: concurrent.futures.ThreadPoolExecutor,
                 foreign_hint: bool = True) -> tuple[dict, dict, list[str]]:
    """Fetch, download, measure and rank up to MAX_KEEP logo candidates."""
    stats = {"downloaded": 0, "reused": 0, "pages": 0, "page_s": 0.0, "img_s": 0.0}
    t_start = time.time()
    errors: list[str] = []
    candidates: list[dict] = []
    seen_hashes: set[str] = set()
    total_processed = 0
    order = 0

    legacy_by_hash = {item["hash"]: item for item in legacy}

    def add_sources(sources: list[dict], limit: int) -> None:
        nonlocal total_processed, order
        prepared: list[tuple] = []
        for src in sources[:limit]:
            if total_processed >= MAX_TOTAL_SOURCES:
                break
            fp = "/" + src["file_path"].lstrip("/")
            if fp.lower().endswith(".svg"):
                continue
            h = hash_path(fp)
            if h in seen_hashes:
                continue
            seen_hashes.add(h)
            total_processed += 1
            order += 1
            cached = find_cached(slug, h)
            data: bytes | None = None
            cached_path: Path | None = None
            fut = None
            if cached:
                try:
                    # File names are content-addressed by TMDB path; reuse raw cache.
                    data = cached.read_bytes()
                    cached_path = cached
                    stats["reused"] += 1
                except Exception as e:  # noqa: BLE001
                    errors.append(f"cache {h}: {e}")
            if data is None:
                fut = img_pool.submit(lambda p=fp: ensure_png(download_image(p)))
            prepared.append((src, h, fp, data, cached_path, fut))

        for src, h, fp, data, cached_path, fut in prepared:
            src_path: Path | None = cached_path
            if data is None:
                t0 = time.time()
                try:
                    data = fut.result()
                    stats["downloaded"] += 1
                except Exception as e:  # noqa: BLE001
                    errors.append(f"image {fp}: {e}")
                    continue
                finally:
                    stats["img_s"] += time.time() - t0
            metrics = analyze_image(data)
            if metrics is None:
                errors.append(f"image {fp}: unreadable or empty")
                continue
            # A legacy migrated file can be the same TMDB logo; keep its metadata.
            leg = legacy_by_hash.get(h)
            lang = src.get("lang") if leg is None else (
                leg.get("lang") if leg.get("lang") is not None else src.get("lang")
            )
            votes = src.get("votes", 0)
            if leg is not None and leg.get("votes"):
                votes = leg["votes"]
            candidates.append({
                "lang": lang,
                "votes": round(float(votes or 0), 2),
                "source": src.get("source", "tmdb-web"),
                "kind": metrics["kind"],
                "status": metrics["kind"],
                "width": metrics["width"],
                "height": metrics["height"],
                "aspect": metrics["aspect"],
                "fill": metrics["fill"],
                "_hash": h,
                "_src_path": src_path,
                "_bytes": data,
                "_order": order,
                "_tmdb_path": fp,
            })

    used_api = False
    if tok and api_should_try():
        try:
            api_src = api_logos(tmdb_id, tok)
            api_mark(True)
            used_api = True
            api_src.sort(key=source_order_key)
            add_sources(api_src, min(MAX_SOURCES_PER_PAGE, MAX_TOTAL_SOURCES))
        except Exception as e:  # noqa: BLE001
            api_mark(False)
            errors.append(f"api: {e}")

    if not used_api:
        page_ok = False
        tabs: dict[str, int] = {}
        try:
            text = fetch_web_page(tmdb_id, None, stats)
            page_ok = True
            files, tabs = parse_web_page(text)
            default_lang = "en"
            src_list = [{"file_path": fp, "lang": default_lang, "votes": 0,
                         "source": "tmdb-web", "width": 0, "height": 0} for fp in files]
            add_sources(src_list, MAX_SOURCES_PER_PAGE)
        except Exception as e:  # noqa: BLE001
            errors.append(f"web: {e}")

        # If English gave nothing, or gave no one-line logo for a film whose
        # original title differs (likely non-English), try the most populated
        # other language listed in the page tabs.
        needed = (not candidates) or (
            foreign_hint and all(c["kind"] != "one-line" for c in candidates)
        )
        if page_ok and needed and tabs:
            others = [(count, code) for code, count in tabs.items()
                      if code != "en" and count > 0]
            if others:
                others.sort(key=lambda t: (-t[0], 0 if t[1] == "xx" else 1, t[1]))
                alt_lang = others[0][1]
                try:
                    alt_text = fetch_web_page(tmdb_id, alt_lang, stats)
                    alt_files, alt_tabs = parse_web_page(alt_text)
                    for k, v in alt_tabs.items():
                        tabs[k] = max(tabs.get(k, 0), v)
                    alt_src = [{"file_path": fp, "lang": alt_lang, "votes": 0,
                                "source": "tmdb-web", "width": 0, "height": 0}
                               for fp in alt_files]
                    add_sources(alt_src, MAX_SOURCES_PER_PAGE)
                except Exception as e:  # noqa: BLE001
                    errors.append(f"web[{alt_lang}]: {e}")

    # Include migrated legacy files the page did not list (or if the page failed).
    for item in legacy:
        h = item["hash"]
        if h in seen_hashes:
            continue
        p = CACHE_DIR / item["file"] if item.get("file") else find_cached(slug, h)
        if not p or not p.exists():
            continue
        try:
            data = p.read_bytes()
            metrics = analyze_image(data)
            if metrics is None:
                continue
            seen_hashes.add(h)
            candidates.append({
                "lang": item.get("lang"),
                "votes": 0,
                "source": item.get("source") or "tmdb-web",
                "kind": metrics["kind"],
                "status": metrics["kind"],
                "width": metrics["width"],
                "height": metrics["height"],
                "aspect": metrics["aspect"],
                "fill": metrics["fill"],
                "_hash": h,
                "_src_path": p,
                "_bytes": data,
                "_order": 9999,
                "_tmdb_path": item.get("logo_path"),
            })
        except Exception as e:  # noqa: BLE001
            errors.append(f"legacy: {e}")

    candidates.sort(key=lambda c: (
        KIND_RANK.get(c["kind"], 9),
        LANG_RANK.get(c["lang"], 2),
        -(c["votes"] or 0),
        -(c["width"] * c["height"]),
        c["_order"],
    ))
    kept = candidates[:MAX_KEEP]

    slug_dir = RAW_DIR / slug
    if kept:
        slug_dir.mkdir(parents=True, exist_ok=True)
        keep_names: set[str] = set()
        out_candidates: list[dict] = []
        for i, c in enumerate(kept):
            h = c["_hash"]
            target = slug_dir / f"{i}-{h}.png"
            keep_names.add(target.name)
            src_path: Path | None = c.get("_src_path")
            data: bytes = c["_bytes"]
            if src_path is not None and src_path.exists() and src_path.resolve() == target.resolve():
                pass
            else:
                tmp = target.with_suffix(".tmp")
                tmp.write_bytes(data)
                os.replace(tmp, target)
            rel = target.relative_to(CACHE_DIR).as_posix()
            out_candidates.append({
                "file": rel,
                "lang": c["lang"],
                "width": c["width"],
                "height": c["height"],
                "aspect": c["aspect"],
                "fill": c["fill"],
                "votes": c["votes"],
                "source": c["source"],
                "kind": c["kind"],
                "status": c["status"],
            })
        # Remove unselected / renamed files from this slug's cache directory.
        for p in slug_dir.iterdir():
            if p.name not in keep_names:
                try:
                    p.unlink()
                except OSError:
                    pass
        status = out_candidates[0]["status"]
        entry = {
            "tmdb_id": tmdb_id,
            "status": status,
            "selected": 0,
            "candidates": out_candidates,
        }
        if errors:
            entry["notes"] = "; ".join(errors[:4])
    else:
        if errors:
            entry = {
                "tmdb_id": tmdb_id,
                "status": "error",
                "selected": None,
                "candidates": [],
                "error": "; ".join(errors[:6]),
            }
        else:
            # True "no logo on TMDB" (or only SVG variants): resolved none.
            if slug_dir.exists():
                for p in slug_dir.iterdir():
                    try:
                        p.unlink()
                    except OSError:
                        pass
                try:
                    slug_dir.rmdir()
                except OSError:
                    pass
            entry = {
                "tmdb_id": tmdb_id,
                "status": "none",
                "selected": None,
                "candidates": [],
            }
    stats["sec"] = round(time.time() - t_start, 2)
    return entry, stats, errors


# Legacy migration ----------------------------------------------------------

def migrate_old_public_logos() -> list[dict]:
    """Move old public/shelf/logos PNGs into the cache and remember them."""
    seeds: list[dict] = []
    if LEGACY_SEEDS_JSON.exists():
        try:
            seeds = json.loads(LEGACY_SEEDS_JSON.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            seeds = []
    if not OLD_PUBLIC_LOGOS.exists():
        return seeds

    old_meta: dict[str, dict] = {}
    if LEGACY_JSON.exists():
        try:
            data = json.loads(LEGACY_JSON.read_text(encoding="utf-8"))
            if isinstance(data.get("films"), dict):
                old_meta = data["films"]
        except Exception:  # noqa: BLE001
            old_meta = {}

    existing_by_file = {s["file"]: s for s in seeds if s.get("file")}
    for png in sorted(OLD_PUBLIC_LOGOS.glob("*.png")):
        slug = png.stem
        meta = old_meta.get(slug, {})
        logo_path = meta.get("logo_path")
        if logo_path:
            lp = "/" + str(logo_path).lstrip("/")
            h = hash_path(lp)
        else:
            lp = None
            h = hashlib.sha1(png.read_bytes()).hexdigest()[:8]
        slug_dir = RAW_DIR / slug
        slug_dir.mkdir(parents=True, exist_ok=True)
        target = slug_dir / f"0-{h}.png"
        if target.exists():
            png.unlink()
        else:
            shutil.move(str(png), str(target))
        rel = target.relative_to(CACHE_DIR).as_posix()
        if rel not in existing_by_file:
            seed = {
                "slug": slug,
                "hash": h,
                "file": rel,
                "lang": meta.get("lang"),
                "source": meta.get("source") or "tmdb-web",
                "logo_path": lp,
            }
            seeds.append(seed)
            existing_by_file[rel] = seed
    # Remove the empty public folder.
    try:
        OLD_PUBLIC_LOGOS.rmdir()
    except OSError:
        pass
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    LEGACY_SEEDS_JSON.write_text(json.dumps(seeds, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return seeds


def write_legacy_pointer() -> None:
    """Leave a tiny pointer at the old shelf-logos.json path."""
    note = {
        "_notice": "Superseded by shelf-logo-candidates.json. Raw logo files live in "
                   "portfolio/probes/shelf-logos-cache (gitignored); this path is "
                   "kept only as a pointer for older tooling.",
        "manifest": "shelf-logo-candidates.json",
        "cache_dir": "portfolio/probes/shelf-logos-cache",
    }
    LEGACY_JSON.write_text(json.dumps(note, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


# Main ----------------------------------------------------------------------

def is_resolved(slug: str, entry: dict | None) -> bool:
    if not entry:
        return False
    status = entry.get("status")
    if status in (None, "error"):
        return False
    for c in entry.get("candidates") or []:
        f = c.get("file") or ""
        if not f or not (CACHE_DIR / f).exists():
            return False
    return True


def save_manifest(manifest: dict) -> None:
    tmp = CANDIDATES_JSON.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, CANDIDATES_JSON)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("slugs", nargs="*")
    ap.add_argument("--slug", action="append", default=[], help="slug to process (repeatable)")
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--workers", type=int, default=6, help="parallel film/page workers")
    ap.add_argument("--img-workers", type=int, default=8, help="parallel image download workers")
    ap.add_argument("--force", action="store_true", help="re-resolve slugs already in the manifest")
    ap.add_argument("--quiet", action="store_true")
    args = ap.parse_args()

    posters_doc = json.loads(POSTERS_JSON.read_text(encoding="utf-8"))
    posters = posters_doc.get("films", {})
    all_slugs = list(posters.keys())

    # Migrate the 10 old public logos before loading seeds.
    seeds = migrate_old_public_logos()
    seeds_by_slug: dict[str, list[dict]] = {}
    for s in seeds:
        seeds_by_slug.setdefault(s["slug"], []).append(s)
    if OLD_PUBLIC_LOGOS.parent.exists():
        write_legacy_pointer()

    if CANDIDATES_JSON.exists():
        manifest = json.loads(CANDIDATES_JSON.read_text(encoding="utf-8"))
    else:
        manifest = {"_notice": "", "cache_dir": "", "films": {}}
    manifest["_notice"] = (
        "TMDB title-logo candidates for the shelf spines; fetched by "
        "fetch-shelf-logos.py. Raw files live in portfolio/probes/shelf-logos-cache "
        "(gitignored build cache). Aspect = length / thickness after trimming; "
        "status is one-line | stacked | solid | none | error."
    )
    manifest["cache_dir"] = "portfolio/probes/shelf-logos-cache"
    manifest.setdefault("films", {})

    requested = list(args.slugs) + list(args.slug)
    if requested:
        slugs = [s for s in requested if s in posters]
        missing = [s for s in requested if s not in posters]
        for s in missing:
            print(f"SKIP {s}: not in shelf-posters.json", file=sys.stderr)
    else:
        slugs = all_slugs

    todo: list[str] = []
    skipped = 0
    for slug in slugs:
        entry = manifest["films"].get(slug)
        if not args.force and is_resolved(slug, entry):
            skipped += 1
            continue
        if not posters[slug].get("tmdb_id"):
            manifest["films"][slug] = {
                "tmdb_id": None, "status": "error", "selected": None,
                "candidates": [], "error": "no tmdb_id in shelf-posters.json",
            }
            continue
        todo.append(slug)
        if args.limit and len(todo) >= args.limit:
            break

    tok = token()
    # Quick API probe so we do not send one doomed TLS request per worker.
    if todo and tok:
        try:
            probe = http(
                f"https://api.themoviedb.org/3/movie/{posters[todo[0]]['tmdb_id']}/images"
                "?include_image_language=en,ru,null",
                {"Authorization": f"Bearer {tok}", "Accept": "application/json"},
                timeout=6, tries=1,
            )
            if probe:
                api_mark(True)
        except Exception as e:  # noqa: BLE001
            api_mark(False)
            if not args.quiet:
                print(f"API unavailable ({type(e).__name__}: {e}); using r.jina.ai web fallback", flush=True)

    workers = max(1, min(int(args.workers or 4), 8))
    t0 = time.time()
    totals = {"downloaded": 0, "reused": 0, "pages": 0}
    failed: list[str] = []
    processed = 0
    lock = threading.Lock()

    img_workers = max(1, min(int(args.img_workers or 8), 16))
    img_pool = concurrent.futures.ThreadPoolExecutor(max_workers=img_workers)

    def run_one(slug: str):
        meta = posters[slug]
        title = str(meta.get("title") or "")
        orig = str(meta.get("original_title") or title)
        foreign_hint = (orig.strip() != title.strip()) or any(ord(ch) > 127 for ch in orig)
        return slug, process_film(
            slug, int(meta["tmdb_id"]), tok,
            seeds_by_slug.get(slug, []), img_pool, foreign_hint,
        )

    if todo:
        try:
            with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
                futs = {ex.submit(run_one, slug): slug for slug in todo}
                for fut in concurrent.futures.as_completed(futs):
                    slug = futs[fut]
                    try:
                        _, (entry, stats, errors) = fut.result()
                    except Exception as e:  # noqa: BLE001
                        entry = {
                            "tmdb_id": int(posters[slug]["tmdb_id"]), "status": "error",
                            "selected": None, "candidates": [],
                            "error": f"worker: {type(e).__name__}: {e}",
                        }
                        stats = {"downloaded": 0, "reused": 0, "pages": 0}
                        errors = [entry["error"]]
                    with lock:
                        manifest["films"][slug] = entry
                        save_manifest(manifest)
                        for k in totals:
                            totals[k] += stats.get(k, 0)
                        processed += 1
                        st = entry["status"]
                        if st == "error":
                            failed.append(slug)
                        if not args.quiet:
                            cand = entry.get("candidates") or []
                            first = cand[0] if cand else {}
                            shape = (f"{first.get('width')}x{first.get('height')} "
                                     f"a={first.get('aspect')} fill={first.get('fill')} "
                                     f"lang={first.get('lang')}") if first else ""
                            extra = f" | {entry.get('error')}" if st == "error" else ""
                            tim = (f" [{stats.get('sec', 0):.1f}s p{stats.get('page_s', 0):.1f}"
                                   f" i{stats.get('img_s', 0):.1f} d{stats.get('downloaded', 0)}]")
                            print(f"[{processed}/{len(todo)}] {st:8} {slug} "
                                  f"({len(cand)} cand{', ' + shape if shape else ''})"
                                  f"{tim}{extra}", flush=True)
        finally:
            img_pool.shutdown(wait=True)

    # Final summary and counts.
    counts: dict[str, int] = {}
    for slug in all_slugs:
        e = manifest["films"].get(slug)
        st = e.get("status") if e else "missing"
        counts[st] = counts.get(st, 0) + 1
    if failed:
        msg = ", ".join(failed)
        print(f"FAILED ({len(failed)}): {msg}", file=sys.stderr)
    summary = {
        "films_total": len(all_slugs),
        "manifest_films": len(manifest["films"]),
        "processed": processed,
        "skipped_resolved": skipped,
        "downloaded": totals["downloaded"],
        "reused": totals["reused"],
        "pages_fetched": totals["pages"],
        "seconds": round(time.time() - t0, 1),
        "counts": counts,
        "failed": failed,
    }
    print(json.dumps(summary, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
