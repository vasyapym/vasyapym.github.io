import {
  filmLook,
  albumLook,
  ratingText,
  ratingWords,
  noteLength,
  hasCyrillic,
  MOTION,
  FADE,
  flight,
  turnFrames,
} from "./case.js";

const dialog = document.querySelector("dialog.case");
const main = document.querySelector("main.page");
const form = document.querySelector("form.find");
const input = document.getElementById("q");
const found = document.querySelector(".found");
const nothing = document.querySelector(".nothing");
const nameButtons = Array.from(document.querySelectorAll(".names button[data-name]"));
const cases = Array.from(document.querySelectorAll("main li.film[id], main li.disc[id]"));
const caseById = new Map(cases.map((li) => [li.id, li]));

const esc = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const escAttr = (value) => esc(value).replace(/\r/g, "").replace(/\n/g, "&#10;");
const langAttr = (text) => (hasCyrillic(text) ? ' lang="ru"' : "");
const langText = (text) => (hasCyrillic(text) ? `<span lang="ru">${esc(text)}</span>` : esc(text));

let activeName = null;
let current = null;
let closing = false;
let dialogAnimations = [];

const reducedMotion = () =>
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------------------------------------------------------------------------
// Search and filmmaker names.

const fold = (value) =>
  String(value)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

function searchableText(li) {
  if (li.classList.contains("disc")) {
    return `${li.dataset.artist ?? ""} ${li.dataset.album ?? ""}`;
  }
  return li.dataset.title ?? "";
}

function collapseEmptyGroups() {
  const modules = Array.from(document.querySelectorAll(".cabinet > section.module"));
  for (const module of modules) {
    const hasVisible = Array.from(module.querySelectorAll("ul.row > li")).some((li) => !li.hidden);
    module.hidden = !hasVisible;
  }

  const stacks = Array.from(document.querySelectorAll(".albums .stack"));
  for (const stack of stacks) {
    const hasVisible = Array.from(stack.querySelectorAll("ul.cds > li")).some((li) => !li.hidden);
    stack.hidden = !hasVisible;
  }

  const bench = document.querySelector(".bench");
  const benchHasVisible = stacks.some((stack) => !stack.hidden);
  if (bench) bench.hidden = !benchHasVisible;
  const albumsSection = document.querySelector(".albums");
  if (albumsSection) albumsSection.hidden = !benchHasVisible;

  const top = document.querySelector(".top");
  if (top) {
    top.hidden = !Array.from(top.querySelectorAll("li")).some((li) => !li.hidden);
  }

  const box = document.querySelector(".box");
  const boxHasVisible = box
    ? Array.from(box.querySelectorAll("li")).some((li) => !li.hidden)
    : false;
  if (box) box.hidden = !boxHasVisible;

  const lean = document.querySelector(".lean");
  const leanHasVisible = lean
    ? Array.from(lean.querySelectorAll("li")).some((li) => !li.hidden)
    : false;
  if (lean) lean.hidden = !leanHasVisible;

  const floor = document.querySelector(".floor");
  if (floor) floor.hidden = !(boxHasVisible || leanHasVisible);
}

function applyFilter() {
  const query = fold(input ? input.value.trim() : "");
  const filtering = Boolean(activeName) || query.length > 0;
  const allowedSlugs = activeName
    ? new Set((activeName.dataset.slugs ?? "").split(/\s+/).filter(Boolean))
    : null;

  let visibleCount = 0;
  for (const li of cases) {
    let show;
    if (activeName) {
      show = li.classList.contains("film") && allowedSlugs.has(li.id);
    } else if (query) {
      show = fold(searchableText(li)).includes(query);
    } else {
      show = true;
    }
    li.hidden = !show;
    if (show) visibleCount += 1;
  }

  collapseEmptyGroups();

  if (filtering) {
    document.body.setAttribute("data-filtering", "");
  } else {
    document.body.removeAttribute("data-filtering");
  }

  if (nothing) nothing.hidden = !(filtering && visibleCount === 0);
  if (found) {
    if (!filtering) found.textContent = "";
    else if (visibleCount === 0) found.textContent = "Not on the shelf.";
    else found.textContent = `${visibleCount} on the shelf.`;
  }
}

if (form) {
  form.addEventListener("submit", (event) => event.preventDefault());
}

if (input) {
  input.addEventListener("input", () => {
    if (activeName) {
      activeName.setAttribute("aria-pressed", "false");
      activeName = null;
    }
    applyFilter();
  });
}

for (const button of nameButtons) {
  button.addEventListener("click", () => {
    if (input) input.value = "";
    if (activeName === button) {
      button.setAttribute("aria-pressed", "false");
      activeName = null;
    } else {
      if (activeName) activeName.setAttribute("aria-pressed", "false");
      activeName = button;
      button.setAttribute("aria-pressed", "true");
    }
    applyFilter();
  });
}

// ---------------------------------------------------------------------------
// Opened case markup.

function kindOf(li) {
  if (li.classList.contains("disc")) return "cd";
  if (li.classList.contains("front")) return "front";
  return "spine";
}

function lookOf(li) {
  if (li.classList.contains("disc")) {
    return albumLook({
      id: li.id.slice(2),
      artist: li.dataset.artist,
      album: li.dataset.album,
      times: Number(li.dataset.times),
    });
  }
  return filmLook({
    slug: li.id,
    title: li.dataset.title,
    year: Number(li.dataset.year),
    liked: li.hasAttribute("data-liked"),
    favourite: Boolean(li.closest(".top")),
  });
}

function groupItems(li) {
  const list = li.parentElement;
  if (!list) return [li];
  return Array.from(list.children).filter(
    (child) => child.matches("li.film[id], li.disc[id]") && !child.hidden,
  );
}

function neighborsOf(li) {
  const items = groupItems(li);
  const index = items.indexOf(li);
  return {
    prev: index > 0 ? items[index - 1] : null,
    next: index >= 0 && index < items.length - 1 ? items[index + 1] : null,
  };
}

function reviewMarkup(li) {
  if (!li.hasAttribute("data-review")) return "";
  const text = li.dataset.review ?? "";
  const length = noteLength(text);
  const body = hasCyrillic(text) ? `<span lang="ru">${esc(text)}</span>` : esc(text);
  const slip = `<blockquote class="slip" data-len="${length}">${body}</blockquote>`;
  if (li.hasAttribute("data-spoiler")) {
    return (
      `<details class="fold"><summary>This one has spoilers. Show it.</summary>` +
      `${slip}</details>`
    );
  }
  return slip;
}

function albumMoreMarkup(li) {
  const remarks = [];
  const times = Number(li.dataset.times);
  if (times > 1) {
    remarks.push(`Played ${times} times since September 2026.`);
  }
  const first = li.dataset.first ?? "";
  const rating = li.dataset.rating ?? "";
  if (first !== "" && Number(first) !== Number(rating)) {
    remarks.push(`First rating: ${ratingText(first)}.`);
  }
  if (remarks.length === 0) return "";
  return `<p class="case-more">${esc(remarks.join(" "))}</p>`;
}

function coverMarkup(li, isDisc) {
  if (isDisc) {
    const artist = li.dataset.artist ?? "";
    const album = li.dataset.album ?? "";
    return (
      `<span class="cover">` +
      `<span class="ar"${langAttr(artist)}>${esc(artist)}</span>` +
      `<span class="ct"${langAttr(album)}>${esc(album)}</span>` +
      `</span>`
    );
  }
  const title = li.dataset.title ?? "";
  const poster = li.querySelector("img.poster");
  const posterMarkup = poster
    ? poster.outerHTML
    : li.hasAttribute("data-poster")
      ? `<img class="poster" src="posters/${escAttr(li.id)}.jpg" width="342" height="513" alt="">`
      : "";
  return (
    `<span class="cover">` +
    `<span class="ct"${langAttr(title)}>${esc(title)}</span>` +
    `${posterMarkup}` +
    `</span>`
  );
}

function buildCaseHtml(li, { hasPrev, hasNext }) {
  const isDisc = li.classList.contains("disc");
  const look = lookOf(li);
  const title = isDisc ? li.dataset.album ?? "" : li.dataset.title ?? "";
  const sub = isDisc ? li.dataset.artist ?? "" : li.dataset.year ?? "";
  const rating = li.dataset.rating ?? "";
  const rated = rating !== "";
  const ratingNumber = rated ? Number(rating) : 0;
  const coverClass = isDisc ? "disc" : "film";
  const coverAttrs = isDisc
    ? ` data-tone="${look.tone}" data-cover="${look.cover}" data-size="${look.size}"`
    : ` data-era="${look.era}" data-tone="${look.tone}" data-cover="${look.cover}" data-size="${look.size}"`;
  const liked =
    !isDisc && li.hasAttribute("data-liked") ? `<p class="case-liked">Liked</p>` : "";
  const source = li.querySelector("a");
  const sourceUrl = source ? source.getAttribute("href") ?? "#" : "#";
  const sourceLabel = isDisc ? "On Musicboard" : "On Letterboxd";

  return (
    `<div class="case-sheet" aria-hidden="true"></div>` +
    `<div class="case-cover ${coverClass}"${coverAttrs} aria-hidden="true">` +
    `${coverMarkup(li, isDisc)}</div>` +
    `<div class="case-facts">` +
    `<h2 id="case-title" tabindex="-1">${langText(title)}</h2>` +
    `<p class="case-sub">${langText(sub)}</p>` +
    `<p class="case-rate">` +
    `<span class="stars of5" style="--r:${ratingNumber}" aria-hidden="true"></span>` +
    `<span aria-hidden="true">${esc(ratingText(rating))}</span>` +
    `<span class="vh">${esc(ratingWords(rating))}</span>` +
    `</p>` +
    `${liked}` +
    `${isDisc ? albumMoreMarkup(li) : ""}` +
    `</div>` +
    `${reviewMarkup(li)}` +
    `<div class="case-do">` +
    `<a class="btn" href="${escAttr(sourceUrl)}">${sourceLabel}</a>` +
    `<button class="btn main" type="button" data-action="send">Send this one</button>` +
    `<p class="sent" role="status"></p>` +
    `</div>` +
    `<div class="case-nav">` +
    `<button class="btn" type="button" data-nav="prev"${hasPrev ? "" : " disabled"}>Previous</button>` +
    `<button class="btn" type="button" data-nav="close">Put it back</button>` +
    `<button class="btn" type="button" data-nav="next"${hasNext ? "" : " disabled"}>Next</button>` +
    `</div>`
  );
}

function renderCase(li) {
  const inside = dialog && dialog.querySelector(".case-in");
  if (!inside) return;
  const { prev, next } = neighborsOf(li);
  inside.innerHTML = buildCaseHtml(li, { hasPrev: Boolean(prev), hasNext: Boolean(next) });
}

// ---------------------------------------------------------------------------
// Motion.

function cancelDialogAnimations() {
  for (const animation of dialogAnimations) {
    try {
      animation.cancel();
    } catch {
      // already gone with its element
    }
  }
  dialogAnimations = [];
}

function textBlocks() {
  return Array.from(
    dialog.querySelectorAll(
      ".case-facts, .case-in > .slip, .case-in > .fold, .case-in > .case-do, .case-nav",
    ),
  );
}

function animateOpen(li) {
  const cover = dialog.querySelector(".case-cover");
  if (!cover) return;
  const caseRect = li.getBoundingClientRect();
  const coverRect = cover.getBoundingClientRect();
  const delta = flight(caseRect, coverRect);
  const frames = turnFrames(kindOf(li), delta);

  dialogAnimations = [];
  dialogAnimations.push(cover.animate(frames, { ...MOTION.turn }));
  const sheet = dialog.querySelector(".case-sheet");
  if (sheet) dialogAnimations.push(sheet.animate(FADE, { ...MOTION.sheet }));
  for (const element of textBlocks()) {
    dialogAnimations.push(element.animate(FADE, { ...MOTION.facts }));
  }
}

function animateSwap() {
  dialogAnimations = [];
  for (const element of textBlocks()) {
    dialogAnimations.push(
      element.animate(FADE, {
        duration: MOTION.facts.duration,
        easing: MOTION.facts.easing,
        fill: "both",
      }),
    );
  }
}

function offscreen(element) {
  const rect = element.getBoundingClientRect();
  return (
    rect.top < 0 ||
    rect.left < 0 ||
    rect.bottom > window.innerHeight ||
    rect.right > window.innerWidth
  );
}

// ---------------------------------------------------------------------------
// Opening, swapping, closing.

function getHashId() {
  const raw = location.hash.startsWith("#") ? location.hash.slice(1) : location.hash;
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function openCase(li, { pushHistory = true, scrollToCase = false } = {}) {
  if (!li || closing) return;
  if (dialog.open) {
    if (li !== current) swapCase(li, { updateHash: pushHistory });
    return;
  }

  current = li;
  if (scrollToCase) li.scrollIntoView({ block: "center", inline: "nearest" });
  li.classList.add("is-out");
  renderCase(li);
  dialog.showModal();
  dialog.scrollTop = 0;

  const heading = dialog.querySelector("#case-title");
  if (heading) heading.focus({ preventScroll: true });

  if (pushHistory) {
    if (location.hash !== `#${li.id}`) {
      history.pushState({ shelfCase: li.id }, "", `#${li.id}`);
    } else {
      history.replaceState({ shelfCase: li.id }, "", `#${li.id}`);
    }
  }

  if (!reducedMotion()) animateOpen(li);
}

function swapCase(li, { updateHash = true } = {}) {
  if (!li || closing || !dialog.open || li === current) return;
  const previous = current;
  const active = document.activeElement;
  const activeNav =
    active && active.closest && dialog.contains(active)
      ? active.closest("[data-nav]")
      : null;
  const navRole = activeNav ? activeNav.dataset.nav : null;

  cancelDialogAnimations();
  if (previous) previous.classList.remove("is-out");
  li.classList.add("is-out");
  current = li;
  renderCase(li);
  dialog.scrollTop = 0;

  if (updateHash && location.hash !== `#${li.id}`) {
    history.replaceState({ shelfCase: li.id }, "", `#${li.id}`);
  }

  const heading = dialog.querySelector("#case-title");
  const navButton =
    navRole === "prev" || navRole === "next"
      ? dialog.querySelector(`[data-nav="${navRole}"]`)
      : null;
  if (navButton && !navButton.disabled) {
    navButton.focus({ preventScroll: true });
  } else if (heading) {
    heading.focus({ preventScroll: true });
  }

  if (!reducedMotion()) animateSwap();
}

async function closeCase({ fromHistory = false } = {}) {
  if (!dialog || !dialog.open || closing) return;
  closing = true;
  const li = current;
  cancelDialogAnimations();

  if (li && offscreen(li)) {
    li.scrollIntoView({ block: "center", inline: "nearest" });
  }

  if (!reducedMotion() && li) {
    const cover = dialog.querySelector(".case-cover");
    if (cover) {
      const caseRect = li.getBoundingClientRect();
      const coverRect = cover.getBoundingClientRect();
      const delta = flight(caseRect, coverRect);
      const frames = turnFrames(kindOf(li), delta);
      const animations = [];

      animations.push(
        cover.animate(frames, {
          ...MOTION.turn,
          duration: MOTION.turn.duration / MOTION.closeRate,
          direction: "reverse",
        }),
      );

      const sheet = dialog.querySelector(".case-sheet");
      if (sheet) {
        animations.push(
          sheet.animate(FADE, {
            ...MOTION.sheet,
            duration: MOTION.sheet.duration / MOTION.closeRate,
            direction: "reverse",
          }),
        );
      }

      for (const element of textBlocks()) {
        animations.push(
          element.animate(FADE, {
            ...MOTION.facts,
            duration: MOTION.facts.duration / MOTION.closeRate,
            delay: MOTION.facts.delay / MOTION.closeRate,
            direction: "reverse",
          }),
        );
      }

      await Promise.all(animations.map((animation) => animation.finished.catch(() => {})));
    }
  }

  dialog.close();
  if (li) li.classList.remove("is-out");
  current = null;
  closing = false;
  dialogAnimations = [];

  if (li) {
    if (offscreen(li)) li.scrollIntoView({ block: "center", inline: "nearest" });
    const link = li.querySelector(":scope > a");
    if (link) link.focus({ preventScroll: true });
  }

  if (!fromHistory && li) {
    if (location.hash === `#${li.id}`) {
      history.back();
    } else {
      history.replaceState(history.state, "", location.pathname + location.search);
    }
  }
}

function step(direction) {
  if (!current || closing) return;
  const { prev, next } = neighborsOf(current);
  const target = direction < 0 ? prev : next;
  if (target) swapCase(target);
}

function syncFromLocation() {
  const id = getHashId();
  const li = id ? caseById.get(id) : null;
  if (li) {
    if (!dialog.open) {
      if (!closing) openCase(li, { pushHistory: false, scrollToCase: true });
    } else if (!closing && li !== current) {
      swapCase(li, { updateHash: false });
    }
  } else if (dialog.open && !closing) {
    closeCase({ fromHistory: true });
  }
}

window.addEventListener("popstate", syncFromLocation);
window.addEventListener("hashchange", syncFromLocation);

// If someone arrives with a case hash, keep the hash visible but put a base entry
// underneath it, so pressing Back closes the case instead of leaving the page.
function openFromInitialHash() {
  const id = getHashId();
  if (!id) return;
  const li = caseById.get(id);
  if (!li) return;
  history.replaceState(history.state, "", location.pathname + location.search);
  history.pushState({ shelfCase: id }, "", `#${id}`);
  openCase(li, { pushHistory: false, scrollToCase: true });
}

// ---------------------------------------------------------------------------
// Events.

if (main) {
  main.addEventListener("click", (event) => {
    if (event.defaultPrevented) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    const link = event.target.closest("a");
    if (!link) return;
    const li = link.closest("li.film[id], li.disc[id]");
    if (!li || link.parentElement !== li) return;
    event.preventDefault();
    openCase(li);
  });
}

if (dialog) {
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeCase();
  });

  dialog.addEventListener("click", (event) => {
    if (!event.target.closest(".case-in")) {
      closeCase();
      return;
    }
    const send = event.target.closest('[data-action="send"]');
    if (send) {
      sendCurrent();
      return;
    }
    const nav = event.target.closest("[data-nav]");
    if (!nav) return;
    if (nav.dataset.nav === "close") closeCase();
    else if (nav.dataset.nav === "prev") step(-1);
    else if (nav.dataset.nav === "next") step(1);
  });

  dialog.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    if (event.target.closest("input, textarea, select")) return;
    event.preventDefault();
    step(event.key === "ArrowLeft" ? -1 : 1);
  });
}

// ---------------------------------------------------------------------------
// Sending one case.

async function copyFallback(text) {
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    area.style.opacity = "0";
    dialog.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

async function sendCurrent() {
  if (!current || closing) return;
  const li = current;
  const url = new URL(location.href);
  url.hash = li.id;
  const href = url.href;
  const isDisc = li.classList.contains("disc");
  const name = isDisc
    ? `${li.dataset.album} — ${li.dataset.artist}`
    : `${li.dataset.title} (${li.dataset.year})`;

  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title: `${name} — vasyapym's shelf`, url: href });
      return;
    } catch (error) {
      if (error && error.name === "AbortError") return;
    }
  }

  let copied = false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      await navigator.clipboard.writeText(href);
      copied = true;
    }
  } catch {
    copied = false;
  }
  if (!copied) copied = await copyFallback(href);

  const status = dialog.querySelector(".sent");
  if (status) status.textContent = copied ? "Link copied." : "Could not copy the link.";
}

// ---------------------------------------------------------------------------
// Start.

// Waiting one frame lets the browser finish its own initial scroll/focus pass,
// so the heading keeps focus and the flight measures settled layout.
requestAnimationFrame(() => {
  openFromInitialHash();
});
