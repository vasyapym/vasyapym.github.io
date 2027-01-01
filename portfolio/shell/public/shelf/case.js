// Pure helpers shared by build-shelf.mjs (Node) and shelf.js (browser).
// No DOM, no state: the same input always produces the same output.

// FNV-1a over UTF-16 code units, 32-bit unsigned.
export function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export const pick = (text, salt, count) => hash(`${salt}:${text}`) % count;

// Era tone behind a poster while it loads, or when it fails. Keep in sync with
// shelf.css [data-era].
export const ERA_NAMES = { 1: 'before 1980', 2: '1980s–2000s', 3: '2010s', 4: '2020s' };

export function era(year) {
  if (year < 1980) return 1;
  if (year < 2010) return 2;
  if (year < 2020) return 3;
  return 4;
}

// CD jewel-case sleeve tones. Keep in sync with shelf.css .cd[data-tone].
export const CD_TONES = [
  { bg: '#1F4A41', ink: '#F2F7F4', mute: '#C7DDD5' },
  { bg: '#4B2A47', ink: '#F8EEF6', mute: '#DFC7DB' },
  { bg: '#243B5A', ink: '#EEF4FC', mute: '#C5D4E8' },
  { bg: '#5E3018', ink: '#FDF0E4', mute: '#EBD2BC' },
  { bg: '#3B4424', ink: '#F5F6E4', mute: '#D9DEC0' },
];

export const cdTone = (artist) => pick(String(artist).toLowerCase(), 'cd-tone', CD_TONES.length);

// Degrees: cases in the FREE crate tilt up to ±2° by a fixed value from the slug.
export function tilt(id) {
  const h = hash(`tilt:${id}`);
  const magnitude = 4 + ((h >>> 8) % 17); // 0.4 .. 2.0
  const sign = (h >>> 16) & 1 ? 1 : -1;
  return (sign * magnitude) / 10;
}

export const noteLength = (text) => (String(text).length <= 120 ? 'short' : 'long');
export const hasCyrillic = (text) => /\p{Script=Cyrillic}/u.test(String(text));

// Search folding: case-insensitive, diacritic-insensitive for Latin and Cyrillic.
export const fold = (value) =>
  String(value)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

export const normalise = fold;

const isRated = (rating) => rating !== null && rating !== undefined && rating !== '';

export function ratingText(rating) {
  if (!isRated(rating)) return 'Not rated';
  const value = Number(rating);
  const whole = Math.floor(value);
  return `${whole || ''}${value % 1 ? '½' : ''}`;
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
  `${film.title}, ${film.year}, ${ratingWords(film.rating)}` +
  `${film.liked ? ', liked' : ''}${film.review != null ? ', reviewed' : ''}`;

export const albumName = (album) =>
  `${album.artist}, ${album.album}, ${ratingWords(album.rating)}` +
  `${album.times > 1 ? `, played ${album.times} times` : ''}${album.review != null ? ', reviewed' : ''}`;

// Dialog entry/exit motion (disabled under prefers-reduced-motion).
export const MOTION = {
  open: { duration: 260, easing: 'cubic-bezier(.2,.75,.25,1)' },
  close: { duration: 170, easing: 'cubic-bezier(.4,0,1,1)' },
  // Case-to-dialog flight: cover-out cases only turn slightly; CDs are flat.
  turn: { duration: 360, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'both' },
  facts: { duration: 200, delay: 120, easing: 'cubic-bezier(.2,.75,.25,1)', fill: 'both' },
  closeRate: 1.6,
};

export const FADE = [{ opacity: 0 }, { opacity: 1 }];

export const DIALOG_IN = [
  { opacity: 0, transform: 'translateY(14px) scale(.97)' },
  { opacity: 1, transform: 'translateY(0) scale(1)' },
];

// Rects as from getBoundingClientRect: the case on the shelf, the cover in the panel.
export function flight(from, to) {
  return {
    x: from.left + from.width / 2 - (to.left + to.width / 2),
    y: from.top + from.height / 2 - (to.top + to.height / 2),
    s: Math.max(from.height, from.width) / Math.max(to.height, to.width),
  };
}

// kind: 'cover' | 'cd'. Keyframes for element.animate(frames, MOTION.turn).
export function turnFrames(kind, { x, y, s }) {
  const flat = kind === 'cd';
  const at = (px, py, scale, deg) =>
    `perspective(1200px) translate(${px}px, ${py}px) scale(${scale}) rotateY(${deg}deg)`;
  return [
    { offset: 0, transform: at(x, y, s, flat ? 62 : 0) },
    { offset: 0.35, transform: at(x * 0.6, y * 0.6 - 20, s + (1 - s) * 0.4, flat ? 24 : 0) },
    { offset: 1, transform: at(0, 0, 1, 0) },
  ];
}
