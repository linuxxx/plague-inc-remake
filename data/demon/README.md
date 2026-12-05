# A Demon Awakens — playable browser adaptation

Original scenario: **A Demon Awakens v0.5**, by **R34LM / Indiana Scones**, created 2014-09-17, edited 2015-01-19.

- [Original Workshop page and author's repair permission](https://steamcommunity.com/sharedfiles/filedetails/?id=317178241)
- [Official Scenario Creator basics](https://www.ndemiccreations.com/en/news/194-plague-inc-scenario-creator-the-basics)
- [Official advanced editor documentation](https://cdn.ndemiccreations.com/en/news/195-plague-inc-scenario-creator-advanced-tutorial)

The preset is entirely playable locally in the existing map, DNA wallet, evolution panels and simulation clock. Steam is only a source/credit link. No subscription, workshop download, external editor or separate gameplay screen is required.

## Data provenance and coverage

`original-records.json` preserves four text records extracted from the original published archive. Archive SHA-256: `586149a4a9e3e5abf957acb27a609a70cd1cfa6b4532a664762adc09e9ee1eca`. `scripts/import-demon.py` safely parses those texts; when passed the archive path it verifies the hash and record bytes. It never executes or deserializes the binary archive.

`demon-data.js` retains all original fields: **57 traits (14 transmission, 34 symptoms, 9 abilities), 23 scripted events, 29 government actions**, global parameters and scenario metadata. Trait costs, UUIDs, explicit AND/OR requirements, nonzero trait deltas and event deltas are imported, not guessed. Chinese names and event summaries are presentation translations; English source text remains available in the raw catalog.

All 57 traits reach the simulation. All 23 predicates are evaluated against the current game and execute their original numerical effects once; their narrative endings do not bypass the user's extinction objective. All 29 responses check their original conditions and affect local transmission, severity, lethality, research funding, public order, corpse disposal, border closures or further government action. Research personnel loss responds to actual local infections and deaths. Food/air/sea imagery is replaced by possession, links, travel and ghoul events without creating another clock.

## Explicit compatibility changes

This is **not a claim of identical results from the original proprietary engine**. Its exact daily formulas are not supplied by the archive. Original values remain intact; these browser conversions are separate and inspectable:

- All source `start_point` fields are zero. Available traits honor the source's explicit AND/OR dependencies; no unverified adjacency dependencies are invented from grid coordinates. Base DNA cost is the absolute source cost. Difficulty changes research pressure rather than changing those base costs.
- Source `Seafaring` has land transmission +15 despite its sea description. That unusual original value is retained, not silently changed.
- Local transmission uses source infectiousness coefficients, urban/rural mixture, climate/wealth suitability and public order. Airport, seaport and neighboring-country prevalence produce weighted import pressure. Air/sea/land closures affect both endpoints. Ghouls add corpse pressure; original disposal modifiers reduce it.
- Daily infection probability is `1-exp(-pressure/living)`. The source contact coefficients receive a browser time conversion of 0.12. To satisfy the requested immediate upgrade behavior, every transmission trait also multiplies local contact rate by 1.06.
- Every symptom additionally adds 0.35 lethality and multiplies the daily spontaneous recovery hazard by 0.65, from a baseline of 0.0008. Death and recovery are competing hazards; recovered hosts return to the susceptible pool. Death uses source lethality coefficient times 0.01. These are fictional possession rules, not medical claims.
- Every ability also multiplies research speed by 0.94. Original increased research requirement and inefficiency apply separately. Increased requirement can reduce the completion percentage by enlarging the required work, without deleting completed work.
- Research capacity is weighted by health-system capacity, with infected people losing 70% of research availability and deceased people contributing none. Local public order and research funding also matter. Population decline therefore reduces actual research speed.
- The first ten days' mutually exclusive faith/corruption/no-change events use an inclusive integer random draw. The original integer interval semantics cannot be verified. They run on daily ticks, never as a side effect of buying an upgrade.
- Original cure milestone windows can be skipped by a one-day step. Crossing 25/50/75% therefore triggers the matching event once. The source's popup recency metadata does not change disease state; popups use the existing game's queue.
- Automatic mutations use the source mutation attribute, with browser probability `min(0.3, mutation*0.002)` per day, selecting an eligible symptom. The saved seeded random stream is restored exactly.
- Government priority is a browser mapping of prevalence, mortality and severity. Original local/global thresholds, prerequisite actions, technologies, infrastructure checks and base random probabilities are applied. Flagged increasing probabilities grow with eligible days.
- The user's common objective takes precedence over the original special fear-ending rule: **fewer than one living human is victory**; cure completion or extinction of all hosts is defeat. `Win Fear`, `Win Pain`, `Win`, and `Win Null` remain narrative milestones and cannot end the game prematurely. No preset uses vaccine administration as its victory meter.

## Verification

Run `node --test tests/*.test.mjs`. Tests cover all source trait deltas, all event predicates, effect combinations, countermeasures, immediate effects of each trait category, research personnel losses, cure defeat, extinction-only victory, malformed saves, deterministic save/resume and complete legal campaigns.

`node scripts/scenario-reports.mjs` regenerates `campaign-playthrough.json` and the COVID v8 campaign report. Campaigns use the real `tickSim`, earned DNA, prerequisite-checked purchases, finite scheduled bubbles and a save/resume at day 200. No DNA, cases, deaths or population are injected. Unit tests use explicit fixtures separately to isolate edge cases.
