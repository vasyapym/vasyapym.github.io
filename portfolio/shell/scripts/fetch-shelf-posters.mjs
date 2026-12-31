#!/usr/bin/env node
// Fetches TMDB w342 film posters for the shelf, stores them locally under
// portfolio/shell/public/shelf/posters/<slug>.jpg, and keeps a metadata cache
// in portfolio/shell/scripts/shelf-posters.json so a refresh never depends on
// TMDB being reachable or unchanged.
//
// Usage: node portfolio/shell/scripts/fetch-shelf-posters.mjs /path/to/personal [--limit N] [--force]
// Token: TMDB_READ_TOKEN in the environment, or ~/.config/tmdb_read_token.
// Needs Node 18+ (built-in fetch); no npm dependencies.
import { readFile, writeFile, mkdir, rename, stat, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SHELF = path.resolve(HERE, "../public/shelf");
const POSTERS = path.join(SHELF, "posters");
const CACHE = path.join(HERE, "shelf-posters.json");
const OVERRIDES = path.join(HERE, "shelf-poster-overrides.json");
const PERSONAL = process.argv[2];
const args = process.argv.slice(3);
const limitArg = args.indexOf("--limit");
const LIMIT = limitArg >= 0 ? Math.max(1, Number(args[limitArg + 1]) || 150) : 150;
const FORCE = args.includes("--force");
if (!PERSONAL) {
  console.error("usage: node fetch-shelf-posters.mjs <personal-clone> [--limit N] [--force]");
  process.exit(2);
}

const API = "https://api.themoviedb.org/3";
const IMAGE = "https://image.tmdb.org/t/p/w342/";
const REFRESH_DAYS = 150;
const MISS_RETRY_DAYS = 14;
const FAIL_LIMIT = 6;
const CONCURRENCY = 2;
const today = new Date().toISOString().slice(0, 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let TOKEN = process.env.TMDB_READ_TOKEN || "";
if (!TOKEN) {
  try { TOKEN = (await readFile(path.join(os.homedir(), ".config/tmdb_read_token"), "utf8")).trim(); } catch {}
}
if (!TOKEN) {
  console.error("No TMDB_READ_TOKEN set and ~/.config/tmdb_read_token not readable. Nothing fetched.");
  process.exit(2);
}

function parseCsv(text) {
  const rows = [];
  let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); field = ""; rows.push(row); row = []; }
    else if (c !== "\r") field += c;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  if (!rows.length) return [];
  const header = rows.shift();
  return rows.filter((r) => r.length > 1 || r[0] !== "").map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""])));
}

const norm = (s) => String(s || "")
  .toLowerCase()
  .normalize("NFD").replace(/\p{M}/gu, "")
  .replace(/&/g, " and ")
  .replace(/[’'`]/g, "")
  .replace(/[^a-z0-9]+/g, " ")
  .trim();

async function apiJson(url) {
  let last;
  for (let i = 0; i < 6; i++) {
    try {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 20000);
      const r = await fetch(url, { headers: { Authorization: `Bearer ${TOKEN}`, Accept: "application/json" }, signal: ac.signal });
      clearTimeout(timer);
      if (r.status === 429) { await sleep(1500 * (i + 1)); continue; }
      if (r.status === 401) throw new Error("TMDB token rejected (401)");
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } catch (e) { last = e; await sleep(1200 * (i + 1)); }
  }
  throw last;
}

function scoreResult(m, film) {
  const wantT = norm(film.title);
  const wantY = Number(film.year);
  const names = [m.title, m.original_title].map(norm).filter(Boolean);
  let titleScore = 0;
  for (const n of names) {
    if (n === wantT) titleScore = Math.max(titleScore, 3);
    else if (n.length >= 6 && (n.includes(wantT) || wantT.includes(n))) titleScore = Math.max(titleScore, 2);
  }
  if (!titleScore) return -1;
  const y = Number((m.release_date || "").slice(0, 4)) || null;
  let yScore = 0;
  if (y === wantY) yScore = 3;
  else if (y && Math.abs(y - wantY) === 1) yScore = 1;
  else return -1;
  return titleScore * 10 + yScore;
}

async function searchTmdb(film) {
  const q = `${API}/search/movie?query=${encodeURIComponent(film.title)}&year=${encodeURIComponent(film.year)}&include_adult=false&language=en-US&page=1`;
  let data = await apiJson(q);
  let results = data.results || [];
  let ranked = results.map((m) => ({ m, s: scoreResult(m, film) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s);
  if (!ranked.length) {
    const data2 = await apiJson(`${API}/search/movie?query=${encodeURIComponent(film.title)}&include_adult=false&language=en-US&page=1`);
    results = data2.results || [];
    ranked = results.map((m) => ({ m, s: scoreResult(m, film) })).filter((x) => x.s >= 0).sort((a, b) => b.s - a.s);
  }
  const best = ranked[0];
  if (!best || !best.m.poster_path) {
    return { miss: true, reason: results.length ? "no confident title/year+poster match" : "no results",
      candidates: results.slice(0, 4).map((m) => ({ id: m.id, title: m.title, original_title: m.original_title, year: (m.release_date || "").slice(0, 4), poster_path: m.poster_path })) };
  }
  return { tmdb_id: best.m.id, tmdb_title: best.m.title, original_title: best.m.original_title, release_date: best.m.release_date,
    poster_path: best.m.poster_path, via: "search", score: best.s };
}

async function downloadPoster(film, posterPath) {
  const name = posterPath.replace(/^\//, "");
  const urls = [IMAGE + name, "https://wsrv.nl/?url=" + encodeURIComponent("https://image.tmdb.org/t/p/w342/" + name)];
  let last;
  for (const url of urls) {
    for (let i = 0; i < 3; i++) {
      try {
        const ac = new AbortController();
        const timer = setTimeout(() => ac.abort(), 30000);
        const r = await fetch(url, { signal: ac.signal });
        clearTimeout(timer);
        if (!r.ok) throw new Error("HTTP " + r.status);
        const buf = Buffer.from(await r.arrayBuffer());
        if (buf.length < 1000) throw new Error("too small");
        const isJpg = buf[0] === 0xff && buf[1] === 0xd8;
        if (!isJpg) throw new Error("not a JPEG");
        await mkdir(POSTERS, { recursive: true });
        const dest = path.join(POSTERS, `${film.slug}.jpg`);
        const tmp = dest + ".tmp";
        await writeFile(tmp, buf);
        await rename(tmp, dest);
        return { bytes: buf.length, format: "jpg" };
      } catch (e) { last = e; await sleep(900 * (i + 1)); }
    }
  }
  throw last;
}

function ageDays(dateStr) {
  if (!dateStr) return Infinity;
  const t = Date.parse(dateStr);
  return Number.isFinite(t) ? (Date.now() - t) / 86400000 : Infinity;
}

let cacheChain = Promise.resolve();
function writeCache(cache) {
  const data = JSON.stringify(cache, null, 2) + "\n";
  cacheChain = cacheChain.then(async () => {
    const tmp = CACHE + ".tmp";
    await writeFile(tmp, data);
    await rename(tmp, CACHE);
  });
  return cacheChain;
}

async function main() {
  const films = parseCsv(await readFile(path.join(PERSONAL, "letterboxd/films.csv"), "utf8"));
  const overrides = existsSync(OVERRIDES) ? JSON.parse(await readFile(OVERRIDES, "utf8")) : {};
  let cache;
  if (existsSync(CACHE)) cache = JSON.parse(await readFile(CACHE, "utf8"));
  else cache = { _notice: "", _source: "", films: {} };
  cache.films ||= {};
  cache._notice = "TMDB poster metadata cache for the shelf page; generated by fetch-shelf-posters.mjs";
  cache._source = "https://www.themoviedb.org";
  await mkdir(POSTERS, { recursive: true });

  const queue = [];
  let fresh = 0, skippedMisses = 0;
  for (const f of films) {
    const e = cache.films[f.slug];
    const fp = path.join(POSTERS, `${f.slug}.jpg`);
    const fileOk = existsSync(fp) && (await stat(fp)).size > 1000;
    if (!FORCE && fileOk && e && !e.miss && ageDays(e.resolved_at) <= REFRESH_DAYS) { fresh++; continue; }
    if (!FORCE && e && e.miss && ageDays(e.checked_at) <= MISS_RETRY_DAYS && overrides[f.slug] === undefined) { skippedMisses++; continue; }
    queue.push(f);
  }
  const work = queue.slice(0, LIMIT);
  let lookups = 0, got = 0, misses = 0, failures = 0, processed = 0;
  const failedLog = [];
  let stop = false;
  async function worker() {
    while (work.length && !stop) {
      const f = work.shift();
      processed++;
      const ov = overrides[f.slug];
      const old = cache.films[f.slug] || {};
      try {
        if (ov === null) {
          cache.films[f.slug] = { title: f.title, year: Number(f.year), miss: true, checked_at: today, reason: "override null" };
          misses++;
          await writeCache(cache);
          continue;
        }
        let res;
        if (ov && ov.tmdb_id && ov.poster_path) {
          res = { tmdb_id: ov.tmdb_id, tmdb_title: ov.tmdb_title || f.title, poster_path: ov.poster_path, via: "override", score: 99 };
        } else if (ov && ov.tmdb_id) {
          const kind = ov.tmdb_type === "tv" ? "tv" : "movie";
          const d = await apiJson(`${API}/${kind}/${ov.tmdb_id}?language=en-US`);
          if (!d.poster_path) throw new Error("override has no poster_path on TMDB");
          res = { tmdb_id: ov.tmdb_id, tmdb_title: d.title || d.name || ov.tmdb_title || f.title, poster_path: d.poster_path, via: "override-detail", score: 99 };
          lookups++;
        } else {
          res = await searchTmdb(f);
          lookups++;
          await sleep(120);
        }
        if (res.miss) {
          cache.films[f.slug] = { title: f.title, year: Number(f.year), miss: true, checked_at: today, reason: res.reason, candidates: res.candidates };
          misses++;
          console.log(`MISS ${f.slug} (${f.title}, ${f.year}) — ${res.reason}`);
        } else {
          const dl = await downloadPoster(f, res.poster_path);
          cache.films[f.slug] = {
            title: f.title, year: Number(f.year), tmdb_id: res.tmdb_id, tmdb_title: res.tmdb_title,
            original_title: res.original_title, release_date: res.release_date,
            poster_path: res.poster_path,
            resolved_at: old.resolved_at && old.poster_path === res.poster_path && old.tmdb_id === res.tmdb_id ? old.resolved_at : today,
            checked_at: today, via: res.via, score: res.score,
            file: `${f.slug}.jpg`, file_downloaded_at: today, bytes: dl.bytes,
          };
          got++;
        }
        await writeCache(cache);
      } catch (e) {
        failures++; failedLog.push(`${f.slug}: ${e.message}`);
        console.error(`FAIL ${f.slug}: ${e.message}`);
        if (failures >= FAIL_LIMIT) { stop = true; }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, work.length) }, () => worker()));
  await writeCache(cache);
  const files = existsSync(POSTERS) ? (await readdir(POSTERS)).filter((x) => x.endsWith(".jpg")) : [];
  console.log(JSON.stringify({ today, films: films.length, fresh, skipped_misses: skippedMisses, queued: queue.length, processed, lookups, got, misses, failures, failed: failedLog, poster_files: files.length }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
