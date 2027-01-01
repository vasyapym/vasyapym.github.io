#!/usr/bin/env node
// Builds portfolio/shell/public/shelf/index.html from the private personal clone.
// Usage: node portfolio/shell/scripts/build-shelf.mjs /Users/vasyapym/Documents/personal
// No dependencies; not part of `npm run build`.
//
// The page is the complete cover-out wall with JavaScript off: one tall cabinet
// of film cases in year order, a FREE crate, a CD rack. Every film is one link
// holding a thumbnail (posters/t/<slug>.webp, falling back to posters/<slug>.jpg).
// The dialog and filters are layered on by shelf.js; the full w342 JPEGs in
// posters/ stay for the dialog.

import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const shelfDir = resolve(scriptDir, "../public/shelf");
const caseModule = await import(pathToFileURL(join(shelfDir, "case.js")).href);
const {
  era,
  tilt,
  cdTone,
  filmName,
  albumName,
  ratingText,
  ratingWords,
  hasCyrillic,
} = caseModule;

const SNAPSHOT_DATE = "26 December 2026";
const PROFILE_URL_LETTERBOXD = "https://letterboxd.com/vasyapym/";
const PROFILE_URL_MUSICBOARD = "https://musicboard.app/vasyapym";
const SITE_TITLE = "vasyapym's shelf";
const SITE_DESCRIPTION = "563 films and 103 albums, sorted by how much I liked them";
const OG_IMAGE = "https://vasyapym.github.io/shelf/preview.png";
const TMDB_NOTICE =
  "This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.";
const HEADER_LINE =
  "563 films and 103 albums, as of 26 December 2026. The higher the shelf, the higher I rated it. " +
  "A heart sticker means I liked it; a paper slip means I wrote something.";

const SHELF_RATINGS = [5, 4.5, 4, 3.5, 3, 2.5, 2];
const EXPECTED_SHELF_FILMS = { 5: 56, 4.5: 58, 4: 117, 3.5: 91, 3: 89, 2.5: 69, 2: 49 };
const EXPECTED_SHELF_ALBUMS = { 5: 21, 4.5: 10, 4: 19, 3.5: 21, 3: 24, 2.5: 4, 2: 2 };
const EXPECTED_FILM_RATINGS = {
  "5": 60, "4.5": 58, "4": 117, "3.5": 91, "3": 89, "2.5": 69, "2": 49,
  "1.5": 23, "1": 5, "0.5": 1, unrated: 1,
};
const ALLOWED_RATINGS = new Set([0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5]);
const EAGER_COUNT = 12; // 4 favourites + first 8 of the 5-star shelf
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

function starString(rating) {
  const value = Number(rating);
  const full = Math.floor(value);
  const half = value % 1 ? "½" : "";
  return `${"★".repeat(full)}${half}`;
}

const ratingLabel = (rating) => `${rating} star${Number(rating) === 1 ? "" : "s"}`;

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

const langAttr = (text) => (hasCyrillic(text) ? ' lang="ru"' : "");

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
  const film = {
    slug,
    title,
    year,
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

// Filmmaker chips and counts from the shared mapping.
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
assertEqual(filmmakerEntries.length, 8, "Filmmaker chip count");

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
if (!isFile(join(shelfDir, "tmdb.svg"))) {
  fail("public/shelf/tmdb.svg is missing; posters require the local TMDB logo");
}

// ---------------------------------------------------------------------------
// Markup builders.

let eagerUsed = 0;
let decadeLabelCount = 0;

function filmSrc(film) {
  return filmHasThumb.get(film.slug)
    ? `posters/t/${film.slug}.webp`
    : `posters/${film.slug}.jpg`;
}

function filmImg(film, eager) {
  if (eager) eagerUsed += 1;
  const loading = eager
    ? 'loading="eager" fetchpriority="high"'
    : 'loading="lazy"';
  return (
    `<img src="${escAttr(filmSrc(film))}" width="176" height="264"` +
    ` alt="${escAttr(`${film.title} (${film.year})`)}" ${loading} decoding="async">`
  );
}

function filmDataAttrs(film) {
  let attrs =
    ` data-kind="film" data-title="${escAttr(film.title)}" data-year="${film.year}"` +
    ` data-rating="${ratingStr(film.rating)}" data-era="${era(film.year)}"` +
    ` data-poster="posters/${escAttr(film.slug)}.jpg"`;
  if (film.liked) attrs += " data-liked";
  if (film.review !== null) {
    attrs += " data-note";
    attrs += ` data-review="${escAttr(film.review)}"`;
    if (film.spoiler) attrs += " data-spoiler";
  }
  return attrs;
}

function filmLi(film, { eager = false, box = false, lean = false, decade = null } = {}) {
  const classes = ["film"];
  if (box) classes.push("box-case");
  if (lean) classes.push("lean-case");
  const style = box ? ` style="--tilt:${tilt(film.slug)}deg"` : "";
  const sticker = film.liked ? `<span class="sticker" aria-hidden="true"></span>` : "";
  const slip = film.review !== null ? `<span class="slip" aria-hidden="true"></span>` : "";
  const decadeTag = decade
    ? `<span class="decade" aria-hidden="true">${decade}</span>`
    : "";
  if (decade) decadeLabelCount += 1;
  return (
    `<li id="${escAttr(film.slug)}" class="${classes.join(" ")}"${filmDataAttrs(film)}${style}>` +
    `<a class="dvd" href="${escAttr(film.url)}" aria-label="${escAttr(filmName(film))}">` +
    `${filmImg(film, eager)}${sticker}${slip}</a>${decadeTag}</li>`
  );
}

function albumDataAttrs(album) {
  let attrs =
    ` id="a-${escAttr(album.id)}" class="cd" data-kind="album" data-tone="${cdTone(album.artist)}"` +
    ` data-artist="${escAttr(album.artist)}" data-album="${escAttr(album.album)}"` +
    ` data-rating="${ratingStr(album.rating)}" data-first="${ratingStr(album.first)}" data-times="${album.times}"`;
  if (album.review !== null) {
    attrs += " data-note";
    attrs += ` data-review="${escAttr(album.review)}"`;
  }
  return attrs;
}

function albumInner(album) {
  const slip = album.review !== null ? `<span class="slip" aria-hidden="true"></span>` : "";
  return (
    `${slip}<span class="cd-line">` +
    `<span class="cd-artist"${langAttr(album.artist)}>${esc(album.artist)}</span> ` +
    `<span class="cd-album"${langAttr(album.album)}>${esc(album.album)}</span></span>`
  );
}

function albumLi(album, { box = false } = {}) {
  const style = box ? ` style="--tilt:${tilt(album.id)}deg"` : "";
  const attrs = albumDataAttrs(album);
  const withClass = box
    ? attrs.replace(' class="cd"', ' class="cd box-cd"')
    : attrs;
  return (
    `<li${withClass}${style}>` +
    `<a class="cd-case" href="${escAttr(album.url)}" aria-label="${escAttr(albumName(album))}">` +
    `${albumInner(album)}</a></li>`
  );
}

function shelfLabel(tag, cls, id, rating, count, noun) {
  const label = `${ratingLabel(rating)}, ${count} ${noun}`;
  return (
    `<${tag} class="${cls}" id="${id}" aria-label="${escAttr(label)}">` +
    `<span aria-hidden="true">${starString(rating)} · ${count}</span></${tag}>`
  );
}

// Year-ordered items, with a decade label on the first case of each decade.
function decadeItems(filmsInShelf, itemFn) {
  let lastDecade = null;
  const out = [];
  for (const film of filmsInShelf) {
    const decade = Math.floor(film.year / 10) * 10;
    const label = decade !== lastDecade ? `${decade}s` : null;
    if (label !== null) lastDecade = decade;
    out.push(itemFn(film, label));
  }
  return out;
}

function shelfSection(rating) {
  const group = shelfFilmGroups.get(rating);
  const key = shelfKey(rating);
  const count = group.length;
  let index = 0;
  const items = decadeItems(group, (film, decade) => {
    const eager = rating === 5 && index < 8;
    index += 1;
    return `        ${filmLi(film, { eager, decade })}`;
  }).join("\n");
  return (
    `    <section class="shelf" id="r-${key}" data-shelf="${key}" aria-labelledby="r-${key}-h">\n` +
    `      ${shelfLabel("h2", "shelf-label", `r-${key}-h`, rating, count, "films")}\n` +
    `      <div class="shelf-bay">\n` +
    `        <ul class="shelf-grid">\n${items}\n        </ul>\n` +
    `      </div>\n` +
    `    </section>`
  );
}

function stackHtml(rating) {
  const stack = albumStacks.get(rating);
  const key = shelfKey(rating);
  const count = stack.length;
  const items = stack.map((album) => `          ${albumLi(album)}`).join("\n");
  return (
    `      <section class="stack" id="c-${key}" data-album-shelf="${key}" aria-labelledby="c-${key}-h">\n` +
    `        ${shelfLabel("h3", "stack-label", `c-${key}-h`, rating, count, "albums")}\n` +
    `        <ul class="cds-list">\n${items}\n        </ul>\n` +
    `      </section>`
  );
}

// ---------------------------------------------------------------------------
// Build the page.

const topHtml = decadeItems(topFilms, (film, decade) =>
  `        ${filmLi(film, { eager: true, decade })}`,
).join("\n");
const shelvesHtml = SHELF_RATINGS.map((rating) => shelfSection(rating)).join("\n");
const stacksHtml = SHELF_RATINGS.map((rating) => stackHtml(rating)).join("\n");

const jumpLinks = [
  `<a class="jump-find" href="#find" aria-label="Find a film or album"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/></svg></a>`,
  ...SHELF_RATINGS.map(
    (rating) =>
      `<a href="#r-${shelfKey(rating)}" aria-label="${ratingLabel(rating)}">${rating === 5 ? "5★" : ratingText(rating)}</a>`,
  ),
  `<a href="#box" aria-label="Free crate">Free</a>`,
  `<a href="#cds" aria-label="CDs">CDs</a>`,
].join("\n    ");

const filmReviewCount = films.filter((film) => film.review !== null).length;
assertEqual(filmReviewCount, 25, "Film reviews emitted");
const reviewCount = filmReviewCount + albumsWithReviews;

const filterButtons = [
  `<button class="chip" type="button" data-filter="liked" data-count="${likedFilms.length}" aria-pressed="false">Liked <span class="cnt">${likedFilms.length}</span></button>`,
  `<button class="chip" type="button" data-filter="notes" data-count="${reviewCount}" aria-pressed="false">Notes <span class="cnt">${reviewCount}</span></button>`,
  ...filmmakerEntries.map(
    ({ name, label, slugs, count }) =>
      `<button class="chip" type="button" data-name="${escAttr(name)}" data-short="${escAttr(label)}" data-slugs="${escAttr(slugs.join(" "))}" data-count="${count}" aria-pressed="false">${esc(label)} <span class="cnt">${count}</span></button>`,
  ),
].join("\n    ");

const boxItems = [
  ...boxFilms.map((film) => `        ${filmLi(film, { box: true })}`),
  ...boxAlbums.map((album) => `        ${albumLi(album, { box: true })}`),
].join("\n");

const topCount = topFilms.length;
const shelfFilmsTotal = SHELF_RATINGS.reduce((n, r) => n + shelfFilmGroups.get(r).length, 0);
const stackAlbumsTotal = SHELF_RATINGS.reduce((n, r) => n + albumStacks.get(r).length, 0);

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
  <meta name="theme-color" content="#14110E">
  <link rel="icon" href="data:,">
  <link rel="preload" href="fonts/sofia-sans-extra-condensed.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="shelf.css">
</head>
<body>
<header class="room-head">
  <h1>${esc(SITE_TITLE)}</h1>
  <p class="line">${esc(HEADER_LINE)}</p>
  <form class="find" role="search" action="#">
    <label for="find">Find a film or album</label>
    <input id="find" type="search" name="q" placeholder="Find a film or album" autocomplete="off" spellcheck="false">
  </form>
  <p class="found" role="status"></p>
  <div class="chips" role="group" aria-label="Filters">
    ${filterButtons}
  </div>
</header>
<nav class="jump" aria-label="Shelves">
  <div class="jump-in">
    ${jumpLinks}
  </div>
</nav>
<main class="room">
  <div class="cabinet">
    <section class="shelf shelf--top" id="top4" data-shelf="top" aria-labelledby="top4-h">
      <h2 class="shelf-label" id="top4-h" aria-label="Favourites, ${topCount} films"><span aria-hidden="true">Favourites · ${topCount}</span></h2>
      <div class="shelf-bay">
        <ul class="shelf-grid">
${topHtml}
        </ul>
      </div>
    </section>
${shelvesHtml}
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
        ${filmLi(unratedFilm, { lean: true })}
      </ul>
    </section>
  </div>
  <section class="cds" id="cds" aria-labelledby="cds-h">
    <header class="cds-head">
      <h2 class="shelf-label cds-title" id="cds-h">CDs</h2>
      <p class="cds-line">${stackAlbumsTotal} albums in seven stacks by latest rating. ${boxAlbums.length} more are in the FREE crate.</p>
    </header>
    <div class="rack">
${stacksHtml}
    </div>
  </section>
</main>
<footer class="foot">
  <p>Everything here comes from my <a href="${escAttr(PROFILE_URL_LETTERBOXD)}">Letterboxd</a> and <a href="${escAttr(PROFILE_URL_MUSICBOARD)}">Musicboard</a>.</p>
  <p>Snapshot: ${SNAPSHOT_DATE}.</p>
  <p class="tmdb"><img src="tmdb.svg" alt="TMDB" height="14" width="108"><span>${esc(TMDB_NOTICE)}</span></p>
</footer>
<dialog class="case" id="viewer" aria-labelledby="case-title"><div class="case-in"></div></dialog>
<script type="module" src="shelf.js"></script>
</body>
</html>
`;

// Validate unique ids across cases, sections, headings and fixed controls.
const ids = [];
for (const film of films) ids.push(film.slug);
for (const album of albums) ids.push(`a-${album.id}`);
ids.push("find", "viewer", "top4", "top4-h", "box", "box-h", "lean", "lean-h", "cds", "cds-h");
for (const rating of SHELF_RATINGS) {
  const key = shelfKey(rating);
  ids.push(`r-${key}`, `r-${key}-h`, `c-${key}`, `c-${key}-h`);
}
const seenIds = new Set();
for (const id of ids) {
  if (seenIds.has(id)) fail(`Duplicate element id "${id}"`);
  seenIds.add(id);
  if (!new RegExp(` id="${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`).test(html)) {
    fail(`Expected element id "${id}" missing from generated HTML`);
  }
}
for (const match of html.matchAll(/<a[^>]+href="#([^"]+)"/g)) {
  const target = match[1];
  if (!seenIds.has(target)) fail(`Jump link "#${target}" points to a missing id`);
}
assertEqual(eagerUsed, EAGER_COUNT, "Eager image count");

const outPath = join(shelfDir, "index.html");
writeFileSync(outPath, html, "utf8");

if (thumbCount < films.length) {
  console.warn(
    `warning: ${films.length - thumbCount} film thumbnail(s) missing; those cases fall back to posters/*.jpg. Run: python3 portfolio/shell/scripts/shelf-thumbs.py`,
  );
}

console.log(
  `Built ${outPath}\n` +
  `  ${films.length} films: ${topCount} favourites, ${shelfFilmsTotal} on 7 shelves (${SHELF_RATINGS.map((r) => shelfFilmGroups.get(r).length).join("/")}), ${boxFilms.length} in FREE crate, ${unratedFilms.length} unrated lean\n` +
  `  ${albums.length} albums: ${stackAlbumsTotal} in 7 stacks (${SHELF_RATINGS.map((r) => albumStacks.get(r).length).join("/")}), ${boxAlbums.length} in FREE crate\n` +
  `  ${reviewCount} notes (${filmReviewCount} films + ${albumsWithReviews} albums), ${likedFilms.length} liked, ${filmmakerEntries.length} filmmaker chips\n` +
  `  ${thumbCount}/${films.length} thumbnails used, ${EAGER_COUNT} eager images, ${decadeLabelCount} decade labels\n` +
  `  ${ids.length} unique element ids checked`,
);
