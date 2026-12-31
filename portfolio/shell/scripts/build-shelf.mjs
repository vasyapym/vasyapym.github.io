#!/usr/bin/env node
// Builds portfolio/shell/public/shelf/index.html from the private personal clone.
// Usage: node portfolio/shell/scripts/build-shelf.mjs /Users/vasyapym/Documents/personal
// No dependencies; not part of `npm run build`.

import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const shelfDir = resolve(scriptDir, "../public/shelf");
const caseModule = await import(pathToFileURL(join(shelfDir, "case.js")).href);
const {
  filmLook,
  albumLook,
  tilt,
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

const SHELF_RATINGS = [5, 4.5, 4, 3.5, 3, 2.5, 2];
const EXPECTED_SHELF_FILMS = { 5: 56, 4.5: 58, 4: 117, 3.5: 91, 3: 89, 2.5: 69, 2: 49 };
const EXPECTED_SHELF_ALBUMS = { 5: 21, 4.5: 10, 4: 19, 3.5: 21, 3: 24, 2.5: 4, 2: 2 };
const EXPECTED_FILM_RATINGS = {
  "5": 60, "4.5": 58, "4": 117, "3.5": 91, "3": 89, "2.5": 69, "2": 49,
  "1.5": 23, "1": 5, "0.5": 1, unrated: 1,
};
const ALLOWED_RATINGS = new Set([0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5]);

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
        // blockquotes end at the first blank non-quoted line after them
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
    title: row.title,
    year: row.year,
  });
}

const films = [];
const filmBySlug = new Map();
for (const row of filmRows) {
  const slug = row.slug;
  if (!slug) fail("letterboxd/films.csv: row without slug");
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
    fail(`musicboard/albums.csv: album "${id}" has invalid times_logged "${row.times_logged}"`);
  }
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

// Favourite films from the profile, ordered by year like the wall requires.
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
    fail(`Favourite "${film.title}" is rated ${film.rating}, expected 5 stars`);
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
const likedFilms = films.filter((film) => film.liked);
assertEqual(likedFilms.length, 43, "Liked film count");
const shelfFronts = topFilms.length + SHELF_RATINGS.reduce(
  (total, rating) => total + shelfFilmGroups.get(rating).filter((film) => film.liked).length,
  0,
);
assertEqual(shelfFronts, 46, "Facing-out film count");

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

// Unique ids across every case.
const seenIds = new Set();
for (const film of films) {
  if (seenIds.has(film.slug)) fail(`Duplicate case id "${film.slug}"`);
  seenIds.add(film.slug);
}
for (const album of albums) {
  const id = `a-${album.id}`;
  if (seenIds.has(id)) fail(`Duplicate case id "${id}"`);
  seenIds.add(id);
}

// Filmmaker buttons from the shared mapping.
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
  filmmakerEntries.push({ name, slugs: uniqueSlugs });
}

// Optional posters: any film poster file present turns poster support on.
const postersDir = join(shelfDir, "posters");
const hasPosterFile = (slug) => {
  const path = join(postersDir, `${slug}.jpg`);
  return existsSync(path) && statSync(path).isFile();
};
const filmHasPoster = new Map(films.map((film) => [film.slug, hasPosterFile(film.slug)]));
const posterCount = [...filmHasPoster.values()].filter(Boolean).length;

// ---------------------------------------------------------------------------
// Markup builders.

function filmCommonData(film) {
  let attrs = ` data-title="${escAttr(film.title)}" data-year="${film.year}" data-rating="${ratingStr(film.rating)}"`;
  if (filmHasPoster.get(film.slug)) attrs += " data-poster";
  if (film.liked) attrs += " data-liked";
  if (film.review !== null) {
    attrs += " data-note";
    attrs += ` data-review="${escAttr(film.review)}"`;
    if (film.spoiler) attrs += " data-spoiler";
  }
  return attrs;
}

function posterImg(film, eager) {
  if (!filmHasPoster.get(film.slug)) return "";
  const loading = eager ? "eager" : "lazy";
  return `<img class="poster" src="posters/${escAttr(film.slug)}.jpg" width="342" height="513" alt="" loading="${loading}" decoding="async">`;
}

function filmFrontHtml(film, { favourite = false } = {}) {
  const look = filmLook({ ...film, favourite });
  const name = filmName(film);
  return (
    `<li id="${escAttr(film.slug)}" class="film front" data-era="${look.era}" data-tone="${look.tone}"` +
    ` data-cover="${look.cover}" data-size="${look.size}"${filmCommonData(film)}>` +
    `<a href="${escAttr(film.url)}" aria-label="${escAttr(name)}">` +
    `<span class="cover"><span class="ct"${langAttr(film.title)}>${esc(film.title)}</span>${posterImg(film, favourite)}</span>` +
    `<span class="y">${film.year}</span></a></li>`
  );
}

function filmSpineHtml(film, { box = false } = {}) {
  const look = filmLook(film);
  const name = filmName(film);
  const style = box ? ` style="--tilt:${tilt(film.slug)}deg"` : "";
  return (
    `<li id="${escAttr(film.slug)}" class="film spine" data-era="${look.era}" data-tone="${look.tone}"` +
    ` data-cut="${look.cut}" data-t="${look.t}" data-w="${look.w}"${filmCommonData(film)}${style}>` +
    `<a href="${escAttr(film.url)}" aria-label="${escAttr(name)}">` +
    `<span class="t"${langAttr(film.title)}>${esc(film.title)}</span>` +
    `<span class="y">${film.year}</span></a></li>`
  );
}

function filmHtml(film, options = {}) {
  return film.liked || film.favourite || options.favourite
    ? filmFrontHtml(film, { favourite: Boolean(options.favourite) })
    : filmSpineHtml(film, options);
}

function albumHtml(album, { box = false } = {}) {
  const look = albumLook(album);
  const name = albumName(album);
  let style = `--off:${look.off}`;
  if (box) style += `;--tilt:${tilt(album.id)}deg`;
  let common = ` data-tone="${look.tone}" data-cover="${look.cover}" data-size="${look.size}"` +
    ` data-artist="${escAttr(album.artist)}" data-album="${escAttr(album.album)}"` +
    ` data-rating="${ratingStr(album.rating)}" data-first="${ratingStr(album.first)}" data-times="${album.times}"`;
  if (album.review !== null) {
    common += " data-note";
    common += ` data-review="${escAttr(album.review)}"`;
  }
  return (
    `<li id="a-${escAttr(album.id)}" class="disc cd"${common} style="${style}">` +
    `<a href="${escAttr(album.url)}" aria-label="${escAttr(name)}">` +
    `<span class="ar"${langAttr(album.artist)}>${esc(album.artist)}</span> ` +
    `<span class="al"${langAttr(album.album)}>${esc(album.album)}</span></a></li>`
  );
}

function cardHtml(rating, countText, countVh) {
  return (
    `<span class="card">` +
    `<span class="stars" style="--r:${ratingStr(rating)}" aria-hidden="true"></span>` +
    `<span class="vh">${esc(countVh)}</span>` +
    `<span class="n">${esc(countText)}</span></span>`
  );
}

function railHtml(rating, filmsInGroup) {
  const count = filmsInGroup.length;
  if (rating === 5) {
    return `<h2 class="rail">${cardHtml(5, `60 films, 4 of them on top`, "5 stars, ")}</h2>`;
  }
  return `<h2 class="rail">${cardHtml(rating, `${plural(count, "film")}`, `${ratingStr(rating)} stars, `)}</h2>`;
}

function tagHtml(rating, albumsInStack) {
  const count = albumsInStack.length;
  return `<h3 class="tag">${cardHtml(rating, plural(count, "album"), `${ratingStr(rating)} stars, `)}</h3>`;
}

function navButtonHtml(label, role, disabled) {
  return `<button class="btn" type="button" data-nav="${role}"${disabled ? " disabled" : ""}>${label}</button>`;
}

function staticDialogHtml(film) {
  const look = filmLook({ ...film, favourite: true });
  const rating = film.rating;
  const liked = film.liked ? `<p class="case-liked">Liked</p>` : "";
  const review =
    film.review !== null
      ? `<blockquote class="slip" data-len="${film.review.length <= 120 ? "short" : "long"}">${esc(film.review)}</blockquote>`
      : "";
  return (
    `<dialog class="case" aria-labelledby="case-title"><div class="case-in">` +
    `<div class="case-sheet" aria-hidden="true"></div>` +
    `<div class="case-cover film" data-era="${look.era}" data-tone="${look.tone}" data-cover="${look.cover}" data-size="${look.size}" aria-hidden="true">` +
    `<span class="cover"><span class="ct"${langAttr(film.title)}>${esc(film.title)}</span></span></div>` +
    `<div class="case-facts"><h2 id="case-title" tabindex="-1">${esc(film.title)}</h2>` +
    `<p class="case-sub">${film.year}</p>` +
    `<p class="case-rate"><span class="stars of5" style="--r:${ratingStr(rating)}" aria-hidden="true"></span>` +
    `<span aria-hidden="true">${esc(ratingText(rating))}</span><span class="vh">${esc(ratingWords(rating))}</span></p>${liked}</div>` +
    `${review}` +
    `<div class="case-do"><a class="btn" href="${escAttr(film.url)}">On Letterboxd</a>` +
    `<button class="btn main" type="button">Send this one</button><p class="sent" role="status"></p></div>` +
    `<div class="case-nav">${navButtonHtml("Previous", "prev", false)}${navButtonHtml("Put it back", "close", false)}${navButtonHtml("Next", "next", false)}</div>` +
    `</div></dialog>`
  );
}

// ---------------------------------------------------------------------------
// Build the page.

const topHtml = topFilms.map((film) => `      ${filmFrontHtml(film, { favourite: true })}`).join("\n");

const modulesHtml = SHELF_RATINGS.map((rating) => {
  const group = shelfFilmGroups.get(rating);
  const items = group.map((film) => `        ${filmHtml(film)}`).join("\n");
  return (
    `    <section class="module">\n` +
    `      ${railHtml(rating, group)}\n` +
    `      <ul class="row">\n${items}\n      </ul>\n` +
    `    </section>`
  );
}).join("\n");

const stacksHtml = SHELF_RATINGS.map((rating) => {
  const stack = albumStacks.get(rating);
  const items = stack.map((album) => `        ${albumHtml(album)}`).join("\n");
  return (
    `      <section class="stack">\n` +
    `        ${tagHtml(rating, stack)}\n` +
    `        <ul class="cds">\n${items}\n        </ul>\n` +
    `      </section>`
  );
}).join("\n");

const filmmakerButtons = filmmakerEntries.map(({ name, slugs }) =>
  `<button type="button" data-name="${escAttr(name)}" data-slugs="${escAttr(slugs.join(" "))}" aria-pressed="false">${esc(name)}</button>`
).join("\n");

const hasPosters = posterCount > 0;
const posterSourceLetterboxd = existsSync(join(scriptDir, "shelf-posters-letterboxd.json"));
let tmdbHtml = "";
if (hasPosters) {
  if (posterSourceLetterboxd) {
    tmdbHtml = `\n    <p class="tmdb">Posters via <a href="https://letterboxd.com/">Letterboxd</a>.</p>`;
  } else {
    if (!existsSync(join(shelfDir, "tmdb.svg"))) {
      console.warn(
        "warning: poster files are present but public/shelf/tmdb.svg is missing; add the local TMDB logo before shipping posters",
      );
    }
    tmdbHtml =
      `\n    <p class="tmdb"><img src="tmdb.svg" alt="TMDB" height="14">` +
      `<span>${esc(TMDB_NOTICE)}</span></p>`;
  }
}

const boxFilmItems = boxFilms.map((film) => `          ${filmSpineHtml(film, { box: true })}`).join("\n");
const boxAlbumItems = boxAlbums.map((album) => `          ${albumHtml(album, { box: true })}`).join("\n");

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
  <meta name="theme-color" content="#D5DEDB">
  <link rel="icon" href="data:,">
  <link rel="preload" href="fonts/sofia-sans-extra-condensed.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="shelf.css">
</head>
<body>
<main class="page">
  <div class="wall">
    <header class="intro">
      <h1>${esc(SITE_TITLE)}</h1>
      <p class="line">563 films and 103 albums, as of ${SNAPSHOT_DATE}. The higher the shelf, the higher I rated it.</p>
      <form class="find" role="search">
        <label for="q">Find a film or album</label>
        <input id="q" type="search" autocomplete="off">
      </form>
      <p class="found" role="status"></p>
      <div class="names" role="group" aria-label="Filmmakers">
${filmmakerButtons}
      </div>
    </header>
    <section class="top" aria-label="Four favourites">
      <ul>
${topHtml}
      </ul>
    </section>
  </div>
  <div class="cabinet">
    <section class="key" aria-label="How to read the shelf"><ul>
      <li><span class="k-front" aria-hidden="true"></span>Facing out: I liked it.</li>
      <li><span class="k-slip" aria-hidden="true"></span>Paper slip: I wrote something about it.</li>
      <li>Colour: when the film came out.
        <ul class="eras"><li class="film" data-era="1">before 1980</li><li class="film" data-era="2">1980s–2000s</li><li class="film" data-era="3">2010s</li><li class="film" data-era="4">2020s</li></ul></li>
    </ul></section>
    <div class="nothing" aria-hidden="true" hidden></div>
${modulesHtml}
    <p class="to-box"><a href="#box">${boxFilms.length} more are in the box at the bottom.</a></p>
  </div>
  <section class="albums">
    <h2>Albums</h2>
    <p class="line">The further a case sticks out, the more often I've played it since September 2026.</p>
    <div class="bench">
${stacksHtml}
    </div>
  </section>
  <div class="floor">
    <section class="box" id="box">
      <h2 class="vh">The box</h2>
      <ul class="heap">
${boxFilmItems}
      </ul>
      <ul class="cds">
${boxAlbumItems}
      </ul>
      <div class="box-face">
        <p class="free">FREE</p>
        <p class="card">1½ stars and below: ${plural(boxFilms.length, "film")}, ${plural(boxAlbums.length, "album")}</p>
      </div>
    </section>
    <section class="lean" aria-label="Not rated">
      <p class="card">Not rated</p>
      <ul>
        ${filmSpineHtml(unratedFilm)}
      </ul>
    </section>
  </div>
  <footer class="foot">
    <p>Everything here comes from my <a href="${escAttr(PROFILE_URL_LETTERBOXD)}">Letterboxd</a> and <a href="${escAttr(PROFILE_URL_MUSICBOARD)}">Musicboard</a>.</p>
    <p>Snapshot: ${SNAPSHOT_DATE}.</p>${tmdbHtml}
  </footer>
</main>
${staticDialogHtml(topFilms[0])}
<script type="module" src="shelf.js"></script>
</body>
</html>
`;

const outPath = join(shelfDir, "index.html");
writeFileSync(outPath, html, "utf8");

const reviewCount = films.filter((film) => film.review !== null).length + albumsWithReviews;
console.log(
  `Built ${outPath}\n` +
  `  ${films.length} films (${topFilms.length} favourites, ${SHELF_RATINGS.reduce((n, r) => n + shelfFilmGroups.get(r).length, 0)} on shelves, ${boxFilms.length} in box, ${unratedFilms.length} unrated)\n` +
  `  ${albums.length} albums (${SHELF_RATINGS.reduce((n, r) => n + albumStacks.get(r).length, 0)} on bench, ${boxAlbums.length} in box)\n` +
  `  ${reviewCount} reviews, ${posterCount} posters, ${filmmakerEntries.length} filmmaker names`,
);
