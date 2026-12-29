<!-- lesson-meta: {"practicePrompt":"An operator adds one card to a store that already tracks three products. Trace why the source contract, enrollment, baseline review and public projection all change, what happens on the transition date, and why page:sync refuses until every market has a valid edition.","checkPrompt":"Without looking back, explain how contract release, enrollment date ownership, RELEASE_SUPERSEDED, baseline review and projection re-validation fit together, and why full local-day windows do not remove those constraints."} -->
<!-- lesson-theory: {"problem":"Adding a single product to a store forces a release bump, a calendar gap, fresh baseline review and a public-sheet refusal, even though collection windows already span the whole local day.","model":"A public price is not a bare number: it is a claim with a chain of custody from exact board identity through a pinned source contract release, a local-date enrollment, retained capture bytes, strict decoding, digest-bound review, and a publication re-validated against the current boundary. If any link is missing or stale, the system fails closed.","mechanics":"The catalog separates family, config and exact board (brand, variant, revision, MPN/GTIN); the source contract digest covers market, store, policy, adapter build, region rule and every item with its resolved board, so any item change needs a new append-only release and lock entry; reviewed boundaries carry release and digest, and scopes record boundary_version equal to release. daily_enrollment owns [starts_on, ends_before) in the market timezone with opens_local; starts cannot be in the past, intervals cannot overlap, ending only shortens prospectively, live release switches must start after the current local date, and missed local dates are never backfilled. The collection guard returns RELEASE_AHEAD, RELEASE_UNADMITTED, RELEASE_MISMATCH or RELEASE_SUPERSEDED before any capture, so a slot owned by an older release is skipped. Captures go to private evidence, adapters produce strict claims, hard gates and hold reasons run, a new release's first capture is held as BASELINE_REQUIRED and needs digest-bound approval, and publication records the exact enrollment, boundary, adapter build, catalog and rules versions. Public projection re-validates each accepted publication against current config and boundary; a mismatch hides it and can yield no-publication. The combined sheet requires an edition from all five markets, and manual offers only overlay an existing snapshot. Full-day windows change only the intra-day time range 00:00 to next local midnight, not release ownership, enrollment dates, review or projection rules.","pitfalls":["Thinking full local-day windows allow a release switch on the current local date.","Treating a source release bump as only a deploy or store name update rather than a new measurement contract.","Expecting a release-1 publication to remain valid in the public projection after the source config becomes release 2.","Trying to backfill a missed market-local date or move an enrollment start into the past.","Assuming manual offers can create a market edition when no valid publication exists.","Retrying a RELEASE_SUPERSEDED slot on the transition day instead of treating it as an intentional gap.","Splitting one model rollout into several release bumps when one release per source was enough.","Confusing a publication existing in history with a publication that currently passes projection validation."],"whenNot":"This explains the gpu-price-ledger architecture and the reasons for its fail-closed restrictions as of the December 2026 RTX 5070 release-2 rollout; it is not a proposal to change the model and does not claim every ledger or comparison system needs the same rules."} -->

# How the gpu-price-ledger actually works, and why it refuses things

This document explains the model the code enforces, so that the ledger's refusals do not look arbitrary. It does not walk through the code or propose changes. The running example is the recent RTX 5070 release-2 rollout.

## 1. The one-sentence model

A public price in this project is not "a number we scraped". It is a claim with a chain of custody. On a specific market-local date, a specific contract (source + release + exact items) was enrolled. That contract captured bytes inside an allowed window. The bytes decoded into strict claims, passed gates and review, and became a publication. That publication still matches the configuration the public page claims to describe.

Every restriction in the system protects one link of that chain. If a link is missing or no longer matches, the system shows nothing rather than something unproven.

## 2. The layers at a glance

```
 IDENTITY      catalog.json: family -> config -> exact board (MPN/GTIN)
      |
 CONTRACT      source KEY@RELEASE, digest over market, store, policy,
               adapter, region rule, items[] (each bound to a board)
      |
 CALENDAR      daily_enrollment [starts_on, ends_before), per market tz
      |          (which release owns which local DATE; append-only)
 WINDOW        00:00 -> next 00:00 local (WHEN in that date a tick may collect)
      |
 EVIDENCE      private capture bytes -> adapter -> strict claims
      |
 REVIEW        hard gates, hold reasons, BASELINE_REQUIRED, digest-bound approval
      |
 PUBLICATION   tied to enrollment, boundary, adapter build, catalog, rules
      |
 PROJECTION    each market: accepted publication re-validated vs CURRENT config
      |
 SHEET         needs a valid edition from ALL 5 markets; manual offers overlay only
```

Read it top to bottom as "what must already be true before the next thing is allowed to exist."

## 3. Each layer, and why its rule exists

### Identity: what exactly is being priced

The catalog has three levels: family (vendor + model), config (VRAM + memory type + form), and exact board (brand + variant + revision + identifiers). Boards with different memory or form are never merged. A config match is never promoted to an exact board.

Why: comparing a 12GB card in one market to a different variant in another is a wrong answer that looks right. Most sources must show the exact manufacturer MPN on the page. Compuzone is a narrowly reviewed exception: its page has no global MPN, so it uses a GTIN plus Korean-name rule. The exception is reviewed precisely because it weakens the default.

### Contract and release: what the source promised to look at

A source's contract is a digest over everything that defines "this measurement": market fields, store identity, assortment, policy, request context, adapter build, region rule, and every item (MPN, product ID, URL, resolved board). Change one item and the digest changes. A changed digest needs a new release number. Old releases stay in `sources.lock.json` and in the append-only `source_release` table.

Why: a price is only meaningful relative to what was being watched. "Regard release 1" and "Regard release 2" are different instruments. Release 2 watches an extra card, so its captures, holds and assortment are not comparable without saying so.

The reviewed boundary (`format: 3`) carries the release and digest, and scopes record `boundary_version = release`. That makes every capture, run, enrollment and publication belong to exactly one contract. Nothing floats free of the version that produced it.

### Enrollment: which contract owns which local date

`daily_enrollment` assigns a source/scope to a half-open date range `[starts_on, ends_before)` in the market's own timezone. The rules are:

- **No starts in the past.** The ledger cannot claim yesterday was measured under a contract that did not exist yet.
- **No overlaps for the same source/scope.** One date, one owner. Otherwise a single day could carry two incompatible truths.
- **No rewriting history.** A trigger enforces this. Ending an enrollment may only shorten it prospectively, and `--end-before` must be later than both the start and today's local date.
- **No same-day live release switch.** In live profile, a new release cannot start on or before today. Today may already be partly collected under the old contract. Switching mid-date would mix two instruments in one date.
- **No backfill.** The tick never fills a missed local date afterwards. A price observed later is not a price observed then.

Why dates and not hours: the ledger's unit of truth is "market X on local date D". Release ownership has to be decided per date, before the date begins, and then never touched.

### Collection guard: the code and the ledger must agree

Before collecting, `source-release.ts` checks that the running code and the ledger tell the same story:

| Guard | Meaning |
|---|---|
| `RELEASE_AHEAD` | The ledger knows a newer release than the code. The runner is stale. |
| `RELEASE_UNADMITTED` | The code's release was never admitted. |
| `RELEASE_MISMATCH` | Same release number, different digest. Someone changed a contract without bumping it. |
| `RELEASE_SUPERSEDED` | Today's slot is owned by an older release than the code runs. Skip, no retry, no price. |

Why `SUPERSEDED` is a skip and not a fallback: the code can no longer execute the old contract faithfully. Its items and adapter are release 2. The date's owner is release 1. The new code collecting under the old label would forge provenance, so the slot is skipped and nothing is recorded.

### Evidence, review, publication: observed is not the same as published

Capture bytes go to a private evidence store. An adapter decodes them into strict claims. Hard gates and hold reasons run. A held interpretation becomes publishable only through a digest-bound approval, given by a person or by review automation.

The first capture of a new release is always held as `BASELINE_REQUIRED`. A new contract has never been checked against reality. A wrong product ID or a page that renders differently would otherwise go straight to the public sheet.

A publication records the exact enrollment, boundary, adapter build, catalog version and rules version behind it. It is a receipt, not just a value.

### Projection: still true now?

`market-projection.ts` re-validates each accepted live publication against the current source configuration and boundary. It checks market fields, store name and homepage, locale/channel, `scope_assortment`, `scope_boundary_version`, policy, enrollment boundary digest, adapter build, rules/catalog versions and timezone. A publication that fails any of these is not deleted. It stays as historical evidence but is invisible to the projection. If nothing valid remains, the market shows `no-publication`.

Why: the public page claims "this is what these sources, as currently defined, say." A release-1 publication answers a different question.

### Combined sheet: all markets or nothing

`combined-projection.ts` needs a valid edition from every one of the five markets. `manual-offers.json` is layered on top of an existing market snapshot. It cannot create a market edition on its own.

Why: the sheet is a cross-market comparison. A comparison missing two markets, or one where hand-entered offers stand in for an unverified market, presents a partial or unaudited picture as complete.

## 4. The RTX 5070 rollout, step by step

The change: add GeForce RTX 5070 12GB to six existing sources across four markets:

- RU: Regard, Citilink
- US: PCNation, Jar Hearts
- JP: PC Koubou
- KR: Compuzone

```
Step 1  Identity   RTX 5070 12GB exact boards added to catalog
Step 2  Contract   items changed -> digests changed -> all six go release 1 -> 2
                   (release 1 stays in lock + source_release forever)
2026-12-29        code pushed; runner clone fast-forwarded to origin/main
                   release-1 enrollments already own the near-term dates
                   release-2 enrollments scheduled: RU/JP/KR from 2026-12-31,
                   US from 2027-01-01 (earlier dates already occupied)
Gap dates         next daily ticks (13:05 MSK) hit dates still owned by
                   release 1 -> RELEASE_SUPERSEDED -> skipped, no price, no retry
                   (intentional; never backfilled)
First r2 dates    first release-2 captures -> held BASELINE_REQUIRED
After approval    release-2 publications exist for each market
Then              projection finds valid editions -> combined sheet rebuildable
```

This also explains the failed `page:sync`: `missing: ru-moscow, kr-online`.

- **RU:** its only accepted publication was from release 1. Valid history, but it no longer matches the release-2 boundary, so the projection ignores it.
- **KR:** it had never had an accepted publication at all.
- **The other markets:** they still had editions that passed projection.
- **Manual offers:** adding them did not help. They overlay an existing edition and cannot manufacture a missing one.

None of this was a malfunction. Each layer did its job, and the sheet will reappear once release-2 baselines are approved and published for RU and KR.

## 5. What the full-local-day window change did and did not do

Windows used to open later in the local day: 09:00 in several markets, 05:00 in the US. Now `opens_local` defaults to `00:00` and every slot closes at the next local midnight, exclusive, in the market's own timezone.

**What it solved:** the intra-day timing problem. One tick at 13:05 MSK lands at very different local hours in Moscow, Taipei, Seoul, Tokyo and the US. With full-day windows, a tick anywhere inside a market's local date is inside the window. A single global schedule therefore no longer risks arriving before a market's window opens.

**What it did not change:**

- which release owns a date
- the no-past-start, no-overlap, no-same-day-switch and no-backfill rules
- `RELEASE_SUPERSEDED` on transition dates
- baseline review for a new release
- projection re-validation against the current boundary
- the all-markets requirement for the sheet

Windows answer "when during date D may we collect?" Enrollment answers "which contract owns date D?" The operational friction around the rollout lives entirely in the second question and below it. A wider window cannot shorten a gap that exists because the date belongs to a contract the code no longer runs.

## 6. The trade-off: why it fails closed

The costs are real:

- A one-card change needs a release bump across six sources.
- It leaves dates with no prices.
- It requires a manual or automated baseline review.
- It takes the public sheet down until every market recovers.

The alternative behaviours each trade a visible gap for an invisible error:

- Letting new code collect under an old enrollment mislabels what was measured.
- Switching releases mid-day mixes two instruments in one date.
- Backfilling records later prices as earlier ones.
- Showing a release-1 publication under a release-2 page misdescribes the source.
- Letting manual offers stand in for a market publishes unreviewed data as a market edition.
- Publishing a partial sheet presents an incomplete comparison as complete.

The ledger's value is that any public number can be traced back to exact bytes, an exact contract, an exact local date, and an approval that was bound to what it approved. Every rule above exists so that this sentence stays true without exceptions.

The operating consequences follow from the architecture:

1. Contract changes are planned a few local days ahead.
2. The transition gap is expected.
3. `BASELINE_REQUIRED` marks the first new-release capture and is approved promptly.
4. A missing market on the sheet means the link has not been re-earned yet, not that the system is broken.
