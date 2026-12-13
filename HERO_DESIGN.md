# Hero Classes & Nested Currencies — Design Spec

Design for the Line Tower Idle hero/clicker progression. Captured 2026-07-08.
Not fully built yet — this is the plan. See phased build order at the bottom.

## Nested currencies
Each layer is earned by "completing" the loop below it, and multiplies that loop.

```
GOLD ──grind a run──▶ ESSENCE ──grind many runs──▶ AETHER
 (towers, hero,        (tier-3 ascension,           (tier-4 ascension,
  sends, tier-2)        essence tree, +% bonus)      "Transcend" prestige)
```

- **Gold** — moment-to-moment run currency. Source: kills, income, gold bags. Sink: towers, hero upgrades, sends, lives, **tier-2 class**.
- **Essence** — meta currency. Source: Rebuild prestige, essence bags. Sink: permanent +3% dmg/income bonus, **tier-3 class ascension**.
  - DECISION: split into `essenceEarned` (drives the % bonus, never spent) and `essence` (spendable balance). Preserves today's bonus while making essence a real currency.
- **Aether** — meta-meta currency. Source: a new **"Transcend"** prestige (resets essence layer, mirrors how Rebuild resets gold). Sink: **tier-4 class ascension**, future aether tree.

### Tier-scaled hero leveling (v1.19)
You level a class with the currency you paid to ENTER its tier, so each currency
is a *sustained* sink, not just a one-time ascension cost:
- T1–2 → level with **gold** (`25·1.35^lv`)
- T3 → level with **essence** (`ceil(3·1.12^(lv−15))`)
- T4 → level with **aether** (`ceil(1·1.15^(lv−25))`)
`heroUpgradeCurrency()` picks the currency from `heroDef().tier`; costs are placeholders to tune.

### Uniform currency interface (build first)
Never hardcode `G.gold -=`. Route everything through:
```js
const CURRENCIES = { gold:{...}, essence:{...}, aether:{...} };
bal(cur) / canPay(cur,n) / pay(cur,n) / earn(cur,n)
```
Then any cost is just `{ currency, cost }` and the same code works for every layer.

## Class tree (22 classes, 4 tiers)
Full `CLASS_TREE` object lives in the game code. Shape:
```
Novice 👊
├─ Warrior ⚔️ (gold) ─┬─ Knight 🛡️ (ess) ─┬─ Templar ✝️ (aeth)
│                     │                    └─ Crusader ⚜️
│                     └─ Berserker 🪓 ─────┬─ Warlord 🏰
│                                          └─ Ravager 🩸
├─ Mage 🪄 (gold) ────┬─ Elementalist ❄️ ─┬─ Archmage 🌌
│                     │                    └─ Stormcaller ⚡
│                     └─ Warlock 💀 ───────┬─ Necromancer ☠️
│                                          └─ Demonologist 👹
└─ Archer 🏹 (gold) ──┬─ Ranger 🎯 ────────┬─ Sharpshooter 💥
                      │                    └─ Beastmaster 🐺
                      └─ Trapper 🪤 ───────┬─ Saboteur 💣
                                           └─ Warden 🧊
```
Ascension gate: `mastery` (hero upgrade levels) + pay the tier's currency. Gates 5 → 15 → 25; costs 250 gold → 8 essence → 2 aether (placeholders).

## Trait engine — the systems that make classes unique
Base combat only knows `dmg`, `rate`, `aoe`. Signature mechanics are data-driven
traits dispatched by a handler. New runtime systems required:

### A. Creep status effects (DoT + control)
Add to each creep: `cr.dots = [{ dps, t, color }]` (stacking) and reuse existing
`slowT/slowAmt`. Applied per tick in `updateCombat`; DoT damage counts toward kills.
- **bleed** (physical DoT, stacks) — Berserker, Ravager
- **burn** (fire DoT + area) — Elementalist, Archmage
- **curse/plague** (magic DoT; plague spreads to nearby creeps on death) — Warlock, Necromancer, Crusader

### B. Lane entities (new `entities[]` array)
Generic friendly objects living in the lane, drawn + updated each tick.
- **trap** `{x, dmg, radius, charges, life}` — armed tile; a creep passing within
  radius takes dmg and consumes a charge. Trapper drops them on a cooldown.
  - Saboteur = explosive (AoE) traps; Warden = freezing traps (apply strong slow).
- **minion** `{x, hp, dmg, cd, life}` — friendly unit standing in the lane that
  auto-attacks the nearest creep; expires or can be re-summoned. Warlock summons one;
  Necromancer several; Demonologist one strong "demon"; Beastmaster a roaming wolf.

### C. On-hit / on-attack modifiers (simple, no new entities)
- **cleave** → small `aoe` on a melee hit (Knight/Templar/Warlord)
- **pierce** → one shot hits the first N creeps in a line (Ranger, Sharpshooter)
- **chain** → bounces between nearby creeps like the Tesla tower (Stormcaller)
- **crit** → chance for ×mult damage (Sharpshooter)
- **execute** → bonus damage to low-HP creeps (Warrior)
- **bossbonus** → ×mult vs bosses (Crusader)
- **heal** → small chance to restore a life on hit (Knight rare, Templar often)

## Per-class signature (what makes each distinct)
| Class | Tier | Signature mechanic |
|---|---|---|
| Novice | 1 | Plain fist auto-attack |
| Warrior | 2 | Heavy single hit; **execute** bonus vs low-HP |
| Mage | 2 | **AoE** splash |
| Archer | 2 | Very fast single-target |
| Knight | 3 | **Cleave** + rare **heal-a-life** on hit |
| Berserker | 3 | **Bleed** stacks + very fast |
| Elementalist | 3 | **Burn** DoT over a big **AoE** |
| Warlock | 3 | Summons a **minion** in the lane + **curse** DoT |
| Ranger | 3 | **Pierces** several creeps in a line |
| Trapper | 3 | Drops **traps** in the lane that damage passers |
| Templar | 4 | Strong cleave + frequent **heal-a-life** |
| Crusader | 4 | **Boss-slayer** + holy DoT |
| Warlord | 4 | Ramping **cleave** rampage |
| Ravager | 4 | Heavy **bleed** + blistering speed |
| Archmage | 4 | Meteor-scale **AoE** + strong **burn** |
| Stormcaller | 4 | **Chain lightning** between creeps |
| Necromancer | 4 | Several **minions** + **plague** spread on death |
| Demonologist | 4 | One powerful **demon minion** + curse |
| Sharpshooter | 4 | **Crit** + **pierce** |
| Beastmaster | 4 | Roaming **wolf minion** companion |
| Saboteur | 4 | **Explosive traps** (AoE) |
| Warden | 4 | **Freezing traps** (area slow/freeze) |

## Phased build order
1. ✅ **Currency registry** (`CURRENCIES` + `bal/canPay/pay/earn`) — done v1.18.
2. ✅ **Split essence** into `essenceEarned` (bonus) vs spendable `essence` — done v1.18.
3. ✅ **CLASS_TREE data** + generic `canAscend()/ascend()` (replaced `branchHero`);
   tier 3 **stat-only** + tree UI + save migration — done v1.18.
   (Tier-4 data is present but gated behind aether, which isn't earnable yet.)
4. ✅ **Trait engine** — done v1.21. Creep DoT (bleed/burn/curse/plague), lane
   `entities[]` (traps: spike/bomb/frost; minions: warlock/necro/beastmaster/demon),
   and on-hit modifiers (crit, execute, bossbonus, pierce, chain, cleave, heal).
   All trait tokens are wired, so tier-4 signatures already work once reachable.
5. ✅ **Aether + "Transcend" prestige** — done v1.24. `pendingAether()` from lifetime
   essence (√(essenceEarned/50)); Transcend wipes the essence layer + hero → novice for
   aether. Aether = +10% dmg/income each (stacks multiplicatively w/ essence via `metaMult()`)
   and unlocks tier-4 (already coded). Topbar Aether stat + Transcend section added.
6. ✅ Balance pass (core) — done v1.25. **Fixed the transcend feel**: aether now
   ACCELERATES GOLD (+50% per aether, a production multiplier via `incomeMult()`)
   instead of a small parallel damage bonus. Essence powers damage (`dmgMult`), aether
   powers gold (`incomeMult`); combined with the wave-1 reset, Transcend is now a net
   win. Remaining numbers (DoT %s, trap/minion cadence, essence/aether cost curves) are
   left to playtest-driven tuning.
