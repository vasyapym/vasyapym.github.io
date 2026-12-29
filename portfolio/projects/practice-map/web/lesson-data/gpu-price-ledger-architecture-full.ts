import type { LessonSection } from "../curriculum";

export const sections: readonly LessonSection[] = [
  {
    heading: null,
    blocks: [
      {"kind":"p","text":"This document explains the model the code enforces, so that the ledger's refusals do not look arbitrary. It does not walk through the code or propose changes. The running example is the recent RTX 5070 release-2 rollout."},
    ],
  },
  {
    heading: "1. The one-sentence model",
    blocks: [
      {"kind":"p","text":"A public price in this project is not \"a number we scraped\". It is a claim with a chain of custody. On a specific market-local date, a specific contract (source + release + exact items) was enrolled. That contract captured bytes inside an allowed window. The bytes decoded into strict claims, passed gates and review, and became a publication. That publication still matches the configuration the public page claims to describe."},
      {"kind":"p","text":"Every restriction in the system protects one link of that chain. If a link is missing or no longer matches, the system shows nothing rather than something unproven."},
    ],
  },
  {
    heading: "2. The layers at a glance",
    blocks: [
      {"kind":"p","text":"Read it top to bottom as \"what must already be true before the next thing is allowed to exist.\""},
    ],
    examples: [
      {"title":"The layers at a glance","code":" IDENTITY      catalog.json: family -> config -> exact board (MPN/GTIN)\n      |\n CONTRACT      source KEY@RELEASE, digest over market, store, policy,\n               adapter, region rule, items[] (each bound to a board)\n      |\n CALENDAR      daily_enrollment [starts_on, ends_before), per market tz\n      |          (which release owns which local DATE; append-only)\n WINDOW        00:00 -> next 00:00 local (WHEN in that date a tick may collect)\n      |\n EVIDENCE      private capture bytes -> adapter -> strict claims\n      |\n REVIEW        hard gates, hold reasons, BASELINE_REQUIRED, digest-bound approval\n      |\n PUBLICATION   tied to enrollment, boundary, adapter build, catalog, rules\n      |\n PROJECTION    each market: accepted publication re-validated vs CURRENT config\n      |\n SHEET         needs a valid edition from ALL 5 markets; manual offers overlay only","explanation":"Read it top to bottom as \"what must already be true before the next thing is allowed to exist.\""},
    ],
  },
  {
    heading: "3. Each layer, and why its rule exists",
    blocks: [
      {"kind":"p","text":"**Identity: what exactly is being priced**"},
      {"kind":"p","text":"The catalog has three levels: family (vendor + model), config (VRAM + memory type + form), and exact board (brand + variant + revision + identifiers). Boards with different memory or form are never merged. A config match is never promoted to an exact board."},
      {"kind":"p","text":"Why: comparing a 12GB card in one market to a different variant in another is a wrong answer that looks right. Most sources must show the exact manufacturer MPN on the page. Compuzone is a narrowly reviewed exception: its page has no global MPN, so it uses a GTIN plus Korean-name rule. The exception is reviewed precisely because it weakens the default."},
      {"kind":"p","text":"**Contract and release: what the source promised to look at**"},
      {"kind":"p","text":"A source's contract is a digest over everything that defines \"this measurement\": market fields, store identity, assortment, policy, request context, adapter build, region rule, and every item (MPN, product ID, URL, resolved board). Change one item and the digest changes. A changed digest needs a new release number. Old releases stay in `sources.lock.json` and in the append-only `source_release` table."},
      {"kind":"p","text":"Why: a price is only meaningful relative to what was being watched. \"Regard release 1\" and \"Regard release 2\" are different instruments. Release 2 watches an extra card, so its captures, holds and assortment are not comparable without saying so."},
      {"kind":"p","text":"The reviewed boundary (`format: 3`) carries the release and digest, and scopes record `boundary_version = release`. That makes every capture, run, enrollment and publication belong to exactly one contract. Nothing floats free of the version that produced it."},
      {"kind":"p","text":"**Enrollment: which contract owns which local date**"},
      {"kind":"p","text":"`daily_enrollment` assigns a source/scope to a half-open date range `[starts_on, ends_before)` in the market's own timezone. The rules are:"},
      {"kind":"list","items":["**No starts in the past.** The ledger cannot claim yesterday was measured under a contract that did not exist yet.","**No overlaps for the same source/scope.** One date, one owner. Otherwise a single day could carry two incompatible truths.","**No rewriting history.** A trigger enforces this. Ending an enrollment may only shorten it prospectively, and `--end-before` must be later than both the start and today's local date.","**No same-day live release switch.** In live profile, a new release cannot start on or before today. Today may already be partly collected under the old contract. Switching mid-date would mix two instruments in one date.","**No backfill.** The tick never fills a missed local date afterwards. A price observed later is not a price observed then."]},
      {"kind":"p","text":"Why dates and not hours: the ledger's unit of truth is \"market X on local date D\". Release ownership has to be decided per date, before the date begins, and then never touched."},
      {"kind":"p","text":"**Collection guard: the code and the ledger must agree**"},
      {"kind":"p","text":"Before collecting, `source-release.ts` checks that the running code and the ledger tell the same story:"},
      {"kind":"list","items":["`RELEASE_AHEAD` — The ledger knows a newer release than the code. The runner is stale.","`RELEASE_UNADMITTED` — The code's release was never admitted.","`RELEASE_MISMATCH` — Same release number, different digest. Someone changed a contract without bumping it.","`RELEASE_SUPERSEDED` — Today's slot is owned by an older release than the code runs. Skip, no retry, no price."]},
      {"kind":"p","text":"Why `SUPERSEDED` is a skip and not a fallback: the code can no longer execute the old contract faithfully. Its items and adapter are release 2. The date's owner is release 1. The new code collecting under the old label would forge provenance, so the slot is skipped and nothing is recorded."},
      {"kind":"p","text":"**Evidence, review, publication: observed is not the same as published**"},
      {"kind":"p","text":"Capture bytes go to a private evidence store. An adapter decodes them into strict claims. Hard gates and hold reasons run. A held interpretation becomes publishable only through a digest-bound approval, given by a person or by review automation."},
      {"kind":"p","text":"The first capture of a new release is always held as `BASELINE_REQUIRED`. A new contract has never been checked against reality. A wrong product ID or a page that renders differently would otherwise go straight to the public sheet."},
      {"kind":"p","text":"A publication records the exact enrollment, boundary, adapter build, catalog version and rules version behind it. It is a receipt, not just a value."},
      {"kind":"p","text":"**Projection: still true now?**"},
      {"kind":"p","text":"`market-projection.ts` re-validates each accepted live publication against the current source configuration and boundary. It checks market fields, store name and homepage, locale/channel, `scope_assortment`, `scope_boundary_version`, policy, enrollment boundary digest, adapter build, rules/catalog versions and timezone. A publication that fails any of these is not deleted. It stays as historical evidence but is invisible to the projection. If nothing valid remains, the market shows `no-publication`."},
      {"kind":"p","text":"Why: the public page claims \"this is what these sources, as currently defined, say.\" A release-1 publication answers a different question."},
      {"kind":"p","text":"**Combined sheet: all markets or nothing**"},
      {"kind":"p","text":"`combined-projection.ts` needs a valid edition from every one of the five markets. `manual-offers.json` is layered on top of an existing market snapshot. It cannot create a market edition on its own."},
      {"kind":"p","text":"Why: the sheet is a cross-market comparison. A comparison missing two markets, or one where hand-entered offers stand in for an unverified market, presents a partial or unaudited picture as complete."},
    ],
  },
  {
    heading: "4. The RTX 5070 rollout, step by step",
    blocks: [
      {"kind":"p","text":"The change: add GeForce RTX 5070 12GB to six existing sources across four markets:"},
      {"kind":"list","items":["RU: Regard, Citilink","US: PCNation, Jar Hearts","JP: PC Koubou","KR: Compuzone"]},
      {"kind":"p","text":"This also explains the failed `page:sync`: `missing: ru-moscow, kr-online`."},
      {"kind":"list","items":["**RU:** its only accepted publication was from release 1. Valid history, but it no longer matches the release-2 boundary, so the projection ignores it.","**KR:** it had never had an accepted publication at all.","**The other markets:** they still had editions that passed projection.","**Manual offers:** adding them did not help. They overlay an existing edition and cannot manufacture a missing one."]},
      {"kind":"p","text":"None of this was a malfunction. Each layer did its job, and the sheet will reappear once release-2 baselines are approved and published for RU and KR."},
    ],
    examples: [
      {"title":"The RTX 5070 release-2 rollout, step by step","code":"Step 1  Identity   RTX 5070 12GB exact boards added to catalog\nStep 2  Contract   items changed -> digests changed -> all six go release 1 -> 2\n                   (release 1 stays in lock + source_release forever)\n2026-12-29        code pushed; runner clone fast-forwarded to origin/main\n                   release-1 enrollments already own the near-term dates\n                   release-2 enrollments scheduled: RU/JP/KR from 2026-12-31,\n                   US from 2027-01-01 (earlier dates already occupied)\nGap dates         next daily ticks (13:05 MSK) hit dates still owned by\n                   release 1 -> RELEASE_SUPERSEDED -> skipped, no price, no retry\n                   (intentional; never backfilled)\nFirst r2 dates    first release-2 captures -> held BASELINE_REQUIRED\nAfter approval    release-2 publications exist for each market\nThen              projection finds valid editions -> combined sheet rebuildable","explanation":"This explains why page:sync reported missing: ru-moscow, kr-online: RU's accepted publication belonged to release 1 and no longer matched the release-2 boundary, while KR had never had an accepted publication, and manual offers can only overlay an existing edition."},
    ],
  },
  {
    heading: "5. What the full-local-day window change did and did not do",
    blocks: [
      {"kind":"p","text":"Windows used to open later in the local day: 09:00 in several markets, 05:00 in the US. Now `opens_local` defaults to `00:00` and every slot closes at the next local midnight, exclusive, in the market's own timezone."},
      {"kind":"p","text":"**What it solved:** the intra-day timing problem. One tick at 13:05 MSK lands at very different local hours in Moscow, Taipei, Seoul, Tokyo and the US. With full-day windows, a tick anywhere inside a market's local date is inside the window. A single global schedule therefore no longer risks arriving before a market's window opens."},
      {"kind":"p","text":"**What it did not change:**"},
      {"kind":"list","items":["which release owns a date","the no-past-start, no-overlap, no-same-day-switch and no-backfill rules","`RELEASE_SUPERSEDED` on transition dates","baseline review for a new release","projection re-validation against the current boundary","the all-markets requirement for the sheet"]},
      {"kind":"p","text":"Windows answer \"when during date D may we collect?\" Enrollment answers \"which contract owns date D?\" The operational friction around the rollout lives entirely in the second question and below it. A wider window cannot shorten a gap that exists because the date belongs to a contract the code no longer runs."},
    ],
  },
  {
    heading: "6. The trade-off: why it fails closed",
    blocks: [
      {"kind":"p","text":"The costs are real:"},
      {"kind":"list","items":["A one-card change needs a release bump across six sources.","It leaves dates with no prices.","It requires a manual or automated baseline review.","It takes the public sheet down until every market recovers."]},
      {"kind":"p","text":"The alternative behaviours each trade a visible gap for an invisible error:"},
      {"kind":"list","items":["Letting new code collect under an old enrollment mislabels what was measured.","Switching releases mid-day mixes two instruments in one date.","Backfilling records later prices as earlier ones.","Showing a release-1 publication under a release-2 page misdescribes the source.","Letting manual offers stand in for a market publishes unreviewed data as a market edition.","Publishing a partial sheet presents an incomplete comparison as complete."]},
      {"kind":"p","text":"The ledger's value is that any public number can be traced back to exact bytes, an exact contract, an exact local date, and an approval that was bound to what it approved. Every rule above exists so that this sentence stays true without exceptions."},
      {"kind":"p","text":"The operating consequences follow from the architecture:"},
      {"kind":"list","ordered":true,"items":["Contract changes are planned a few local days ahead.","The transition gap is expected.","`BASELINE_REQUIRED` marks the first new-release capture and is approved promptly.","A missing market on the sheet means the link has not been re-earned yet, not that the system is broken."]},
    ],
  },
];;
