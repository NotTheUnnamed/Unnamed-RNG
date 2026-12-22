# Unnamed’s RNG 2.0.0 — The Final Update

## Local follow-up

The local build adds a single-row free pass, a separate Collection and per-copy title storage, four daily quests selected from 52 objectives, and the archive terminal. The supplied purple nebula appears on the menu. The transparent black-hole image is the browser icon.

The startup checks the actual files before opening the menu. A fresh browser downloads about 439 MB. The cache is specific to this asset revision. Skip Intro leaves the asset check running. Continue Online is available when storage or network errors prevent a full cache.

Individual copies use paged records in IndexedDB. V1 copies retain their recorded roll and luck wherever the original save provided them. V1 had no acquisition timestamps. The first v2 build also collapsed duplicates into counts, so those imported copies have blank acquisition fields. Newly obtained copies record the live UTC time, roll and luck. A portable export contains these pages in addition to the checksummed save. Physical storage grows with the number of kept copies, while paging keeps the visible inventory and active writes bounded. The import dialog currently accepts files up to 768 MB.

Daily quests reset at midnight UTC. Each completed day advances the streak, each seventh completed day compounds rewards by 10%, and an incomplete day clears the streak. Completed rewards are collected at rollover if still unclaimed. The guest terminal’s archive has no progression rewards. Completing the fourth objective deposits one Potion Crate immediately. The visible odds come from the same table that selects the prize. Opening a crate saves its prize before the reel plays, so closing the dialog cannot change the result.

The legacy two-step prompt now opens the live local game. Grants, roll changes and inventory edits persist. Use `simulate <UTC date>` to try commands in isolation. Reset returns to live play. Logout clears session luck and pending forced rolls.

Equipped titles have music, with theme selections from the existing library for classes without a dedicated track. The reveal duration rises with effective rarity and reaches 14 seconds for Equinox. Reduced motion retains a short reveal. The creator card looks up Discord profile media using the creator’s fixed ID, including on static hosts.

### Progression and interface verification

The core suite checks pass thresholds, migration, every possible crate ticket, one-time claims, live admin changes and class order. At 400 ms per roll, a rotation of 178 eligible titles from 1 in 300 through 1 in 10,000 reached level 200 after 5,299,320 rolls, or 24.53 days. Chromium checks cover the reward reel, settings, storage, buff controls, synthetic admin login, mobile layouts and cached playback. The preview studio checks song coverage for all 779 titles and samples the special scenes.

### Earlier local build verification

- All 17 Node tests passed. New cases cover every daily objective, stale rerolls, streak rollover and compounded payouts, plus acquisition and lock data across 20,000 packed copies.
- A browser round-trip verified a 300-copy portable export, duplicate copies with separate values, locks, equipped copies, discard, restore and metadata on a new roll.
- Chromium, Firefox and WebKit passed the main browser flows. Chromium also verified the audio fade, one-row reward track, quest reroll, complete guest ARG and isolated admin commands. The admin prompt test used synthetic credentials with the same two-step flow.
- Chromium cached all 516 runtime files, verified cached audio byte ranges, then reloaded and rolled offline. With the local full cache enabled, fresh startup reached rolling in 4,137 ms compared with 3,856 ms for v1.5. The old launch used its original loading policy. With most files already cached, the browser checks their presence instead of downloading every file again.
- In the fresh full-cache benchmark, the 60-second Auto Roll sample recorded 119 rolls for the local build and 116 for v1.5. CPU usage fell from 174.12% to 43.72% of one core. The 95th-percentile frame interval improved from 66.7 ms to 16.8 ms. The isolated probability loop handled 4,786,933 draws per second compared with 2,100. Page JavaScript heap after collection ended at 2.90 MB compared with 5.05 MB. The same Chromium version, viewport and baseline procedure below were used. These are single-machine browser measurements.

## Returning players

Open the game in the browser and on the domain where you played before. The first launch reads the original storage and leaves it intact. If you have moved, use **Settings → Data / Save → Import save**. This accepts v2 files and v1 JSON or encrypted exports. Keep an external backup. Clearing site data can remove every local copy.

The five legacy bundles each have one final claim, even if you claimed them in v1. Find them in **Potions → Legacy bundles**. The stash from the original farewell keeps its old claim state. Auto Roll still costs one Lucky Potion and one Speed Potion after 1,000 rolls. Existing permanent unlocks and previously enabled Auto Roll carry over.

## Unnamed Pass

Season I starts **16 December 2026 at 17:00 UTC** and ends **16 February 2027 at 17:00 UTC**. Each new season starts a multiple of two calendar months from the release date. Annual events also start and end at 17:00 UTC on their scheduled dates.

Each roll gives 1 XP. A first discovery adds 10 XP and every thousandth roll adds 100 XP. Level 1 takes 300 XP and each subsequent level costs 290 XP more through level 200. Level 200 takes 5,831,000 XP in all. Later levels cost 58,300 XP each. Existing saves keep their level, fractional progress and claim history. Achievement collector speed increases in steps of 5% up to 30%. The existing collector luck values and title probability tables remain unchanged.

Selecting an earned level collects everything unclaimed through that level. Ordinary levels give common or uncommon potions. Every fifth level gives a rare reward, every 25th gives a legendary reward and every 100th gives one or more mythics. Each season has one shared reward schedule. At level 200 the first claim permanently unlocks **Seasoned — Unnamed's Pass Exclusive**. Later seasons add a completion and the other rewards. Overflow repeats a season-specific 100-level cycle. The worker can grant whole cycles in one operation.

At rollover the game claims earned rewards, stores a summary and moves directly to the correct season. It keeps 60 summaries, skips intervening empty seasons and retains the lifetime completion count. The recent roll log holds 80 results. Inventory stacks, first discoveries and equipment persist independently.

## Recovered content

The baseline was v1.5 in `0388a53`. The published merge `596fe11` had the same tree. The history review included the eight older tags from v0.9.1 to v1.1. The releases had no additional game asset packs. The v1.5 source supplied 177 regular or retired groups, ten gated groups and the two Descendent Potion outcomes. Thirty historical groups bring the total to 219 before the pass. The catalogue contains 778 original or recovered entries and Seasoned.

| Annual event | Inclusive UTC dates | Historical source and restoration |
| --- | --- | --- |
| Winter | Jan 7 – Feb 7 | `b193c9f`, `b07b976`, `aa145ee` supplied snowfall and the Winter Fest bundle. The bundle follows the final-claim rule. No separate winter-exclusive roll table was found. |
| Valentine’s | Feb 13 – 15 | `1703568^` supplied Heart, its four titles and the original heart motif. The heart symbols remain on the reveal. The old 0.05% chance supplies the base check of 1 in 2,000. |
| Easter | Mar 25 – Apr 20 | `2e255c7^` supplied Easter Egg at 13,333, Easter Bunny at 133,333 and six titles. |
| April Fools | Apr 1 | `78a5773` supplied the version prank and swapped audio. No separate exclusive table was found. Easter remains active. |
| Summer | Jun 20 – Aug 20 | `7899970^` supplied Wave at 2,555, Scorching at 7,923, Beach at 12,555 and Tidal Wave at 25,500. Fourteen titles return. |
| Halloween | Oct 20 – Nov 5 | `0834957^` supplied the six 2025 groups and twelve titles. Pumpkin returns at 109,890 from older artwork and references in `b33133d`. |
| Christmas | Dec 20 – 27 | The surviving 2024 cards supplied ten names and odds. The original Christmas event code predates the available history. |

The Christmas cards read Crimson Stocking (777), Holiday Cheer (950), Reindeer dash (5,555), Gingerbread Harmony (8,888), Silent Night (9,999), Frosted Garland (101,000), Candy Cane Symphony (120,000), Santa Claus (125,000), Jolly Bells (150,000) and North Star (200,000). One old control used a plural form of Crimson Stocking. The original cards provided no secondary variant lists for these groups or Pumpkin. Each uses the printed name as its single entry. Their original variant distributions and any undocumented special rules cannot be verified.

Firecracker from `b33133d` remains retired because New Year is outside the seven-event calendar. The removed Grim Destiny, Fright and Rad records come from `c9fcab5^`. Unfair and GD Addict come from `312d22e^`. Ownership and equipment continue to work for retired items.

When an old poster and the live v1.5 table disagree, the game uses the table. For example Epic is 1 in 5 and Equinox is 1 in 25,000,000. The art retains original lettering where present. Blackridge uses a drawn silhouette because its source artwork was missing. The new scenes use archived opening sounds, colors, symbols, music and artwork with new choreography. Static frames, procedural motion and an eclipse replace looping animations and the old flashing movie. This changes timing and some effects. The supplied logo, emblem and Seasoned artwork are bundled as WebP.

## Rolling model

The displayed odds are the original individual checks. The rarest successful check wins, with stable ties and roll gates. Each eligible group's winning probability is its check probability times the product of all higher-priority miss probabilities. The most common eligible non-gated group also receives the probability of every check missing. The worker computes rational cutoffs with integers when the luck bonus or event set changes. Binary search usually needs one random word. A boundary tie consumes additional words until the decision is exact. Discrete choices use rejection sampling.

Luck filters groups below the multiplier and increases eligible checks outside the Under 100 bucket. The Descendent Potion gets a separate draw with 3 of 1,332 outcomes for UnKnOwN and 4 for Descended Title. The remaining outcomes use the ordinary pool. Roll numbers advance once per draw. The render loop cannot award anything.

## Saves, time and limitations

- The worker writes the current and previous checksummed snapshots in one IndexedDB transaction before posting a result. Hidden sessions batch work. Version checks and a Web Lock protect against two simultaneous writers. Recovery tries the previous snapshot, then the backup, then the retained original data. A manual backup can be replaced by a later backup or a successful import.
- Import replaces progress and pauses Auto Roll. Final bundle claims, the farewell claim, the higher current-season claim position and permanent Seasoned ownership are protected. Importing an older inventory can still replace potions and other items earned since that file. Export first.
- The first build preserved duplicate totals and first discoveries. The local follow-up keeps v1 copies and their available metadata separately, including individual locks. Unmatched records stay in the save for review. Admin access requires the original two-step prompt each new tab session. Migration was exercised with representative fixtures. Individual player saves may contain additional variations.
- The game samples same-origin HTTP time when available and falls back to the device clock. A saved time floor and monotonic session time protect against backward adjustments. A large forward clock error can move a save into a later season. A local checksum detects accidental damage. It cannot prevent intentional editing or reconcile independent devices, copied profiles or erased storage.
- While Auto Roll is running, a suspended tab can catch up when execution resumes. Closing or discarding the tab ends the session. Pending background work since the last committed save can be lost on abrupt termination. There is no offline reward grant for time spent away.
- The original static release used the bundled creator profile. The optional authenticated Discord function was checked with simulated responses. No production bot credential or deployed profile service was available.

## Original v2 build verification on 16 December 2026

The reproducible commands are in [README](README.md).

- All 14 Node tests passed. The suite compared the original title groups, names, gates and recovered tables, checked modifier and event cutoffs, forced rare boundaries including 1 in 50 billion, and sampled 3,000,000 draws against analytic masses. A random sample cannot establish the frequency of an event with billion-scale odds.
- The suite checked potion crafting, stacking, consumption, pauses and expiry, the five one-time bundles, all 200 pass levels, deterministic rewards, claim replay, subsequent completions and overflow up to level 1,000,000,000. Calendar checks covered 2026 through 2130 and 1,000 seasons, including leap dates and Easter on April 1.
- A simulated 30-day worker-engine session advanced 8,468,269 rolls in one run. The serialized player data at the end contained 62,529 characters. The number of rolls varies with achievement unlock timing. This accelerates timestamps. It does not measure hardware running for 30 days.
- Browser flows passed in headless Chromium, Firefox and WebKit. They covered migration, manual and automatic play, inventory, equipment, potions, a bundle claim, pass preview, accessibility, backup and persistence. Extended Chromium checks covered concurrent tabs, corrupt-save recovery, restore, import, level 200, the calendar, creator fallback and six sections at seven sizes from 320 × 568 through 1366 × 768. No warnings or errors were reported on these paths. The suite stubs the external stylesheet to exercise the local icons. Separate Chromium smoke runs used the CDN.
- All seven events passed separate Chromium checks using simulated 2032 server dates. These launched the game, checked the active list and season, opened the calendar, rolled, inspected the header at six widths from 320 to 1440 pixels and disabled seasonal visuals. The April 1 run showed both Easter and April Fools.
- Every one of the 779 title reveals ran in the isolated Chromium studio at 1280 × 720, 390 × 844 and reduced-motion 844 × 390. All 2,337 cases passed. The tests decoded visual assets, sampled the opening, both sides of the reveal, the fade and completion, checked displayed labels, sound requests, layout bounds and teardown, then checked queue order and deduplication. All 216 audio files separately started muted playback. Visual review covered representative scenes and phone and desktop screens. The full duration and audible sync of every scene were not reviewed individually. Physical mobile hardware and assistive technology were not tested.

### Matched local benchmark

One run per build on Windows in headless Chromium 151.0.7922.34, 1280 × 720. Both used a fresh browser, localhost, the same starting count of 1,000, unlocked Auto Roll, a 50-billion cutscene threshold, muted audio, default graphics and intercepted external requests. Startup includes entering the game until Roll is enabled. The separate math loop warmed up for 200 draws then drew repeatedly at roll number 1,000 for three seconds. Gameplay retains its own cooldown.

| Metric | v1.5 | v2.0.0 |
| --- | ---: | ---: |
| Ready to roll | 3,817 ms | 271 ms |
| Isolated draws per second | 2,315 | 5,421,200 |
| Auto Roll sample length | 60.091 s | 60.021 s |
| Actual rolls during sample | 116 | 119 |
| Process CPU, percent of one core | 169.36% | 49.07% |
| Frame intervals recorded | 1,190 | 3,602 |
| Median frame interval | 50.0 ms | 16.7 ms |
| 95th percentile | 66.7 ms | 16.7 ms |
| 99th percentile | 83.4 ms | 16.8 ms |
| Page JS heap after GC, start | 3,534,552 B | 2,391,444 B |
| Page JS heap after GC, end | 5,025,680 B | 2,644,520 B |
| DOM nodes, start → end | 30,818 → 31,080 | 329 → 328 |
| Resource timing entries | 250 | 40 |

The original emitted `load is not defined` and still completed the benchmark. The new build emitted no page errors. CPU sums browser process times and may exceed one core. Page heap excludes the dedicated worker, GPU and native memory. Resource timing entries can be capped by the browser. Results depend on random draws, machine load and cached resources. This short run cannot guarantee 60 FPS on every device or rule out long-term leaks. Static media on disk fell from roughly 1.8 GB of v1 files to 439 MB of v2 art, audio and fonts. The browser loads most of it on demand.
