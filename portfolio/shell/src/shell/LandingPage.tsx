import { projectHref } from "../../../contracts/project-module";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import type { ProjectModule } from "../../../contracts/project-module";
import HeroFluid from "./HeroFluid";
import ProjectArtwork from "./ProjectArtwork";
import RealmMode from "./RealmMode";
import {
  clearRealmReturnIntent,
  readRealmReturnIntent,
  readRealmReturnScrollY,
  rememberRealmReturnIntent,
} from "./realm-return-intent";
import {
  clearProjectReturnIntent,
  readProjectReturnPath,
  readProjectReturnScrollY,
} from "./project-return-intent";
import { resolveScrollBarTreatment } from "./scrollbarTreatment";
import { useHeroRevealGate } from "./useHeroRevealGate";
import "./realm.css";

type LandingPageProps = {
  projects: readonly ProjectModule[];
  onOpenProject: (id: string) => void;
  onOpenAbout?: () => void;
  externalRealmOpen?: boolean;
  registerExternalRealmExitHandler?: (handler: (() => void) | null) => void;
};

/* The hero kicker reads the commit count of the source repository. The deploy
   workflow bakes it into the build as VITE_COMMITS_COUNT (one API call — the
   checked-out clone stays shallow so the 200 MiB history never transfers).
   Without it (local dev) the fallback text stands in, honest but stale. */
function commitCountLabel(): string {
  const count = Number(import.meta.env.VITE_COMMITS_COUNT);
  if (Number.isInteger(count) && count > 0) {
    return `${count} commits`;
  }
  return "1095 commits";
}

function documentOffsetTop(element: HTMLElement) {
  let y = 0;
  let node: HTMLElement | null = element;
  while (node) {
    y += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return y;
}

function animateScrollToAnchor(elementId: string) {
  const target = document.getElementById(elementId);
  if (!target) {
    return;
  }
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    target.scrollIntoView();
    return;
  }

  const scrollMargin = parseFloat(getComputedStyle(target).scrollMarginTop || "0");
  const startY = window.scrollY;
  const distance = Math.abs(documentOffsetTop(target) - scrollMargin - startY);
  const nativeMs = 220 + distance * 0.15;
  const duration = Math.min(1400, Math.max(360, nativeMs * 1.3));

  const start = performance.now();
  let cancelled = false;

  const cancel = () => {
    cancelled = true;
    window.removeEventListener("wheel", cancel);
    window.removeEventListener("touchstart", cancel);
  };
  const easeInOutCubic = (t: number) =>
    t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;

  const settleMs = 2400;
  const step = (now: number) => {
    if (cancelled) {
      return;
    }
    const elapsed = now - start;
    const t = Math.min(1, elapsed / duration);
    const targetY = documentOffsetTop(target) - scrollMargin;
    const position = t >= 1 ? targetY : startY + (targetY - startY) * easeInOutCubic(t);
    window.scrollTo({ top: position, behavior: "instant" });
    const chasing = t >= 1 && elapsed < duration + settleMs &&
      Math.abs(target.getBoundingClientRect().top - scrollMargin) > 2;
    if (t < 1 || chasing) {
      requestAnimationFrame(step);
    } else {
      cancel();
    }
  };

  window.addEventListener("wheel", cancel, { passive: true });
  window.addEventListener("touchstart", cancel, { passive: true });
  requestAnimationFrame(step);
}

function warmProjectPage(project: ProjectModule) {
  project.loadPage().catch(() => {});
}

function scheduleIdleWarm(callback: () => void) {
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(callback, { timeout: 1600 });
    return;
  }
  window.setTimeout(callback, 900);
}

export default function LandingPage({
  projects,
  onOpenProject: openProject,
  onOpenAbout,
  externalRealmOpen = false,
  registerExternalRealmExitHandler,
}: LandingPageProps) {
  const onOpenProject = useCallback(
    (id: string) => {
      clearRealmReturnIntent();
      openProject(id);
    },
    [openProject],
  );

  const handleRealmOpenProject = useCallback(
    (id: string) => {
      // Persist THIS instance's pre-realm offset so a later deep-return exit
      // can restore it (r16: the intent carries the landing scrollY).
      rememberRealmReturnIntent(realmEntryScrollYRef.current);
      openProject(id);
    },
    [openProject],
  );
  const pageRef = useRef<HTMLElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const realmThresholdRef = useRef<HTMLElement>(null);
  const realmSectionEnterRef = useRef<HTMLButtonElement>(null);
  const realmChipRef = useRef<HTMLButtonElement>(null);
  const realmActivatorRef = useRef<HTMLButtonElement | null>(null);
  // Pre-lock scroll offset at realm entry: the r15 focus fallback must never
  // yank the viewport back once the user has scrolled after an exit.
  const realmEntryScrollYRef = useRef(0);
  // Deep-return seed: the settled-phase landing mounts fresh (its entry ref
  // is 0 and its activator null), so without this the r15 gate would judge
  // the viewport "untouched" and the r11 rescue would yank to the threshold.
  // Seeded during render — the focus-restore effect's rAF×2 reads the ref
  // before any effect could. The guard survives Strict-Mode double-render;
  // a fresh Strict mount re-seeds idempotently.
  const deepReturnScrollSeededRef = useRef(false);
  if (externalRealmOpen && !deepReturnScrollSeededRef.current) {
    const intentScrollY = readRealmReturnScrollY();
    if (intentScrollY != null) {
      realmEntryScrollYRef.current = intentScrollY;
      deepReturnScrollSeededRef.current = true;
    }
  }
  const realmRestoreFocusRef = useRef(false);
  const realmArtworkRefreshPendingRef = useRef(false);
  const realmFloorRef = useRef<HTMLDivElement>(null);
  // A return-from-project mount shows the settled catalogue — no card
  // entrance choreography. Seeded during render, BEFORE the restore layout
  // effect consumes the intent, so both the reveal state's initializer and
  // the reveal effect can see it.
  const returnVisitRef = useRef(false);
  if (
    !externalRealmOpen &&
    !returnVisitRef.current &&
    readProjectReturnPath() === "/" &&
    readProjectReturnScrollY() != null
  ) {
    returnVisitRef.current = true;
  }
  // A direct root boot restores the landing-owned realm from the r11 intent.
  // During a project-backed return, App already owns the sole RealmMode
  // instance; keep the landing lifecycle open for its existing exit staging,
  // but suppress the landing-owned mount below.
  const [realmOpen, setRealmOpen] = useState(() =>
    externalRealmOpen ? true : readRealmReturnIntent(),
  );
  const [realmChipVisible, setRealmChipVisible] = useState(false);
  const [realmEntry, setRealmEntry] = useState<{ x: number; y: number }>(() => ({
    x: 60,
    y: typeof window === "undefined" ? 60 : Math.max(60, window.innerHeight - 60),
  }));

  // Ownership is route-local, not inferred from the shared .signal-index
  // class: /art-directions retains its own palette and can opt in separately.
  // This outlives RealmMode and its fixed-body scroll-restoration cleanup.
  // The head pre-boot script sets the attribute for the landing document
  // before first paint (N036 white-flash fix) — this effect takes ownership
  // from React boot and removes it unconditionally on unmount: the restore
  // branch from the previous shape would re-pin the attribute (previous
  // reads "" from the pre-boot setter) on the route navigated TO.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-signal-index", "");

    return () => {
      root.removeAttribute("data-signal-index");
    };
  }, []);

  // The main menu drives its ROOT document-scrollbar treatment via
  // data-landing-scroll (renamed from data-ink-scroll-bar: it now carries a
  // treatment value, not a boolean). iOS Safari forces the native root
  // indicator to exist and its colour follows color-scheme — so the owner's
  // "make it black" is a LIGHT-scheme root, resolved here. Route-local like
  // data-signal-index: project pages keep the global dark scheme untouched.
  // Treatment is picker-driven (?bar=light|none|dark, persisted) so the real
  // device settles it in one round; default = "light".
  useLayoutEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute("data-landing-scroll");

    root.setAttribute("data-landing-scroll", resolveScrollBarTreatment());

    return () => {
      if (previous === null) {
        root.removeAttribute("data-landing-scroll");
      } else {
        root.setAttribute("data-landing-scroll", previous);
      }
    };
  }, []);

  // A plain back-to-menu trip returns the visitor to the catalogue row they
  // left: consume the project-return intent before first paint. The realm's
  // own return path restores its offset elsewhere — never double-drive it.
  // Restore lands instant (pre-paint, no animated glide): the owner calls
  // any visible scroll movement a regression. A foreign intent (path rep-
  // resents another page, e.g. a stale /about one) is consumed without
  // moving this page.
  useLayoutEffect(() => {
    if (externalRealmOpen) {
      return;
    }
    if (readProjectReturnPath() !== "/") {
      clearProjectReturnIntent();
      return;
    }
    const scrollY = readProjectReturnScrollY();
    if (scrollY == null) {
      return;
    }
    clearProjectReturnIntent();
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo({ top: Math.min(Math.max(0, scrollY), maxScroll), behavior: "instant" });
  }, [externalRealmOpen]);

  const handleRealmExit = useCallback(() => {
    clearRealmReturnIntent();
    realmArtworkRefreshPendingRef.current = true;
    realmRestoreFocusRef.current = true;
    setRealmOpen(false);
  }, []);

  // The landing mounted beneath App's external restored realm hands its
  // mature exit choreography (intent clear, artwork refresh, focus fallback)
  // to App; the external realm's onExit invokes it before the tree swap.
  useLayoutEffect(() => {
    if (!registerExternalRealmExitHandler) {
      return;
    }

    registerExternalRealmExitHandler(handleRealmExit);

    return () => {
      registerExternalRealmExitHandler(null);
    };
  }, [handleRealmExit, registerExternalRealmExitHandler]);

  // Post-exit artwork refresh (r9): after the realm's staged teardown releases
  // the shell, ask the running artwork animations for a fresh sample behind a
  // temporary will-change hint, then restore the exact prior declarations.
  // This is a compositor hint + an animation sampling request — a bounded
  // recovery for WebKit's layer-tree rebuild after the canvas retirement, not
  // a repaint guarantee. It has the landing's lifetime, not the realm's.
  useLayoutEffect(() => {
    if (realmOpen) {
      realmArtworkRefreshPendingRef.current = false;
      return;
    }

    if (!realmArtworkRefreshPendingRef.current) return;
    realmArtworkRefreshPendingRef.current = false;

    const ARTWORK_REFRESH_FALLBACK_MS = 64;

    let finished = false;
    let firstFrame: number | null = null;
    let secondFrame: number | null = null;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    const savedHints: Array<{
      node: HTMLElement;
      value: string;
      priority: string;
    }> = [];

    const restore = (): void => {
      if (finished) return;
      finished = true;

      if (firstFrame !== null) {
        cancelAnimationFrame(firstFrame);
        firstFrame = null;
      }

      if (secondFrame !== null) {
        cancelAnimationFrame(secondFrame);
        secondFrame = null;
      }

      if (fallbackTimer !== null) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }

      for (const saved of savedHints) {
        if (saved.value === "") {
          saved.node.style.removeProperty("will-change");
        } else {
          saved.node.style.setProperty(
            "will-change",
            saved.value,
            saved.priority,
          );
        }
      }

      savedHints.length = 0;
    };

    document
      .querySelectorAll<HTMLElement>(
        ".signal-index-shell .project-artwork-object",
      )
      .forEach((node) => {
        savedHints.push({
          node,
          value: node.style.getPropertyValue("will-change"),
          priority: node.style.getPropertyPriority("will-change"),
        });

        const currentHint = getComputedStyle(node).willChange;
        const hints = currentHint
          .split(",")
          .map((hint) => hint.trim())
          .filter((hint) => hint !== "" && hint !== "auto");

        if (!hints.includes("transform")) {
          hints.push("transform");
        }

        // A temporary, nonvisual compositing request. Keep any existing
        // computed hints and restore the original inline value afterward.
        node.style.setProperty(
          "will-change",
          hints.join(", "),
          "important",
        );

        // Explicitly resample existing running animation effects without
        // resetting their phase or starting paused/reduced-motion effects.
        // Older engines without this API still receive the bounded hint.
        if (typeof node.getAnimations === "function") {
          for (const animation of node.getAnimations({ subtree: true })) {
            const currentTime = animation.currentTime;

            if (
              animation.playState === "running" &&
              typeof currentTime === "number"
            ) {
              animation.currentTime = currentTime;
            }
          }
        }
      });

    // Leave a rendering opportunity with the refresh request installed,
    // then restore all declarations. No recurring animation loop is added.
    firstFrame = requestAnimationFrame(() => {
      firstFrame = null;
      if (finished) return;

      secondFrame = requestAnimationFrame(() => {
        secondFrame = null;
        restore();
      });
    });

    fallbackTimer = setTimeout(
      restore,
      ARTWORK_REFRESH_FALLBACK_MS,
    );

    return restore;
  }, [realmOpen]);

  const handleRealmEnter = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    const control = event.currentTarget;
    const rect = control.getBoundingClientRect();
    realmActivatorRef.current = control;
    realmRestoreFocusRef.current = false;
    realmEntryScrollYRef.current = window.scrollY;
    // Read before React hides/inerts either entry control.
    setRealmEntry({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
    setRealmOpen(true);
  }, []);

  useEffect(() => {
    if (realmOpen || !realmRestoreFocusRef.current) return;

    // r15: the fallback rescue must never yank the viewport back once the
    // user has scrolled after the exit — wheel/touch input works from the
    // fade's first frame, so scrolling can happen before this effect runs.
    const exitScrollY = window.scrollY;
    let scrolledDuringSettle = false;
    const onScroll = () => {
      scrolledDuringSettle = true;
    };
    window.addEventListener("scroll", onScroll, { passive: true });

    let secondFrame = 0;
    // Wait for RealmMode's cleanup, scroll restoration, and the strip's
    // geometry update before deciding which control can accept focus.
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        window.removeEventListener("scroll", onScroll);
        if (!realmRestoreFocusRef.current) return;
        realmRestoreFocusRef.current = false;

        // Any drift from the restored offset — a wheel during the fade
        // (before this effect attaches) or during the settle frames —
        // means the user owns the viewport: focus only, never scroll.
        const userScrolled =
          scrolledDuringSettle ||
          Math.abs(window.scrollY - exitScrollY) > 1 ||
          Math.abs(window.scrollY - realmEntryScrollYRef.current) > 1;

        // Deep-return: the body-unlock restore already landed the viewport
        // at the original entry offset — a scrollIntoView here would yank
        // it to the section header. Consume the seed flag now (the branch
        // below early-returns on the activator path).
        const alreadyAtEntry = deepReturnScrollSeededRef.current &&
          Math.abs(exitScrollY - realmEntryScrollYRef.current) <= 2;
        deepReturnScrollSeededRef.current = false;

        const activated = realmActivatorRef.current;
        const rect = activated?.getBoundingClientRect();
        const usable = activated?.isConnected &&
          !activated.disabled &&
          !activated.closest('[inert], [aria-hidden="true"]') &&
          getComputedStyle(activated).visibility === "visible" &&
          rect && rect.width > 0 && rect.height > 0 &&
          rect.top >= 0 && rect.bottom <= window.innerHeight &&
          rect.left >= 0 && rect.right <= window.innerWidth;

        if (usable && activated) {
          activated.focus({ preventScroll: true });
          return;
        }

        // A resize or changed scroll position may have hidden the strip.
        // The in-flow entry is the stable fallback, never an invisible tab —
        // but only while the visitor has not already chosen a position.
        const fallback = realmSectionEnterRef.current;
        if (fallback) {
          if (!userScrolled && !alreadyAtEntry) {
            fallback.scrollIntoView({ block: "center", behavior: "instant" });
          }
          fallback.focus({ preventScroll: true });
        }
      });
    });

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.cancelAnimationFrame(firstFrame);
      if (secondFrame !== 0) window.cancelAnimationFrame(secondFrame);
    };
  }, [realmOpen]);
  const [revealedProjects, setRevealedProjects] = useState<ReadonlyMap<string, number>>(
    () => {
      // A return mount reveals every card up front (delay 0): the first
      // painted frame already carries is-revealed, so no card can flash
      // hidden or animate on the way in.
      if (returnVisitRef.current) {
        return new Map(projects.map((project) => [project.id, 0]));
      }
      return new Map();
    },
  );
  const [revealReady, setRevealReady] = useState(false);
  useEffect(() => {
    const page = pageRef.current;
    if (!page) {
      return;
    }

    page.classList.add("signal-index-reveal-ready");
    setRevealReady(true);

    const cards = Array.from(
      page.querySelectorAll<HTMLElement>("[data-project-reveal]"),
    );

    // Return mount: the catalogue is already settled (the initializer
    // revealed every card). Pin the CSS instant class so the entrance
    // keyframe never runs — including for below-viewport rows the visitor
    // scrolls to later — and skip the sweep/IO machinery; only the section
    // reveals below still live.
    const returning = returnVisitRef.current;
    if (returning) {
      page.classList.add("signal-index-reveal-instant");
    }

    let optimizerIO: IntersectionObserver | null = null;
    let t1 = 0;
    let t2 = 0;
    let onScroll: (() => void) | null = null;

    if (!returning) {
    // Coarse pointers reveal earlier and tighter so the wipe reads during fast
    // touch scrolling (desktop keeps the calmer numbers).
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const bandFactor = coarse ? 0.94 : 0.88;
    const stagger = coarse ? 70 : 90;

    const revealCard = (id: string, delay: number) => {
      setRevealedProjects((current) => {
        if (current.has(id)) {
          return current;
        }
        const next = new Map(current);
        next.set(id, delay);
        return next;
      });
    };

    // SOURCE OF TRUTH = scroll-position math, not IntersectionObserver delivery.
    // The mobile straddler bug (a card at top:-2px that IO never reported) is
    // impossible here: every un-revealed card is tested against the reveal band
    // on every settled frame. GUARANTEE: no card stays hidden while any part of
    // it is inside the viewport, for any velocity, order, restoration or deep
    // link. The grid grows with the portfolio; a rect sweep stays trivially
    // cheap at this scale.
    const revealed = new Set<string>();
    const revealBand = () => window.innerHeight * bandFactor;

    let batchAt = 0;
    let batchSize = 0;

    const sweep = () => {
      // A card is revealed the moment ANY part of it sits above the reveal band
      // and below the top edge (rect.top < band && rect.bottom > 0). Reading
      // scroll geometry directly is immune to the IO straddler miss.
      const band = revealBand();
      const now = performance.now();
      if (now - batchAt > 260) {
        batchSize = 0;
      }
      for (const card of cards) {
        const id = card.dataset.projectReveal;
        if (!id || revealed.has(id)) {
          continue;
        }
        const rect = card.getBoundingClientRect();
        if (rect.top < band && rect.bottom > 0) {
          revealed.add(id);
          revealCard(id, Math.min(batchSize, 5) * stagger);
          batchSize += 1;
          batchAt = now;
        }
      }
    };

    let ticking = false;
    onScroll = () => {
      if (ticking) {
        return;
      }
      ticking = true;
      window.requestAnimationFrame(() => {
        ticking = false;
        sweep();
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });

    // Mount check + deferred checks catch: initial in-view rows, browser scroll
    // restoration (fires after paint), and animateScrollToCard smooth-scroll
    // settling. Cheap belt-and-braces — one rect per card.
    sweep();
    t1 = window.setTimeout(sweep, 120);
    t2 = window.setTimeout(sweep, 700);

    // IO stays purely as an extra low-power trigger; correctness never depends
    // on it (the straddler bug is why). It just calls the same sweep.
    const io = new IntersectionObserver(() => {
      if (onScroll) onScroll();
    }, {
      threshold: 0,
      rootMargin: "0px 0px -6% 0px",
    });
    cards.forEach((card) => io.observe(card));
    optimizerIO = io;

    // Deep-link safety: reveal the hash target immediately regardless of band.
    const hash = window.location.hash;
    if (hash.startsWith("#project-")) {
      const id = hash.slice("#project-".length);
      revealed.add(id);
      revealCard(id, 0);
    }
    }

    // Section-level reveal (hairline draw-in): a tall section can never reach a
    // 12% ratio, so it triggers on any pixel. Lives on every mount — the
    // return-visit exemption covers the project-card entrance only.
    const sections = Array.from(
      page.querySelectorAll<HTMLElement>("[data-section-reveal]"),
    );
    const sectionObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            continue;
          }
          entry.target.classList.add("is-revealed");
          sectionObserver.unobserve(entry.target);
        }
      },
      { threshold: 0, rootMargin: "0px 0px -8%" },
    );
    sections.forEach((section) => sectionObserver.observe(section));

    return () => {
      if (onScroll) {
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("resize", onScroll);
      }
      optimizerIO?.disconnect();
      sectionObserver.disconnect();
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [projects]);

  useEffect(() => {
    const hero = heroRef.current;
    if (!hero) {
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    let frame = 0;
    let cancelled = false;
    let lastValue = -1;

    const update = () => {
      frame = 0;
      if (cancelled || realmOpen) {
        return;
      }
      const span = hero.offsetHeight * 0.9;
      const ratio = span > 0 ? Math.min(1, Math.max(0, window.scrollY / span)) : 0;
      if (Math.abs(ratio - lastValue) < 0.004) {
        return;
      }
      lastValue = ratio;
      hero.style.setProperty("--hero-exit", ratio.toFixed(4));
    };

    const schedule = () => {
      if (frame !== 0 || cancelled || realmOpen) {
        return;
      }
      frame = window.requestAnimationFrame(update);
    };

    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });

    return () => {
      cancelled = true;
      if (frame !== 0) {
        window.cancelAnimationFrame(frame);
      }
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [realmOpen]);

  useEffect(() => {
    const page = pageRef.current;
    const hero = heroRef.current;
    const threshold = realmThresholdRef.current;
    const floor = realmFloorRef.current;
    if (!page || !hero || !threshold || !floor) return;
    let frame = 0;
    let cancelled = false;
    let lastFloor = "";

    const update = () => {
      frame = 0;
      // A fixed body does not expose useful document scroll geometry.
      // Re-measure on exit; the JSX independently hides the strip and floor.
      if (cancelled || realmOpen) return;

      const vh = window.innerHeight;
      const maxScroll = Math.max(0, document.documentElement.scrollHeight - vh);
      const y = Math.min(maxScroll, Math.max(0, window.scrollY));
      const thresholdBottom =
        threshold.getBoundingClientRect().bottom + window.scrollY;
      // One reversible law on desktop and mobile. Clamping y prevents
      // elastic overscroll from revealing the strip prematurely.
      const visible = y >= thresholdBottom;
      setRealmChipVisible((current) =>
        current === visible ? current : visible,
      );

      const floorValue = (maxScroll > 0 && vh > 0
        ? Math.min(1, Math.max(0, 1 - (maxScroll - y) / (vh * 0.6)))
        : 0).toFixed(4);
      if (floorValue !== lastFloor) {
        lastFloor = floorValue;
        floor.style.setProperty("--realm-floor", floorValue);
      }
    };

    const schedule = () => {
      if (frame !== 0 || cancelled) return;
      frame = window.requestAnimationFrame(update);
    };

    update();
    // Hero settling, font reflow, project layout and viewport changes all
    // feed the same rAF rather than maintaining a cached threshold offset.
    const layoutObserver = new ResizeObserver(schedule);
    layoutObserver.observe(page);
    layoutObserver.observe(hero);
    layoutObserver.observe(threshold);
    document.fonts.ready.then(schedule);

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    window.addEventListener("pageshow", schedule);
    window.visualViewport?.addEventListener("resize", schedule);

    return () => {
      cancelled = true;
      if (frame !== 0) window.cancelAnimationFrame(frame);
      layoutObserver.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("pageshow", schedule);
      window.visualViewport?.removeEventListener("resize", schedule);
    };
  }, [realmOpen]);

  // Symmetric hero rhythm (desktop): the copy panel is centred in the free
  // middle row, so its top gap grows with the viewport while the bottom rail
  // keeps a fixed padding — top and bottom never match by accident. Here the
  // header→copy gap is measured once and the hero's bottom padding is set to
  // the same value, so header→copy, copy→rail and rail→viewport-bottom all
  // read equal at any desktop height. The copy re-centres when the padding
  // changes; the measured-gap + current-pad pair solves that feedback in one
  // closed-form step, and re-running it after that is a no-op.
  //
  // Exact one-step solve (R040): gap is linear in the pad (gap = K − pad), so
  // pad* = (gap + currentPad) / 2 lands on the equilibrium immediately. The
  // former ×2/3 form only converged over several writes, each one a separate
  // painted frame — visible as the fresh-entry wobble.
  //
  // Extracted as a callable (R041) so the reveal gate can converge the pad
  // pre-reveal too; the loop absorbs rounding and any mid-write reflow while
  // the cluster is still hidden (each step halves the error).
  const settleHero = useCallback(() => {
    const hero = heroRef.current;
    if (!hero) {
      return;
    }
    const desktop = window.matchMedia("(min-width: 561px)");
    if (!desktop.matches) {
      return;
    }
    const header = hero.querySelector<HTMLElement>(".signal-index-header");
    const copy = hero.querySelector<HTMLElement>(".signal-index-hero-copy");
    if (!header || !copy) {
      return;
    }
    for (let i = 0; i < 8; i += 1) {
      const gap =
        copy.getBoundingClientRect().top - header.getBoundingClientRect().bottom;
      if (gap <= 0) {
        return;
      }
      const currentPad = parseFloat(getComputedStyle(hero).paddingBottom) || 0;
      const pad = Math.max(16, (gap + currentPad) / 2);
      const next = `${pad.toFixed(1)}px`;
      if (hero.style.getPropertyValue("--hero-bottom-pad") === next) {
        return;
      }
      hero.style.setProperty("--hero-bottom-pad", next);
    }
  }, []);

  // useLayoutEffect, not useEffect: the first settle must write the pad BEFORE
  // the first paint. As a post-paint effect the first frame rendered the CSS
  // fallback (56px at 1920w) and the settled write (~162px) then jumped the
  // cluster up — the fresh-entry "hero moves below then up" flicker (owner,
  // 2026-10-02, Windows big screen; slow machines exposed the race). React
  // runs layout effects synchronously pre-paint, so frame 1 already carries
  // the settled pad. Late settles (fonts/resize) re-run the no-op-when-
  // settled math.
  useLayoutEffect(() => {
    const hero = heroRef.current;
    if (!hero) {
      return;
    }
    let cancelled = false;
    const runSettle = () => {
      if (!cancelled) {
        settleHero();
      }
    };

    settleHero();
    // Late settles: webfonts reflow the copy/beneath heights (a few px), and
    // browser resize (incl. crossing the 561px gate) re-runs the same one-
    // step solve — no-op when the geometry is unchanged.
    const t1 = window.setTimeout(runSettle, 300);
    document.fonts?.ready.then(() => {
      runSettle();
    });
    window.addEventListener("resize", runSettle);

    return () => {
      cancelled = true;
      window.clearTimeout(t1);
      window.removeEventListener("resize", runSettle);
    };
  }, [settleHero]);

  // R041 reveal gate: on a cold cache the first visible paint still used
  // fallback font metrics, and the swap reflow shifted the pad after reveal
  // (measured 15px @1440×900, 3px @1080p). The hook holds the cluster hidden
  // and the entrances paused until the fonts are loaded AND the settle has
  // converged — or the 600ms cap opens it regardless (a stalled font CDN
  // must never blank the page). Return mounts resolve to "settled": no gate,
  // no replay.
  const phase = useHeroRevealGate(settleHero);

  useEffect(() => {
    scheduleIdleWarm(() => {
      for (const project of projects) {
        warmProjectPage(project);
      }
    });
  }, [projects]);

  return (
    <main ref={pageRef} className="signal-index">
      <div
        className="signal-index-shell"
        aria-hidden={realmOpen || undefined}
        inert={realmOpen || undefined}
      >
        <section
          ref={heroRef}
          className={`signal-index-hero signal-index-hero-fluid${returnVisitRef.current ? " signal-index-hero-settled" : ""}${phase === "gated" ? " signal-index-hero-gated" : ""}`}
          aria-labelledby="signal-index-title"
        >
          <header className="signal-index-header">
            <div className="signal-index-identity">
              <a className="signal-index-wordmark" href="/">
                <span className="signal-index-mark" aria-hidden="true" />
                Vasily Argounov
              </a>
              <span className="signal-index-identity-divider" aria-hidden="true">|</span>
              <a className="signal-index-contact" href="mailto:vasyapym@gmail.com">vasyapym@gmail.com</a>
            </div>
            <a
              className="signal-index-contact"
              href="http://vasyapym.onrender.com/"
              target="_blank"
              rel="noreferrer"
            >
              my card
            </a>
          </header>

          <HeroFluid />
          <div className="signal-index-hero-copy">
            <p className="signal-index-hero-kicker">{commitCountLabel()}</p>
            <h1
              id="signal-index-title"
              className="signal-index-hero-headline"
              aria-label="small machines with buttons & bugs"
            >
              <span className="signal-index-hero-line" aria-hidden="true">
                <span className="signal-index-hero-line-in">small machines</span>
              </span>
              <span className="signal-index-hero-line" aria-hidden="true">
                <span className="signal-index-hero-line-in">
                  w<span className="signal-index-hero-amp">/</span> buttons
                </span>
              </span>
              <span className="signal-index-hero-line" aria-hidden="true">
                <span className="signal-index-hero-line-in">
                  <span className="signal-index-hero-amp">&</span> bugs
                </span>
              </span>
            </h1>
            <p className="signal-index-hero-note">
              <a
                className="signal-index-hero-link"
                href="https://github.com/vasyapym/vasyapym.github.io"
                target="_blank"
                rel="noreferrer"
              >
                github repository <span aria-hidden="true">→</span>
              </a>
              <span className="signal-index-hero-note-dot" aria-hidden="true">·</span>
              <button
                type="button"
                className="signal-index-hero-link"
                onClick={() => onOpenAbout?.()}
              >
                about the project <span aria-hidden="true">→</span>
              </button>
            </p>
          </div>
          <div className="signal-index-graphic signal-index-beneath">
            <span className="signal-index-beneath-label">projects</span>
            {projects.slice(0, 6).map((project, index) => (
              <a
                className="signal-index-beneath-row"
                href={`#project-${project.id}`}
                key={project.id}
                onClick={(event: MouseEvent<HTMLAnchorElement>) => {
                  if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                    event.preventDefault();
                    animateScrollToAnchor(`project-${project.id}`);
                  }
                }}
              >
                <span>
                  {String(index + 1).padStart(2, "0")}
                  {project.tag ? ` / ${project.tag}` : ""}
                </span>
                <strong>— {project.title}</strong>
              </a>
            ))}
            {projects.length > 5 && (
              <a
                className="signal-index-beneath-more"
                href="#projects"
                data-more-mobile-only={projects.length === 6 ? "" : undefined}
                onClick={(event: MouseEvent<HTMLAnchorElement>) => {
                  if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                    event.preventDefault();
                    animateScrollToAnchor("projects");
                  }
                }}
              >
                more <span aria-hidden="true">↓</span>
              </a>
            )}
            <span className="signal-index-beneath-rule" />
          </div>
        </section>

        <section
          ref={realmThresholdRef}
          className="realm-threshold rt-f"
          aria-labelledby="realm-threshold-title"
          data-section-reveal=""
        >
          <div className="rt-f-inner">
            <h2
              id="realm-threshold-title"
              aria-label={`beneath the surface — ${projects.length} doors`}
            >
              <span className="rt-f-line">
                <button
                  className="rt-f-phrase"
                  type="button"
                  onClick={handleRealmEnter}
                  disabled={realmOpen}
                  aria-label="beneath the surface — enter the immersive realm"
                >
                  beneath the surface
                </button>

                <span className="rt-f-register" aria-hidden="true">
                  <span className="rt-f-count">{String(projects.length).padStart(2, "0")}</span>
                  <span className="rt-f-noun rt-f-doors">doors</span>
                </span>
              </span>
            </h2>

            <button
              ref={realmSectionEnterRef}
              className="realm-threshold-enter"
              type="button"
              onClick={handleRealmEnter}
              disabled={realmOpen}
              aria-label="enter the deep — enter the immersive realm"
            >
              <span className="rt-f-entry-copy">enter the deep</span>
            </button>
          </div>
        </section>

        <section
          className="signal-index-projects"
          id="projects"
          aria-label="Projects"
          data-section-reveal=""
        >
          <div className="signal-index-grid">
            {projects.map((project) => (
              <a
                className={`signal-index-card${revealReady && revealedProjects.has(project.id) ? " is-revealed" : ""}`}
                id={`project-${project.id}`}
                data-project-reveal={project.id}
                href={projectHref(project)}
                key={project.id}
                style={{ "--reveal-delay": `${revealedProjects.get(project.id) ?? 0}ms` } as CSSProperties}
                onPointerEnter={project.staticHref ? undefined : () => warmProjectPage(project)}
                onFocus={project.staticHref ? undefined : () => warmProjectPage(project)}
                onClick={project.staticHref ? undefined : (event) => {
                  if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                    event.preventDefault();
                    onOpenProject(project.id);
                  }
                }}
              >
                <div className="gem-card-stage">
                  <ProjectArtwork project={project} />
                </div>
                <div className="gem-card-copy">
                  <h3 className="gem-card-title">{project.title}</h3>
                  <p className="gem-card-desc">{project.description}</p>
                  <div className="gem-card-footer">
                    <span className="gem-card-tech">{project.technologies.join(" · ")}</span>
                  </div>
                </div>
              </a>
            ))}
          </div>
        </section>

      </div>
      <div
        className="realm-bottom-floor"
        ref={realmFloorRef}
        aria-hidden="true"
      />
      <button
        type="button"
        className={`realm-enter-chip${realmChipVisible && !realmOpen ? " is-visible" : ""}`}
        ref={realmChipRef}
        onClick={handleRealmEnter}
        tabIndex={realmChipVisible && !realmOpen ? 0 : -1}
        disabled={!realmChipVisible || realmOpen}
        inert={!realmChipVisible || realmOpen || undefined}
        aria-hidden={!realmChipVisible || realmOpen}
        aria-label="enter the deep — enter the immersive realm"
      >
        <span className="realm-index" aria-hidden="true">01 /</span>
        <span className="realm-copy">
          <span>enter the deep</span>
          <span className="realm-chip-caption" aria-hidden="true">immersive catalogue</span>
        </span>
        <span className="realm-end" aria-hidden="true">
          <svg
            className="realm-arrow"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            focusable="false"
          >
            <path d="M10 3v14M4 11l6 6 6-6" />
          </svg>
        </span>
      </button>
      {realmOpen && !externalRealmOpen ? (
        <RealmMode
          projects={projects}
          onOpenProject={handleRealmOpenProject}
          onExit={handleRealmExit}
          entry={realmEntry}
        />
      ) : null}
    </main>
  );
}
