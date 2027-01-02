#!/usr/bin/env node
// Builds portfolio/shell/public/shelf/index.html from the private personal clone.
// Usage: node portfolio/shell/scripts/build-shelf.mjs /Users/vasyapym/Documents/personal
// No dependencies; not part of `npm run build`.
//
// Round 66: "Private Cinematheque Archive". The static page is the no-JS default:
// Shelf view, grouped By Rating. Rated films stand as physical DVD spines with
// deterministic curated face-out keep-cases, standing era divider tabs, a top
// favourites ledge, a dark cedar FREE crate, a leaning unrated case and a typed
// CD rack. shelf.js adds search, filters, era timeline, Covers/Decade modes and
// the case dialog.

import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const shelfDir = resolve(scriptDir, "../public/shelf");

const SNAPSHOT_DATE = "26 December 2026";
const PROFILE_URL_LETTERBOXD = "https://letterboxd.com/vasyapym/";
const PROFILE_URL_MUSICBOARD = "https://musicboard.app/vasyapym";
const SITE_TITLE = "vasyapym's shelf";
const SITE_DESCRIPTION = "563 films and 103 albums, sorted by how much I liked them";
const OG_IMAGE = "https://vasyapym.github.io/shelf/preview.png";
const TMDB_NOTICE =
  "This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.";
const LEDGER_LINE = "563 films · 103 albums · 1920s–2020s";

const SHELF_RATINGS = [5, 4.5, 4, 3.5, 3, 2.5, 2];
const EXPECTED_SHELF_FILMS = { 5: 56, 4.5: 58, 4: 117, 3.5: 91, 3: 89, 2.5: 69, 2: 49 };
const EXPECTED_SHELF_ALBUMS = { 5: 21, 4.5: 10, 4: 19, 3.5: 21, 3: 24, 2.5: 4, 2: 2 };
const EXPECTED_FILM_RATINGS = {
  5: 60, 4.5: 58, 4: 117, 3.5: 91, 3: 89, 2.5: 69, 2: 49,
  1.5: 23, 1: 5, 0.5: 1, unrated: 1,
};
const ALLOWED_RATINGS = new Set([0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5]);
const DECADES = [1920, 1930, 1940, 1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];
const EXPECTED_DECADE_COUNTS = {
  1920: 9, 1930: 12, 1940: 9, 1950: 15, 1960: 22, 1970: 19,
  1980: 31, 1990: 34, 2000: 44, 2010: 67, 2020: 301,
};
const EXPECTED_FACE_OUT = 38; // round 67: 1 per decade cluster of 8+, +1 per further 14 films (529 rated shelf films)
const EXPECTED_ERA_DIVIDERS = 70;
const EXPECTED_EAGER = 4; // the four favourites only
const CHIP_LABELS = {
  "Alfred Hitchcock": "Hitchcock",
  "Yorgos Lanthimos": "Lanthimos",
  "Francis Ford Coppola": "Coppola",
  "Wong Kar-wai": "Wong Kar-wai",
  "Park Chan-wook": "Park Chan-wook",
  "Akira Kurosawa": "Kurosawa",
  "David Lynch": "Lynch",
  "1930s Universal horror": "1930s Universal horror",
};
const EXPECTED_FILMMAKER_COUNTS = {
  Hitchcock: 26, Lanthimos: 8, Coppola: 5, "Wong Kar-wai": 5,
  "Park Chan-wook": 6, Kurosawa: 4, Lynch: 8, "1930s Universal horror": 4,
};

function fail(message) {
  console.error(`build-shelf: ${message}`);
  process.exit(1);
}

function assertEqual(actual, expected, label) {
  if (actual !== expected) {
    fail(`${label}: expected ${expected}, got ${actual}`);
  }
}

function arg() {
  const input = process.argv[2];
  if (!input) {
    fail("Usage: node portfolio/shell/scripts/build-shelf.mjs <path-to-personal-clone>");
  }
  return resolve(input);
}

function readText(path) {
  if (!existsSync(path)) fail(`Missing required file: ${path}`);
  return readFileSync(path, "utf8");
}

function parseCSV(text, label) {
  const src = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  let atFieldStart = true;
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && atFieldStart) {
      quoted = true;
      atFieldStart = false;
    } else if (ch === ",") {
      row.push(field);
      field = "";
      atFieldStart = true;
    } else if (ch === "\n") {
      row.push(field);
      field = "";
      atFieldStart = true;
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else {
      field += ch;
      atFieldStart = false;
    }
  }
  if (quoted) fail(`${label}: unterminated quoted field`);
  if (field !== "" || row.length > 0) {
    row.push(field);
    if (row.length > 1 || row[0] !== "") rows.push(row);
  }
  if (rows.length === 0) fail(`${label}: empty CSV`);
  const header = rows.shift();
  return rows.map((values, index) => {
    if (values.length !== header.length) {
      fail(`${label}: row ${index + 2} has ${values.length} fields, expected ${header.length}`);
    }
    const obj = {};
    header.forEach((key, i) => { obj[key] = values[i]; });
    return obj;
  });
}

function parseRating(raw, context, { allowEmpty = false } = {}) {
  const value = String(raw ?? "").trim();
  if (value === "") {
    if (allowEmpty) return null;
    fail(`${context}: missing rating`);
  }
  const num = Number(value);
  if (!Number.isFinite(num) || !ALLOWED_RATINGS.has(num)) {
    fail(`${context}: rating "${raw}" is not a half-star step between 0.5 and 5`);
  }
  return num;
}

const ratingStr = (rating) => (rating === null || rating === undefined ? "" : String(rating));
const shelfKey = (rating) => String(Math.round(rating * 10)); // 5 -> 50, 4.5 -> 45
const decadeOf = (year) => Math.floor(year / 10) * 10;
const decadeLabel = (year) => `${decadeOf(year)}s`;

function parseAlbumReviewsMarkdown(markdown) {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const sections = [];
  let current = null;
  for (const line of lines) {
    const heading = line.match(/^##\s+(.+?)\s*$/);
    if (heading) {
      if (current) sections.push(current);
      current = { heading: heading[1], lines: [] };
      continue;
    }
    if (current) current.lines.push(line);
  }
  if (current) sections.push(current);

  const reviews = [];
  for (const section of sections) {
    const albumLine = section.lines.find((line) => /^-\s+\*\*Album:\*\*\s*\S+/.test(line.trim()));
    if (!albumLine) fail(`musicboard/reviews.md: section "${section.heading}" has no Album link`);
    const url = albumLine.trim().match(/^-\s+\*\*Album:\*\*\s*(\S+)/)[1];
    const quoteLines = [];
    let started = false;
    for (const line of section.lines) {
      if (/^>/.test(line)) {
        started = true;
        quoteLines.push(line.replace(/^> ?/, ""));
      } else if (started && line.trim() === "") {
        break;
      } else if (started) {
        break;
      }
    }
    const text = quoteLines.join("\n").replace(/\n+$/, "");
    if (!text) fail(`musicboard/reviews.md: section "${section.heading}" has an empty review`);
    reviews.push({ heading: section.heading, url, text });
  }
  return reviews;
}

const esc = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const escAttr = (value) =>
  esc(value).replace(/\r/g, "").replace(/\n/g, "&#10;");

// Pure helpers (kept local so the generator does not depend on browser modules).
function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
const pick = (text, salt, count) => hash(`${salt}:${text}`) % count;
function tilt(id) {
  const h = hash(`tilt:${id}`);
  const magnitude = 4 + ((h >>> 8) % 17); // 0.4 .. 2.0
  const sign = (h >>> 16) & 1 ? 1 : -1;
  return (sign * magnitude) / 10;
}
const cdTone = (artist) => pick(String(artist).toLowerCase(), "cd-tone", 5);
const hasCyrillic = (text) => /\p{Script=Cyrillic}/u.test(String(text));
const langAttr = (text) => (hasCyrillic(text) ? ' lang="ru"' : "");

function ratingText(rating) {
  if (rating === null || rating === undefined || rating === "") return "Not rated";
  const value = Number(rating);
  const whole = Math.floor(value);
  return `${whole || ""}${value % 1 ? "½" : ""}`;
}
function ratingWords(rating) {
  if (rating === null || rating === undefined || rating === "") return "not rated";
  const value = Number(rating);
  if (value === 0.5) return "half a star";
  if (value === 1) return "one star";
  const word = ["", "one", "two", "three", "four", "five"][Math.floor(value)];
  return `${word}${value % 1 ? " and a half" : ""} stars`;
}
const filmName = (film) =>
  `${film.title}, ${film.year}, ${ratingWords(film.rating)}` +
  `${film.liked ? ", liked" : ""}${film.review != null ? ", reviewed" : ""}`;
const byYearTitle = (a, b) =>
  a.year - b.year ||
  a.title.localeCompare(b.title, "en") ||
  a.slug.localeCompare(b.slug, "en");

const byArtistAlbum = (a, b) =>
  a.artist.localeCompare(b.artist, "en") ||
  a.album.localeCompare(b.album, "en") ||
  String(a.id).localeCompare(String(b.id), "en");

const plural = (count, singular, pluralForm = `${singular}s`) =>
  `${count} ${count === 1 ? singular : pluralForm}`;

function parseAlbumUrl(url) {
  return url.trim().replace(/\/+$/, "");
}

// WCAG contrast for verifying the palette file.
function luminance(hex) {
  const raw = hex.replace("#", "");
  const channels = [0, 2, 4].map((i) => parseInt(raw.slice(i, i + 2), 16) / 255);
  const lin = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}
function contrastRatio(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

// ---------------------------------------------------------------------------
// Read the personal clone.

const personalDir = arg();
const filmsCsvPath = join(personalDir, "letterboxd/films.csv");
const reviewsCsvPath = join(personalDir, "letterboxd/reviews.csv");
const albumsCsvPath = join(personalDir, "musicboard/albums.csv");
const albumReviewsPath = join(personalDir, "musicboard/reviews.md");
const profileJsonPath = join(personalDir, "letterboxd/data/profile.json");

const filmRows = parseCSV(readText(filmsCsvPath), "letterboxd/films.csv");
const reviewRows = parseCSV(readText(reviewsCsvPath), "letterboxd/reviews.csv");
const albumRows = parseCSV(readText(albumsCsvPath), "musicboard/albums.csv");
const albumReviewSections = parseAlbumReviewsMarkdown(readText(albumReviewsPath));
let profile;
try {
  profile = JSON.parse(readText(profileJsonPath));
} catch (error) {
  fail(`letterboxd/data/profile.json: invalid JSON (${error.message})`);
}

assertEqual(filmRows.length, 563, "Film count");
assertEqual(albumRows.length, 103, "Album count");
assertEqual(reviewRows.length, 25, "Film review count");
assertEqual(albumReviewSections.length, 3, "Album review count");

const reviewBySlug = new Map();
for (const row of reviewRows) {
  const slug = row.slug;
  if (!slug) fail("letterboxd/reviews.csv: row without slug");
  if (reviewBySlug.has(slug)) fail(`letterboxd/reviews.csv: duplicate review for slug "${slug}"`);
  const spoilersSource = String(row.spoilers ?? "").trim().toLowerCase();
  if (spoilersSource !== "true" && spoilersSource !== "false") {
    fail(`letterboxd/reviews.csv: spoilers must be true or false for "${slug}"`);
  }
  reviewBySlug.set(slug, {
    review: row.review ?? "",
    spoiler: spoilersSource === "true",
  });
}

const films = [];
const filmBySlug = new Map();
for (const row of filmRows) {
  const slug = row.slug;
  if (!slug) fail("letterboxd/films.csv: row without slug");
  if (!/^[a-z0-9-]+$/.test(slug)) fail(`letterboxd/films.csv: slug "${slug}" is not a URL-safe id`);
  if (filmBySlug.has(slug)) fail(`letterboxd/films.csv: duplicate slug "${slug}"`);
  const title = row.title;
  if (!title) fail(`letterboxd/films.csv: "${slug}" has no title`);
  const year = Number(row.year);
  if (!Number.isInteger(year) || year < 1880 || year > 2100) {
    fail(`letterboxd/films.csv: "${slug}" has invalid year "${row.year}"`);
  }
  if (year < 1920 || year > 2029) fail(`letterboxd/films.csv: "${slug}" year ${year} is outside the 1920s–2020s timeline`);
  const rating = parseRating(row.my_rating, `film "${slug}"`, { allowEmpty: true });
  const likedRaw = String(row.liked ?? "").trim().toLowerCase();
  if (likedRaw !== "true" && likedRaw !== "false") {
    fail(`letterboxd/films.csv: liked must be true or false for "${slug}"`);
  }
  const reviewedRaw = String(row.reviewed ?? "").trim().toLowerCase();
  if (reviewedRaw !== "true" && reviewedRaw !== "false") {
    fail(`letterboxd/films.csv: reviewed must be true or false for "${slug}"`);
  }
  const reviewed = reviewedRaw === "true";
  const review = reviewBySlug.get(slug);
  if (reviewed && !review) {
    fail(`letterboxd/films.csv: "${slug}" is marked reviewed but has no row in reviews.csv`);
  }
  if (!reviewed && review) {
    fail(`letterboxd/reviews.csv: "${slug}" has a review but is not marked reviewed in films.csv`);
  }
  const times = Number(row.times_logged);
  if (!Number.isInteger(times) || times < 0) {
    fail(`letterboxd/films.csv: "${slug}" has invalid rewatch count "${row.times_logged}"`);
  }
  const url = row.letterboxd_url;
  if (!url || !/^https:\/\//.test(url)) {
    fail(`letterboxd/films.csv: "${slug}" has invalid letterboxd_url`);
  }
  if (!url.startsWith("https://letterboxd.com/film/")) {
    fail(`letterboxd/films.csv: "${slug}" has non-film Letterboxd URL "${url}"`);
  }
  const film = {
    slug,
    title,
    year,
    decade: decadeLabel(year),
    rating,
    liked: likedRaw === "true",
    times,
    url,
    review: review ? review.review : null,
    spoiler: review ? review.spoiler : false,
    favourite: false,
  };
  films.push(film);
  filmBySlug.set(slug, film);
}
for (const slug of reviewBySlug.keys()) {
  if (!filmBySlug.has(slug)) fail(`letterboxd/reviews.csv: "${slug}" is not in films.csv`);
}

const albumReviewByUrl = new Map();
for (const review of albumReviewSections) {
  const key = parseAlbumUrl(review.url);
  if (albumReviewByUrl.has(key)) {
    fail(`musicboard/reviews.md: duplicate album review for ${review.url}`);
  }
  albumReviewByUrl.set(key, review.text);
}

const albums = [];
const albumById = new Map();
for (const row of albumRows) {
  const id = String(row.album_id ?? "").trim();
  if (!id) fail("musicboard/albums.csv: row without album_id");
  if (albumById.has(id)) fail(`musicboard/albums.csv: duplicate album_id "${id}"`);
  const artist = row.artist;
  const album = row.album;
  if (!artist || !album) fail(`musicboard/albums.csv: album "${id}" lacks artist or album`);
  const rating = parseRating(row.latest_rating, `album "${id}"`);
  const first = parseRating(row.first_rating, `album "${id}" first_rating`, { allowEmpty: true });
  const times = Number(row.times_logged);
  if (!Number.isInteger(times) || times < 1) {
    fail(`musicboard/albums.csv: album "${id}" has invalid play count "${row.times_logged}"`);
  }
  const year = Number(String(row.release_date ?? "").trim().slice(0, 4));
  if (!Number.isInteger(year) || year < 1900 || year > 2100) {
    fail(`musicboard/albums.csv: album "${id}" has invalid year in "${row.release_date}"`);
  }
  const genres = String(row.genres ?? "").trim();
  if (!genres) fail(`musicboard/albums.csv: album "${id}" has no genres`);
  const url = row.album_url;
  if (!url || !/^https:\/\//.test(url)) {
    fail(`musicboard/albums.csv: album "${id}" has invalid album_url`);
  }
  const item = {
    id,
    artist,
    album,
    rating,
    first,
    times,
    year,
    genres,
    url,
    review: albumReviewByUrl.get(parseAlbumUrl(url)) ?? null,
  };
  albums.push(item);
  albumById.set(id, item);
}
for (const url of albumReviewByUrl.keys()) {
  if (!albums.some((album) => parseAlbumUrl(album.url) === url)) {
    fail(`musicboard/reviews.md: review album URL ${url} is not in albums.csv`);
  }
}
const albumsWithReviews = albums.filter((album) => album.review !== null).length;
assertEqual(albumsWithReviews, 3, "Albums with reviews");

// Decade counts over all 563 films (the Cinema Era Timeline).
const decadeCounts = new Map(DECADES.map((d) => [d, 0]));
for (const film of films) {
  const d = decadeOf(film.year);
  if (!decadeCounts.has(d)) fail(`Film "${film.slug}" has year ${film.year} outside 1920s–2020s`);
  decadeCounts.set(d, decadeCounts.get(d) + 1);
}
for (const d of DECADES) {
  assertEqual(decadeCounts.get(d), EXPECTED_DECADE_COUNTS[d], `Films in the ${d}s`);
}

// Favourite films from the profile, ordered by year.
if (!Array.isArray(profile.favorite_films)) {
  fail("letterboxd/data/profile.json: favorite_films is missing");
}
const favourites = [];
for (const favourite of profile.favorite_films) {
  const matches = films.filter(
    (film) => film.title === favourite.title && film.year === Number(favourite.year),
  );
  if (matches.length !== 1) {
    fail(
      `letterboxd/data/profile.json: favourite "${favourite.title}" (${favourite.year}) matches ${matches.length} films in films.csv`,
    );
  }
  const film = matches[0];
  if (favourites.includes(film)) fail(`Profile lists favourite "${favourite.title}" twice`);
  if (film.rating !== 5) {
    fail(`Favourite "${favourite.title}" is rated ${film.rating}, expected 5 stars`);
  }
  film.favourite = true;
  favourites.push(film);
}
assertEqual(favourites.length, 4, "Favourite film count");
const topFilms = favourites.slice().sort(byYearTitle);

// Partition films.
const favouriteSet = new Set(favourites);
const unratedFilms = films.filter((film) => film.rating === null);
if (unratedFilms.length !== 1 || unratedFilms[0].slug !== "bummer" || unratedFilms[0].title !== "Bummer") {
  fail(
    `Expected exactly one unrated film, Bummer (slug "bummer"); found ${unratedFilms
      .map((film) => `${film.title} [${film.slug}]`)
      .join(", ") || "none"}`,
  );
}
const unratedFilm = unratedFilms[0];

const remainingFilms = films.filter((film) => !favouriteSet.has(film));
const shelfFilmGroups = new Map(SHELF_RATINGS.map((rating) => [rating, []]));
const boxFilms = [];
for (const film of remainingFilms) {
  if (film.rating === null) continue;
  if (film.rating <= 1.5) {
    boxFilms.push(film);
  } else {
    const group = shelfFilmGroups.get(film.rating);
    if (!group) {
      fail(`Film "${film.title}" has rating ${film.rating} outside the expected shelves`);
    }
    group.push(film);
  }
}
for (const group of shelfFilmGroups.values()) group.sort(byYearTitle);
boxFilms.sort(byYearTitle);

// Validate film totals.
const filmRatingCounts = new Map();
for (const film of films) {
  const key = film.rating === null ? "unrated" : String(film.rating);
  filmRatingCounts.set(key, (filmRatingCounts.get(key) ?? 0) + 1);
}
for (const [key, expected] of Object.entries(EXPECTED_FILM_RATINGS)) {
  const actual = filmRatingCounts.get(key) ?? 0;
  if (actual !== expected) {
    fail(`Film rating total mismatch for ${key === "unrated" ? "unrated" : `${key} stars`}: expected ${expected}, got ${actual}`);
  }
}
for (const [key, actual] of filmRatingCounts.entries()) {
  if (!(key in EXPECTED_FILM_RATINGS)) {
    fail(`Film rating total mismatch: unexpected rating bucket "${key}" with ${actual} films`);
  }
}
for (const rating of SHELF_RATINGS) {
  const actual = shelfFilmGroups.get(rating).length;
  const expected = EXPECTED_SHELF_FILMS[rating];
  if (actual !== expected) {
    fail(`Shelf total mismatch for ${rating} stars: expected ${expected} films, got ${actual}`);
  }
}
assertEqual(boxFilms.length, 29, "Box film count");
assertEqual(
  boxFilms.length + SHELF_RATINGS.reduce((n, r) => n + shelfFilmGroups.get(r).length, 0) + topFilms.length + 1,
  563,
  "Film total partition",
);
const likedFilms = films.filter((film) => film.liked);
assertEqual(likedFilms.length, 43, "Liked film count");
const filmReviewCount = films.filter((film) => film.review !== null).length;
assertEqual(filmReviewCount, 25, "Film reviews emitted");

// Partition albums.
const albumStacks = new Map(SHELF_RATINGS.map((rating) => [rating, []]));
const boxAlbums = [];
for (const album of albums) {
  if (album.rating <= 1.5) {
    boxAlbums.push(album);
  } else {
    const stack = albumStacks.get(album.rating);
    if (!stack) fail(`Album "${album.artist} — ${album.album}" has unexpected rating ${album.rating}`);
    stack.push(album);
  }
}
for (const stack of albumStacks.values()) stack.sort(byArtistAlbum);
boxAlbums.sort(byArtistAlbum);
for (const rating of SHELF_RATINGS) {
  const actual = albumStacks.get(rating).length;
  const expected = EXPECTED_SHELF_ALBUMS[rating];
  if (actual !== expected) {
    fail(`Album stack total mismatch for ${rating} stars: expected ${expected}, got ${actual}`);
  }
}
assertEqual(boxAlbums.length, 2, "Box album count");
assertEqual(
  boxAlbums.length + SHELF_RATINGS.reduce((n, r) => n + albumStacks.get(r).length, 0),
  103,
  "Album total partition",
);
const stackAlbumsTotal = 101;

// Filmmaker index from the shared mapping.
const filmmakersPath = join(scriptDir, "shelf-filmmakers.json");
let filmmakers = {};
try {
  filmmakers = JSON.parse(readText(filmmakersPath));
} catch (error) {
  fail(`portfolio/shell/scripts/shelf-filmmakers.json: invalid JSON (${error.message})`);
}
if (filmmakers === null || Array.isArray(filmmakers) || typeof filmmakers !== "object") {
  fail("portfolio/shell/scripts/shelf-filmmakers.json: expected an object mapping label -> slug array");
}
const filmmakerEntries = [];
for (const [name, slugs] of Object.entries(filmmakers)) {
  if (!Array.isArray(slugs) || slugs.some((slug) => typeof slug !== "string")) {
    fail(`shelf-filmmakers.json: "${name}" must map to an array of slug strings`);
  }
  const uniqueSlugs = [...new Set(slugs)];
  const missing = uniqueSlugs.filter((slug) => !filmBySlug.has(slug));
  if (missing.length > 0) {
    fail(`shelf-filmmakers.json: "${name}" lists unknown film slug(s): ${missing.join(", ")}`);
  }
  if (uniqueSlugs.length === 0) fail(`shelf-filmmakers.json: "${name}" has no films`);
  const label = CHIP_LABELS[name] ?? name.split(/\s+/).pop();
  filmmakerEntries.push({ name, label, slugs: uniqueSlugs, count: uniqueSlugs.length });
}
assertEqual(filmmakerEntries.length, 8, "Filmmaker filter count");
for (const entry of filmmakerEntries) {
  const expected = EXPECTED_FILMMAKER_COUNTS[entry.label];
  if (expected === undefined) fail(`Unexpected filmmaker "${entry.label}"`);
  assertEqual(entry.count, expected, `Filmmaker count for "${entry.label}"`);
}

// Round 67: spine placeholder swatches now come from the spine-bake output
// (mean colour of each baked strip), not the old poster-hue palette.
const placeholderPath = join(scriptDir, "shelf-spine-placeholders.json");
let spineColors;
try {
  spineColors = JSON.parse(readText(placeholderPath));
} catch (error) {
  fail(`portfolio/shell/scripts/shelf-spine-placeholders.json: invalid JSON (${error.message})`);
}
if (!Array.isArray(spineColors.swatches) || spineColors.swatches.length !== 16) {
  fail("shelf-spine-placeholders.json: expected 16 swatches");
}
const SWATCH_IDS = "0123456789abcdef".split("");
const swatchById = new Map();
for (const swatch of spineColors.swatches) {
  if (!SWATCH_IDS.includes(swatch.id)) fail(`shelf-spine-placeholders.json: invalid swatch id "${swatch.id}"`);
  if (swatchById.has(swatch.id)) fail(`shelf-spine-placeholders.json: duplicate swatch id "${swatch.id}"`);
  if (!/^#[0-9a-fA-F]{6}$/.test(swatch.bg) || !/^#[0-9a-fA-F]{6}$/.test(swatch.fg)) {
    fail(`shelf-spine-placeholders.json: swatch "${swatch.id}" has invalid bg/fg hex`);
  }
  const contrast = contrastRatio(swatch.bg, swatch.fg);
  if (contrast < 5.5) {
    fail(`shelf-spine-placeholders.json: swatch "${swatch.id}" contrast ${contrast.toFixed(2)} is below 5.5`);
  }
  swatchById.set(swatch.id, { ...swatch, contrast });
}
for (const id of SWATCH_IDS) {
  if (!swatchById.has(id)) fail(`shelf-spine-placeholders.json: missing swatch "${id}"`);
}
if (!spineColors.films || typeof spineColors.films !== "object") {
  fail("shelf-spine-placeholders.json: missing films map");
}
const swatchOf = new Map();
for (const film of films) {
  const id = spineColors.films[film.slug];
  if (!SWATCH_IDS.includes(id)) fail(`shelf-spine-placeholders.json: film "${film.slug}" has invalid swatch "${id}"`);
  swatchOf.set(film.slug, id);
}
for (const slug of Object.keys(spineColors.films)) {
  if (!filmBySlug.has(slug)) fail(`shelf-spine-placeholders.json: unknown film slug "${slug}"`);
}

// Local posters and thumbnails.
const postersDir = join(shelfDir, "posters");
const thumbsDir = join(postersDir, "t");
const isFile = (path) => existsSync(path) && statSync(path).isFile();
const filmHasPoster = new Map(films.map((film) => [film.slug, isFile(join(postersDir, `${film.slug}.jpg`))]));
const missingPosters = films.filter((film) => !filmHasPoster.get(film.slug));
if (missingPosters.length > 0) {
  fail(`Missing local poster(s): ${missingPosters.map((film) => film.slug).join(", ")}`);
}
const filmHasThumb = new Map(films.map((film) => [film.slug, isFile(join(thumbsDir, `${film.slug}.webp`))]));
const thumbCount = [...filmHasThumb.values()].filter(Boolean).length;
assertEqual(thumbCount, 563, "Film thumbnail count");
// Round 67: every film has a baked 66×648 WebP spine (3× of 22×216 CSS px).
const spinesDir = join(shelfDir, "spines");
const missingSpines = films.filter((film) => !isFile(join(spinesDir, `${film.slug}.webp`)));
if (missingSpines.length > 0) {
  fail(`Missing baked spine WebP(s): ${missingSpines.slice(0, 8).map((film) => film.slug).join(", ")}`);
}
if (!isFile(join(shelfDir, "tmdb.svg"))) {
  fail("public/shelf/tmdb.svg is missing; posters require the local TMDB logo");
}

// ---------------------------------------------------------------------------
// Deterministic face-out curation (round 67).
// One face-out per decade cluster of 8 or more films, plus one for each further
// 14 films across the rated shelves (529 films -> 38 faces, accept 36–52).
// Faces are spread within each shelf/decade cluster so no two touch; liked
// films are preferred nearest the even targets. Deterministic.

function decadeClusters(group) {
  const clusters = [];
  let current = null;
  for (const film of group) {
    if (!current || current.decade !== film.decade) {
      current = { decade: film.decade, films: [] };
      clusters.push(current);
    }
    current.films.push(film);
  }
  return clusters;
}
const allClusters = [];
for (const rating of SHELF_RATINGS) {
  for (const cluster of decadeClusters(shelfFilmGroups.get(rating))) {
    allClusters.push({ rating, decade: cluster.decade, films: cluster.films });
  }
}
const decadeTotals = new Map();
for (const cluster of allClusters) {
  decadeTotals.set(cluster.decade, (decadeTotals.get(cluster.decade) || 0) + cluster.films.length);
}
const quotaByDecade = new Map();
let faceQuota = 0;
for (const [decade, n] of decadeTotals) {
  const q = n >= 8 ? 1 + Math.floor((n - 8) / 14) : 0;
  quotaByDecade.set(decade, q);
  faceQuota += q;
}
function chooseFaces(films, k) {
  const chosen = [];
  const n = films.length;
  for (let j = 0; j < k; j += 1) {
    const target = ((j + 0.5) * n) / k - 0.5;
    let bestIndex = -1;
    let bestScore = Infinity;
    for (let i = 0; i < n; i += 1) {
      if (chosen.some((p) => Math.abs(p - i) < 2)) continue;
      const f = films[i];
      const score =
        (f.liked ? 0 : 100) +
        (f.review !== null ? 0 : 20) +
        Math.abs(i - target) * 10 +
        (hash(`face:${f.slug}`) % 1000) / 1000;
      if (score < bestScore) {
        bestScore = score;
        bestIndex = i;
      }
    }
    if (bestIndex < 0) fail(`Cannot place ${k} faces in a ${n}-film decade cluster`);
    chosen.push(bestIndex);
  }
  return chosen;
}

const shelfFaces = new Map(); // rating -> Set(slug)
let faceOutTotal = 0;
let eraDividerTotal = 0;
const decadePresence = new Set();
for (const rating of SHELF_RATINGS) shelfFaces.set(rating, new Set());
const decades = [...quotaByDecade.keys()];
for (const decade of decades) {
  const clusters = allClusters.filter((c) => c.decade === decade);
  const total = decadeTotals.get(decade);
  const quota = quotaByDecade.get(decade);
  if (!quota) continue;
  const ideals = clusters.map((c) => (quota * c.films.length) / total);
  const alloc = ideals.map((v) => Math.floor(v));
  let left = quota - alloc.reduce((a, b) => a + b, 0);
  const order = ideals
    .map((v, i) => ({ i, rem: v - Math.floor(v), len: clusters[i].films.length }))
    .sort((a, b) => b.rem - a.rem || b.len - a.len || a.i - b.i);
  for (let k = 0; left > 0 && k < order.length; k += 1) {
    alloc[order[k].i] += 1;
    left -= 1;
  }
  for (let ci = 0; ci < clusters.length; ci += 1) {
    const cluster = clusters[ci];
    const count = alloc[ci];
    if (!count) continue;
    for (const index of chooseFaces(cluster.films, count)) {
      const film = cluster.films[index];
      if (shelfFaces.get(cluster.rating).has(film.slug)) fail(`Film "${film.slug}" chosen as face twice`);
      shelfFaces.get(cluster.rating).add(film.slug);
      faceOutTotal += 1;
    }
  }
}
for (const rating of SHELF_RATINGS) {
  const clusters = allClusters.filter((c) => c.rating === rating);
  for (const cluster of clusters) {
    eraDividerTotal += 1;
    decadePresence.add(cluster.decade);
  }
}
if (faceOutTotal < 36 || faceOutTotal > 52) {
  fail(`Face-out count ${faceOutTotal} is outside the accepted 36–52 range`);
}
assertEqual(faceOutTotal, EXPECTED_FACE_OUT, "Curated face-out film count");
assertEqual(eraDividerTotal, EXPECTED_ERA_DIVIDERS, "Era divider count");
assertEqual(decadePresence.size, 11, "Decades present in rating shelves");

// ---------------------------------------------------------------------------
// Markup builders.

let eagerUsed = 0;
let spineTotal = 0;
let shelfFaceTotal = 0;

function marks(film) {
  let out = "";
  if (film.liked) out += `<span class="dot" aria-hidden="true"></span>`;
  if (film.review !== null) out += `<span class="bk" aria-hidden="true"></span>`;
  return out;
}

function filmDataAttrs(film) {
  let attrs =
    ` data-title="${escAttr(film.title)}" data-year="${film.year}"` +
    ` data-rating="${ratingStr(film.rating)}" data-decade="${film.decade}"` +
    ` data-sp="${swatchOf.get(film.slug)}" data-poster="posters/${escAttr(film.slug)}.jpg"`;
  if (film.liked) attrs += " data-liked";
  if (film.review !== null) {
    attrs += " data-note";
    attrs += ` data-review="${escAttr(film.review)}"`;
    if (film.spoiler) attrs += " data-spoiler";
  }
  return attrs;
}

function spineAnchor(film) {
  // Real link with live title text + flat swatch for no-JS / failed image;
  // shelf.js lazily attaches the baked decorative spine image when near view.
  return (
    `<a class="dvd" href="${escAttr(film.url)}" aria-label="${escAttr(filmName(film))}">` +
    `<span class="st" aria-hidden="true">${esc(film.title)}</span>` +
    `<span class="yr" aria-hidden="true">${film.year}</span>` +
    `${marks(film)}</a>`
  );
}

function posterPicture(film, { eager = false } = {}) {
  if (eager) eagerUsed += 1;
  const loading = eager
    ? 'loading="eager" fetchpriority="high"'
    : 'loading="lazy"';
  const thumb = filmHasThumb.get(film.slug)
    ? `posters/t/${film.slug}.webp`
    : `posters/${film.slug}.jpg`;
  const full = `posters/${film.slug}.jpg`;
  return (
    `<picture><source media="(min-width:768px) and (min-resolution:2dppx)" srcset="${escAttr(full)}">` +
    `<img class="cov" src="${escAttr(thumb)}" width="139" height="208" alt="" ${loading} decoding="async"></picture>`
  );
}

function faceAnchor(film, { eager = false } = {}) {
  return (
    `<a class="dvd" href="${escAttr(film.url)}" aria-label="${escAttr(filmName(film))}">` +
    `${posterPicture(film, { eager })}` +
    `${marks(film)}</a>`
  );
}

function spineLi(film, { ml = 0 } = {}) {
  spineTotal += 1;
  const style = ml ? ` style="--ml:${ml}px"` : "";
  return (
    `<li id="${escAttr(film.slug)}" class="film film--spine"${filmDataAttrs(film)}${style}>` +
    `${spineAnchor(film)}</li>`
  );
}

function faceLi(film, { eager = false, extraClass = "", ml = 0 } = {}) {
  shelfFaceTotal += 1;
  const cls = `film film--face${extraClass ? ` ${extraClass}` : ""}`;
  const style = ml ? ` style="--ml:${ml}px"` : "";
  return `<li id="${escAttr(film.slug)}" class="${cls}"${filmDataAttrs(film)}${style}>${faceAnchor(film, { eager })}</li>`;
}

function heroLi(film) {
  return (
    `<li id="${escAttr(film.slug)}" class="film film--hero"${filmDataAttrs(film)}>` +
    `${faceAnchor(film, { eager: true })}</li>`
  );
}

function crateFilmLi(film) {
  return (
    `<li id="${escAttr(film.slug)}" class="film film--crate box-case"${filmDataAttrs(film)}` +
    ` style="--tilt:${tilt(film.slug)}deg">${faceAnchor(film)}</li>`
  );
}

function leanFilmLi(film) {
  return (
    `<li id="${escAttr(film.slug)}" class="film film--lean lean-case"${filmDataAttrs(film)}>` +
    `${faceAnchor(film)}</li>`
  );
}

function eraDiv(decade, count, nextW) {
  const unit = count === 1 ? "film" : "films";
  return (
    `<li class="era-div" data-decade="${decade}" style="--nw:${nextW}px">` +
    `<span class="era-tab">${decade}</span>` +
    `<span class="era-rule" aria-hidden="true"></span>` +
    `<span class="era-cnt">${count}<span class="era-u"> ${unit}</span></span>` +
    `</li>`
  );
}

function albumDataAttrs(album, box = false) {
  let attrs =
    ` id="a-${escAttr(album.id)}" class="${box ? "cd box-cd" : "cd"}" data-tone="${cdTone(album.artist)}"` +
    ` data-artist="${escAttr(album.artist)}" data-album="${escAttr(album.album)}"` +
    ` data-rating="${ratingStr(album.rating)}" data-first="${ratingStr(album.first)}" data-times="${album.times}"`;
  if (album.review !== null) {
    attrs += " data-note";
    attrs += ` data-review="${escAttr(album.review)}"`;
  }
  return attrs;
}

function albumInner(album) {
  const slip = album.review !== null ? `<span class="bk" aria-hidden="true"></span>` : "";
  return (
    `${slip}<span class="cd-line">` +
    `<span class="cd-artist"${langAttr(album.artist)}>${esc(album.artist)}</span> ` +
    `<span class="cd-album"${langAttr(album.album)}>${esc(album.album)}</span></span>`
  );
}

function albumLi(album, { box = false } = {}) {
  const style = box ? ` style="--tilt:${tilt(album.id)}deg"` : "";
  // Accessible name comes from the visible "Artist · Album" spine text;
  // rating/play count/review live in the neighbouring stack label and dialog.
  return (
    `<li${albumDataAttrs(album, box)}${style}>` +
    `<a class="cd-case" href="${escAttr(album.url)}">` +
    `${albumInner(album)}</a></li>`
  );
}

function plateStar(rating) {
  return `${ratingText(rating)}★`;
}
function starCluster(value) {
  const v = Number(value) || 0;
  const whole = Math.floor(v);
  return "★".repeat(whole) + (v - whole >= 0.5 ? "½" : "");
}

const FACE_W = 147;
const SPINE_W = 22;
function shelfSection(rating) {
  const group = shelfFilmGroups.get(rating);
  const key = shelfKey(rating);
  const count = group.length;
  const faces = shelfFaces.get(rating);
  const clusters = decadeClusters(group);
  const items = [];
  for (const cluster of clusters) {
    const first = cluster.films[0];
    const firstW = faces.has(first.slug) ? FACE_W : SPINE_W;
    items.push(`          ${eraDiv(cluster.decade, cluster.films.length, firstW)}`);
    for (const film of cluster.films) {
      const ml = film === first ? firstW : 0;
      if (faces.has(film.slug)) items.push(`          ${faceLi(film, { ml })}`);
      else items.push(`          ${spineLi(film, { ml })}`);
    }
  }
  const label = `${rating} stars, ${plural(count, "film")}`;
  return (
    `      <section class="shelf" id="r-${key}" data-shelf="${key}" data-rating="${rating}" aria-labelledby="r-${key}-h">\n` +
    `        <div class="shelf-head">\n` +
    `          <h2 class="shelf-plate" id="r-${key}-h" aria-label="${escAttr(label)}"><span class="plate-star" aria-hidden="true">${esc(plateStar(rating))}</span><span class="sh-stars" aria-hidden="true">${esc(starCluster(rating))}</span><span class="plate-rule" aria-hidden="true"></span><span class="plate-meta" aria-hidden="true">${count} FILMS</span></h2>\n` +
    `        </div>\n` +
    `        <ul class="shelf-track">\n${items.join("\n")}\n        </ul>\n` +
    `      </section>`
  );
}

function eraPlaceholder(decade) {
  const year = parseInt(decade, 10);
  const key = String(year);
  return (
    `      <section class="shelf shelf--era" id="e-${key}" data-era="${decade}" aria-labelledby="e-${key}-h" hidden>\n` +
    `        <div class="shelf-head">\n` +
    `          <h2 class="shelf-plate" id="e-${key}-h"><span class="plate-star" aria-hidden="true">${decade}</span><span class="sh-stars" aria-hidden="true"></span><span class="plate-rule" aria-hidden="true"></span><span class="plate-meta" aria-hidden="true"></span></h2>\n` +
    `        </div>\n` +
    `        <ul class="shelf-track"></ul>\n` +
    `      </section>`
  );
}

function stackHtml(rating) {
  const stack = albumStacks.get(rating);
  const key = shelfKey(rating);
  const count = stack.length;
  const items = stack.map((album) => `          ${albumLi(album)}`).join("\n");
  const label = `${rating} stars, ${plural(count, "album")}`;
  return (
    `        <section class="stack" id="c-${key}" data-album-shelf="${key}" aria-labelledby="c-${key}-h">\n` +
    `          <h3 class="stack-label" id="c-${key}-h" aria-label="${escAttr(label)}"><span class="plate-star" aria-hidden="true">${esc(plateStar(rating))}</span><span class="plate-meta" aria-hidden="true">${count}</span></h3>\n` +
    `          <ul class="cds-list">\n${items}\n          </ul>\n` +
    `        </section>`
  );
}

// ---------------------------------------------------------------------------
// Build the page.

const topHtml = topFilms.map((film) => `          ${heroLi(film)}`).join("\n");
const shelvesHtml = SHELF_RATINGS.map((rating) => shelfSection(rating)).join("\n");
const eraSectionsHtml = DECADES.map((d) => eraPlaceholder(`${d}s`)).join("\n");
const stacksHtml = SHELF_RATINGS.map((rating) => stackHtml(rating)).join("\n");

// Cinema Era Timeline (sqrt scale keeps 1920s=9 legible beside 2020s=301).
const maxDecade = Math.max(...DECADES.map((d) => decadeCounts.get(d)));
function sqrtBar(count) {
  return Math.max(6, Math.sqrt(count / maxDecade) * 100);
}
const timelineButtons = DECADES.map((d) => {
  const label = `${d}s`;
  const count = decadeCounts.get(d);
  const h = sqrtBar(count).toFixed(1);
  return (
    `          <button class="era-btn" type="button" data-decade="${label}" data-count="${count}" aria-pressed="false" aria-label="${label}, ${plural(count, "film")}">` +
    `<span class="eb-label" aria-hidden="true">${label}</span>` +
    `<span class="eb-bar" aria-hidden="true"><i style="--h:${h}%"></i></span>` +
    `<span class="eb-n" aria-hidden="true">${count}</span></button>`
  );
}).join("\n");

// Filter ledger: CURATED + AUTEURS, borderless typographic buttons.
const reviewCount = filmReviewCount + albumsWithReviews;
const curatedButtons = [
  `<button class="flt" type="button" data-filter="liked" data-count="${likedFilms.length}" aria-pressed="false"><span class="mk mk-dot" aria-hidden="true"></span>Liked <span class="cnt">${likedFilms.length}</span></button>`,
  `<button class="flt" type="button" data-filter="notes" data-count="${reviewCount}" aria-pressed="false"><span class="mk mk-slip" aria-hidden="true"></span>Notes <span class="cnt">${reviewCount}</span></button>`,
];
const auteurButtons = filmmakerEntries.map(
  ({ name, label, slugs, count }) =>
    `<button class="flt" type="button" data-name="${escAttr(name)}" data-short="${escAttr(label)}" data-slugs="${escAttr(slugs.join(" "))}" data-count="${count}" aria-pressed="false">${esc(label)} <span class="cnt">${count}</span></button>`,
);

// Index rail / mobile bar jumps.
const boxCount = boxFilms.length + boxAlbums.length;
const JUMP_ROWS = [
  { id: "top4", full: "Top 4", short: "Top", aria: "Favourites, 4 films", count: topFilms.length },
  ...SHELF_RATINGS.map((rating) => ({
    id: `r-${shelfKey(rating)}`,
    full: plateStar(rating),
    short: shelfKey(rating) === "50" ? "5★" : `${ratingText(rating)}★`,
    aria: `${rating} stars, ${plural(shelfFilmGroups.get(rating).length, "film")}`,
    count: shelfFilmGroups.get(rating).length,
  })),
  { id: "box", full: "Free", short: "Free", aria: `Free crate, ${plural(boxCount, "item")}`, count: boxCount },
  { id: "cds", full: "CDs", short: "CDs", aria: `CDs, ${plural(stackAlbumsTotal, "album")}`, count: stackAlbumsTotal },
];
const maxJump = Math.max(...JUMP_ROWS.map((j) => j.count));
const starMark = (s) => esc(s).replace(/★/g, '<span class="st">★</span>');
function jumpLi(row, { barFor = null, current = false } = {}) {
  const pct = Math.max(2, Math.round((row.count / maxJump) * 1000) / 10);
  const bar = barFor ?? pct;
  return (
    `<li><a href="#${row.id}"${current ? ' aria-current="true"' : ""} aria-label="${escAttr(row.aria)}">` +
    `<span class="jl-name"><span class="jl-full">${starMark(row.full)}</span><span class="jl-short">${starMark(row.short)}</span></span>` +
    `<span class="jl-n" aria-hidden="true">${row.count}</span>` +
    `<i class="jl-bar" style="--w:${bar}%" aria-hidden="true"></i></a></li>`
  );
}
const ratingJumpsHtml = JUMP_ROWS.map((row, i) => jumpLi(row, { current: i === 0 })).join("\n          ");
const eraJumpsHtml = DECADES.map((d) => {
  const label = `${d}s`;
  const count = decadeCounts.get(d);
  const pct = sqrtBar(count).toFixed(1);
  return (
    `<li><a href="#e-${d}" aria-label="${label}, ${plural(count, "film")}">` +
    `<span class="jl-name"><span class="jl-full">${label}</span><span class="jl-short">${label.slice(2)}</span></span>` +
    `<span class="jl-n" aria-hidden="true">${count}</span>` +
    `<i class="jl-bar" style="--w:${pct}%" aria-hidden="true"></i></a></li>`
  );
}).join("\n          ");

function switchPairHtml(kind) {
  if (kind === "group") {
    return (
      `<span class="sw-row"><span class="sw-key">Group:</span>` +
      `<span class="sw-opts" role="group" aria-label="Group shelves by">` +
      `<button class="sw" type="button" data-set-group="rating" aria-pressed="true">Rating</button>` +
      `<span class="sw-sep" aria-hidden="true">|</span>` +
      `<button class="sw" type="button" data-set-group="decade" aria-pressed="false">Decade</button>` +
      `</span></span>`
    );
  }
  return (
    `<span class="sw-row"><span class="sw-key">View:</span>` +
    `<span class="sw-opts" role="group" aria-label="View mode">` +
    `<button class="sw" type="button" data-set-view="shelf" aria-pressed="true">Shelf</button>` +
    `<span class="sw-sep" aria-hidden="true">|</span>` +
    `<button class="sw" type="button" data-set-view="covers" aria-pressed="false">Covers</button>` +
    `</span></span>`
  );
}

const boxItems = [
  ...boxFilms.map((film) => `          ${crateFilmLi(film)}`),
  ...boxAlbums.map((album) => `          ${albumLi(album, { box: true })}`),
].join("\n");

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <meta name="referrer" content="no-referrer">
  <title>${esc(SITE_TITLE)}</title>
  <meta name="description" content="${escAttr(SITE_DESCRIPTION)}">
  <meta property="og:title" content="${escAttr(SITE_TITLE)}">
  <meta property="og:description" content="${escAttr(SITE_DESCRIPTION)}">
  <meta property="og:image" content="${escAttr(OG_IMAGE)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${escAttr(SITE_TITLE)}">
  <meta name="theme-color" content="#110F0D">
  <link rel="icon" href="data:,">
  <link rel="preload" href="fonts/sofia-sans-extra-condensed.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="shelf.css">
</head>
<body data-view="shelf" data-group="rating">
<header class="ledger" id="ledger">
  <div class="masthead">
    <div class="brand">
      <h1>${esc(SITE_TITLE)}</h1>
      <p class="ledger-line">${esc(LEDGER_LINE)}</p>
    </div>
    <form class="find" role="search" action="#">
      <label for="find">Find a film or album</label>
      <div class="find-box">
        <input id="find" type="search" name="q" placeholder="Find a film or album" autocomplete="off" spellcheck="false">
        <kbd class="find-key" aria-hidden="true">/</kbd>
        <button class="find-clear" type="button" data-action="clear-search" aria-label="Clear search" hidden>×</button>
      </div>
    </form>
    <p class="found" role="status"></p>
  </div>
  <div class="timeline-wrap">
    <div class="timeline" role="group" aria-label="Cinema Era Timeline">
${timelineButtons}
    </div>
    <button class="clear-era" type="button" data-action="clear-era" hidden>Clear era</button>
  </div>
  <div class="filters" role="group" aria-label="Filters">
    <span class="fkey" aria-hidden="true">CURATED</span>
    <div class="flist" role="group" aria-label="Curated">
          ${curatedButtons.join("\n          ")}
    </div>
    <span class="fkey" aria-hidden="true">AUTEURS</span>
    <div class="flist" role="group" aria-label="Auteurs">
          ${auteurButtons.join("\n          ")}
    </div>
  </div>
  <div class="switches">
    ${switchPairHtml("group")}
    ${switchPairHtml("view")}
    <button class="random" type="button" data-action="random">Pull random</button>
  </div>
</header>
<nav class="rail" id="rail" aria-label="Shelf index">
  <p class="rail-loc rail-only"><span class="loc-shelf">5★</span><span class="loc-sep"> · </span><span class="loc-decade">1920s</span></p>
  <p class="rail-key rail-only" aria-hidden="true">JUMP · RATING</p>
  <ul class="jumps" data-jump-group="rating">
          ${ratingJumpsHtml}
  </ul>
  <ul class="jumps jumps--era" data-jump-group="era" hidden>
          ${eraJumpsHtml}
  </ul>
  <div class="rail-block rail-only">
    ${switchPairHtml("group")}
    ${switchPairHtml("view")}
  </div>
  <div class="rail-actions rail-only">
    <button class="rail-btn" type="button" data-action="find">Find <kbd>/</kbd></button>
    <button class="rail-btn" type="button" data-action="random">Pull random</button>
  </div>
  <div class="rail-filter rail-only" hidden>
    <p class="rail-status" role="status"></p>
    <button class="rail-clear" type="button" data-action="clear">Clear all</button>
  </div>
  <div class="bar-only bar-tools">
    <span class="bar-era loc-decade" aria-hidden="true">1920s</span>
    <button class="bar-btn" type="button" data-action="find" aria-label="Find a film or album">Find</button>
    <a class="bar-up" href="#ledger" aria-label="Back to ledger">↑</a>
  </div>
</nav>
<main class="room">
  <div class="cabinet">
      <section class="shelf shelf--top" id="top4" data-shelf="top4" aria-labelledby="top4-h">
        <div class="shelf-head">
          <h2 class="shelf-plate shelf-plate--top" id="top4-h" aria-label="Favourites, 4 films"><span class="plate-kicker" aria-hidden="true">FAVOURITES</span><span class="plate-dot" aria-hidden="true"> · </span><span class="plate-num" aria-hidden="true">04</span></h2>
        </div>
        <ul class="top-track">
${topHtml}
        </ul>
      </section>
${shelvesHtml}
${eraSectionsHtml}
  </div>
  <div class="floor">
    <section class="crate" id="box" aria-labelledby="box-h">
      <header class="crate-head">
        <h2 id="box-h">FREE</h2>
        <p>1½ stars and below: ${plural(boxFilms.length, "film")}, ${plural(boxAlbums.length, "album")}</p>
      </header>
      <div class="crate-bin">
        <ul class="crate-grid">
${boxItems}
        </ul>
      </div>
    </section>
    <section class="lean" id="lean" aria-labelledby="lean-h">
      <h2 id="lean-h">Not rated</h2>
      <ul class="lean-list">
        ${leanFilmLi(unratedFilm)}
      </ul>
    </section>
  </div>
  <section class="cds" id="cds" aria-labelledby="cds-h">
    <header class="cds-head">
      <h2 class="cds-title" id="cds-h">CDs</h2>
      <p class="cds-line">${stackAlbumsTotal} albums in seven stacks by latest rating. ${boxAlbums.length} more are in the FREE crate.</p>
    </header>
    <div class="rack">
${stacksHtml}
    </div>
  </section>
  <p class="nothing" role="status" hidden>Not on the shelf.</p>
</main>
<footer class="foot">
  <p>Everything here comes from my <a href="${escAttr(PROFILE_URL_LETTERBOXD)}">Letterboxd</a> and <a href="${escAttr(PROFILE_URL_MUSICBOARD)}">Musicboard</a>.</p>
  <p>Snapshot: ${SNAPSHOT_DATE}.</p>
  <p class="tmdb"><img src="tmdb.svg" alt="TMDB" height="14" width="108"><span>${esc(TMDB_NOTICE)}</span></p>
</footer>
<aside class="peek" aria-hidden="true" hidden></aside>
<dialog class="case" id="viewer" aria-labelledby="case-title"><div class="case-in"></div></dialog>
<script type="module" src="shelf.js"></script>
</body>
</html>
`;

// ---------------------------------------------------------------------------
// Validate the generated document.

const ids = [];
for (const film of films) ids.push(film.slug);
for (const album of albums) ids.push(`a-${album.id}`);
ids.push(
  "ledger", "find", "rail", "viewer", "top4", "top4-h", "box", "box-h",
  "lean", "lean-h", "cds", "cds-h",
);
for (const rating of SHELF_RATINGS) {
  const key = shelfKey(rating);
  ids.push(`r-${key}`, `r-${key}-h`, `c-${key}`, `c-${key}-h`);
}
for (const d of DECADES) ids.push(`e-${d}`, `e-${d}-h`);
const seenIds = new Set();
for (const id of ids) {
  if (seenIds.has(id)) fail(`Duplicate element id "${id}"`);
  seenIds.add(id);
  if (!new RegExp(` id="${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`).test(html)) {
    fail(`Expected element id "${id}" missing from generated HTML`);
  }
}
for (const match of html.matchAll(/ (?:href|action)="#([^"]*)"/g)) {
  const target = match[1];
  if (!target) continue;
  if (!seenIds.has(target)) fail(`Anchor "#${target}" points to a missing id`);
}
assertEqual(eagerUsed, EXPECTED_EAGER, "Eager image count");
assertEqual(
  spineTotal + shelfFaceTotal,
  SHELF_RATINGS.reduce((n, r) => n + shelfFilmGroups.get(r).length, 0),
  "Shelf films emitted once",
);
assertEqual(spineTotal, 529 - EXPECTED_FACE_OUT, "Standing spine count");
assertEqual(shelfFaceTotal, EXPECTED_FACE_OUT, "Shelf face-out count");
assertEqual(
  (html.match(/<li /g) ?? []).length,
  4 + 529 + eraDividerTotal + 29 + 2 + 1 + 101,
  "Total list items emitted",
);
assertEqual((html.match(/class="film film--spine/g) ?? []).length, spineTotal, "Spine film count");
assertEqual((html.match(/class="film film--face/g) ?? []).length, shelfFaceTotal, "Face-out film count");
assertEqual((html.match(/class="film film--spine[^"]*"[^>]*>.*?<img/g) ?? []).length, 0, "Spines without static images");
assertEqual(
  (html.match(/<picture>/g) ?? []).length,
  shelfFaceTotal + 4 + 29 + 1,
  "Picture elements on image-bearing cases",
);
if (html.includes(">STARS<")) fail("Generated HTML still uses STARS as a count noun");
if (html.includes('class="intro"')) fail("Generated HTML still contains p.intro");
if (/<span class="era-cnt">0[0-9]/.test(html)) {
  fail("Generated HTML still zero-pads a divider count");
}

const privateLeaks = [
  "first_watched", "last_watched", "first_listened", "last_listened",
  "watchlist", "community_avg", "avg_rating", "min_rating", "max_rating",
  "release_date", "genres", "lists.md", "TASTE.md", "INTERESTS",
  "recommendations", "profile_stats", "scraped_at", "/Users/vasyapym",
];
for (const term of privateLeaks) {
  if (html.includes(term)) fail(`Generated HTML leaks private field/string "${term}"`);
}
// "Diary" is a legitimate film title word (Bridget Jones's Diary); only field leaks matter.
if (/data-diary|"diary"|\bdiary\.csv/i.test(html)) fail("Generated HTML leaks the private diary field");
for (const badge of ["#F4C430", "#C79A63", "chip", "sticker", "shelf-grid"]) {
  if (html.includes(badge)) fail(`Generated HTML still contains retired marker "${badge}"`);
}
for (const required of [
  "Find a film or album", "Not on the shelf.", "TMDB", "noindex",
  "FAVOURITES", "CURATED", "AUTEURS", "Group:", "View:", "Pull random",
  LEDGER_LINE, "1½ stars and below: 29 films, 2 albums",
]) {
  if (!html.includes(required)) fail(`Generated HTML missing required copy "${required}"`);
}

const outPath = join(shelfDir, "index.html");
const out = html.replace(/\n\s*/g, "");
writeFileSync(outPath, out, "utf8");

console.log(
  `Built ${outPath}\n` +
  `  ${films.length} films: ${topFilms.length} favourites, ${SHELF_RATINGS.reduce((n, r) => n + shelfFilmGroups.get(r).length, 0)} on 7 shelves (${SHELF_RATINGS.map((r) => shelfFilmGroups.get(r).length).join("/")}), ${boxFilms.length} in FREE crate, ${unratedFilms.length} unrated lean\n` +
  `  ${albums.length} albums: ${stackAlbumsTotal} in 7 stacks (${SHELF_RATINGS.map((r) => albumStacks.get(r).length).join("/")}), ${boxAlbums.length} in FREE crate\n` +
  `  Shelf display: ${spineTotal} standing spines + ${shelfFaceTotal} curated face-out cases (${((shelfFaceTotal / 529) * 100).toFixed(1)}%), ${eraDividerTotal} era dividers across 11 decades\n` +
  `  Decade timeline: ${DECADES.map((d) => `${d}s=${decadeCounts.get(d)}`).join(" ")}\n` +
  `  ${reviewCount} notes (${filmReviewCount} films + ${albumsWithReviews} albums), ${likedFilms.length} liked, ${filmmakerEntries.length} filmmaker filters\n` +
  `  ${thumbCount}/${films.length} thumbnails used, ${films.length} baked spine WebP verified, ${EXPECTED_EAGER} eager hero images, 0 static images in spines\n` +
  `  ${(html.match(/<picture>/g) ?? []).length} picture elements (${shelfFaceTotal} shelf faces + 4 hero + 29 crate + 1 lean), faces in 36–52 range: ${faceOutTotal}\n` +
  `  ${ids.length} unique element ids checked, 666 films+albums emitted, 16 spine swatches validated (min contrast ${Math.min(...[...swatchById.values()].map((s) => s.contrast)).toFixed(2)}:1)`,
);
