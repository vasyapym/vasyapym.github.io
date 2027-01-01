import {
  fold,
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
const main = document.querySelector("main.room");
const form = document.querySelector("form.find");
const input = document.getElementById("find");
const found = document.querySelector(".found");
const jump = document.querySelector(".jump");
const chips = Array.from(document.querySelectorAll(".chip[data-filter], .chip[data-name]"));

const cases = Array.from(document.querySelectorAll("main li.film[id], main li.cd[id]"));
const caseById = new Map(cases.map((li) => [li.id, li]));
const shelfSections = Array.from(document.querySelectorAll("main section.shelf"));
const stacks = Array.from(document.querySelectorAll("main .stack"));
const crate = document.querySelector("main .crate");
const lean = document.querySelector("main .lean");
const rack = document.querySelector("main .rack");
const cds = document.querySelector("main .cds");
const floor = document.querySelector("main .floor");

const GROUP_SELECTOR = "section.shelf, section.crate, section.lean, section.cds";
const groups = Array.from(document.querySelectorAll("main section.shelf, main section.crate, main section.lean, main section.cds"));
const groupItems = new Map(groups.map((group) => [group, []]));
for (const li of cases) {
  const group = li.closest(GROUP_SELECTOR);
  if (group && groupItems.has(group)) groupItems.get(group).push(li);
}

const jumpTargets = Array.from(document.querySelectorAll(".jump a[href^='#']"))
  .filter((link) => !link.classList.contains("jump-find"))
  .map((link) => ({ link, target: document.getElementById(link.getAttribute("href").slice(1)) }));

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

let activeChip = null;
let current = null;
let closing = false;
let dialogAnimations = [];
let spyFrame = 0;
const roving = new Map();
const slugSets = new WeakMap();

const reducedMotion = () =>
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const linkOf = (li) => li.querySelector("a");

// ---------------------------------------------------------------------------
// Search, chips and filtering.

const searchableText = (li) =>
  li.classList.contains("cd")
    ? `${li.dataset.artist ?? ""} ${li.dataset.album ?? ""}`
    : li.dataset.title ?? "";

function chipAllows(chip, li) {
  if (!chip) return true;
  if (chip.dataset.filter === "liked") {
    return li.classList.contains("film") && li.hasAttribute("data-liked");
  }
  if (chip.dataset.filter === "notes") {
    return li.hasAttribute("data-note");
  }
  if (chip.dataset.name) {
    if (!li.classList.contains("film")) return false;
    let slugs = slugSets.get(chip);
    if (!slugs) {
      slugs = new Set((chip.dataset.slugs ?? "").split(/\s+/).filter(Boolean));
      slugSets.set(chip, slugs);
    }
    return slugs.has(li.id);
  }
  return true;
}

const hasVisibleCase = (root) =>
  Array.from(root.querySelectorAll("li.film[id], li.cd[id]")).some((li) => !li.hidden);

function collapseEmptyGroups() {
  for (const section of shelfSections) section.hidden = !hasVisibleCase(section);
  for (const stack of stacks) stack.hidden = !hasVisibleCase(stack);

  const rackVisible = stacks.some((stack) => !stack.hidden);
  if (rack) rack.hidden = !rackVisible;
  if (cds) cds.hidden = !rackVisible;

  const crateVisible = crate ? hasVisibleCase(crate) : false;
  if (crate) crate.hidden = !crateVisible;
  const leanVisible = lean ? hasVisibleCase(lean) : false;
  if (lean) lean.hidden = !leanVisible;
  if (floor) floor.hidden = !(crateVisible || leanVisible);
}

function updateJumpAvailability(filtering) {
  for (const { link, target } of jumpTargets) {
    const empty =
      filtering &&
      (!target || target.hidden || !hasVisibleCase(target));
    if (empty) link.setAttribute("data-empty", "");
    else link.removeAttribute("data-empty");
  }
}

function groupOfLi(li) {
  return li.closest(GROUP_SELECTOR);
}

function setRoving(group, link) {
  const items = groupItems.get(group) ?? [];
  for (const li of items) {
    const a = linkOf(li);
    if (a) a.tabIndex = a === link ? 0 : -1;
  }
  if (link) roving.set(group, link);
}

function visibleLinks(group) {
  if (!group || group.hidden) return [];
  return (groupItems.get(group) ?? [])
    .filter((li) => !li.hidden)
    .map((li) => linkOf(li))
    .filter(Boolean);
}

function syncRoving() {
  for (const group of groups) {
    const links = visibleLinks(group);
    if (!links.length) {
      setRoving(group, null);
      for (const li of groupItems.get(group) ?? []) {
        const a = linkOf(li);
        if (a) a.tabIndex = -1;
      }
      continue;
    }
    const stored = roving.get(group);
    const keep = stored && links.includes(stored) ? stored : links[0];
    setRoving(group, keep);
  }
}

function applyFilter() {
  const query = fold(input ? input.value : "");
  const hasQuery = query.length > 0;
  const filtering = Boolean(activeChip) || hasQuery;

  let visibleCount = 0;
  for (const li of cases) {
    const show =
      (!activeChip || chipAllows(activeChip, li)) &&
      (!hasQuery || fold(searchableText(li)).includes(query));
    li.hidden = !show;
    if (show) visibleCount += 1;
  }

  collapseEmptyGroups();
  if (filtering) document.body.setAttribute("data-filtering", "");
  else document.body.removeAttribute("data-filtering");
  updateJumpAvailability(filtering);
  syncRoving();

  if (found) {
    if (!filtering) found.textContent = "";
    else if (visibleCount === 0) found.textContent = "Not on the shelf.";
    else found.textContent = `${visibleCount} on the shelf.`;
  }
  updateSpy();
}

if (form) {
  form.addEventListener("submit", (event) => event.preventDefault());
}

if (input) {
  input.addEventListener("input", () => {
    if (activeChip) {
      activeChip.setAttribute("aria-pressed", "false");
      activeChip = null;
    }
    applyFilter();
  });
}

for (const chip of chips) {
  chip.addEventListener("click", () => {
    if (activeChip === chip) {
      chip.setAttribute("aria-pressed", "false");
      activeChip = null;
    } else {
      if (activeChip) activeChip.setAttribute("aria-pressed", "false");
      activeChip = chip;
      chip.setAttribute("aria-pressed", "true");
    }
    applyFilter();
  });
}

// ---------------------------------------------------------------------------
// Jump bar: current shelf marker and jumper bookkeeping.

function updateSpy() {
  const offset = (jump ? jump.offsetHeight : 44) + 10;
  let currentLink = null;
  let bestTop = -Infinity;
  for (const { link, target } of jumpTargets) {
    if (!target || target.hidden) continue;
    const top = target.getBoundingClientRect().top;
    if (top <= offset && top > bestTop) {
      bestTop = top;
      currentLink = link;
    }
  }
  for (const { link } of jumpTargets) {
    if (link === currentLink) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}

function scheduleSpy() {
  if (spyFrame) return;
  spyFrame = requestAnimationFrame(() => {
    spyFrame = 0;
    updateSpy();
  });
}

window.addEventListener("scroll", scheduleSpy, { passive: true });
window.addEventListener("resize", scheduleSpy);

// ---------------------------------------------------------------------------
// Opened case markup.

const kindOf = (li) => (li.classList.contains("cd") ? "cd" : "cover");

function neighborsOf(li) {
  const list = li.parentElement;
  if (!list) return { prev: null, next: null };
  const items = Array.from(list.children).filter(
    (child) => child.matches("li.film[id], li.cd[id]") && !child.hidden,
  );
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

function coverMarkup(li) {
  if (li.classList.contains("cd")) {
    const artist = li.dataset.artist ?? "";
    const album = li.dataset.album ?? "";
    return (
      `<div class="case-cover disc" aria-hidden="true"><span class="cover">` +
      `<span class="ar"${langAttr(artist)}>${esc(artist)}</span>` +
      `<span class="ct"${langAttr(album)}>${esc(album)}</span>` +
      `</span></div>`
    );
  }
  const poster = li.querySelector("img");
  const thumbSrc = poster
    ? poster.getAttribute("src") ?? `posters/${escAttr(li.id)}.jpg`
    : `posters/${escAttr(li.id)}.jpg`;
  return (
    `<div class="case-cover film" aria-hidden="true"><span class="cover">` +
    `<img class="poster" src="${escAttr(thumbSrc)}" width="342" height="513" alt="">` +
    `</span></div>`
  );
}

function buildCaseHtml(li, { hasPrev, hasNext }) {
  const isDisc = li.classList.contains("cd");
  const title = isDisc ? li.dataset.album ?? "" : li.dataset.title ?? "";
  const sub = isDisc ? li.dataset.artist ?? "" : li.dataset.year ?? "";
  const rating = li.dataset.rating ?? "";
  const ratingNumber = rating === "" ? 0 : Number(rating);
  const liked = !isDisc && li.hasAttribute("data-liked") ? `<p class="case-liked">Liked</p>` : "";
  const source = li.querySelector("a");
  const sourceUrl = source ? source.getAttribute("href") ?? "#" : "#";
  const sourceLabel = isDisc ? "On Musicboard" : "On Letterboxd";

  return (
    `<div class="case-sheet" aria-hidden="true"></div>` +
    coverMarkup(li) +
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

function upgradePoster(li) {
  if (!dialog || li.classList.contains("cd")) return;
  const img = dialog.querySelector(".case-cover .poster");
  const fullSrc = li.dataset.poster;
  if (!img || !fullSrc || img.getAttribute("src") === fullSrc) return;
  const pre = new Image();
  const swap = () => {
    if (current === li && dialog.open && img.isConnected) img.src = fullSrc;
  };
  const finish = () => {
    if (typeof pre.decode === "function") {
      pre.decode().then(swap).catch(swap);
    } else {
      swap();
    }
  };
  pre.addEventListener("load", finish, { once: true });
  pre.addEventListener("error", () => {}, { once: true });
  pre.src = fullSrc;
  if (pre.complete && pre.naturalWidth > 0) finish();
}

function renderCase(li) {
  const inside = dialog && dialog.querySelector(".case-in");
  if (!inside) return;
  const { prev, next } = neighborsOf(li);
  inside.innerHTML = buildCaseHtml(li, { hasPrev: Boolean(prev), hasNext: Boolean(next) });
  upgradePoster(li);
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
  if (sheet) dialogAnimations.push(sheet.animate(FADE, { ...MOTION.open }));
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
            ...MOTION.close,
            fill: "both",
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
    const link = linkOf(li);
    const group = groupOfLi(li);
    if (group) setRoving(group, link && !li.hidden ? link : roving.get(group) ?? null);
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
// Roving keyboard navigation on the wall.

function verticalNeighbour(link, links, direction) {
  const from = link.getBoundingClientRect();
  const cx = from.left + from.width / 2;
  const cy = from.top + from.height / 2;
  let best = null;
  let bestDx = Infinity;
  let bestDy = Infinity;
  for (const candidate of links) {
    if (candidate === link) continue;
    const rect = candidate.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    if (direction > 0) {
      if (rect.top < from.bottom - 2) continue;
    } else if (rect.bottom > from.top + 2) {
      continue;
    }
    const dx = Math.abs(rect.left + rect.width / 2 - cx);
    const dy = Math.abs(rect.top + rect.height / 2 - cy);
    if (dx < bestDx - 0.5 || (Math.abs(dx - bestDx) <= 0.5 && dy < bestDy)) {
      best = candidate;
      bestDx = dx;
      bestDy = dy;
    }
  }
  return best;
}

function focusCaseLink(group, link) {
  if (!link) return;
  setRoving(group, link);
  link.focus({ preventScroll: true });
  link.scrollIntoView({ block: "nearest", inline: "nearest" });
}

if (main) {
  main.addEventListener("focusin", (event) => {
    const link = event.target.closest("a.dvd, a.cd-case");
    if (!link || !main.contains(link)) return;
    const li = link.closest("li.film[id], li.cd[id]");
    const group = li ? groupOfLi(li) : null;
    if (group) setRoving(group, link);
  });

  main.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const link = event.target.closest("a.dvd, a.cd-case");
    if (!link || !main.contains(link)) return;
    const key = event.key;
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(key)) {
      return;
    }
    const li = link.closest("li.film[id], li.cd[id]");
    const group = li ? groupOfLi(li) : null;
    if (!group) return;
    const links = visibleLinks(group);
    if (!links.length) return;
    const index = links.indexOf(link);
    let target = null;
    if (key === "ArrowLeft") target = index > 0 ? links[index - 1] : null;
    else if (key === "ArrowRight") target = index >= 0 && index < links.length - 1 ? links[index + 1] : null;
    else if (key === "ArrowUp") target = verticalNeighbour(link, links, -1);
    else if (key === "ArrowDown") target = verticalNeighbour(link, links, 1);
    else if (key === "Home") target = links[0];
    else if (key === "End") target = links[links.length - 1];
    event.preventDefault();
    if (target && target !== link) focusCaseLink(group, target);
  });
}

// ---------------------------------------------------------------------------
// Events.

if (main) {
  main.addEventListener("click", (event) => {
    if (event.defaultPrevented) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    const link = event.target.closest("a.dvd, a.cd-case");
    if (!link) return;
    const li = link.closest("li.film[id], li.cd[id]");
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
  const isDisc = li.classList.contains("cd");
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

syncRoving();
updateSpy();

// Waiting one frame lets the browser finish its own initial scroll/focus pass,
// so the heading keeps focus and the flight measures settled layout.
requestAnimationFrame(() => {
  openFromInitialHash();
  scheduleSpy();
});
