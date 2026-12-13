# Line Tower Idle — Roadmap

Single source of truth for what's shipped and what's next. Supersedes the old
`BACKLOG.md` and `META_SYSTEMS_DESIGN.md` (both now folded in here). Companion
technical spec for the currency/class/trait engine still lives in `HERO_DESIGN.md`.

**Current version: v6.10** (2026-07-18). Jumped from v3.18 straight to v4.0 — the per-map
save architecture (independent saves + title screen) is a big enough milestone to mark as a
major version, mirroring the earlier v1.28→v2.0 and v2.x→v3.0 jumps; v6.0 marks the start of
a new post-balance-audit era (animations/polish work begins here) the same way. See git-free
changelog below for the full history; most recent: **v6.10** — user shared a live screenshot of
the Loop map after v6.9 and reported the "mid areas" of the spiral still looked off. The
innermost band (where the base and hero sit) was the culprit: its on/off-path aggregate score
had looked fine post-v6.9 (98.4%) because the painted band is wide enough that a polyline sitting
too far to one side still mostly overlaps it — that metric can't distinguish "near the edge" from
"dead center," which is exactly the kind of thing a human eye catches immediately and a coarse
hit/miss score doesn't. A vertical scan across the band's actual width (not just at the
waypoint's own y-value) found its true centerline sits at y=5.5, not the 5.25 used since v6.6.
Moved both endpoints of that segment; it's now a clean 100% match, and — not a coincidence —
y=5.5 is exactly the true center of tile row 5 (which spans continuous y 5.0-6.0), something the
old 5.25 never actually was. Re-verified with the same rigor as every prior pass: functional
traversal (fresh, unmodified state, no automation, towers cleared) confirmed creeps still
complete the corrected path end-to-end and leak correctly. Bot regression: 0 findings. v6.9 —
user reported the Loop/Winding paths still didn't line up well with the art even after v6.6's
realignment, and asked whether to
regenerate the art in DALL-E. Diagnosed first rather than assuming: re-verified both maps'
current waypoints against the source art per-segment (not just an aggregate score) and found
Winding was actually fine (94.5% overall, every connector at 100%) while Loop had a real,
localized bug — its two vertical connector segments scored only 46-61% while every horizontal
band scored 98-100%, because both connectors were anchored at x=1.65/x=12.6, right at the *edge*
of the actual painted path column rather than its center. Scanned across x at several y values
along each connector to find the true painted column and recentered to x=1.98/x=12.3 — both
connectors now score 100%, overall fit 91.5%→95.9%. This is why regenerating the art would have
been the wrong call: the mismatch was a specific, locatable coordinate error, not a structural
limit of approximating curved DALL-E art with straight polyline segments — recalibrating the two
numbers was far cheaper and more reliable than re-rolling new art and re-deriving coordinates
from scratch. Also lightened the creep-path stroke on all 3 maps at the same time: it was a fully
opaque dark navy (`#16303f`) stamped flat over the painted board art, which read as a conspicuous
solid shape fighting the art's own texture. Switched to a light, semi-transparent warm stone tone
(`#d9c9a680`) so the art shows through underneath — confirmed via composited-pixel sampling that
the result is a genuine blend (not a flat color), and confirmed contrast against the surrounding
board remains strong (66-116 luminance units, out of 255) so the path stays clearly readable while
no longer visually dominating the map. Bot regression: 0 findings. v6.8 — the user generated
female art variants for all 25 hero classes and added a "Female hero sprites" toggle in Options (default
off/male) to switch which set the board hero token renders. Source art was the standard raw
DALL-E export (1254×1254, near-white background) for all 25 — ran through the same
`ProcessAuto` pipeline at 256×256 (matching the existing male V2 art's size) plus a
hole-diagnostic check; most came back comparable to the already-shipped male batch's hole
counts, two (Crusader, Berserker) ran higher than anything in the male batch but still read as
isolated small gaps rather than a structural defect, shipped as-is per this project's established
pattern of fixing specific reported visual defects rather than hand-editing every file
pre-emptively. New `HERO_SPRITE_DATA_FEMALE`/`HERO_SPRITE_IMAGES_FEMALE` blocks (same safe
empty-block-plus-property-assignment pattern as every prior batch) sit alongside the existing
male `HERO_SPRITE_DATA`/`HERO_SPRITE_IMAGES`, selected by a new `G.heroGender` field
(`"male"`/`"female"`) added to `ACCOUNT_FIELDS` (so the choice is a persistent cross-map account
preference, like theme/colorblind mode/UI scale) and also threaded through `keepMeta`/
`restoreMeta` and both `doTranscend`/`doAscendBeyond`'s `themePrefs` objects so it survives every
prestige-tier reset, not just normal saves. The hero token's `draw()` site now checks the female
sprite for the current class first when `heroGender === "female"`, falling back to the male
sprite (then to the original emoji+circle) if the female art for that specific class isn't
loaded — verified via `ctx.drawImage` interception across 6 classes (including the
Astral-prefixed tier-5 ones, whose file names don't follow the plain-classId pattern) in both
directions, plus a forced-missing-sprite test to confirm the fallback chain doesn't throw. Bot
regression (`rusher`/`hoarder`, 800 steps each): 0 findings — notably `rusher`'s run alone
exercised the new persistence wiring across 62 Rebuilds and 3 Transcends with no issues. v6.7 —
the user dropped the 12-icon DALL-E batch (3 projectile archetypes + 9 status-effect icons)
generated from the v6.4 art
brief into `Assets/Projectiles/` and `Assets/StatusIcons/`. Ran the same `SpriteBgAuto.cs`
`ProcessAuto` background-removal pipeline used for every prior icon/sprite batch this session
(all 12 source files were the standard raw-DALL-E near-white-corner case, light-mode flood
fill, 128×128 output), then a hole-diagnostic BFS flood fill on each resized output (0-3 stray
edge pixels, negligible anti-aliasing noise, not real holes) before trusting them. Embedded all
12 as base64 into the `PROJECTILE_ART_DATA`/`STATUS_ICON_DATA` blocks the v6.4 engine work had
left empty, using the same safe property-assignment insertion (`PROJECTILE_ART_DATA.bolt =
"...";` etc., inserted immediately before each block's loader loop rather than editing an
object literal in place) established in v6.5 for the board-art insertion. Verified live via
direct game-state manipulation (no UI needed): built one tower per archetype (Arrow=bolt,
Cannon=shell, Venom=orb) on the Straight map and intercepted `ctx.drawImage` calls to confirm
real sprite pixels render mid-flight for all three, not the fallback line; force-applied each
of the 9 status conditions (armored/warded/splitter/slow/poison/bleed/burn/curse/plague) onto a
live creep one at a time and then 3 stacked simultaneously, confirming each renders its real
icon (not the fallback ring) with no overlap or errors; confirmed by code inspection that the
rift-boss/wave-boss identity rings (a separate, `ctx.arc`-based code path) are untouched. Bot
regression via `bots.js` (`rusher` and `hoarder`, 800 steps each): 0 findings. This closes out
the last piece of the v6.4 plan — the engine was shipped without art at the time, and this is
the follow-up integration pass now that the art exists. v6.6 — user reported the actual
creep path was visibly off from the painted path in the v6.5 Loop/Winding board art, on both
maps. Root cause: `MAPS.loop.waypoints`/`MAPS.winding.waypoints` were authored years ago for the
old flat checkerboard board and were never guaranteed to trace the same specific route the new
art's artist happened to paint — the v6.5 verification confirmed the art was the *safe category*
(opaque, no baked-in tile grid) but never checked that its path *shape* matched the game's own
waypoint polyline, a different and more specific problem that only shows up on multi-turn maps
(trivial for Straight's single lane, real here). Re-derived both waypoint sets directly from the
art via a connected-component flood fill (isolating the painted stone path from the surrounding
rock/water by color, starting from the entry point so unconnected but similarly-colored
decorative elements don't get mistaken for path), then reconstructing each path's polyline from
the connected pixel mask's row/column cluster structure and converting to grid-cell coordinates
via the exact `cover-fit` transform `draw()` already uses (derived algebraically, not guessed —
Loop's 1600×900 art maps 1:1 at 100px/grid-unit with zero crop since it's an exact 16:9 match to
the ROWS×COLS grid; Winding's 1600×914 art needed a small +7px vertical crop-offset correction
since its aspect ratio doesn't exactly match, both computed from the actual `scale`/`dw`/`dh`
formula, not assumed). Verified the fit rigorously before shipping, not visually: re-sampled the
new polyline against the source art at ~8 points per grid-unit of path length — Loop hit 92.3%
on-painted-path (466 points, misses only at the off-canvas start and rounded-corner
anti-aliasing), Winding hit 95.6% (321 points, same two expected exceptions) — a first attempt
at Winding using the *original* row values scored only 65%, which is what caught that the art's
actual band positions (rows ~1.8/3.55/5.3/7.05) had drifted from the old checkerboard-era
assumption (rows 1.5/3.5/5.5/7.5) enough to matter. Also ran full functional verification
independent of the pixel math: cleared each map's towers and let creeps walk the entire new path
unimpeded — both reached ~99.8% of `totalLen` and leaked correctly (lives 20→19), confirming the
new waypoints form a genuinely complete, traversable path with no gaps or degenerate segments,
not just a good-looking one. Bot regression: 0 findings. v6.5 — user dropped `Spiral.png` and
`Winding.png` into `Assets/Board/` (source art for the Loop and Winding maps' backgrounds,
which had been falling back to a flat checkerboard since v5.20 while only Straight had real
art). Both came back the same opaque, no-grid, full-bleed category as the existing Straight
background (`Format24bppRgb`, ~16:9-ish, no baked-in tile grid to clash with the game's own
dynamic grid) — a lava/volcanic theme for Loop's inward spiral path and an underwater ruins
theme for Winding's zigzag, each with the path already painted in. Same pipeline as every
board-background decision since v5.20: resized to 1600px width preserving each source's own
aspect ratio (900px/914px tall respectively, not forced to match each other or the old
straight background), re-verified PNG vs JPEG rather than assuming (JPEG won again, ~9x
smaller at ~385-393KB vs ~3.4-3.6MB PNG, visually indistinguishable at render size). Wired in
via property assignment (`BOARD_BG_DATA.loop = "..."`, `BOARD_BG_DATA.winding = "..."`) right
before the existing loader loop runs, rather than editing the single-entry object literal in
place — avoids any risk of a find/replace touching the multi-megabyte existing `straight`
base64 line. No rendering code changes needed at all: the cover-fit `drawImage()` written back
in v5.20 already handles any source aspect ratio generically. Verified live: both new keys
load at their correct resized dimensions, and pixel-sampling all three maps (Straight/Loop/
Winding) found 233-268 distinct colors each, confirming real painted art renders on every one
now, not the old checkerboard fallback. Bot regression (`rusher`/`hoarder`): 0 findings — purely
a visual asset swap, no map/pathing logic touched. v6.4 — scoped and wired up two visual
upgrades the user asked about: real projectile animations instead of instant line-shots, and
icon badges replacing the stacked colored rings around creeps for status effects. Two decisions
locked in before scoping: damage stays instant at fire time (the projectile is purely cosmetic,
zero balance risk) and projectile variety is archetype-based — derived from stats every tower
already has (`splash`→shell, `dot`→orb, else→bolt; chain-lightning towers keep their existing
beam visual unchanged) rather than 33 bespoke sprites, keeping new art to 3 icons instead of a
second tower-art-sized project. Added `PROJECTILE_ART_DATA`/`PROJECTILE_ART_IMAGES` and
`STATUS_ICON_DATA`/`STATUS_ICON_IMAGES` blocks (currently empty, ready to receive the DALL-E
batch), a `projectileKind(def)` helper, tagged every non-chain `shots.push()` in `fireAt()`
with `kind`+`life0`, and rewrote both the shot-rendering and creep-status-ring blocks in
`draw()` to render real icon art with interpolated travel position (projectiles) or a small
icon row (statuses) once art exists for a given id — falling back to today's *exact* original
line/ring code per-id otherwise, so nothing about the game's appearance changes until art
actually lands (same defensive-gate pattern used for every sprite in this file). Verified the
fallback paths directly rather than assuming: intercepted real `ctx.arc()` calls on a creep
with 3 simultaneous statuses (armored/slow/poison) and confirmed all three rings render at
their exact original radii and colors; confirmed the empty `PROJECTILE_ART_IMAGES` lookup
correctly falls through to the original line-draw code; ran 60 simulated frames at 100× speed
with zero errors and zero shot-array leaks. Bot regression (`rusher`/`hoarder`): 0 findings.
Published a 12-icon DALL-E art brief (3 projectile archetypes + 9 status effects, one prompt
each, matching the established house style) as the next actionable step — once dropped into
`Assets/Projectiles/`/`Assets/StatusIcons/`, integration is the same process/embed pass used
for every prior art batch. v6.3 — small UX fix: the tower upgrade
pips ("A5"/"B3" labels showing each path's level) sat above the tower at a fixed ±8px offset
from center, which was fine for single digits but started overlapping once either path reached
double/triple digits at higher tower levels (e.g. "A23"/"B47"). Moved below the tower and
switched to width-aware positioning — `textAlign:"right"` anchors path A's right edge to a
fixed gap left of center, `textAlign:"left"` anchors path B's left edge to a fixed gap right of
center, so both labels grow AWAY from each other as digit count increases instead of toward
each other, making overlap impossible at any level. Verified directly via canvas pixel-sampling
at an extreme case (A137/B84): gold (path A) text spans up to 6px left of center, cyan (path B)
starts 1px right of center — a clean 5px gap, confirmed positioned below the tower as intended.
Bot regression: 0 findings (pure rendering change). v6.2 — a playtester reported real
lag around wave 45,000 at 500+ speed, and this turned out to be two separate, both severe,
performance bugs, found by profiling rather than guessing. Reproduced the exact scenario
(wave 45000, 30 towers, ~200 creeps) and measured, not assumed: (1) `draw()` cost ~46ms per
call — `towerStats(t)` was being called once per creep inside the barrel-aim loop in the tower
render block, and `towerStats()` itself runs its own `for (const k in G.towers)` aura scan
internally, so the whole block was accidentally O(towers² × creeps) instead of O(towers).
Hoisted the call to once per tower (it doesn't read the creep at all) — `draw()` dropped to
1.76ms, a 26× speedup, with zero behavior change (pure invariant hoist, same `range` value,
same comparison). (2) Separately, `for (let i = 0; i < gameSpeed; i++) tick(dt)` had no cap on
how much real time it could spend — at wave 45000, `maxSpeed() = 3 + peakWave/100 ≈ 453`,
matching the player's "500+", and measured `tick()` at ~0.5ms/call meant ~500 ticks ≈ 250ms of
synchronous work every single animation frame, freezing the tab for a quarter-second per
frame. Fixed with a time-budgeted tick loop: a new `tickDebt` counter accumulates `gameSpeed`
new ticks every frame, and a `TICK_MS_BUDGET` (12ms, leaving ~4-5ms of a 16.67ms 60fps frame
for `draw()` + DOM updates) caps how many of them actually run that frame — the rest carry
over and run on subsequent frames instead of blocking one. A debt cap (`gameSpeed × 3`, min
200) stops the backlog from trying to "catch up" indefinitely after a huge speed jump or a
backgrounded tab; past that point the effective speed silently settles to whatever the
hardware can sustain rather than freezing, the same tradeoff a dropped-frame budget makes
anywhere else. Verified live at the same stress state: worst single frame 26.4ms (down from
an estimated 250-300ms), average 7.2ms across a 40-frame run, and confirmed normal/low-speed
play (1×) is completely unaffected — exactly 60 ticks ran for 60 simulated frames with
`tickDebt` never leaving 0, since real tick cost is well inside the budget at that speed. Bot
regression (`rusher`/`hoarder`/`automationMax`): 0 findings — both fixes are call-frequency/
scheduling changes only, no game-logic behavior changed. v6.1 — user shared a mobile-landscape
screenshot and asked for help: the topbar was eating 143px of a ~390px-tall screen (37%),
squeezing the board, and both side panels were silently scrollable with zero visual hint,
pushing the Ascend section and Tier 3+ towers off-screen entirely. Root cause: every existing
responsive rule keys off width and/or `orientation: portrait` — a landscape phone is wide but
SHORT, a combination nothing in the CSS specifically handled, so it fell through to plain
desktop topbar sizing (which wraps to 3 rows, fine on an 800px-tall desktop window, brutal on
a 390px-tall phone). Notably this is the game's own *recommended* mobile orientation — a
`#rotate-hint` already tells portrait users to rotate to landscape for a bigger board — so this
wasn't an edge case. Fixed with a new `@media (max-height: 480px) and (orientation: landscape)`
block: compacts the topbar (smaller stats/buttons/padding, version tag hidden — not worth a
scarce pixel there), shrinks panel padding and tower-chip sizing so more fits before scrolling
is needed, and forces a thin always-visible scrollbar on the side panels (`scrollbar-width:
thin` + `::-webkit-scrollbar` styling) so scrollability is actually discoverable instead of an
auto-hiding OS scrollbar leaving content silently unreachable. Verified live at 844×390 (a
typical phone-landscape size): topbar height dropped 143px→69px (37%→18% of viewport), board
area grew 247px→321px, confirmed the panels scroll all the way to their true bottom (Ascend
buttons reachable), and confirmed a normal 1280×800 desktop window is completely unaffected
(topbar back to 101px, version tag visible) — the fix is height-gated, not a global change.
Bot regression: 0 findings (CSS-only change). v6.0 — shipped the Save-repair notice
that was #2 on the "if picking up next" list since v5.0: `sanitizeSaveNumbers()` (v5.0) silently
zeroes a corrupted currency field on load with zero explanation, so a player would see gold or
essence vanish and reasonably read it as data loss rather than a repair. `sanitizeSaveNumbers()`
now returns whether it actually changed anything; `load()` captures that into a new
`lastLoadWasRepaired` flag, and `enterMap()` shows a one-time toast ("A corrupted save value was
found and reset to 0 — sorry about that. Everything else loaded fine.") right after resuming,
then clears the flag so it can't re-fire on the next map switch. Verified directly: injected a
save with a corrupted (`null`) gold field, confirmed the toast fires with the right message
through the real `enterMap()` path and the flag resets after firing, and confirmed a normal
uncorrupted load stays silent (no false positives). Bot regression (`rusher`/`hoarder`/
`resetCycler`): 0 findings. v5.39 — direct follow-up to the v5.38 balance
audit: user suspected a loophole where pressing "Max Hero Level" stopped correctly spending
gold past hero level 25, specifically after a Rebuild. Investigating found a real, severe bug
in `maxUpgradeHero()`, not a hunch — `heroUpgradeCurrency()` switches the hero-level paying
currency from gold to essence/aether/astral exactly at level 25 for Tier-3+ classes, and
`heroUpgradeCost()` already recomputed that currency fresh on every call, but
`maxUpgradeHero()`'s spend loop captured the currency ONCE before the loop started and reused
that stale value for every iteration. Reproduced directly: a Tier-3 (Knight) hero at level 20
with 999,999 gold and only 50 essence, run through `maxUpgradeHero()`, jumped to level 107
(+87 levels) spending 943,899 gold and **zero essence** — once the loop crossed level 25 it
kept paying gold-sized amounts against essence-priced cost numbers (single digits), completely
bypassing the intended essence sink and handing out dozens of levels for pocket change. Fixed
by recomputing both the currency and cost inside the loop every iteration, matching how
`heroUpgradeCost()` already worked; the affordability check and the actual `pay()` call now
always agree on which currency they're evaluating. Verified with the same repro (now correctly
buys 9 levels: 5 more on gold through level 24, then switches to essence and stops once essence
runs low — 47 of 50 essence spent, matching the real cost curve) plus two boundary cases: a
Tier-1 (Novice) hero crossing level 25 stays on gold the whole way through (matches the
documented "T1–2 always gold" rule), and a Tier-5 (Sovereign) hero with ample astral correctly
spends astral level after level. Bot regression (`rusher`/`hoarder`/`automationMax`,
1,200 steps each): 0 findings. v5.38 — user reported the v5.37 tower art had a
visible dark ring haloing around several towers (most noticeably the golden-winged Bulwark
Eternal), asked about it, and the investigation surfaced two separate things worth recording.
First, what was actually seen and reported as "a gold circle near spawn appearing whenever
towers attack" turned out to be a completely different, pre-existing, and correct feature —
the splash-damage blast-radius indicator (`draw()`'s shot-rendering loop, `sh.splash` branch)
that's always drawn in the firing tower's own color; Bulwark Eternal's color (`#ffd479`) just
happens to be a warm gold, so its splash ring reads as "a gold circle." Confirmed directly by
capturing a live shot object off Bulwark's own attack (`color:"#ffd479", sr:1.5`) rather than
guessing from the code alone. The user then separately asked whether Astral Sovereign (a T5
hero class) could produce the same effect — yes: `updateHero()`'s hit-visuals block pushes an
identical splash shot from the hero's own position when `s.aoe > 0`, and Astral Sovereign's
`base.aoe` is `1.2` with the identical `#ffd479` color, since Bulwark Eternal is literally
Sovereign's own unlocked ultimate tower (same color by design, not coincidence) — the two are
visually indistinguishable except by tracing the connecting line back to its origin (a placed
tower vs. the hero's position at the BASE end of the lane). Second, the actual bug: the dark
`#0b0f16` contrast backdrop drawn behind every tower sprite (added in v5.37, same trick as the
hero token) was sized `rad+3`, which is bigger than the real opaque silhouette of art that has
transparent padding for wings/crowns/banners — so the backdrop peeked out through that padding
as a visible ring. Fixed by sizing the backdrop conditionally: `rad*0.45` (small enough to stay
hidden behind the character's core mass) when real sprite art is drawn, keeping the original
`rad+3` unchanged for the flat-color-circle fallback path, which still needs the larger backdrop
to read as a bordered circle. Verified via direct pixel-sampling on a placed Bulwark Eternal at
both the old backdrop radius (0/24 near-black samples now, previously a solid ring) and the new
smaller radius (23/24 real art-color samples, 1 legitimate dark detail) — confirming the halo is
gone without eating into the visible art. Bot sanity check: 0 findings. v5.37 — user dropped real art for all 33 towers
into `Assets/Towers/` (generated from the DALL-E art-direction bible published as an artifact
after v5.36) and asked to put the actual tower images on the board while keeping the existing
class-emblem icons in the Build Towers panel for class/ultimate towers, and using the new tower
art (not the old plain icons) for the 9 base towers' panel chips. All 33 source files came back
uniformly `1254×1254`, `Format24bppRgb`, near-white background — no dark outliers this time, so
the standard single-pass `ProcessAuto()` light-flood-fill pipeline applied to the whole batch
unmodified. Hole-diagnostic on all 33 resized 160×160 outputs came back clean (0%–3.80%,
consistent with legitimate highlight/gem/metal-trim detail, nothing resembling a leftover
background gap). Added a new `TOWER_ART_DATA`/`TOWER_ART_IMAGES` block (33 base64 entries)
alongside the existing `MONSTER_DATA` loading code. Two call sites changed: (1) `draw()`'s
tower-rendering loop now draws the real sprite (sized generously at `rad*2.6` so banners/crowns
aren't clipped) in place of the flat `def.color`-filled circle, falling back to the old circle
only if a sprite somehow isn't loaded yet — same defensive `complete`/`naturalWidth` gate used
for hero tokens and monster sprites; (2) `makeTowerChip()`'s base-tower fallback branch now
points at `TOWER_ART_DATA` instead of the old `TOWER_ICON_DATA`. No new filtering logic was
needed for the "only affect the 9 base towers" requirement: `TOWER_TO_CLASS` is auto-derived
from `CLASS_TOWER` (which already includes the 3 T5 ultimate-tower mappings), so the
`EMBLEM_DATA` branch checked first in `makeTowerChip()` structurally already claims all 24
class-linked towers (21 regular + 3 ultimate) before the base-tower fallback is ever reached —
repointing that one fallback branch was sufficient. Verified live via direct pixel-sampling
(image transport out of the browser tool remains unreliable, so this stayed the go-to technique
since v5.34): all 33 `TOWER_ART_IMAGES` report `complete:true` at `naturalWidth:160`; a build-
panel chip check confirms all 9 base towers resolve a `.tower-art-*` class with zero stale
`.tower-icon-*` classes and the 28 emblem-icon classes untouched; placing an actual Arrow tower
on the board and sampling a 25×25 pixel grid around its center found 66 distinct colors (real
sprite art, not a flat fill); the same check on a placed class tower (War Standard) and ultimate
tower (Bulwark Eternal) found 81 and 80 distinct colors respectively, confirming both still
render real sprite art on the board while their panel chips remained on the unchanged
emblem-icon path. Bot regression: `rusher` and `warriorSpecialist` both 0 findings (bots.js
drives `tick()` only and never calls `draw()`/`makeTowerChip()`, so this is a general
file-integrity sanity check rather than a direct exercise of the changed code — the changed
code was verified directly via pixel-sampling instead). v5.36 — user dropped `LineBoardV2.png`, a new
painted background for the Straight map that better matches the moody/atmospheric style the
hero, emblem, and monster art batches have converged on (glowing runic stones, a stone path
through dark grass, versus the flatter original). Unlike every V2 art batch since v5.30, this is
the SAME asset category as v5.20/v5.21 — an opaque, full-bleed background composited behind
everything else, not a sprite needing transparency — so no flood-fill processing applies at all,
just the resize + compression pipeline. Confirmed PNG vs JPEG the same way v5.20 did rather than
assuming JPEG still wins for this specific image: resized PNG came out 3.2MB, JPEG quality 90
came out 296KB (11x smaller), visually indistinguishable at render size — JPEG again. New source
is a different aspect ratio than the original (1672×941, ~16:9, vs. the old 1508×1043, ~3:2);
resized to 1600×900 preserving that ratio rather than forcing the old dimensions, since the
board's existing cover-fit `drawImage()` already handles arbitrary source aspect ratios by
design — no rendering code needed to change. Replaced `BOARD_BG_DATA.straight` in place (same
key, new source), verified live: loads at the new 1600×900 dimensions (distinct from the old
1600×1107, confirming a real swap and not a stale cache), a dense canvas pixel sample shows 336
genuinely distinct colors (real image content, not a flat fallback), and confirmed `BOARD_BG_DATA`
still only has the one `straight` key so Loop/Winding are provably unaffected. Bot sanity check:
0 findings. v5.35 — user regenerated all 25 hero portraits as
"V2" art, adding real skin color and reducing white-background enclosed-gap issues, and asked
to implement and verify. This batch, unlike the v5.34 emblems, was uniformly near-white
background across all 25 (no black-background outliers this time) — still checked every file's
corners before assuming so, rather than trusting the pattern from the last batch. Extended the
auto light/dark pipeline with a `ProcessAuto()` variant (direct square resize, no non-square
padding step, matching how hero portraits differ from emblems) so the same detector/dual-flood-
fill machinery built for v5.34 could be reused without duplicating the light/dark dispatch logic
a third time. Compared each hero's enclosed near-white-pixel percentage against the
currently-shipped art the same way as v5.34: 23 of 25 improved (several substantially — Warrior
2.20%→0.21%, Warlord 1.56%→0.28%, Saboteur 1.76%→0.25%), 2 essentially unchanged, 1 (Novice)
negligibly worse (5.85%→5.94%) — Novice's residual was already identified back in the v5.30
investigation as his own legitimately pale-grey clothing, not a background leak, so this wasn't
chased further. Also directly confirmed the "skin color" half of the request, not just the
background half: decoded the loaded sprites back to pixels and counted warm-toned
(skin-heuristic) pixels — 476 on Novice, 1845 on Warrior, both genuinely present where the old
art had none. Swapped all 25 into `HERO_SPRITE_DATA` via the same backed-up/UTF-8-no-BOM/
block-scoped technique. Verified live: all 25 load at 256×256 with zero console errors. Full bot
regression: 0 findings. v5.34 — user regenerated all 25 class emblems as
"V2" source art and asked to implement them, verifying the fix actually reduces the
white-background enclosed-gap issue rather than just assuming it. Investigating the 25 files
before touching anything (as always) surfaced a real wrinkle: 20 came back the usual
`Format24bppRgb` near-white background, but 5 (Elementalist, Crusader, Archmage, AstralArchon,
AstralWarden) came back with a solid near-BLACK background instead — still no real alpha
channel, just a different background color than every other asset in this game has ever used.
The existing `StripBackground()` flood fill only tests for near-white pixels (`minc >= floodMin`),
so it would have found nothing to remove on a black-background file and shipped it fully opaque.
Wrote a border-brightness auto-detector (`IsDarkBackground()`, averages max-channel brightness
across a sampled border ring) and a mirrored `StripBackgroundDark()` flood fill (tests
`maxc <= floodMax` instead), dispatched automatically per file by a new `ProcessEmblemAuto()` so
the batch didn't need to be manually split. Auto-detection correctly identified the same 5 files
as dark and the other 20 as light. Verified the fix actually helps, not just assumed it: compared
each emblem's enclosed near-white-pixel percentage against the currently-shipped (pre-V2) art
using the same hole-diagnostic from the v5.30/v5.31 investigations — 24 of 25 improved (several
dropping from ~5-9% of image area down to 0%), 1 (Trapper) regressed by a negligible amount
(1.07%→1.63%). Swapped all 25 into the existing `EMBLEM_DATA` block via the now-routine
backed-up, UTF-8-no-BOM, block-scoped edit. Verified live: all 25 load at 128×128 with zero
console errors, emblem chips render with real resolved background-image data in the actual Build
Towers panel, no performance regression (re-timed the bot that originally caught the v5.16
CSS-class-embedding regression: 2.8s, consistent with baseline). Full bot regression: 0 findings.
v5.33 — user regenerated all 8 currency/bonus
icons (Gold/Essence/Aether/Astral/Ember/Arcane/Verdant/Damage) as "V2" source art specifically
to avoid the white-background problem, and asked to implement them. Unlike v5.32's
`BaseCreepClean`, these came back `Format24bppRgb` with a near-white background and no real
alpha channel — the same raw-export pattern every other asset in this game has needed the
`StripBackground()` flood-fill pass for, so (correctly) ran them through the pipeline instead of
skipping it. Used the ORIGINAL single-pass version, same as every batch since the v5.30
incident. Result: 6 of 8 icons came back with zero enclosed near-white pixels and the other 2
only a handful (sub-1% of image area) — confirming the regenerated V2 source art is genuinely
cleaner than the originals, not just relying on the pipeline to compensate. Swapped all 8 into
the existing `ICON_DATA` block in place (same keys, new source files) via a backed-up,
UTF-8-no-BOM, block-scoped edit. A few icons (aether crystal, essence, astral) still have a
small fraction of near-white opaque pixels after processing, but visual inspection confirms
these are legitimate gem-facet highlight details, not background leakage. Verified live: all 8
load at 96×96 with zero console errors; full bot regression: 0 findings. v5.32 — user reported the v5.31 base-creep art
still showed white under the arm and hand (the exact enclosed-gap defect v5.30 tried and failed
to fix generically), then did the fix themselves: cleaned the art in an image editor and dropped
`BaseCreepClean.png`. That file's `PixelFormat` came back `Format32bppArgb` with real `A=0`
transparency already in the corners — a manually-authored alpha channel, not another raw
DALL-E export — so this was a pure swap-in, not another background-removal pass: resized with
zero flood-fill processing (any pipeline pass would only have risked re-introducing exactly the
problem it was meant to solve) and replaced just the `creep` key's payload inside `MONSTER_DATA`
in place. Verified by decoding the loaded sprite back to pixels in-browser and counting opaque
near-white pixels directly: zero, down from whatever the original had. Bot regression: 0
findings. Lesson: when a defect turns out to need actual manual art cleanup rather than a better
algorithm (confirmed the hard way in v5.30), integrating the artist's fix is a straight swap —
don't reflexively re-run the automated pipeline on art a human has already corrected. v5.31
integrated the 11 new monster art files the
user dropped into `Assets/Monsters/` (BaseCreep, Grunt/Brute/Titan sent-troop tiers, the 4
Bulldozer/Sprinter/Juggernaut/Regenerator wave bosses, and the 3 CinderColossus/VoidWarden/
ThornStalker rift bosses) — real art now renders in place of the flat colored circles and
emoji glyphs on every creep type on the board. Deliberately used the ORIGINAL single-pass
`StripBackground()` pipeline (border-seeded flood fill only), not the size-capped second pass
from the v5.30 incident — this batch of art wasn't diagnosed for enclosed-gap defects at all,
since the lesson from v5.30 is that "fixing" that class of defect needs a fundamentally
different, more careful technique than was available here, and the base pipeline is already a
known-safe, well-tested baseline. Wired via a new `MONSTER_DATA`/`MONSTER_IMAGES` embed block,
keyed to match the game's own existing lookup keys directly (`WAVE_BOSSES`/`RIFT_BOSSES` ids,
a new `sentType` field added to sent-troop creep objects, `"creep"` for the default) — the
render code resolves `cr.rift || cr.wboss || cr.sentType || "creep"` and looks that straight up
in `MONSTER_IMAGES`, falling back to the pre-existing colored-circle/emoji rendering if a
sprite isn't loaded, mirroring the hero token's own defensive `.complete && .naturalWidth`
gate. Two file-integrity lessons from v5.30 were applied proactively this time instead of being
rediscovered: backed up `linetd.html` before any bulk edit, and read/wrote the file with
explicit UTF-8-no-BOM encoding throughout. Verified live: all 11 images load at their correct
per-category dimensions (128px for the small/numerous creep tiers, 200px for the rarer/bigger
bosses) with zero console errors; confirmed the render-time key resolution (`cr.rift ?
cr.wboss ? cr.sentType : "creep"`) correctly matches a loaded sprite for every creep type
tested; sampled canvas pixels around a real, normally-spawned creep and found a rich, varied
color palette matching the actual goblin sprite art, not the old flat single-color circle.
Full bot regression (rusher, warriorSpecialist, riftFarmer — the last chosen specifically since
it exercises the new rift-boss sprite path heavily): 0 findings. v5.30 — user reported "white showing between the
figures" on hero art (and later, some icons too). Root cause: the shared `StripBackground()`
flood fill is border-*seeded*, so it can never remove a near-white pixel *enclosed* by the
character's own outline (the gap between legs, under a raised arm) — structurally invisible to
it, stays opaque forever. First attempt fixed this with a second, size-capped flood-fill pass
(any enclosed near-white region under 25% of image area also gets filled) and re-embedded all
67 images. **This made things dramatically worse and was reverted before shipping**: a
before/after opaque-area comparison across all 25 heroes (extracting the pre-fix art still
embedded in the file and diffing it against the regenerated output) showed every single hero
lost 4-18% of its own opaque area, not just 1-2 outlier cases — the character art in this style
uses near-white for lots of legitimate details (gloves, cuffs, trim, cel-shading highlights),
each individually small enough to slip under the 25% cap, and they add up fast. A color
threshold fundamentally cannot tell "enclosed white background gap" from "enclosed white
glove" apart — they're structurally identical, so no size cap or threshold tuning fixes this
without a different technique entirely (most likely manual per-image touch-up, which wasn't
attempted here). Reverted the pipeline change completely and restored the original 67 images.
What *did* ship: the board-token's contrast backdrop disc (`draw()`) was noticeably smaller
(radius `CELL*0.32`) than the sprite's own `CELL*0.85` bounding box, so any naturally
soft/anti-aliased edge pixel — exactly where a residual gap tends to sit — composited directly
against busy grass/stone board art instead of a contrasting dark tone. Bumped the disc to
`CELL*0.48`, verified via a live canvas composite (dark disc + sprite over real board art, the
exact math `draw()` uses, rendered to an actual PNG and inspected) that this alone resolves the
visible symptom with zero risk to the underlying art. Full bot regression: 0 findings. Lesson:
when a "fix" is verified only by checking that the reported symptom is gone (0 remaining
enclosed-gap pockets), that's not enough — also check what else changed, with an actual
quantitative before/after comparison, not just a few manually-picked visual spot-checks (several
individual heroes were eyeballed and looked "fine" before the systemic area-loss was caught only
by measuring, not looking). v5.29 added an
in-game guided tour — a spotlight
overlay, triggered by a new "🧭 Tour" button in the left panel, that walks 8 real UI elements
(board, Build Towers, hero, Send Units, currency chain, Prestige, Shop/Automation, Maps) one at
a time with a callout card (Back/Next/Skip, Escape/arrow-key navigation) rather than a wall of
title-screen text. This is distinct from the existing static "❓ How to Play" modal
(`TUTORIAL_STEPS`), which stays as the pre-game conceptual overview since it works without a map
loaded; the new tour (`TOUR_STEPS`) requires a live game and points directly at the actual DOM
elements it's describing. Implementation: a full-viewport click-blocking layer plus a
target-sized ring drawn via the CSS `box-shadow: 0 0 0 9999px` spotlight-hole trick (no SVG
masking needed) that repositions on `resize` and on scroll of the (scrollable) side panels, with
`getBoundingClientRect()`-based placement that tries right → left → below → above the target and
clamps to the viewport, plus `scrollIntoView()` before each measurement so a target buried in a
scrolled panel is still reachable. Auto-pauses the game on start and resumes play only if it was
already running, so a tour never silently eats wave time; the existing global hotkey listener
gained an early `if (tourActive)` branch so game hotkeys (build-tower digits, Skip, Send) can't
fire underneath the overlay. Verified live: all 8 steps resolve to real, visible, correctly-sized
targets; `document.elementFromPoint()` at the canvas's on-screen position returns the blocker
div (not the canvas) confirming clicks are genuinely blocked, not just visually dimmed;
`Escape`/`ArrowLeft`/`ArrowRight` navigate correctly and swallow other hotkeys (dispatching "S"
mid-tour did not skip the wave); Finish correctly resumes play only when the game was playing
before the tour started, and leaves it paused when it wasn't. Full bot regression: 0 findings.
v5.27-v5.28 came from a thorough live playthrough
requested after v5.26 — rather than only re-running the bot suite, actually drove the real game
loop end-to-end through the browser (title → build → combat → hero upgrade → ascend → Rebuild →
ascend again → every modal → export/import save) and found 2 real bugs the existing bot
regression structurally could not have caught. **v5.27**: the Prestige confirm modals still
said "+3% dmg & income" and one of them literally computed the projected bonus as `essenceEarned
* 3` — both leftover from before v5.26 halved the actual rate to 1.5%, silently showing the
player DOUBLE what they'd really get. Fixed by extracting a named `ESSENCE_BONUS_PCT` constant
that both `essenceBonus()` and the display text now read from, so this specific class of drift
can't recur. **v5.28**: driving the actual Export/Import Save UI (not just calling the
underlying `save()`/`load()` functions directly, which is all the existing
`checkSaveLoadRoundTrip()` bot check does) revealed that importing a save was silently
clobbered back to the pre-import state, 100% of the time, whenever the imported data differed
from the current local save. Root cause: `importSave()`'s "Load this save" button writes the
new data straight to `localStorage` and never touches in-memory `G` (correct, since the page
is about to reload), but `location.reload()` itself fires the `beforeunload` event — and this
game has `window.addEventListener("beforeunload", save)`, which immediately calls `save()`
with the STALE, un-imported `G`, overwriting the just-written import data before the reload
even completes. A background 4s autosave interval was a second, timing-dependent path to the
same clobber. Fixed with a `saveDisabled` flag checked at the top of both `save()` and
`saveAccountOnly()`, set `true` right before the import writes to `localStorage` — makes both
overwrite paths a guaranteed no-op regardless of timing, rather than trying to unhook one
specific listener. This bug is a good example of why "thorough" testing means actually driving
the UI end-to-end through real browser mechanics (a real `location.reload()`, real
`beforeunload`), not just calling the underlying functions in isolation — the existing
regression suite runs bots in one continuous page load and could never have exercised this path.
Also confirmed live and working correctly during the same pass: the v5.26 shield-regen cap
holds in real combat even with an artificially maxed-out Constellation level (0.4 exactly,
would've been 3.05/305%-per-second uncapped); the v5.26 level-25 gold currency cutoff switches
at exactly the right level on an actual ascended Tier-3 class; the non-hardcore
defeat/wave-knockback mechanic (lives restore, wave -3, autopause) fires correctly; `ascend()`'s
own affordability check correctly rejects an invalid ascension even when the button's `disabled`
attribute was stale from an earlier render (defense in depth working as designed, not a bug);
all 9 modals (Shop ×2, Automation, Artifacts, Rifts, Achievements, Stats, Options, Prestige)
open cleanly with real content and no console errors. Full 9-bot regression after both fixes:
0 findings. v5.26 addressed a 5-item playtester feedback batch on
balance/pacing — investigated each item against the actual code before proposing fixes (this
was a mixed batch: some confirmed bugs, some real design tradeoffs, one bigger feature ask), then
used `AskUserQuestion` to get direction on the 4 items with genuine multiple valid approaches
before touching anything, rather than guessing at intent. Shipped: (1) capped shield regen at
40%/sec so it can no longer out-heal every leak rate regardless of investment; (2) hero levels
1-24 now always accept gold even on a Tier-3+ class, fixing a real soft-lock where rushing into
essence-tier with no essence income left a player stuck despite a gold surplus; (3) hero level's
damage bonus now soft-caps past 2× the next tier's mastery gate, so grinding cheap gold to
level 1000 without ever ascending no longer out-scales actual class progression (T5 capstones,
with no next tier, stay uncapped); (4) halved the essence-bonus rate (3%→1.5%/point) since it
fed both damage and gold multiplicatively and was compounding explosively well before its soft
cap engaged. Left the 5th item — damage-type-immune creeps — as a logged backlog idea, since it
needs its own design pass (no damage-type system exists on towers at all today). Verified all 4
fixes with direct live JS calls before running the bot suite (shield regen capped even at
Constellation level 50; hero-level currency confirmed gold below 25 / essence at 25+ on an
actual T3 class; damage bonus confirmed unchanged below threshold and ~9x smaller at level 1000
past it; T5 capstones confirmed still uncapped; essence bonus confirmed exactly halved). Full
9-bot regression: 0 findings — some bots' end-of-run progress shifted (fewer completed Ascend
Beyonds within the fixed step budget) as the *expected* result of intentionally slowing power
growth, not a regression. v5.25 added real icon art for all **9 base towers**
(Arrow, Cannon, Frost, Tesla, Venom, Sniper, Harpoon, Siege Breaker, Inferno — the Tier-1 chips
in the Build Towers panel), completing the "buying panel" icon set alongside v5.16's class-tower
emblems. Same familiar pipeline: sources were 1254×1254 `Format24bppRgb` with the same
fake-opaque-background pattern as every prior batch, reused `Process()` unchanged, resized to
128×128 to match the class emblems' embed size (same visual context/chip size). Wired into
`makeTowerChip()`'s existing branch structure — class towers already checked `EMBLEM_DATA` first
via `TOWER_TO_CLASS`; added an `else if (TOWER_ICON_DATA[type])` branch so base towers now check
their own art before falling back to the plain emoji glyph, reusing the exact `.class-emblem`
sizing class (a generic sizing rule despite the name) paired with a new `.tower-icon-<id>`
background-image class — same CSS-class-reference pattern established since the v5.16 emblem
regression, applied from the start again. Extended `injectEmblemStyles()` with a 3rd loop over
`TOWER_ICON_DATA` rather than a separate injection function. Deliberately left the canvas hover
tooltip for a placed tower (`towerTooltipHtml()`) as emoji — the user's ask was specifically "the
buying panel," and that tooltip is a separate UI surface; noted this scope boundary rather than
silently expanding it. Verified live: all 9 `makeTowerChip()` outputs carry the correct
`tower-icon-<id>` class, all 9 `TOWER_ICON_IMAGES` report `complete:true` at 128×128, computed
`background-image` resolves to the actual base64 data on a live chip. Ran a direct timing check
on `warriorSpecialist` (4435ms) to confirm the CSS-class pattern held with no raw-`<img>`
regression, then the full 9-bot regression: 0 findings. v5.24 fixed a real gap in the v5.17 currency-icon
rollout — the collectible **money bags** that spawn on the board still drew the old emoji
(💰/🔮/💎), because that's a `ctx.fillText()` call inside `draw()`, a completely separate
rendering path from the DOM `innerHTML` sites v5.17 covered, so it was never touched. Fixed by
swapping in the SAME already-embedded `ICON_IMAGES.gold`/`.essence`/`.aether` art via
`ctx.drawImage()`, gated on the image being loaded (falling back to the old emoji glyph
otherwise, matching the hero-sprite/creep-icon fallback convention already used elsewhere on
the canvas) — no new assets needed, since these 3 currencies already had icon art from v5.17.
Confirmed there is no astral bag (`spawnBag()` only ever produces `gold`/`essence`/`aether`
kinds; astral only comes from Ascend Beyond and rift-boss drops, never a board pickup) so
nothing was missed there. Verified live by forcing one bag of each kind onto the board at fixed
positions and sampling canvas pixels at each — gold sampled genuine yellow/gold tones, essence
genuine purple, aether a blue-purple mix, matching each currency's established color palette
rather than a placeholder. Ran 2 bots as a sanity check, since this only touches the canvas
rendering path inside `draw()`, no game-state functions. v5.23 fixed the toggle-reset bug flagged (not yet
fixed) at the end of v5.22 — `autoPauseOnFail`, `showGoldPops`, `heroEnabled`, and
`hideAttackEffects` were silently resetting to their defaults on every Transcend or Ascend
Beyond, despite being account-wide Options preferences that are correctly preserved by Rebuild.
Root cause: Transcend/Ascend Beyond each maintain their own separate manual `themePrefs` object
(distinct from Rebuild's `keepMeta()`/`restoreMeta()` pair) and it was simply missing these 4
fields. Fixed by adding all 4 to the `themePrefs` object literal in both `doTranscend()` and
`doAscendBeyond()` (the object is already `Object.assign`'d onto `G` right after
`G = freshState()` in both functions, so no other code changes were needed). User asked for
this directly after it was flagged, rather than leaving it as a spawned background task — fixed
inline in the same session. Verified live: set all 4 toggles to their non-default values,
called `doTranscend()` directly, confirmed every value survived unchanged; repeated for
`doAscendBeyond()`. Full 9-bot regression (not a lighter subset, since this is real
reset-logic correctness, not cosmetic): 0 findings. v5.22 added a **"Board grid lines"** toggle in Options
— a follow-up to v5.21's no-grid background swap, since removing the baked-in grid from the art
meant the game now needed to draw its own if a grid was still wanted. New `G.showGrid` (default
on), drawn as thin lines at every tile boundary directly from `COLS`/`ROWS`/`CELL`/`OX`/`OY` —
computed the same way every frame, so unlike the old baked-in art it always lines up exactly
regardless of window size, drawn after the tile fills so it sits on top of both flat tiles and
any board background. Wired as a genuine account-wide preference, matching how `colorblindMode`/
`theme`/`uiScale` already behave: added to `ACCOUNT_FIELDS` (so normal save/load round-trips it
for free), and — the part that's easy to miss — added it to the 3 *separate* manual
field-preservation lists (`keepMeta()`/`restoreMeta()` for Rebuild, and the `themePrefs` object
duplicated in both `doTranscend()` and `doAscendBeyond()`) so the toggle survives every prestige
tier, not just a normal save. In tracing those lists, noticed `hideAttackEffects` and a few other
existing toggles are NOT preserved across Transcend/Ascend Beyond despite being account-wide
prefs — a likely pre-existing gap, flagged separately rather than fixed here since it's outside
this task's scope. Verified live: pixel-sampled directly on vs. off a grid line to confirm the
overlay actually renders and actually disappears when toggled, exercised the Options button
end-to-end (click → state flips → button label updates), forced a Rebuild with the toggle set
to confirm it survives, and a manual `save()`/`load()` round-trip. Full 9/10-bot regression: 0
findings — ran the full suite rather than a sanity subset since this touches real prestige-reset
logic, not just rendering/CSS. v5.21 swapped the v5.20 Straight-map background for a
no-grid version (`Assets/Board/LineBoardNoGrid.png`) — a screenshot showed the original art had
a grid pattern baked directly into the painted texture, which couldn't line up with the game's
own tile grid since that grid is computed dynamically (scales with window size, and the
cover-fit crop doesn't preserve the source image's original proportions) rather than being a
fixed pixel layout. Recommended removing the grid from the source art rather than trying to
force-align a static baked-in grid to a dynamic one, since perfect alignment would only ever
hold at one specific viewport size; the game draws no grid lines of its own today (flat fills,
no stroke), so a no-grid background composites cleanly. Same resize/JPEG-q90 pipeline as v5.20,
same 1508×1043 source dimensions, re-embedded via the same base64 splice — swapped the file
content in place rather than adding a second image, since this replaces (not supplements) the
v5.20 art. Verified live (image loads, correct dimensions, no console errors) and a bot sanity
check. `linetd.html` is 3.63MB as of v5.21. v5.20 added a painted background image for the
**Straight** map (`Assets/Board/LineBoard.png`, one file so far — Loop/Winding still render the
original flat checkerboard, keyed by `G.mapId` so adding backgrounds for them later is just
dropping in more files). Unlike every other asset shipped so far, this one needed no
transparency work at all — it's a full-bleed opaque background, not a sprite/icon that has to
composite over something else — so the flood-fill pipeline wasn't relevant here. It DID need a
different space/quality tradeoff than every prior asset: PNG-compressed a resized copy and got
3.47MB (painted/photographic detail compresses far worse as PNG than flat game-UI art does),
switched to JPEG (no transparency needed, so the lossy format's inability to do alpha isn't a
cost) and landed on quality 90 at 288KB — over 12x smaller, visually indistinguishable at the
sizes this renders at. Drawn in `draw()` as a cover-fit `ctx.drawImage()` (scaled to fill the
COLS×ROWS grid rectangle exactly, cropping overflow rather than letterboxing, since the
source's aspect ratio doesn't exactly match the board's fixed 16:9) painted first, before
everything else — the flat alternating-tile checkerboard is skipped entirely on buildable tiles
when a background is active so the art shows cleanly, while blocked tiles keep a semi-transparent
dark tint (not fully opaque) so they're still visually distinct without fully hiding the art
underneath. Path stroke, spawn/hero markers, hover highlights, towers, and creeps all draw on
top exactly as before — this only replaces what was previously a flat 2-color fill. Verified
live by sampling canvas pixels across a grid of buildable tiles (27 of 28 sampled points came
back with distinct colors, confirming real image content rather than the old 2-3-color flat
fill) and confirming Loop/Winding still render their original flat tiles (`BOARD_BG_DATA` only
has a `straight` key). `linetd.html` is 3.82MB as of v5.20. v5.19 tightened the topbar layout per a screenshot —
`#topbar .stat` gained `align-items: center; text-align: center`, so each stat's value now sits
centered under its label instead of left-aligned (they'd drift apart whenever the label was
wider than the number, e.g. "Income /s" vs. "7.3"). The 3 rift-shard stats (Ember/Arcane/
Verdant) were wrapped in a new `.stat-group` flex container with an 8px internal gap and a
narrower 34px `min-width` override (down from the default 76px, since they're icon-only with no
text label to accommodate) — they now sit visibly grouped together instead of spaced identically
to every other stat, while the gap on either side of the group (to Astral, to Bonus) stays at
the normal 18px. Freeing that horizontal room shifts where the topbar's `flex-wrap` breaks,
which can push Bonus onto its own second line — expected and accepted per the user's explicit
"it's ok if bonus is on 2nd line." Verified live via `getBoundingClientRect()` on both the label/
value centers (now match exactly) and the shard-to-shard vs. shard-to-neighbor gaps (8px vs.
18px). Pure CSS/markup change (a wrapper `<div>` + 2 style rules, no JS logic touched); ran a
single bot as a sanity check rather than the full suite, given the scope. v5.18 fixed 2
user-reported follow-ups from v5.17 —
(1) the new currency icons read too small next to the surrounding text, sized up from `1.1em`/
`12px` to `1.5em`/`16px` (inline-text and topbar-stat contexts respectively); (2) the Hero
Upgrade and Ascend buttons were missed entirely — `up.innerHTML` never included a currency icon
at all (text-only "Gold"/"Essence"/etc.), and the Ascend buttons' cost text used the raw
`cur.icon` emoji directly instead of the new `currencyIconHtml()` helper, an oversight from the
original v5.17 pass (found by grepping for every remaining bare `.icon` reference rather than
just fixing the two reported spots and assuming that was everything). Verified live: forced
`G.heroLevel` past a tier-2 mastery gate so an Ascend button's cost text actually renders
(instead of the "needs hero Lv N" gate message, which is the normal state for a fresh hero)
and confirmed both the class emblem and the new gold-cost icon appear together. Full 9/10-bot
regression, including a direct timing check on `warriorSpecialist` again (4080ms — the CSS
background-image-class pattern still holds, this was a pure sizing/coverage fix, not a new
raw-`<img>` regression): 0 findings. v5.17 added real icon art for **Gold, Essence, Aether,
Astral, Ember Shard, Arcane Shard, Verdant Shard, and a "damage bonus" indicator** (8 images
dropped into `Assets/Icons/`), replacing the plain emoji everywhere those appear in persistent
DOM UI: the topbar stat labels, the topbar Bonus row's 3 sub-indicators (⚔️/💰/★), shop/artifact/
constellation buy buttons, and modal headers (Shop, Rifts). Source PNGs were 1254×1254 with the
same fake-opaque-background problem as the very first hero-sprite batch — reused the existing
`Process()` pipeline unchanged (border-seeded flood fill, no padding needed since these are
already square). Deliberately left canvas-rendered floating combat text and `toast()`
notifications as plain-text emoji — both are plain-text contexts (canvas `fillText`/
`textContent`) that can't host an inline image without materially bigger changes, and are
transient enough that the payoff wouldn't match the effort, same scoping call as v5.16's
emblems skipped toasts/tutorial icons. Reused the CSS-background-image-class pattern from
v5.16 from the start this time (`currencyIconHtml()`, `.currency-icon-<id>` rules injected
once at boot) rather than raw inline `<img>` tags, specifically to avoid repeating the v5.16
performance regression — confirmed via a direct timing check on the bot that caught that
regression (`warriorSpecialist`, ~4.2s, consistent with pre-regression baseline) before running
the full suite. Also converted a few `.textContent` assignments (`constellationHeadText()`'s
3 call sites, the Shop modal header) to `.innerHTML` since they needed to host the new icon
markup — safe since all inputs are static internal strings, no user-supplied text. `linetd.html`
is 3.42MB as of v5.17. v5.16 added **class emblem art** (25 badge-style
images, one per class, dropped into `Assets/Emblems/`) to replace the plain emoji glyph
everywhere a class icon appears as a small UI element — the side-panel hero header, Ascend
option buttons, and the Build Towers panel's class-tower chips (both locked and unlocked).
This is separate from and complements the v5.10 hero portrait art, which stays board-token-only;
emblems cover everywhere else a class is represented by an icon. Source PNGs (~130–220px,
non-square, varying aspect ratios) had the same "opaque near-white fill, no real transparency"
problem as the original hero art — reused the same border-seeded flood-fill background removal
(now factored into a shared helper covering both use cases), padded each into a transparent
square canvas before the final resize (128×128) so every embedded emblem has uniform dimensions
despite differing source aspect ratios. **Real regression caught before shipping**: the first
implementation embedded each emblem as a fresh `<img src="data:...">` with the raw ~20KB base64
string inline, rebuilt from scratch on every `refreshSide()`/`refreshHero()` call — and those
fire on nearly every game action (build/sell/ascend/rebuild). A bot doing ~650 rebuilds in one
run went from finishing in seconds to exceeding this environment's 30s tool cap outright. Fixed
by injecting the emblem art ONCE as CSS `background-image` rules (keyed by class id, e.g.
`.emblem-icon-warrior`) in a `<style>` block at boot, so every render just references a short
class name instead of re-serializing/re-decoding base64 text — confirmed with a direct timing
check (the same bot that previously hung now completes in ~4.6s) and a full 9/10-bot regression
after the fix: 0 findings. `linetd.html` is 3.34MB as of v5.16. v5.14 added the currency emoji
(🔮 Essence, ✦ Aether, ★ Astral — reusing the exact icons already defined in `CURRENCIES`) next
to their topbar labels, matching Ember/Arcane/Verdant which already showed icon-only.
verified live and with a quick bot sanity check (no logic touched). v5.13 fixed a visible
dotted/checkered texture v5.12
left in the sprite backgrounds — a user screenshot showed it clearly around the hero token.
Root cause: v5.12's flood fill correctly identified background vs. character, but then
feathered alpha for EVERY background pixel based on its own color, and the source's "white"
fill isn't perfectly flat (subtle per-pixel noise, ~243-254 range) — pixels landing just above
vs. just below the feather ceiling produced near-zero vs. partially-visible alpha at random,
which reads as a checkerboard once composited over the dark board. Fixed by only feathering
pixels within a small radius (8px, pre-resize) of the actual character silhouette edge —
everything else in the "deep" background is forced to a hard `alpha=0` regardless of its own
noisy color, so source noise far from the edge can no longer produce visible texture; the character
boundary itself still gets a soft anti-aliased transition. Verified via raw alpha sampling
(a background strip now reads a flat `A=0` end to end) and an ASCII alpha-map (clean silhouette,
thin feather ring only right at the edge, no more speckling) before re-embedding, then again
live in the browser on a different class than previously checked. File size dropped back to
2.37MB (mostly-uniform-alpha background compresses far better than the noisy full-background
feather did). Full 9/10-bot regression: 0 findings (asset-only change, no logic touched).
v5.12 fixed a regression v5.11 itself introduced —
the global near-white color-key used to strip the sprite backgrounds also punched out any
light-colored pixel *inside* the character (skin highlights, armor sheen), so the fix for "solid
white box" became "hero looks partly see-through." Replaced the global threshold with a
flood fill seeded from the image border: only near-white pixels *connected* to the outside are
treated as background, so an interior light area enclosed by the character's outline (the art
style's bold black linework) is never touched even if its color falls in the same range.
Implemented as compiled C# via `Add-Type -TypeDefinition` (a BFS over ~1.57M pixels/image) for
speed. Verified by rendering an ASCII alpha-map of the sprite before re-embedding (coherent solid
silhouette, no interior holes) and by sampling actual canvas pixels in the running game.
v5.11 fixed a bug in v5.10's hero
sprites — the source PNGs in `Assets/Heroes/` turned out to have **no alpha channel at all**
(`Format24bppRgb`), just a solid near-white fill standing in for "background," so every hero
token rendered inside a visible white box on the dark board. Root cause found by directly
sampling pixel data/format via `System.Drawing` rather than trusting a visual preview (a
checkered-pattern preview is not proof of a real alpha channel). Renamed the board's "BASE"
label to "HERO" per user feedback that the label read oddly once a hero token sat on that tile.
Verified live plus a 9/10-bot regression each pass (all clean; `overflowStress` alone exceeds
this environment's browser-tool 30s cap on its own runtime — a known tooling limitation, not a
regression, per prior sessions).

v5.10 added **real character art for all 25 hero
classes** to the game board (side-panel header and Ascend-option buttons deliberately kept as
plain emoji, unchanged, per the user's explicit scope call). User generated the source art
(AI-generated, transparent-background, chibi/flat-vector style, one PNG per class named to
match `CLASS_TREE`'s display name with spaces stripped — e.g. "Astral Sovereign" →
`AstralSovereign.png`) and dropped all 25 into `Assets/Heroes/`. Source files were 1254×1254px
averaging ~1.3MB each (35MB total) — drastically oversized for a token that renders at roughly
30-80px on the board, and a real problem for a project whose whole architecture has been "one
portable HTML file, no build step, no external deps." Resized every file to 256×256 (still
generous headroom over anything the canvas will ever resolve) into a new `Assets/Heroes/Resized/`
folder, leaving the 1254px masters untouched as reference — this alone took the total from 35MB
to 2.37MB. Base64-encoded each resized PNG and embedded the full set directly in `linetd.html`
as a `HERO_SPRITE_DATA`/`HERO_SPRITE_IMAGES` lookup keyed by the same class ids `CLASS_TREE`
already uses, preserving the single-file property at the cost of file size (255KB → 3.41MB —
a real increase, but still a single ordinary web page, well within reason to host/share/email).
The canvas hero token's `ctx.fillText(icon,...)` now draws the matching sprite via
`ctx.drawImage()` instead, with a dark backdrop disc behind it (same visual language as tower
tokens) for contrast against the lane — falling back to the original circle+emoji rendering if
a class's sprite is ever missing or still mid-load, so nothing breaks if new classes are added
without art later. Verified live: all 25 sprites report `complete`/correct dimensions after
load, actual canvas pixel data at the hero's position is non-transparent and genuinely differs
between classes (not a placeholder), the side-panel header and Ascend buttons still render
plain emoji untouched, and a full 10-bot regression: 0 findings. v5.9 addressed a 5-item playtester feedback batch.
**Tower DPS showing "MAX" at high upgrade levels** — a real bug, same overflow class as
creepHp/creepBounty (v5.4): every base and class tower's damage-growth upgrade path uses
`Math.pow(rate, lv)` (rate 1.3–1.5) with NO level cap (tower paths went uncapped in v3.6), so
a high enough upgrade level (reachable given enough playtime) overflows float64 into literal
`Infinity`. Fixed with a new shared `growPow(rate, lv)` — unchanged below `lv=400` (zero effect
on any normal-to-dedicated tower), soft-capped beyond it via the same asymptotic-ceiling
technique as `waveExpSoftCap()` — applied to every tower path (base + class + all 3 ultimates)
and to `heroUpgradeCost()`'s identical-shape cost formulas. Found a SECOND, related overflow
path while verifying: `towerDps() = s.dmg / s.rate` can overflow even when both `dmg` and
`rate` are individually valid finite numbers, if `rate` has decayed to a valid-but-near-zero
value (rate-reduction paths were never capped since they're safe in isolation — but dividing a
huge `dmg` by a tiny `rate` isn't). Fixed with a floor on `s.rate` in `towerStats()`. **Speed
input box** — a new number input next to Skip/Speed/Max lets you type an exact speed (clamped
to 1–`maxSpeed()`) instead of clicking Speed repeatedly to reach a high value.
**Copy-to-clipboard wasn't working** — `navigator.clipboard.writeText()` returns a Promise that
can reject asynchronously; the old code wrapped it in a synchronous `try/catch`, which can
never see that rejection, so it always showed "Copied!" even when nothing was actually copied
(e.g. clipboard-write blocked in a sandboxed/embedded context). Fixed with a proper
`.then()`/`.catch()` chain and a real fallback to `execCommand("copy")`. **Hide attack
effects** — new Options toggle hides tower shot/arc visuals (combat math is unaffected either
way — purely a rendering skip). **Bags spawning UNDER towers** — `spawnBag()` picks a
completely random tile with no regard for whether it's already built on; when it lands on an
occupied tile, the bag is now nudged up so it renders (and is clickable) above the tower's
sprite instead of visually blending into it. Verified live: `growPow`/rate-floor math at
extreme levels (up to 1e9) staying finite, tooltip and topbar DPS display both fixed, exact
speed-input clamping, the clipboard fallback actually firing when the async write is forced to
reject, the attack-effects toggle, and bag position shifting only on occupied tiles (confirmed
click-collection still works at the shifted position). Full 10-bot regression: 0 findings. v5.8 fixed a real bug from v5.7's Shield system —
a user screenshot showed `Lives 17.90249999999991/21`. Root cause: `G.shield` regenerates
continuously (`+= maxShield × regenPct × dt`, a small fractional amount every frame), so its
value is routinely fractional (e.g. `2.3499999999999996`) between whole-number tower/shop
events. `dealLeakDamage()`'s absorption math (`Math.min(G.shield, amount)`) let that fractional
shield value flow into the "overflow that spills into lives" calculation whenever a leak
partially — not fully — drained shield, corrupting `G.lives` into a fractional number that
then persisted (lives is otherwise always mutated by whole numbers everywhere else in the
game). Fixed by flooring shield to whole points before computing absorption
(`Math.min(Math.floor(G.shield), amount)`) — shield itself stays smoothly fractional
internally (already displayed via `Math.floor()`), but the amount that can overflow into lives
is now always a clean integer. Also added a one-time `load()` fixup that rounds any
already-corrupted `G.lives` back to a whole number, so an existing affected save (like the
one in the screenshot) self-heals the next time it's loaded — verified against the exact
fractional value from the report. Full 10-bot regression: 0 findings. v5.7 added a **Shield** stat, user-designed over a
multi-turn conversation: a new defensive layer that absorbs leak damage before lives, with
three deliberately non-redundant archetype-flavored levers so Warrior/Mage/Archer each get a
genuinely different defensive tool instead of the same stat relabeled. `G.shield` regenerates
**linearly** at a flat rate (`maxShield × regenPct` per second — reaches full in `1/regenPct`
seconds, simpler and more predictable for a player to reason about than an asymptotic curve).
**Warrior — durability**: `aegisPlating` (new, uncapped Essence Shop item) grants `+5 max
shield/level`; `emberShieldRegen` ("Runic Bulwark", new Constellation item) grants `+3% regen
rate/level`; Aegis Ward and Bulwark Eternal (both already had a `regen: {lives, every}`
passive-restore mechanic) now also burst shield on the same timer (`regen.shield`, extending
`updateSupportTower()` to handle it alongside the existing lives case). **Mage — negation**:
`arcaneSpellward` ("Spellward", new Constellation item), `+2% chance/level` an incoming leak's
damage is fully negated — shield AND lives both untouched, rolled inside the new
`dealLeakDamage()` chokepoint before either is touched. Pyre Obelisk gets a shield-only burst
regen on its own timer, giving Mage a tower-based tie-in that parallels Warrior's without
copying it (a periodic burst rather than Warrior's smooth-plus-burst combo). **Archer —
prevention**: `verdantFailsafe` ("Failsafe Volley", new Constellation item), `+2% chance/level`
a creep about to leak is sniped before the leak event fires at all — the most upstream of the
three levers, checked in the creep-movement loop itself before `dealLeakDamage()` is ever
called, so a prevented leak costs nothing and grants no bounty either (it's protection, not a
kill). All three new Constellation items are uncapped like the rest of the board since
v5.3. Shield is genuinely a new run-scoped resource (resets to 0 on every prestige tier like
lives, not carried between runs), shown in a new topbar stat next to Lives. Verified live:
shop/constellation purchases past old expectations, linear regen math, shield-absorb-then-
lives-overflow math, forced-RNG tests for both Spellward negation and Failsafe prevention, all
3 support towers' burst amounts, save/load round-trip, full 10-bot regression: 0 findings. v5.6 shipped the 3 "bigger" items deliberately held
back from the v5.5 feedback batch. **Upgradeable Artifacts** — a permanent level system funded
by that artifact's own archetype rift shard (ember/arcane/verdant), adding a flat +0.5%/level to
BOTH the dmg roll and the bonus roll. Deliberately separate from the existing roll/reroll
mechanic — "cheaper reroll" was raised and rejected twice already (see the Artifacts row
below), so this doesn't touch that; it's a new, always-available sink once an artifact is
found, no level cap (same "cost curve does the limiting" reasoning as the Constellation Board).
Survives Transcend/Ascend Beyond alongside the artifact roll itself. **Keyboard hotkeys** —
`S` skip wave, `G`/`B`/`T` send Grunt/Brute/Titan, `R` open Prestige menu, `J` open Rifts menu,
added to the existing Space/F/1-9/Esc set and documented in the `?` shortcuts modal. **Save-code
compression** — the ~210,000-character export string (plain JSON, no compression) was
compressed with a small self-written LZW dictionary compressor (no external dependency, keeps
the single-file/no-build-step rule) — dictionary codes capped at 65536 so `String.fromCharCode`
round-trips never corrupt. A `"LZ1:"` prefix marks the new format so old plain-JSON save codes
(no prefix) still import correctly — verified both paths round-trip exactly. Measured ~2.2×
smaller than uncompressed even on a weak, low-repetition synthetic test save; a real long-lived
save (much more naturally repetitive JSON) should compress considerably better than that floor.
v5.5 worked through the "small/clear + medium" half
of a large playtester feedback batch (bigger items — upgradeable Artifacts, keyboard hotkeys,
save-code compression — held back per the user's own call). Shipped: **Essence/Aether Shop
infinite scaling, judged per item** — `crit`/`vitality`/`headStart`/`essenceGain`/`essenceBags`
uncapped (a flat count bonus or an always-strictly-better multiplier has no logical ceiling;
crit chance specifically is harmless past 100%, `Math.random()` just always succeeds), while
`cheapTowers`/`swiftWaves`/`luckyBags`/`sendDiscount`/`cheapAscend` got a generous but hard
logical cap instead (these are cost/time REDUCTION percentages — past 100% off, cost or wave/bag
timing would go zero-or-negative, a real exploit/bug, not just "wasteful"), each with a
defensive floor added to its reader function regardless; `lowerGates` was left untouched since
its existing cap already IS the logical max (`effectiveMastery()`'s floor of 1 makes any level
past 4 pure waste). **Auto-Rift automation** — new automation tier (`currency: astral, cost: 1`),
fires automatically the instant `riftReady()` is true, which — since `RIFT_COOLDOWN` is already
120s — naturally means "every 120s once toggled," no separate timer needed. **Chain bags** — a
runtime-only combo counter that boosts bag value +5%/step (caps at +100% at a 20-chain);
resets after 2 CONSECUTIVE missed (expired-uncollected) bags, not a raw wall-clock timer, so a
player who keeps clicking every bag never loses the streak no matter how much real time passes.
**Auto-Send buys to Max** every tick instead of 1 unit/sec, matching the manual Max button.
**Constellation Board respec** — a "🔄 Reset Constellation Board" button in the Rifts modal
refunds every shard ever spent (recomputed exactly from each upgrade's own cost curve, not
tracked separately) and clears all levels, so a player can reallocate. **Mono-Class / "Coexist"
tower set bonuses** — a live (unsaved, recalculated every combat tick from current board
composition) damage bonus: +15% if every placed CLASS tower (Tier 2+; base Tier-1 towers are
archetype-neutral) shares one archetype (Warrior/Mage/Archer lineage), +10% if all 3 archetypes
are represented at once ("Coexist") — exactly 2-of-3 gets neither, both surfaced live in the
tower tooltip. **Offline wave progression** — `applyOffline()` previously only simulated
passive gold income while away, leaving wave stuck at whatever it was on logout. Since
`advanceWave()` already fires purely on a timer regardless of whether creeps are actually
cleared, fast-forwarding just that timer offline (no full combat re-simulation — a deliberately
lighter-weight approximation, consistent with the existing gold formula's own "simplified
passive result" abstraction) safely advances wave/peakWave/bestWave too, now called out in the
"Welcome back" modal. v5.4 fixed 3 real bugs from a batch of playtester
feedback. **(1) Creeps became mathematically immortal past ~wave 5784** — a real player
screenshot at wave 13829 showed a creep tooltip reading "HP: MAX / MAX (NaN%)". Root cause:
`creepHp(wave) = 20 * 1.13^(wave-1)` compounds forever with no ceiling, and at ~wave 5784 the
raw exponential itself overflows float64 (~1.8e308) into literal `Infinity` — HP no finite
damage can ever reduce to 0. `creepBounty` has the same shape, overflowing a bit later (~wave
7434). Fixed with `waveExpSoftCap()`: below `WAVE_EXP_CAP` (3000 — comfortably beyond any
normal or even very-long session, zero effect on existing balance), the wave number feeds the
exponent unchanged; beyond it, the effective wave asymptotically approaches a hard ceiling
instead of growing forever, so the final HP/bounty value can still grow astronomically large
but is proven to never reach `Infinity` no matter how high wave climbs — verified directly up
to wave 1 billion, still finite, still leaves ~8 orders of magnitude of headroom under
`Infinity` even after the ~72× rift-boss and ~1.6× Hard-difficulty multipliers stack on top.
**(2) Hard mode (and Difficulty) silently turned off on Transcend/Ascend Beyond** but correctly
survived Rebuild — root cause: Rebuild uses the full `keepMeta()`/`restoreMeta()` pair (which
already includes `difficulty`/`hardcore`), but Transcend/Ascend Beyond's more surgical manual
field-preservation (`themePrefs`) simply didn't list those two fields, so they silently fell
back to `freshState()`'s defaults every time. Added both fields to `themePrefs` in both
functions — Hardcore/Difficulty now persist across every reset tier, which is also exactly the
"leave it on" the player asked for, no separate toggle needed. **(3) The new Send Next Rift
button (v5.3) only responded to clicks on its label text, not its description line** — added
`pointer-events: none` to `button.action .sub` globally, so a click anywhere on any button's
description text now always falls through to the button itself; fixes every button using this
label+description pattern, not just the one that was reported. v5.3 (user-requested layout + rift changes) moved the
"More" menu grid (Prestige/Shop/Auto/Artifacts/Rifts/Awards/Stats/Options/Maps) from the right
panel to the left panel, under Build Towers — the right panel now holds only Hero and Economy/
Send Units. Added a new "Send Next Rift" button directly in that block (reuses `triggerRift()`
and a newly-parametrized `updateRiftButton(btn, label)` — same locked/in-progress/recharging/
ready states as the button inside the Rifts modal, just with its own label and live per-frame
cooldown countdown via `loop()`, plus an immediate paint from `refreshSide()` so it's never
blank on first render before the animation loop ticks). Also removed the level cap from all 15
Constellation Board upgrades (the rift-shard-funded permanent hero-stat board) — same "let cost
growth do the limiting, not a hard cap" pattern already used for tower upgrade paths since v3.6;
bumped each entry's cost-growth exponent by +0.1 to match that precedent. The two count-based
upgrades (pierce target count, chain-lightning bounce count) are safe to uncap because their
actual combat use sites are already self-limiting (bounded by how many creeps are truly in
range/behind the target, not by the stat value) — verified directly. v5.2 reworked prestige-loop pacing so patient play
beats hair-trigger rebuilding, targeting "a full run takes 2-3 hours, effort never feels
wasted." Proved analytically that a saturating time-based bonus alone can't fix this (the sqrt
reward curve's own concavity always wins right at the reset floor, for any cap/halflife —
see the Game Mechanics table below for the actual inequality), so paired it with a small
softening of the curve itself: `GAIN_EXPONENT` (0.5→0.7, `let`, live-tunable) on all three
`pendingX()` formulas, plus a new `momentumMult()` driven by `G.runElapsed` (resets with every
prestige tier, accumulates in `tick(dt)`) that's 1× at an instant reset and grows toward
`1+MOMENTUM_CAP` the longer a run continues. Calibrated via simulate-and-measure sweeps
(same method as v4.4): `0.7/10/500s` produces a genuine interior optimum around 10 sim-minutes
per Rebuild that beats greedy by ~55% lifetime essence over an equal time budget. Surfaced live
in the Prestige modal ("⏱️ +N% momentum bonus..."). v5.1 added permanent regression coverage for the v5.0
overflow fix — a new `overflowStress` bot (`bots.js`, 10th bot) drives every lifetime currency
toward float64's real ~1.8e308 ceiling through the actual guarded functions (`addGold`/`earn`,
not by poking `G` directly) plus adversarial direct `Infinity`/`NaN` calls, then runs the full
prestige chain against the inflated totals — and a new `checkFiniteDisplays()` check (runs for
every bot, not just this one) calls `fmt()` on every currency/bonus/pending-gain value and flags
any result containing the literal text `"Infinity"`/`"NaN"`, verified against a replay of the OLD
pre-v5.0 `fmt()` to confirm it actually would have caught the original bug. Full 10-bot suite: 0
findings. v5.0 fixed a currency-overflow bug reported via
screenshots from a friend's 78-hour, 125-rebuild, 15-transcend save — Gold/Income/Essence/
Aether displays showing raw text like `InfinitySp`, `NaN`, and leaked JS scientific notation
(`6.706545431269951e+53Sp`), plus the Bonus row showing `+Infinity%`. Root cause: `essenceBonus()`/
`aetherGoldBonus()`/`astralDmgBonus()` scale *linearly forever* with lifetime essence/aether/astral
earned, and each one feeds back into the gold/essence/aether gain that grows that same lifetime
total — an uncapped positive feedback loop that, given enough real hours and rebuild cycles,
pushed `G.gold` past float64's ~1.8e308 ceiling into genuine `Infinity`, then `NaN` once an
indeterminate op (e.g. `Infinity - Infinity`) touched it. Four-part fix: (1) `fmt()`'s unit
table was too short and silently fell back to raw JS scientific notation past `Sp` (1e24) —
extended it (`Oc`/`No`/`Dc`) and added a clean `toExponential()` fallback beyond that, plus
explicit `Infinity`→`"MAX"`/`NaN`→`"0"` handling; the Bonus topbar row (`$("s-bonus")`) was
bypassing `fmt()` entirely with raw `Math.round()` + string concat and now uses `fmt()` too;
(2) added `softCap(x, t)` — identical to linear growth below threshold `t` (zero effect on
normal play) but sqrt-of-excess beyond it — applied to `essenceBonus`/`aetherGoldBonus`/
`astralDmgBonus`'s inputs, which breaks the feedback loop's ability to reach float64 overflow
at any realistic (or unrealistic) playtime; (3) added a `sanitizeNum()`/finite-guard at every
currency-mutation choke point (`addGold()`, `earn()`, and `pendingEssence()`/`pendingAether()`/
`pendingAstral()`, which compute prestige-reward amounts directly from the same lifetime totals)
so a stray `Infinity`/`NaN` can never actually enter a currency field again, regardless of what
produced it; (4) added `sanitizeSaveNumbers()`, run once per `load()`, to repair saves that are
*already* corrupted — `JSON.stringify()` silently collapses `Infinity`/`NaN` to `null` when a
broken session saves to `localStorage`, so an existing corrupted save doesn't even show up as a
huge number on disk, it shows up as a missing one; the sanitizer resets any non-finite/non-number
known currency field to 0 on load, so a friend's already-broken save self-heals the next time it
loads instead of staying stuck forever. Verified live: `fmt()` no longer leaks raw notation at
any magnitude tested (up to 1e63); `addGold(Infinity)`/`earn("essence", NaN)` are now no-ops
instead of corrupting state; `essenceBonus()` stays finite even at `essenceEarned = 1e250`; a
save file with `null` currency fields (simulating a real corrupted save) loads clean at 0 instead
of staying `null`/`NaN`; full `LTI_BOTS.runBotSuite()` — 0 findings across all 9 bots. v4.9 shipped the "Prestige-loop pacing" backlog item
from the v4.4 investigation — Transcend and Ascend Beyond fully wipe hero class+level (currency
spent is refunded, but not the climb), forcing a full re-climb through the same mastery gates
(5/15/25/35 for T2/T3/T4/T5) every single reset. Added a veteran discount: once `G.reachedT4`/
`G.reachedT5` is true (already tracked, already per-map), later re-climbs to any tier at or
below your proven high-water mark get their mastery threshold cut to 30% (e.g. T5's 35 becomes
11) via a new `masteryVeteranMult()` folded into `effectiveMastery()`. The first-ever climb to
each tier is completely untouched — new players get the full intended pacing; only repeat
climbs on a map you've already proven yourself on get cheaper. Verified: a fresh player still
needs the full 5→15→25→35 climb to reach Sovereign (T5); a veteran (reachedT5=true) reaches it
in 11 total hero levels instead of 35. v4.8 fixed a real user-reported regression from
v4.6's tier-icon panel — class towers (Tiers 2-5) never got an `icon` field in `TOWER_TYPES`
(only the 9 base towers did), so every unlocked class-tower chip rendered blank and every
canvas/panel tooltip for one showed "undefined Name". Fixed by backfilling each class tower's
icon from its hero class's icon (`CLASS_TREE[cls].icon`, the same source the locked chips
already used) in a small loop right after `CLASS_TREE` is defined, instead of hardcoding it
24 times — guarantees the two can never drift out of sync again. v4.7 extended v4.6's custom tooltip system to the
canvas itself — hovering a placed tower now shows its live name/dmg/range/rate/DPS/upgrade
levels, and hovering a creep shows its HP/speed/affix/active DoTs, with bosses (wave or rift)
showing their name/icon/color. Reuses `showTooltip()` from v4.6, plus new `creepAtPoint()`,
`creepTooltipHtml()`, `towerTooltipHtml()` hooked into the canvas's existing `mousemove`
handler. v4.6 shipped 3 new base towers — **Harpoon Tower**
🔱 (pierce 2, hits the target + creeps behind it), **Siege Breaker** 🔨 (+50% dmg vs. creeps
above 60% HP), **Inferno Tower** 🔥 (splash + burn DoT) — each reusing an engine mechanic
that previously only existed on class towers (`pierce`, `hpMult`, splash+DoT respectively),
so no new combat code was needed. While touching pierce, fixed a real latent bug: the
"creeps behind the target" check used raw `cr.x`, a leftover from before v3.16's multi-map
support — verified live that it silently picked the wrong creeps on Loop's spiral (x isn't
monotonic with path progress there); switched to `cr.dist`, which also transparently fixes
Impaler, Deadeye Nest, and the ultimate trap tower's pierce on Loop/Winding. Also rebuilt the
"Build Towers" side panel: base towers now join the class towers' existing tier-grouped icon
grid as **Tier 1** (all 9, always unlocked) instead of a separate verbose card list, with
Tiers 2–5 unchanged in shape but now rendering unlocked class towers as tower-icon chips too
instead of switching to text cards. Cost/description moved into a new custom tooltip system
(`showTooltip()`/`bindTooltip()`, using the `#tooltip` div that existed in the CSS since
early on but was never wired to JS) that replaced every native browser `title=""` tooltip in
the game — topbar buttons, currency stat chips, title-screen buttons, and the new tower
chips all use it now. Keyboard shortcuts 1-9 (was 1-6) select the 9 Tier-1 towers. v4.5 added a "❓ How to Play" tutorial modal to the
title screen (top-left button, mirroring ⚙️ Options top-right) — 8 short icon+text tips
covering the goal, building, tower variety (backed by the v4.4 investigation's finding that
mixing types beats stacking one), hero, Send, the prestige currency chain, per-map saves, and
automation. Reuses the existing `openMenuModal()` styling, no new dependencies. v4.4 tuned the difficulty curve after a user report
that wave 50+ felt harshly steep — investigated with 30+ simulated permutations, found
`creepHp` compounding 15%/wave forever against `creepBounty`'s 11%/wave (an uncapped,
ever-widening gap, unlike every other ramp in the game which plateaus by wave ~50-60), and
lowered `creepHp`'s growth to 13%/wave. First-overrun wave moved from 17-34 to 22-49 across
the same test matrix; see the "Game Mechanics" table below for the full writeup and a related
backlog item (prestige-loop pacing) that came out of the same investigation. v4.3 addressed player confusion about Auto-Send
("it seems to send, but doesn't increase gold"). Investigation found no bug — Send spends
gold to permanently raise Income/s rather than paying out gold directly, and Auto-Send
reinvests every affordable send the moment it can, which was keeping the Gold balance flat
even while Income/s climbed correctly. Rather than soften that (economically it's the
optimal move), added visible confirmation: each Auto-Send purchase now pops a floating
"🤖 +N/s" text (respects the existing Gold pop-ups toggle), and the Income/s topbar stat
flashes/scales briefly whenever the rate actually increases, so the real effect is easy to
see even though the Gold number itself doesn't move. v4.2 fixed a real bug reported by the user — the
title screen's ⚙️ Options button appeared to do nothing when clicked. Root cause: `.modal-bg`
was `z-index: 50` while `#title-screen` (added in v3.17) was `z-index: 60` with an opaque
background, so any modal opened while the title screen was showing rendered fully but
completely hidden behind it. Fixed by raising `.modal-bg` to `z-index: 70` so modals always
sit above the title screen. v4.1 made 3 follow-up refinements to the per-map
save system: (1) **Hard reset is per-map now** — it only wipes the currently-active map
(gold/essence/aether/astral/towers/wave for that map), leaving other maps and Options
completely untouched, and drops you straight back into a fresh run on the same map instead
of returning to the title screen; (2) **the title screen has its own ⚙️ Options button**
(top-right) for adjusting account-wide prefs (sound/theme/colorblind/UI scale/etc.) without
entering a map first — it hides the per-map-only settings (Hardcore, Difficulty, Export)
since there's no specific map loaded there; (3) **Difficulty and Hardcore moved from
account-wide to per-map** — each map now tracks its own Easy/Normal/Hard + Hardcore setting,
shown as badges on that map's title-screen card, so a player can e.g. run Hardcore on
Winding while Straight stays casual. v4.0 (formerly v3.18) tightened v3.17's account/
per-map split per follow-up feedback
— each map is now FULLY independent (shop levels, automation unlocks, artifacts, rift
shards + Constellation Board, achievements, tower unlocks, difficulty/hardcore — all of it),
with only the actual ⚙️ Options-screen toggles (sound, theme, colorblind mode, UI scale,
auto-pause, gold pop-ups, hero-combat-on/off, difficulty, hardcore) still shared account-wide.
`ACCOUNT_FIELDS` in `linetd.html` shrank from 21 fields to exactly those 9 — no other code
changed, since `save()`/`load()`/`importSave()` already derived "per-map" as "everything not
in `ACCOUNT_FIELDS`" generically. v3.17 turned maps into genuinely separate playthroughs in
the first place. Each of the 3 maps (Straight/Loop/Winding) now has its own persistent save —
gold, essence/aether/astral, hero, towers, wave, and `stats.bestWave` (a real per-map high
score) — instead of sharing one save the way v3.16's map switcher did. A new title screen
(shown on load, and reachable in-run via 🗺️ Maps → "Return to Map Select") lets you pick or
resume any of the 3, showing a live path sketch and best-wave-reached per map. Implementation
kept every gameplay function (`doPrestige`, `doTranscend`, `doAscendBeyond`, etc.) working
against a single in-memory `G` object unchanged; only `save()`/`load()` learned to split/merge
two `localStorage` files instead of one. Existing single-save players migrate automatically
into the "Straight" map's save the first time the new version loads. v3.16 added the
"More maps" roadmap item — 2 new selectable path layouts, **Loop** (an inward rectangular
spiral ending near the board's center) and **Winding** (a 4-row zigzag draining to the right
edge), alongside the original **Straight** lane, via a generalized per-map waypoint/polyline
system (`MAPS`, `pathPointAt()`, `nearestPathPoint()`) that movement, leak detection,
buildable-tile checks, targeting, trap/minion placement, and rendering all read from instead
of a fixed row. v3.12 added 5 visual themes, a
colorblind-safe color mode, and a UI
scale setting. v3.13 gave each of the 12 Artifacts a second, class-flavored bonus roll.
v3.14 (playtester feedback): Astral now grants a direct +5%/point damage bonus alongside
its existing aether-gain-rate bonus — the one thing Ascend Beyond's wipe never touches now
pays off immediately, not just on a future Transcend. Rift boss difficulty now scales with
Constellation investment (16× HP for a fresh tier-5 board, up to ~72× at full investment,
down from a flat 45× that made the first rift a wall and later rifts trivial) with reward
scaling to match. Added a "Beacon" upgrade per archetype (reuses the Constellation Board)
that shifts future rift-boss odds toward that archetype, so specializing is now a real,
purchasable choice instead of a pure 1-in-3 roll. Also tightened the Prestige modal's short
Ascend Beyond button text, which previously said only "wipes the aether layer" — it now
discloses the essence+hero wipe too, matching what the full confirm dialog already said.
v3.15 shipped both "Game Mechanics" roadmap items in one pass: **creep variety** — regular
creeps starting wave 12 can roll Armored (−35% direct damage, DoT unaffected), Warded
(−60% to one random DoT kind), or Splitter (dies into 2 weaker shards), chance ramping to a
35% cap by wave 47 — and **wave-boss variety** — the flat 12×-HP wave-10 boss is now a
4-boss roster (Bulldozer/Sprinter/Juggernaut/Regenerator) that grows as a run goes deeper
(wave 10/20/40/60 respectively), each with a distinct HP/speed profile or gimmick (escort
adds, HP regen) instead of just being a bigger version of the same creep.

<details><summary>Older changelog (v3.5–v3.12)</summary>

v3.5 fixed a tester-reported bug: hero upgrade cost could spike to absurd aether amounts
if you over-leveled with cheap gold before your first ascension into an essence/aether/
astral-costed tier (cost curves now count from the level you actually ascended at, not
the tier's fixed mastery gate). v3.6 fixed a second tester-reported balance issue: tower
upgrade paths were hard-capped at 6-8 levels while hero damage scaling was uncapped, so
towers permanently flatlined mid-late game while the hero kept climbing forever — "some
towers barely do damage." All 20 tower upgrade paths (6 base towers + the shared
class-tower paths + the 3 ultimate towers) had their level caps removed and their
cost-growth rate raised by +0.1, so towers now scale indefinitely like the hero does,
just at a steeper gold cost per level. v3.7 added an automated playtesting harness
(`bots.js`, open `linetd.html?bots=1`) — 9 bot personas that fast-forward the game
economy by calling the real game functions directly (no UI, no wall-clock time) with an
invariant checker running after every step. First run immediately found and fixed a real
bug: `ascend()` crashed with an uncaught exception if ever called with an invalid target
(e.g. a class with no `.ascend` field) — unreachable from the normal UI, but a real
landmine for any future code path that calls it. v3.8 fixed a mobile-tester-reported
layout bug: the side-by-side Build Towers / Hero-Economy-More panels only stacked below
the game board on narrow (≤720px) viewports, so a portrait tablet (e.g. a 768px-wide
iPad) still got cramped squeezed-in side panels instead of stacking; the stacking media
query now also triggers on any `orientation: portrait`, and a specificity mismatch was
fixed so the panels actually go full-width once stacked. v3.9 changed portrait mode again
per follow-up feedback: the two panels now sit side by side as a 2-column row below the
board instead of one full-width column stacked on top of the other. v3.10 grouped the
Skip/Speed/Max/Play topbar controls into their own flex container so they always stay
together on one line instead of Play occasionally wrapping away from the other three.
v3.11 added synthesized sound effects (Web Audio oscillators, no external assets) — build,
upgrade, wave/boss-wave, boss kill, ascend, prestige (escalates Rebuild→Transcend→Ascend
Beyond), achievement, rift-open, and defeat cues, with a toggle in Options. v3.12 added 5
visual themes (Obsidian/Emberfall/Deep Frost/Verdant Grove/Astral Void), a colorblind-safe
mode (Okabe-Ito palette remap for the HP bar and DoT rings), and a 90–140% UI scale
setting — all three in Options, and all persist across every reset tier.

</details>

## Legend
- **Status:** ✅ Shipped · 🔜 Planned (scoped, not started) · 💡 Idea (not scoped) · ❌ Decided against
- **Effort:** 🟢 Small (hours) · 🟡 Medium (a session) · 🔴 Large (multi-session)
- **Risk:** 🟢 Low (isolated, hard to break other systems) · 🟡 Medium (touches shared
  state/balance) · 🔴 High (new engine primitive, or genuinely hard to reverse/tune)

---

## 1. Game Mechanics
Systems that change moment-to-moment play: combat, progression, currencies, classes.

| Feature | Status | Effort | Risk | Notes |
|---|---|---|---|---|
| Class-unlocked towers (22 classes → towers) | ✅ Shipped v2.2 | — | — | One unique tower per class, unlocked by ascending |
| Essence/Aether Shop | ✅ Shipped v2.9, infinite scaling v5.5 | — | — | Permanent passives, each currency upgrades the loop below it. v5.5: uncapped the 5 items where more is always strictly better with no logical ceiling (crit/vitality/headStart/essenceGain/essenceBags); gave the 5 cost/time-reduction percentage items (which would go zero-or-negative past 100% off) a generous hard cap instead, plus a defensive floor on every reader regardless |
| Automation (all tiers) | ✅ Shipped v2.9–v3.0, Auto-Rift v5.5 | — | — | Auto-Send/Skip/Reinforce/Hero/Towers/Fill/Rebuild/Rift. v5.5: Auto-Send now buys to Max every tick instead of 1 unit/sec; new Auto-Rift automation fires the instant a rift is off cooldown (already 120s), no separate timer needed |
| Astral currency + Ascend Beyond (3rd prestige) | ✅ Shipped v3.0 | — | — | Wipes aether layer, grants +40% aether/Transcend |
| Tier-5 capstones + ultimate towers | ✅ Shipped v3.0 | — | — | 3 classes, `maxCount`-capped towers (first count-limited towers) |
| Artifacts (12, one per T4 class) | ✅ Shipped v3.0, extended v3.13, leveling v5.6 | — | — | RNG +2–8% dmg, reroll tied to Transcend/Ascend Beyond re-climb. v5.6: once found, permanently levelable (no cap) with that archetype's rift shard, +0.5%/level to both rolls — a separate always-available sink, doesn't touch the roll/reroll mechanic |
| Astral Rifts + Constellation Board | ✅ Shipped v3.3–v3.4, scaling+Beacons v3.14, infinite levels v5.3, respec v5.5 | — | — | 3 rift bosses drop archetype shards; 15 permanent upgrades (12 hero-stat + 3 "Beacon" boss-odds shifters). Boss HP scales 16×→~72× with total Constellation levels invested instead of a flat 45×. v5.3: removed every upgrade's level cap (was 10, or 3/6 for a few) — same "cost growth does the limiting" pattern as tower upgrade paths (v3.6), grow exponent bumped +0.1 per entry to match. Pierce/chain-bounce count upgrades are safe to uncap since their combat use sites are already bounded by actual creeps in range, not by the stat. v5.5: added a "🔄 Reset Constellation Board" respec button that refunds every shard ever spent (recomputed exactly from each upgrade's own cost curve) and clears all levels, so a player can reallocate |
| Chain bags | ✅ Shipped v5.5 | — | — | Clicking money/essence/aether bags back-to-back builds a runtime-only combo (+5%/step, caps +100% at a 20-chain) applied to bag value. Resets after 2 CONSECUTIVE misses (a bag expiring uncollected) — not a wall-clock timer, so continuous clicking never loses the streak regardless of elapsed real time |
| Mono-Class / "Coexist" tower set bonuses | ✅ Shipped v5.5 | — | — | Live board-composition check (recalculated every combat tick, not saved): +15% tower dmg if every placed class tower (Tier 2+) shares one archetype, +10% if all 3 archetypes are represented at once. Base (Tier 1) towers are archetype-neutral, don't count either way; exactly 2-of-3 gets no bonus. Surfaced in the tower tooltip |
| Offline wave progression | ✅ Shipped v5.5 | — | — | `applyOffline()` previously only simulated passive gold, leaving wave stuck at logout value. Since `advanceWave()` fires purely on a timer regardless of whether creeps are cleared, fast-forwarding just that timer offline (no full combat re-simulation) safely advances wave/peakWave/bestWave too — surfaced in the "Welcome back" modal |
| ~~Cheaper Artifact/Constellation reroll~~ | ❌ Decided against | — | — | Raised twice; decided to keep reroll tied to a full Transcend/Ascend Beyond re-climb, no separate cheap-reroll currency sink |
| Random bonus effect per Artifact, unique to its class | ✅ Shipped v3.13 | — | — | Each artifact now rolls a SECOND 2–8% value (independent of the +dmg roll, same "never downgrades" rule) that boosts the trait mechanic that class is known for — Crusader → boss dmg, Ravager → bleed dmg, Stormcaller → chain dmg, Sharpshooter → crit dmg, Templar → heal-on-hit chance, Necromancer/Beastmaster → minion dmg, Saboteur/Warden → trap dmg, Demonologist → curse dmg, Warlord → cleave dmg. Folded directly into the same `const*Mult()` functions the Constellation Board already uses — no new mechanics, "one more roll + one more effect hook per trait" as scoped |
| **Full bespoke per-class Artifact effects** | 💡 Idea | 🔴 Large | 🟡 Medium | Original vision was 12 fully unique mechanics (no shared roll at all). Only worth it if the bonus-roll version above still feels flat after playtesting |
| Upgradeable Artifacts | ✅ Shipped v5.6 | — | — | Playtester-requested. Added a permanent level system (no cap) on top of the existing RNG roll, funded by that artifact's archetype rift shard, +0.5%/level to both the dmg and bonus rolls. Kept fully separate from the roll/reroll mechanic itself (a cheap reroll was rejected twice already — see the Artifacts row above) |
| Keyboard hotkeys beyond pause/1-9 towers | ✅ Shipped v5.6 | — | — | Playtester-requested. Added S (skip wave), G/B/T (send Grunt/Brute/Titan), R (Prestige menu), J (Rifts menu) alongside the existing Space/F/1-9/Esc set; documented in the `?` shortcuts modal |
| Save-code (export string) compression | ✅ Shipped v5.6, import bug fixed v5.28 | — | — | Playtester-reported: export string reached ~210,000 characters (plain JSON). Fixed with a small self-written LZW compressor (no external dependency) — `"LZ1:"` prefix marks the new format so old uncompressed save codes still import correctly. ~2.2× smaller even on weak synthetic test data; real saves (more naturally repetitive) should do better. **v5.28**: found via a live UI playthrough (not just calling `save()`/`load()` directly) that Import Save was silently clobbered back to the pre-import state 100% of the time — `location.reload()` fires `beforeunload`, which this game hooks to call `save()`, overwriting the just-imported `localStorage` data with the stale in-memory `G` before the reload even completes. Fixed with a `saveDisabled` flag that makes both the `beforeunload` save and the 4s autosave interval a no-op once an import is in flight |
| Creep variety (affixes) | ✅ Shipped v3.15 | — | — | Armored (−35% direct dmg), Warded (−60% one DoT kind), Splitter (dies into 2 shards) — regular creeps only, ramps to 35% chance by wave 47 |
| Damage-type-immune creeps (physical/magic/etc.) | 💡 Idea | 🔴 Large | 🟡 Medium | Playtester-requested ("alternate monsters that are immune to physical/magic/etc"). No damage-type system exists on towers today at all — every base/class/ultimate tower would need a type tag first, then immunity/resistance affix rules, then a real balance pass to make sure no single build gets fully walled off. A genuinely bigger design task than the v5.26 balance tweaks it was reported alongside; worth its own design discussion (mirroring how the v5.7 Shield stat got a model choice presented before implementation) rather than folding into a quick fix |
| More base tower types | ✅ Shipped v4.6 | — | — | 3 new: Harpoon Tower (pierce 2), Siege Breaker (+50% dmg vs. >60% HP creeps), Inferno Tower (splash + burn DoT) — 9 base towers total. Each reused an existing engine mechanic (pierce/hpMult/splash+DoT) rather than adding new combat code |
| Wave-boss variety | ✅ Shipped v3.15 | — | — | 4-boss roster (Bulldozer/Sprinter/Juggernaut/Regenerator) unlocking at wave 10/20/40/60, reusing the `RIFT_BOSSES` shape |
| **Difficulty curve — wave 50+ felt harshly steep** | ✅ Shipped v4.4 | — | — | User-reported + investigated with 30+ simulated permutations (3/5/7 towers × 3 check-in cadences × Easy/Normal/Hard, run to 400+ simulated minutes each). Root cause: `creepHp` compounded 15%/wave forever (uncapped), while `creepBounty` only compounded 11%/wave — an ever-widening gap with no ceiling. Everything else that had been softening the early ramp (affix chance, wave-timer shrink) tops out by wave ~47–54, so past that point the HP-vs-reward gap was the only thing left still worsening. Fix: lowered `creepHp`'s growth rate from 1.15^wave to 1.13^wave. Empirically verified: first base-overrun moved from wave 17–34 (pre-fix) to wave 22–49 (post-fix) across the same permutation matrix; `bots.js`'s `hoarder` (never resets) reached wave 112 post-fix vs. its historical ~86–93. Rift boss HP scales proportionally off `creepHp(wave)` so it softened in step automatically — no separate change needed there. See below for related findings that came out of the same investigation but weren't acted on. |
| **Tower DPS showing "MAX" at high upgrade levels** | ✅ Shipped v5.9 | — | — | Same overflow class as creepHp — every tower's `Math.pow(rate, lv)` damage path is uncapped since v3.6, overflowing float64 at a high enough level. Fixed with `growPow()` (unchanged below level 400) applied to every tower path + `heroUpgradeCost()`. Also found and fixed a second overflow path: `s.dmg / s.rate` in `towerDps()` can overflow even with both factors individually finite, if `rate` decayed to a valid-but-tiny value — fixed with a floor on `s.rate` |
| **Creeps become immortal past ~wave 5784** | ✅ Shipped v5.4 | — | — | Real player screenshot at wave 13829 showed "HP: MAX / MAX (NaN%)" — `creepHp`'s raw `1.13^wave` had overflowed float64 into literal `Infinity`. Fixed with `waveExpSoftCap()`: unchanged below wave 3000, asymptotically bounded beyond it — verified finite up to wave 1 billion. Same fix applied to `creepBounty` (overflows a bit later, ~wave 7434, same shape) |
| **Severe browser lag at wave 45,000+ and 500+ speed** | ✅ Shipped v6.2 | — | — | Playtester-reported real lag, profiled rather than guessed at. Two separate bugs: (1) `draw()`'s tower-render loop called `towerStats(t)` once per creep to check attack range for the barrel-aim visual, and `towerStats()` runs its own O(towers) aura scan internally — the whole block was accidentally O(towers² × creeps). Hoisted the call to once per tower (pure invariant hoist, no behavior change): `draw()` dropped from ~46ms to ~1.76ms per call at 30 towers/200 creeps, a 26× speedup. (2) `for (let i=0;i<gameSpeed;i++) tick(dt)` had no cap on real time spent — at wave 45000, `maxSpeed()≈453` and measured `tick()`≈0.5ms/call meant ~250ms of synchronous work every frame. Fixed with a time-budgeted tick loop (`tickDebt` counter + a 12ms-per-frame budget, capped backlog so a huge speed jump resolves in a couple seconds instead of trying to catch up forever) — worst frame dropped from an estimated 250-300ms to 26.4ms, average 7.2ms across a 40-frame stress run, with normal 1× play completely unaffected (verified 60 ticks ran for 60 simulated frames, debt never leaves 0) |
| Hard mode / Difficulty reset silently on Transcend/Ascend Beyond | ✅ Shipped v5.4 | — | — | Rebuild already preserved both correctly via `keepMeta()`/`restoreMeta()`; Transcend/Ascend Beyond's separate manual field-preservation (`themePrefs`) simply omitted them. Added both — no separate "keep hardcore" toggle needed, it now just persists like Rebuild always did |
| Prestige-loop pacing isn't self-evident | ✅ Shipped v5.2 | — | — | User wanted "very smooth flow... a full run should take 2-3 hours, with replayability" and no feeling of wasted effort. Proved analytically (not just empirically) that the root cause from v4.4 — greedy-ASAP rebuilding being mathematically optimal — could NOT be fixed by a saturating "momentum" bonus alone: at the earliest possible reset, `pendingEssence()`'s sqrt curve (exponent 0.5) always decays faster than any bounded time-based bonus can grow, for ANY cap/halflife (proof: at the calculus-optimal halflife, the inequality reduces to `0 ≥ 0.5`, false regardless of cap). Fixed with two changes together: (1) `GAIN_EXPONENT` (0.5 → 0.7, tunable `let`) softens all three pending-gain curves (`pendingEssence`/`pendingAether`/`pendingAstral`) just enough that an interior optimum becomes mathematically possible; (2) `momentumMult()` — a new `G.runElapsed`-driven multiplier (reset by every prestige tier + Restart Run, accumulated in `tick(dt)` so it respects pause and scales with game-speed) that's exactly 1× at the instant of a reset (zero effect on a player who resets immediately) and grows toward `1+MOMENTUM_CAP` on a saturating curve — makes waiting strictly better, never worse. Calibrated via the same simulate-and-measure approach as v4.4: swept exponent/cap/halflife combos across greedy-vs-patient strategies, found `0.7/10/500s` produces a genuine, robust interior sweet spot (~600s/10min per Rebuild cycle) that yields ~55% more lifetime essence than instant-reset greedy over an identical time budget, and reaches a scripted bot's first Ascend Beyond ~4× faster in simulated time than greedy. Surfaced in the Prestige modal as a live "⏱️ +N% momentum bonus" line so the effect is visible, not hidden math. Caveat flagged to the user: the calibration bot optimizes currency thresholds only (no wave-depth investment, no shop/Constellation spending), so it's a lower-bound speedrun floor, not a real-player time prediction — the *incentive fix* is proven solid, but the precise "lands at 2-3 real hours" claim needs actual playtesting to confirm, not just simulation. |
| **Shield stat** (absorbs leak damage before lives) | ✅ Shipped v5.7, fractional-lives bug fixed v5.8 | — | — | User-designed over a multi-turn conversation. Linearly-regenerating buffer that sits in front of `G.lives`; leak damage drains it first, only overflowing to hearts once it's empty. Three deliberately non-redundant archetype levers instead of one relabeled stat: **Warrior** = durability (bigger/faster-regenerating shield — Essence Shop `aegisPlating`, Constellation `emberShieldRegen`, Aegis Ward + Bulwark Eternal burst-refill on their existing regen timers), **Mage** = negation (`arcaneSpellward` — % chance a leak's damage is fully voided, shield and lives both untouched; Pyre Obelisk gets its own shield-burst timer), **Archer** = prevention (`verdantFailsafe` — % chance the creep is sniped before the leak event fires at all, the most upstream of the three, costs nothing and grants no bounty). All 3 new Constellation items uncapped, matching the rest of the board since v5.3 |
| Hero re-climb burden after Transcend/Ascend Beyond | ✅ Shipped v4.9 | — | — | User-reported: the number of full hero resets felt burdensome, especially reaching Astral tier. Root cause: Transcend/Ascend Beyond wipe hero class+level entirely (currency refunded, climb isn't), and `ascend()`'s mastery gate checks *absolute* hero level (5/15/25/35 for T2-T5) — so every reset forces the same full re-climb, and reaching T5 for the first time requires an extra full re-climb since the astral currency to spend on it only exists *after* the wipe that erased your progress toward it. Fix: `masteryVeteranMult()` — once `G.reachedT4`/`G.reachedT5` is true (per-map), later re-climbs to that tier or below cost 30% of the original mastery. First-ever climb per map is untouched; verified a veteran reaches Sovereign in 11 total hero levels instead of 35 |
| Shield could out-regen any leak rate | ✅ Shipped v5.26 | — | — | Playtester-reported: "I got to a point where I was leaking every creep but it doesn't matter because my shield regens faster." Root cause: `shieldRegenPct()` (base 5%/sec + 3%/sec per level of the uncapped Runic Bulwark Constellation upgrade) had no ceiling, and `G.maxShield` is also uncapped (Aegis Plating shop) — two independently-uncapped multipliers stacking meant regen could trivially outrun any leak rate at moderate investment, making lives functionally unloseable. Fixed with a flat 40%/sec ceiling (full refill in ≥2.5s no matter how many Bulwark levels are bought); the upgrade itself stays uncapped in level, it just plateaus in effect |
| Hero could get currency-locked mid-tier | ✅ Shipped v5.26 | — | — | Playtester-reported: rushing into a Tier-3 class with zero essence income left them unable to level up at all despite a gold surplus, since `heroUpgradeCurrency()` switched to essence the instant they were on a T3 class with no fallback. Fixed: levels 1-24 always accept gold regardless of current tier (level 25 is the T4 mastery gate, so from there you were already going to need that tier's currency) |
| Gold-only hero level-grinding could bypass class progression | ✅ Shipped v5.26 | — | — | Playtester-flagged as possibly unintended: hero damage scales linearly and uncapped with level, and Tier 1-2 both level on cheap, soft-capped gold — so grinding to level 1000 on gold alone (skipping ascension entirely) gave ~400x damage for free. Fixed with `heroLevelDmgBonus()`: below 2× the mastery gate for your next ascend option, damage scales exactly as before (normal play untouched); past that point it soft-caps to sqrt-of-excess growth, so pure gold-grinding stops out-scaling actually progressing through classes. T5 capstones (no next tier to gate against) stay uncapped, matching how the rest of the game already treats T5 as the endgame tier |
| Essence bonus scaled damage/gold too fast | ✅ Shipped v5.26 | — | — | Playtester-reported: "scaling damage/gold gain between prestige is too high. 3% is fast." Confirmed: `essenceBonus() = essenceEarned × 3%`, feeding BOTH `dmgMult()` and `incomeMult()` multiplicatively — at just 100 essenceEarned that's already +300% damage AND +300% income simultaneously, well before the softCap even engages (1e8 threshold). Halved the rate to 1.5%/point. A lighter empirical check than the full v5.2 curve-sweep (time constraints) — the full 9-bot regression still passes, but this is a starting point for further tuning against real playtesting rather than a fully calibrated final number |
| **6th currency / 4th prestige layer** | 💡 Idea, not recommended soon | 🔴 Large | 🔴 High | Diminishing returns — 4 layers (gold→essence→aether→astral) plus Rifts already gives a long curve. Revisit only if players are blowing through Astral fast |
| **Daily/weekly challenge seed** | 💡 Idea | 🟡 Medium | 🟢 Low | Fixed RNG seed + leaderboard-free scoreboard (local only, no backend) |
| Currency overflow safety net | ✅ Shipped v5.0 | — | — | `softCap()` on `essenceBonus`/`aetherGoldBonus`/`astralDmgBonus`, finite-guards at every currency choke point (`addGold`/`earn`/`pendingX()`), `fmt()` degrades cleanly past `Sp` instead of leaking raw notation, `sanitizeSaveNumbers()` repairs already-corrupted saves on load. See changelog above for full writeup |
| Save-repair notice | ✅ Shipped v6.0 | — | — | `sanitizeSaveNumbers()` now returns whether it changed anything; `load()` captures it into `lastLoadWasRepaired`, and `enterMap()` shows a one-time toast right after resuming so a corrupted-currency reset no longer reads as silent data loss. Verified with an injected corrupted save (toast fires, correct message) and a normal load (stays silent, no false positive) |
| Regression coverage for extreme-magnitude currencies | ✅ Shipped v5.1 | — | — | New `overflowStress` bot (10th bot, `bots.js`) drives every lifetime currency toward float64's real ~1.8e308 ceiling *through the real guarded functions* (`addGold(1e307)`/`earn(cur, 1e307)` every step, not by poking `G` directly) plus adversarial direct `Infinity`/`NaN` calls, then runs the full prestige chain against the inflated totals. Also added `checkFiniteDisplays()` to the shared invariant checker (runs for every bot, not just this one) — calls `fmt()` on gold/essence/aether/astral/bonus%/pending-gain values and flags any result containing the literal text `"Infinity"`/`"NaN"`. Verified the check is real, not a trivial pass: replaying the OLD pre-v5.0 `fmt()` against `Infinity` reproduces `"InfinitySp"` and the check catches it; `scanForBadNumbers()` (pre-existing) independently catches a raw non-finite field. Full 10-bot suite: 0 findings |
| **Full arbitrary-precision (BigNumber) currency system** | 💡 Idea, not recommended soon | 🔴 Large | 🔴 High | The "real" long-term fix for unbounded number growth (what Cookie Clicker/Antimatter Dimensions use) — numbers grow forever with no ceiling instead of soft-capping. Means rewriting every arithmetic op (`+`/`*`/`>=`) on every currency across the whole file — a genuine multi-session rewrite, not a fix. v5.0's soft-cap pushed the practical ceiling far out (it took a real 78-hour/125-rebuild session to hit the OLD uncapped one) — only worth it if that's later found reachable again in practice |

---

## 2. Large Scale Additions
Bigger than a system — new content categories or a change in how the game is distributed/played.

| Feature | Status | Effort | Risk | Notes |
|---|---|---|---|---|
| **More maps** (alternate lane layouts) | ✅ Shipped v3.16, save model reworked v3.17–v3.18 | — | — | Straight, Loop (inward spiral), and Winding (4-row zigzag). Lane geometry generalized to a per-map waypoint/polyline system (`MAPS`, `getMapData()`) — adding a 4th map is now just a new waypoint list. v3.17: each map is its own persistent save with a real high score (`stats.bestWave`), chosen/resumed from a title screen instead of switched mid-run. v3.18: fully independent per map (shop levels, artifacts, rift shards, achievements, tower unlocks, difficulty/hardcore) — only Options-screen prefs (sound/theme/colorblind/UI scale/etc.) are shared |
| **Custom map mode** (player-designed lanes) | 💡 Idea | 🔴 Large | 🔴 High | Needs a map editor UI + save-code format + validation (no degenerate/uncrossable lanes) — the generalized waypoint system from v3.16 is exactly the foundation this needs |
| **Cloud save / cross-device sync** | 💡 Idea | 🔴 Large | 🔴 High | Game is currently 100% client-side (`localStorage`, no backend). Any sync needs an account system + server — the single biggest architecture change on this list |
| **Mobile packaging** (PWA install / Capacitor wrap) | 💡 Idea | 🟡 Medium | 🟢 Low | The game is already a single static HTML file — a PWA manifest + service worker is comparatively cheap; no server needed |
| **Co-op / shared-base multiplayer** | 💡 Idea, not recommended | 🔴 Large | 🔴 High | Would require a real backend + netcode; a fundamentally different game from "single-player idle clicker." Flag for explicit discussion before ever scoping |
| **Steam/storefront packaging + achievements API** | 💡 Idea | 🟡 Medium | 🟡 Medium | Electron/Tauri wrap is mechanical; the risk is API integration (Steamworks) and platform cert requirements, not the game code |

---

## 3. Other Options (Music, Graphics, Colors)
Presentation and accessibility — doesn't change balance or mechanics.

| Feature | Status | Effort | Risk | Notes |
|---|---|---|---|---|
| Color/Design themes | ✅ Shipped v3.12 | — | — | 5 palettes (Obsidian/Emberfall/Deep Frost/Verdant Grove/Astral Void) — each reskins chrome (bg/panel/line/text) + one primary accent via CSS custom properties. Currency/status colors (gold/green/red/purple/frost/astral) stay fixed across every theme for gameplay clarity. Picker in Options |
| Sound effects (synthesized) | ✅ Shipped v3.11 | — | — | Web Audio API oscillators, no external assets — build, upgrade, wave/boss-wave, boss kill, ascend, prestige (escalates Rebuild→Transcend→Ascend Beyond), achievement, rift-open, defeat. Toggle in Options ("Sound effects"). Music/mixed sample-based SFX still not covered |
| Accessibility: colorblind-safe palette | ✅ Shipped v3.12 | — | — | Toggle remaps the red/green-reliant colors (creep HP bar, DoT rings, +/- text) to an Okabe-Ito-safe blue/orange palette. Independent of theme — stacks with any of the 5 |
| Accessibility: UI scale / font size | ✅ Shipped v3.12 | — | — | 5-step cycle (90–140%) zooms the side panels/modals via CSS `zoom`; canvas HUD text (SPAWN/BASE labels, pause banner, floating pop-ups) scales separately since it doesn't participate in CSS. The game board itself is untouched, so canvas resolution/click-to-grid math is unaffected |
| Title-screen tutorial ("❓ How to Play") | ✅ Shipped v4.5 | — | — | 8-step icon+text modal (`TUTORIAL_STEPS`, `openTutorial()`) covering goal, building, tower variety, hero, Send, the currency chain, per-map saves, and automation — reuses `openMenuModal()`, no new UI framework |
| In-game guided tour (spotlight overlay) | ✅ Shipped v5.29 | — | — | A new "🧭 Tour" button (left panel, next to Maps) walks 8 real UI elements (`TOUR_STEPS`) — board, Build Towers, hero, Send Units, currency chain stat, Prestige, Shop/Automation, Maps — one at a time via a full-viewport click-blocking layer plus a spotlight ring drawn with the `box-shadow: 0 0 0 9999px` cutout trick (no SVG masking) and a callout card (Back/Next/Skip, Escape/arrow-key nav) positioned by `getBoundingClientRect()` with a right→left→below→above placement search, clamped to the viewport. Distinct from the title-screen modal above — this one requires a live map and points at the actual DOM, including `scrollIntoView()` before each measurement since Build Towers/hero/More-menu targets live inside the scrollable side panels. Auto-pauses on start, resumes only if the game was already playing; the global hotkey listener gained an `if (tourActive)` early-return so game hotkeys can't fire underneath the overlay |
| Hero character art (all 25 classes) | ✅ Shipped v5.10, fixed v5.11–v5.13, board-token contrast fix v5.30, V2 source art v5.35, female variant v6.8 | — | — | Real AI-generated portrait sprites (chibi/flat-vector style, one per class) replace the plain emoji on the board's hero token only. Source art (1254×1254, ~1.3MB each) resized to 256×256 and embedded as base64 directly in `linetd.html` to preserve the single-file architecture; originals kept as reference in `Assets/Heroes/`, resized copies in `Assets/Heroes/Resized/`. Source PNGs actually had no alpha channel (solid near-white fill, not real transparency) — v5.11 first tried a global near-white color-key, which fixed the white box but also erased light-colored areas *inside* the character (skin/highlights); v5.12 replaced it with a border-seeded flood fill so only background pixels connected to the image edge are ever made transparent, but feathered alpha using each pixel's own (slightly noisy) color, leaving a visible dotted texture; v5.13 restricted feathering to a small radius around the actual silhouette edge, forcing everything else to hard `alpha=0`. v5.35: user regenerated all 25 as "V2" art with real skin color and reduced white-background gaps; verified quantitatively against the previously-shipped art — 23 of 25 improved (several substantially), and separately confirmed skin-tone pixels are genuinely present in the new art (not just visually assumed) by decoding the loaded sprites and counting warm-toned pixels. v6.8: user generated a female variant of all 25 (same source format, same `ProcessAuto` pipeline), added as a second `HERO_SPRITE_DATA_FEMALE`/`HERO_SPRITE_IMAGES_FEMALE` embed selected by a new persistent `G.heroGender` account setting (default male) with a toggle in Options — the female sprite is checked first when the setting is on, falling back to the male sprite (then the original emoji) per-class if that class's female art isn't loaded, so a partial batch would still render correctly. Threaded through every persistence path an account-level toggle needs: `ACCOUNT_FIELDS`, `keepMeta`/`restoreMeta`, and both `doTranscend`/`doAscendBeyond`'s `themePrefs` objects, so the choice survives every prestige tier, not just normal saves |
| Class emblem icons (all 25 classes) | ✅ Shipped v5.16, V2 source art v5.34 | — | — | Badge-style emblem art (separate from the hero portraits above) replaces the plain emoji everywhere a class icon appears as a small UI element: the side-panel hero header, Ascend option buttons, and the Build Towers panel's class-tower chips (locked + unlocked). Source PNGs (~130–220px, non-square, varying aspect ratios) had the same fake-opaque-background issue as the hero art — reused the same flood-fill background removal, padded into a transparent square before resizing to 128×128 so every emblem embeds at uniform dimensions. Embedded as CSS `background-image` rules injected once at boot (`.emblem-icon-<classId>`) rather than raw `<img src="data:...">` per element — the first implementation did the latter and caused a real performance regression (`refreshSide()`/`refreshHero()` fire on nearly every action, so re-embedding ~20KB of base64 per chip per call made a ~650-rebuild bot run exceed 30s where it used to finish in seconds), caught before shipping via a direct bot timing check. v5.34: user regenerated all 25 as "V2" art to reduce white-background enclosed-gap issues; 5 of the 25 (Elementalist, Crusader, Archmage, AstralArchon, AstralWarden) came back with a solid near-black background instead of the usual near-white one — added an auto light/dark background detector plus a mirrored dark-background flood fill (`ProcessEmblemAuto()`/`StripBackgroundDark()`) so the batch could be processed without manual sorting. Verified the fix quantitatively against the previously-shipped art: 24 of 25 emblems showed a real reduction in enclosed near-white pixels (several to exactly 0%), 1 regressed negligibly |
| Base tower icon art (all 9 base towers) | ✅ Shipped v5.25, superseded by real tower board art v5.37 | — | — | Icon art for the 9 Tier-1 tower chips (Arrow/Cannon/Frost/Tesla/Venom/Sniper/Harpoon/Siege Breaker/Inferno) in the Build Towers panel, completing the icon set the v5.16 class emblems started (which only covered class-unlocked towers). Same source format/fake-transparency issue as every prior hero/emblem/currency batch — reused `Process()` unchanged, 128×128 to match the emblem embed size. `makeTowerChip()` gained an `else if (TOWER_ICON_DATA[type])` branch (base towers previously always fell through to the plain-emoji case) using the same `.class-emblem` sizing class + a new `.tower-icon-<id>` background-image class, CSS-class-referenced from the start per the v5.16 lesson. The canvas hover tooltip for a placed tower deliberately stays emoji — out of scope for a "buying panel" request, a separate UI surface. v5.37: `TOWER_ICON_DATA` was left in place unused once the base-tower chip fallback was repointed at the new `TOWER_ART_DATA` (see below) — it's dead code now, kept only because deleting unused data wasn't part of the request |
| Projectile animations &amp; status-effect icon badges | ✅ Shipped v6.4 (engine), art v6.7 | — | — | Replaces instant line-shots with a real traveling projectile icon (archetype derived from existing tower stats: `splash`→shell, `dot`→orb, else→bolt, chain-lightning keeps its existing beam) and replaces the stacked colored status rings around creeps (armored/warded/splitter/slow/5 DoT kinds) with a small icon row. Damage stays instant at fire time — purely cosmetic, zero balance risk. `PROJECTILE_ART_DATA`/`STATUS_ICON_DATA` blocks were wired up empty in v6.4 pending a 12-icon DALL-E batch (art brief published); every render site fell back to the exact pre-v6.4 line/ring code per-id, verified via direct `ctx.arc()` call interception rather than assumption. v6.7: user dropped the 12-icon batch (bolt/shell/orb + armored/warded/splitter/slow/poison/bleed/burn/curse/plague) into `Assets/Projectiles/`/`Assets/StatusIcons/` — ran through the standard `ProcessAuto` background-removal pipeline (128×128, light-mode flood fill, all 12 were the ordinary near-white-corner case) plus a hole-diagnostic BFS check (0-3 stray edge pixels, negligible), then embedded via the same safe property-assignment insertion v6.5 used for board art. Verified live by intercepting `ctx.drawImage` calls while forcing real combat: one tower per archetype fired real projectiles with real sprite pixels rendering mid-flight (not the fallback line), and each of the 9 status ids was force-applied to a live creep individually and 3-stacked, confirming real icons render (not the fallback ring) with no overlap; rift/wave-boss identity rings confirmed untouched by inspection (separate code path). Bot regression (`rusher`/`hoarder`, 800 steps each): 0 findings |
| Tower board art (all 33 towers: 9 base + 21 class + 3 ultimate) | ✅ Shipped v5.37, backdrop-halo fix v5.38 | — | — | Real AI-generated tower art (from the art-direction bible the v5.36-era artifact documented) replaces the flat `def.color`-filled circle body for every tower placed on the board, across all 33 tower types. New `TOWER_ART_DATA`/`TOWER_ART_IMAGES` block, same defensive `complete`/`naturalWidth` sprite-loaded gate as hero tokens and monster sprites, drawn at `rad*2.6` (bigger than the old circle so banner/crown art isn't clipped) in `draw()`'s tower loop; barrel-direction line and upgrade pips unchanged. Deliberately kept separate from the Build Towers panel's icon system: class/ultimate tower chips still use the v5.16/v5.34 class emblems (unchanged, via the existing `EMBLEM_DATA`/`TOWER_TO_CLASS` branch in `makeTowerChip()`), only the 9 base towers' chips switched from the old `TOWER_ICON_DATA` to this new art, per the user's explicit request to keep icons as class icons and use the new art only for base-tower chips and for every tower's on-board appearance. Verified via direct canvas pixel-sampling (a base tower, a class tower, and an ultimate tower all show dozens of distinct colors around their board position, confirming real art renders, not a flat fill) since image transport out of the browser tool has been unreliable since v5.30. v5.38: the dark contrast backdrop disc behind each sprite (sized `rad+3`, same trick as the hero token) peeked out as a visible ring through the transparent padding real art has around wings/crowns/banners — shrunk to `rad*0.45` specifically for the sprite-drawn case (kept at the original `rad+3` for the flat-color-circle fallback, which still needs it to read as a bordered circle), verified with pixel-sampling before/after on a placed Bulwark Eternal (0/24 near-black samples at the old radius post-fix, vs. a solid ring pre-fix) |
| Monster art (base creep, Grunt/Brute/Titan sent tiers, 4 wave bosses, 3 rift bosses) | ✅ Shipped v5.31, base creep art swap v5.32 | — | — | Real art replaces the flat colored circles and emoji glyphs for every creep type on the board. New `MONSTER_DATA`/`MONSTER_IMAGES` embed keyed directly to the game's own existing lookup keys (`WAVE_BOSSES`/`RIFT_BOSSES` ids, a new `sentType` field on sent-troop creep objects, `"creep"` for the plain default) — `draw()`'s creep loop resolves `cr.rift ‖ cr.wboss ‖ cr.sentType ‖ "creep"` and looks it up directly, falling back to the pre-existing colored-circle/emoji rendering if a sprite isn't loaded (same defensive gate as the hero token). Deliberately used the original single-pass `StripBackground()` pipeline, not the size-capped second pass reverted in v5.30 — this art wasn't diagnosed for the enclosed-gap defect, and that class of "fix" needs a fundamentally different technique than was available, so the known-safe baseline pipeline was the right call. Applied two file-integrity lessons from v5.30 proactively: backed up `linetd.html` before the bulk edit, and used explicit UTF-8-no-BOM encoding throughout the read/write. v5.32: the base creep still had a visible white gap under the arm/hand (the exact defect v5.30 couldn't fix generically) — user manually cleaned the art in an editor and dropped `BaseCreepClean.png`, which came back `Format32bppArgb` with real pre-existing transparency, not a raw export; swapped it in as a pure resize-and-replace with zero flood-fill processing (no need to re-run background removal on art a human already fixed), verified zero opaque near-white pixels remain by decoding the loaded sprite back to pixels in-browser |
| Currency & bonus icon art (Gold/Essence/Aether/Astral/Ember/Arcane/Verdant/Damage) | ✅ Shipped v5.17, sizing/coverage fixed v5.18, board bags fixed v5.24, V2 source art v5.33 | — | — | Real icon art replaces the plain emoji in persistent DOM UI: topbar stat labels, the topbar Bonus row's 3 sub-indicators, shop/artifact/constellation buy buttons, Shop/Rifts modal headers, and (v5.18) the Hero Upgrade and Ascend buttons — both were missed in the initial pass (Ascend used the raw emoji directly, Upgrade Hero never had an icon at all). Left canvas floating combat text and `toast()` notifications as plain emoji — both are plain-text contexts that can't host an image without materially bigger changes, and are transient enough the payoff wouldn't match the effort (same scoping call v5.16 made for toasts/tutorial icons). Source PNGs were 1254×1254 with the same fake-transparent-background issue as the original hero art — reused `Process()` unchanged. Learned from v5.16's regression and used the CSS-class pattern (`currencyIconHtml()`, `.currency-icon-<id>`) from the start; verified with a direct timing check on the bot that previously caught that regression, both at v5.17 ship and again after v5.18's fix. v5.24: the collectible money bags on the board (gold/essence/aether — there's no astral bag) still used the old emoji, since bag rendering is `ctx.fillText()` inside `draw()`, a separate canvas path the DOM-only v5.17 sweep never touched — swapped in the same already-embedded icon art via `ctx.drawImage()`, no new assets needed. v5.33: user regenerated all 8 as "V2" source art to avoid the white-background problem — still a raw `Format24bppRgb` export needing the standard flood-fill pass (unlike v5.32's manually-cleaned monster art), so ran through the same original single-pass pipeline; 6 of 8 came back with zero enclosed near-white pixels and the rest under 1%, confirming the new source art is genuinely cleaner |
| Map board background art (all 3 maps: Straight, Loop, Winding) | ✅ Shipped v5.20 (Straight), no-grid swap v5.21, V2 art v5.36, Loop+Winding v6.5, waypoint realignment v6.6, Loop connector fix + lighter path stroke v6.9, Loop inner-row fix v6.10 | — | — | A painted background per map, keyed by `G.mapId` (`BOARD_BG_DATA`/`BOARD_BG_IMAGES`). No transparency work needed (opaque full-bleed background, not a compositing sprite); the first genuinely different tradeoff of this asset series — resized-PNG came out 3.47MB, JPEG quality 90 came out 288KB (12x smaller, visually indistinguishable at render size), so JPEG was used instead of the PNG pipeline every other asset has used. Drawn as a cover-fit `ctx.drawImage()` first in `draw()`, before the tile loop; buildable tiles skip their old flat-color fill entirely so the art shows through cleanly, blocked tiles keep a semi-transparent dark tint over the art instead of a fully opaque one. Everything drawn after (path, markers, hover, towers, creeps) is unchanged. v5.21: the original art had a grid baked into the painted texture that couldn't line up with the game's own dynamically-computed tile grid — swapped for a no-grid version of the same art rather than trying to force-align a static image grid to a resizable canvas grid. v5.36: user dropped a new, more atmospheric Straight background matching the style the hero/emblem/monster art has converged on; re-verified PNG vs JPEG rather than assuming (JPEG still won, 11x smaller); new source is a different aspect ratio (~16:9 vs. the old ~3:2), handled automatically by the existing cover-fit draw with no code changes needed. v6.5: Loop and Winding — which had fallen back to a flat checkerboard since v5.20 — got their own painted backgrounds (lava/volcanic for Loop's spiral, underwater ruins for Winding's zigzag), both opaque/no-grid like Straight's; wired in via property assignment on `BOARD_BG_DATA` rather than editing the existing multi-megabyte object literal in place, avoiding any risk to the already-embedded Straight art; zero rendering code changes needed since the cover-fit draw already handles any aspect ratio generically. v6.6: the "no baked-in grid" check from v5.21 verifies the art is safe to composite, but doesn't verify the art's painted path *shape* matches `MAPS.loop`/`MAPS.winding`'s existing `waypoints` (authored for the old checkerboard, never guaranteed to match a new artist's specific route) — user reported the visible mismatch on both maps. Re-derived both waypoint sets directly from the art via connected-component flood fill + cover-fit-transform coordinate conversion, verified against the source pixels (92.3%/95.6% on-path) and functionally (creeps traverse the full new path and leak correctly on both maps) before shipping. v6.9: user reported the mismatch was still visible on both maps post-v6.6 — per-segment (not aggregate) re-verification found Winding was actually already fine (94.5%, every connector 100%) but Loop's two vertical connectors were anchored at the *edge* of the painted path column (46-61% fit) instead of its center; recentered from x=1.65/12.6 to x=1.98/12.3 by scanning the actual painted column width, bringing both connectors to 100% and the overall fit to 95.9% — a targeted coordinate fix, not a reason to regenerate the art. Same version also lightened the path stroke on all 3 maps from a fully opaque dark navy (`#16303f`) to a semi-transparent warm stone tone (`#d9c9a680`) so the painted board art shows through underneath instead of being stamped flat over it, while keeping strong contrast (66-116 luminance units) so the path stays readable. See changelog for the full method |
| Custom in-game tooltips (replaces native `title=""`) | ✅ Shipped v4.6, extended to canvas v4.7 | — | — | `showTooltip()`/`hideTooltip()`/`bindTooltip()` activate the `#tooltip` div (styled in CSS since early on, never wired to JS). Viewport-edge-clamped, supports static or live-computed (function) content. v4.6: topbar buttons, currency stat chips, title-screen buttons, tier-grid tower chips. v4.7: the game board itself — hovering a placed tower shows live dmg/range/rate/DPS/upgrade levels, hovering a creep shows HP/speed/affix/active DoTs (bosses show name/icon/color) |
| Build Towers panel restructured to tier-icon grid | ✅ Shipped v4.6 | — | — | Base towers join the class towers' tier-grouped icon grid as Tier 1 (always unlocked) instead of a separate verbose card list; unlocked class towers (Tiers 2-5) also switched from text cards to icon chips. Cost/description moved into the new tooltip system; affordability still shows via dim/disabled styling |
| Speed input box | ✅ Shipped v5.9 | — | — | New number input next to Skip/Speed/Max lets you type an exact speed (clamped to 1–`maxSpeed()`) instead of clicking Speed repeatedly to reach a high value — useful once `maxSpeed()` has grown into the dozens/hundreds from peak wave |
| Hide attack effects option | ✅ Shipped v5.9 | — | — | New Options toggle hides tower shot/arc visuals; combat math is completely unaffected, purely a rendering skip |
| Copy-to-clipboard not working | ✅ Shipped v5.9 | — | — | `navigator.clipboard.writeText()`'s Promise can reject asynchronously, which a synchronous `try/catch` never sees — always showed "Copied!" even when nothing was copied. Fixed with a proper `.then()`/`.catch()` chain and a real `execCommand("copy")` fallback |
| Bags spawning under towers | ✅ Shipped v5.9 | — | — | `spawnBag()` picks a fully random tile regardless of whether it's built on; when it lands on an occupied tile, the bag is now nudged up so it renders (and is clickable) above the tower instead of blending into it |
| Mobile landscape layout broken (topbar ate 37% of the screen) | ✅ Shipped v6.1 | — | — | Every responsive rule keyed off width and/or `orientation: portrait`; a landscape phone (wide but short) fell through to full desktop topbar sizing, wrapping to 3 rows and eating 143px of a ~390px-tall screen, with both side panels silently scrollable and no visual hint (Ascend section, Tier 3+ towers pushed fully off-screen) — notable since `#rotate-hint` already recommends landscape as the better mobile orientation. New `@media (max-height:480px) and (orientation:landscape)` block compacts the topbar/panels and forces a visible thin scrollbar. Verified at 844×390: topbar 143px→69px, board area 247px→321px, panels confirmed scrollable to their true bottom; confirmed a normal desktop window is untouched (height-gated, not width-gated) |
| Button description text swallowed clicks | ✅ Shipped v5.4 | — | — | User-reported: the new Send Next Rift button only responded to clicks on its label, not its description line. Added `pointer-events: none` to `button.action .sub` globally — fixes every button using the label+description pattern, not just the one reported |
| "More" menu moved to left panel + Send Next Rift button | ✅ Shipped v5.3 | — | — | User-requested reorg: the More menu grid (Prestige/Shop/Auto/Artifacts/Rifts/Awards/Stats/Options/Maps) moved from the right panel to the left panel, under Build Towers — the right panel now holds only Hero and Economy/Send Units. Added a "Send Next Rift" button directly in that block, showing the same locked (🔒 pre-T5)/in-progress/recharging-with-live-timer/ready states as the button inside the Rifts modal (shared `updateRiftButton()`, now takes an optional label) |
| **Screen-shake / juice toggle** | 💡 Idea | 🟢 Small | 🟢 Low | If/when any camera-shake or flash-on-hit juice gets added, ship the off-switch in the same PR, not later |
| **Localization (i18n)** | 💡 Idea | 🔴 Large | 🟡 Medium | All strings are hardcoded English literals inline across ~3,200 lines (toasts, tooltips, class blurbs, achievement text) — this is a real extraction project, not a small one, if ever prioritized |

---

## If picking up next
Roughly cheapest-and-safest → biggest, independent of category:
1. **Playtest the v5.2 pacing calibration** — the math/simulation proves patience now beats greed, but "lands at 2-3 real hours" is still a simulation-derived estimate, not confirmed against real play. Worth a real session (or two) to check, and re-tune `GAIN_EXPONENT`/`MOMENTUM_CAP`/`MOMENTUM_HALFLIFE` (all live-tunable `let`s) if it's noticeably off.
2. **Custom map mode** — now that v3.16's waypoint system exists, a map editor is the natural next step for map variety.
3. Everything under **Large Scale Additions** involving a backend (cloud save, co-op) — hold until there's a concrete reason to take on server infrastructure; today's client-only architecture is a feature (zero hosting cost, works offline, trivial to ship as a single file).
