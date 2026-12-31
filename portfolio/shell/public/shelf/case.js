// Pure functions: a film or album in, its look out. No DOM, no state.
export const SPINE_CUTS = ['plain', 'cap', 'rule', 'foot'];
export const FILM_COVERS = ['rails', 'bowl', 'cut', 'arch', 'steps', 'band'];
export const ALBUM_COVERS = ['rails', 'cut', 'steps', 'band'];
export const ERA_NAMES = { 1: 'before 1980', 2: '1980s–2000s', 3: '2010s', 4: '2020s' };

// Keyed by title and year, so no slug has to be assumed.
export const HAND_COVERS = {
  'the general|1926': 'rails',
  'bride of frankenstein|1935': 'arch',
  'tampopo|1985': 'bowl',
  'kill bill: the whole bloody affair|2004': 'cut',
};

// FNV-1a over UTF-16 units, 32-bit unsigned.
export function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export const pick = (text, salt, count) => hash(`${salt}:${text}`) % count;

// Estimated width in ems of the condensed face at weight 600-700.
export function ems(text) {
  let sum = 0;
  for (const ch of text.normalize('NFD').replace(/\p{M}/gu, '')) {
    if (/\s/.test(ch)) sum += 0.18;
    else if (/[iljtfrI1.,:;'’!|()[\]-]/.test(ch)) sum += 0.24;
    else if (/[mwMW@&жшщюыфмЖШЩЮЫФМ]/.test(ch)) sum += 0.58;
    else if (/[А-ЯЁ]/.test(ch)) sum += 0.48;
    else if (/[а-яё]/.test(ch)) sum += 0.42;
    else if (/[A-Z0-9$?½–—]/.test(ch)) sum += 0.44;
    else sum += 0.38;
  }
  return Math.round(sum * 1000) / 1000;
}

export function era(year) {
  if (year < 1980) return 1;
  if (year < 2010) return 2;
  if (year < 2020) return 3;
  return 4;
}

export function spineTier(title) {
  const width = ems(title);
  if (width <= 6.6) return 1;
  if (width <= 8.7) return 2;
  if (width <= 15.3) return 3;
  return 4;
}

// [size, widest word, whole title], both in ems.
const COVER_SIZES = [['A', 3.1, 6], ['B', 4.1, 10], ['C', 5.1, 15], ['D', 6.5, 23]];

export function coverSize(title) {
  const total = ems(title);
  const word = Math.max(...title.split(/\s+/).map(ems));
  const hit = COVER_SIZES.find(([, w, t]) => word <= w && total <= t);
  return hit ? hit[0] : 'E';
}

// film: { slug, title, year, liked, favourite }
export function filmLook(film) {
  const key = `${film.title.toLowerCase()}|${film.year}`;
  return {
    front: Boolean(film.liked || film.favourite),
    era: era(film.year),
    tone: pick(film.slug, 'tone', 4),
    cut: SPINE_CUTS[pick(film.slug, 'cut', SPINE_CUTS.length)],
    t: spineTier(film.title),
    w: pick(film.slug, 'width', 3),
    cover: HAND_COVERS[key] ?? FILM_COVERS[pick(film.slug, 'cover', FILM_COVERS.length)],
    size: coverSize(film.title),
  };
}

// 1 play = 0, 9 plays or more = 1. The CSS multiplies this by --cd-out.
export function cdOffset(times) {
  const plays = Math.min(Math.max(Number(times) || 1, 1), 9);
  return Math.round(((plays - 1) / 8) ** 0.7 * 1000) / 1000;
}

// album: { id, artist, album, times }
export function albumLook(album) {
  return {
    tone: pick(album.artist.toLowerCase(), 'artist', 5),
    off: cdOffset(album.times),
    cover: ALBUM_COVERS[pick(String(album.id), 'cover', ALBUM_COVERS.length)],
    size: coverSize(album.album),
  };
}

// Degrees, for cases in the box only.
export const tilt = (id) => [-2.5, -1.5, -0.5, 0.8, 1.6, 2.4][pick(String(id), 'tilt', 6)];

export const noteLength = (text) => (text.length <= 120 ? 'short' : 'long');
export const hasCyrillic = (text) => /\p{Script=Cyrillic}/u.test(text);

const isRated = (rating) => rating !== null && rating !== undefined && rating !== '';

export function ratingText(rating) {
  if (!isRated(rating)) return 'Not rated';
  const whole = Math.floor(Number(rating));
  return `${whole || ''}${Number(rating) % 1 ? '½' : ''}`;
}

export function ratingWords(rating) {
  if (!isRated(rating)) return 'not rated';
  const value = Number(rating);
  if (value === 0.5) return 'half a star';
  if (value === 1) return 'one star';
  const word = ['', 'one', 'two', 'three', 'four', 'five'][Math.floor(value)];
  return `${word}${value % 1 ? ' and a half' : ''} stars`;
}

export const filmName = (film) =>
  `${film.title}, ${film.year}, ${ratingWords(film.rating)}${film.liked ? ', liked' : ''}`;

export const albumName = (album) =>
  `${album.artist}, ${album.album}, ${ratingWords(album.rating)}${album.times > 1 ? `, played ${album.times} times` : ''}`;

export const MOTION = {
  turn: { duration: 440, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'both' },
  sheet: { duration: 180, easing: 'ease-out', fill: 'both' },
  facts: { duration: 200, delay: 160, easing: 'ease-out', fill: 'both' },
  closeRate: 1.6,
};

export const FADE = [{ opacity: 0 }, { opacity: 1 }];

// Rects as from getBoundingClientRect: the case on the shelf, the cover in the panel.
export function flight(from, to) {
  return {
    x: from.left + from.width / 2 - (to.left + to.width / 2),
    y: from.top + from.height / 2 - (to.top + to.height / 2),
    s: Math.max(from.height, from.width) / Math.max(to.height, to.width),
  };
}

// kind: 'spine' | 'front' | 'cd'. Keyframes for element.animate(frames, MOTION.turn).
export function turnFrames(kind, { x, y, s }) {
  const axis = kind === 'cd' ? 'rotateX' : 'rotateY';
  const [start, middle] = { spine: [-84, -66], cd: [80, 62], front: [0, 0] }[kind];
  const at = (px, py, scale, deg) =>
    `perspective(1200px) translate(${px}px, ${py}px) scale(${scale}) ${axis}(${deg}deg)`;
  return [
    { offset: 0, transform: at(x, y, s, start) },
    { offset: 0.35, transform: at(x * 0.6, y * 0.6 - 20, s + (1 - s) * 0.4, middle) },
    { offset: 1, transform: at(0, 0, 1, 0) },
  ];
}
