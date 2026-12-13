// bots.js — automated playtesting bots + invariant checker for Line Tower Idle.
//
// Load it in the SAME page as linetd.html (it relies on the game's own global
// functions/state — G, tick, ascend, etc. — it does not reimplement any game logic).
// Two ways to load it:
//   1. Open linetd.html?bots=1 — a tiny loader in linetd.html fetches this file automatically.
//   2. Paste this file's contents into the devtools console while linetd.html is open.
//
// Then, from the console:
//   LTI_BOTS.runBot("rusher", { steps: 2000 })       // one bot
//   LTI_BOTS.runBotSuite()                            // all bots, default settings
//   LTI_BOTS.runBotSuite(["hoarder","fuzzer"])         // a subset
//
// Safety: each run operates on a throwaway `G` (swapped back afterward) and backs up/
// restores the real localStorage save around it, so running bots never touches your
// actual save file even though bots call the real save()/load() for round-trip checks.

(function () {
  "use strict";
  if (typeof G === "undefined" || typeof tick !== "function") {
    console.error("[bots] must be loaded after linetd.html's game script — G/tick aren't defined yet.");
    return;
  }

  // ---------- harness plumbing ----------
  let _origToast = null;
  function silenceToast() { if (!_origToast) { _origToast = window.toast; window.toast = function () {}; } }
  function restoreToast() { if (_origToast) { window.toast = _origToast; _origToast = null; } }

  function emptyBuildCell() {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        if (isPathBlocked(c, r)) continue;
        if (!G.towers[c + "," + r]) return { c, r };
      }
    }
    return null;
  }
  function buildOneOf(type) {
    const cell = emptyBuildCell();
    if (!cell) return false;
    return doBuildTowerAt(type, cell.c, cell.r);
  }
  // build a few starter towers so combat/income actually happens; safe to call every
  // step — it's a no-op once towers exist or the board/gold runs out.
  function ensureStarterTowers(type) {
    if (Object.keys(G.towers).length >= 3) return;
    for (let i = 0; i < 3; i++) {
      if (G.gold < towerCost(type)) break;
      if (!buildOneOf(type)) break;
    }
  }
  // keep building well past the "starter" count — for bots that need real DPS (e.g. to
  // actually kill a rift boss instead of just letting it leak past a token defense)
  function ensureManyTowers(type, minCount) {
    while (Object.keys(G.towers).length < minCount && G.gold >= towerCost(type)) {
      if (!buildOneOf(type)) break;
    }
  }
  // one of each base tower type, for bots that want build-diversity coverage
  function ensureOneOfEachBaseTower() {
    for (const type of TOWER_ORDER) {
      if (!Object.keys(G.towers).some((k) => G.towers[k].type === type) && G.gold >= towerCost(type) * 1.5) {
        buildOneOf(type);
      }
    }
  }
  function tryUnlockAutomation(excludeIds) {
    excludeIds = excludeIds || [];
    for (const id in AUTOMATIONS) {
      if (excludeIds.indexOf(id) !== -1) continue;
      if (!autoUnlocked(id)) unlockAutomation(id);
    }
  }
  // ascend to whatever's reachable, no archetype preference
  function tryAscendGreedy() {
    const nextIds = heroDef().next || [];
    for (const id of nextIds) if (canAscend(id)) { ascend(id); return id; }
    return null;
  }
  // ascend only within one archetype lineage (uses archetypeOf(), same helper the
  // Constellation Board's cleave/splash split relies on)
  function tryAscendLocked(archetype) {
    const nextIds = heroDef().next || [];
    for (const id of nextIds) {
      if (archetypeOf(id) !== archetype) continue;
      if (canAscend(id)) { ascend(id); return id; }
    }
    return null;
  }
  // deepest-available prestige first; each function already no-ops internally if
  // pending gain < 1, so it's safe to call all three blindly every step
  function tryPrestigeChain() { doAscendBeyond(); doTranscend(); doPrestige(); }
  function trySpendShop(shop, currency) {
    for (const id in shop) {
      if (shop[id].max !== undefined && shopLv(id) >= shop[id].max) continue;
      if (canPay(currency, shopCost(shop, id))) buyShopItem(shop, id);
    }
  }
  function trySpendConstellation(ids) {
    for (const id of ids) {
      const c = CONSTELLATION[id];
      if (canPay(c.currency, constCost(id))) buyConstellation(id);
    }
  }
  const CONST_IDS = {
    warrior: ["emberCleave", "emberBossbonus", "emberBleed", "emberHeal"],
    mage: ["arcaneSplash", "arcaneBurn", "arcaneChainDmg", "arcaneChainJumps"],
    archer: ["verdantCrit", "verdantCritDmg", "verdantPierce", "verdantSpeed"],
  };
  const ALL_CONST_IDS = [].concat(CONST_IDS.warrior, CONST_IDS.mage, CONST_IDS.archer);

  // ---------- invariant checker ----------
  function scanForBadNumbers(obj, path, out, seen) {
    if (obj === null || typeof obj !== "object") return;
    if (seen.has(obj)) return;
    seen.add(obj);
    for (const k in obj) {
      if (!Object.prototype.hasOwnProperty.call(obj, k)) continue;
      const v = obj[k];
      if (typeof v === "number" && !isFinite(v)) out.push(path + "." + k + " = " + v);
      else if (typeof v === "object" && v !== null) scanForBadNumbers(v, path + "." + k, out, seen);
    }
  }
  // v5.0: guards against the currency-overflow bug (raw stored numbers going non-finite,
  // e.g. G.gold = Infinity) and separately, fmt() leaking that (or its own too-short unit
  // table) into a displayed string like "InfinitySp" or raw JS scientific notation. These
  // are two different failure layers — a fixed formula can still feed a broken formatter,
  // and vice versa — so both get their own check.
  function checkFiniteDisplays() {
    const problems = [];
    const checks = {
      "fmt(gold)": fmt(G.gold), "fmt(essence)": fmt(G.essence), "fmt(aether)": fmt(G.aether || 0),
      "fmt(astral)": fmt(G.astral || 0),
      "fmt(essenceBonus%)": fmt((essenceBonus() + astralDmgBonus()) * 100),
      "fmt(aetherGoldBonus%)": fmt(aetherGoldBonus() * 100),
      "fmt(pendingEssence)": fmt(pendingEssence()), "fmt(pendingAether)": fmt(pendingAether()),
      "fmt(pendingAstral)": fmt(pendingAstral()),
    };
    for (const k in checks) {
      if (/Infinity|NaN/.test(checks[k])) problems.push(k + ' rendered as "' + checks[k] + '"');
    }
    return problems;
  }
  function checkInvariants() {
    const problems = [];
    for (const cur in CURRENCIES) {
      if ((G[cur] || 0) < 0) problems.push("negative currency " + cur + " = " + G[cur]);
    }
    if (G.gold < 0) problems.push("negative gold = " + G.gold);
    if (G.lives < 0) problems.push("negative lives = " + G.lives);
    if (G.wave < 1) problems.push("wave < 1: " + G.wave);
    if (!CLASS_TREE[G.heroClass]) problems.push("heroClass points to unknown class: " + G.heroClass);
    const badNums = [];
    scanForBadNumbers(G, "G", badNums, new Set());
    problems.push(...badNums);
    problems.push(...checkFiniteDisplays());
    return problems;
  }
  // exactly the class of bug the heroTierStartLevel migration fix targeted: compare
  // G before/after a real save()+load() cycle, field by field.
  function checkSaveLoadRoundTrip() {
    const before = JSON.parse(JSON.stringify(G));
    save();
    const ok = load(before.mapId || "straight");
    if (!ok) return ["load() returned false right after save()"];
    // load() deliberately rebuilds transient per-tower fields (t.cd = 0) and save()
    // deliberately bumps lastSeen — normalize both before comparing so those expected
    // mutations don't drown out real mismatches.
    const ROUNDTRIP_IGNORE = ["lastSeen"];
    function normalize(state) {
      const clone = JSON.parse(JSON.stringify(state));
      for (const f of ROUNDTRIP_IGNORE) delete clone[f];
      for (const k in clone.towers || {}) clone.towers[k].cd = 0;
      return clone;
    }
    const beforeN = normalize(before), afterN = normalize(G);
    const problems = [];
    for (const k in beforeN) {
      if (JSON.stringify(beforeN[k]) !== JSON.stringify(afterN[k])) {
        problems.push("save/load mismatch on G." + k + ": " + JSON.stringify(beforeN[k]) + " -> " + JSON.stringify(afterN[k]));
      }
    }
    return problems;
  }

  // true once the hero's level already clears the mastery gate for the next in-lineage
  // ascend but the flat currency cost isn't affordable yet — i.e. the ONLY thing blocking
  // ascension right now is a gold/essence/aether/astral balance that needs a few more steps
  // to accumulate. Used to make maxUpgradeHero()/tryPrestigeChain() back off in that window
  // instead of draining/wiping the exact balance the bot is trying to save up (see the v5.38
  // audit finding: without this, maxUpgradeHero() spends every spare coin on cheap level-ups
  // and tryPrestigeChain() Rebuilds (wiping gold to its post-reset floor) on nearly every
  // step, so a specialist bot's gold balance never survives long enough to clear a flat
  // ascend cost — it can meet the level gate in the first few hundred steps and then never
  // actually ascend for the rest of a 5000-step run).
  function savingForAscend(archetype) {
    const nextIds = heroDef().next || [];
    for (const id of nextIds) {
      if (archetypeOf(id) !== archetype) continue;
      const node = CLASS_TREE[id];
      if (!node) continue;
      if ((G.heroLevel || 0) >= effectiveMastery(node) && !canPay(node.ascend.currency, effectiveAscendCost(node))) return true;
    }
    return false;
  }
  // ---------- bots ----------
  function makeSpecialist(archetype) {
    return {
      desc: "Commits to the " + archetype + " lineage to its T5 capstone; spends only " + archetype + " Constellation shards.",
      init() { ensureStarterTowers("arrow"); },
      step() {
        ensureStarterTowers("arrow");
        const saving = savingForAscend(archetype);
        // tower upgrades are the OTHER thing competing for the same gold an unaffordable
        // ascend needs — maxAllTowers() buys the cheapest available path every step, same
        // greed problem maxUpgradeHero() had, so it backs off too while saving
        if (!saving) maxAllTowers(true);
        if (!saving) maxUpgradeHero();
        tryAscendLocked(archetype);
        if (!saving) tryPrestigeChain();
        // Auto-Upgrade Hero / Auto-Upgrade Towers / Auto-Fill Tower auto-enable the instant
        // they're unlocked (see unlockAutomation()) and then spend gold every tick from
        // inside tick() itself, completely bypassing the gates above — suspend them while
        // saving for an ascend for the same reason, re-enabling once the save either lands
        // or the level gate resets (e.g. after a Transcend) and normal spending resumes
        if (G.automationsOn) {
          if (saving) { G.automationsOn.autoHero = false; G.automationsOn.autoTowers = false; G.automationsOn.autoFill = false; }
          else if (G.automationsUnlocked) {
            if (G.automationsUnlocked.autoHero) G.automationsOn.autoHero = true;
            if (G.automationsUnlocked.autoTowers) G.automationsOn.autoTowers = true;
            if (G.automationsUnlocked.autoFill) G.automationsOn.autoFill = true;
          }
        }
        tryUnlockAutomation();
        trySpendShop(ESSENCE_SHOP, "essence");
        trySpendShop(AETHER_SHOP, "aether");
        trySpendConstellation(CONST_IDS[archetype]);
        if (riftReady()) triggerRift();
      },
    };
  }

  const BOTS = {
    rusher: {
      desc: "Rushes every prestige tier ASAP; minimal tower/automation investment.",
      init() { ensureStarterTowers("arrow"); },
      step() {
        ensureStarterTowers("arrow");
        maxUpgradeHero();
        tryAscendGreedy();
        tryPrestigeChain();
      },
    },
    hoarder: {
      desc: "Never ascends or prestiges; pours everything into gold-tier hero level and tower upgrades in one long run.",
      init() { ensureStarterTowers("arrow"); ensureOneOfEachBaseTower(); },
      step() {
        ensureOneOfEachBaseTower();
        maxAllTowers(true);
        maxUpgradeHero();
        // deliberately no ascend(), no prestige — this is the "never resets" edge case
      },
    },
    artifactCollector: {
      desc: "Holds all 12 artifacts (random rolls and levels) through a long no-prestige run, so every always-on artifact effect (v7.2) runs under the invariant and save/load checks.",
      init() {
        ensureStarterTowers("arrow"); ensureOneOfEachBaseTower();
        G.artifacts = {}; G.artifactLevels = {};
        for (const id in ARTIFACT_INFO) {
          G.artifacts[id] = { dmg: 2 + Math.random() * 6, bonus: 2 + Math.random() * 6 };
          G.artifactLevels[id] = Math.floor(Math.random() * 12);
        }
      },
      step() {
        ensureOneOfEachBaseTower();
        maxAllTowers(true);
        maxUpgradeHero();
      },
    },
    warriorSpecialist: makeSpecialist("warrior"),
    mageSpecialist: makeSpecialist("mage"),
    archerSpecialist: makeSpecialist("archer"),
    automationMax: {
      desc: "Unlocks every automation immediately (including an aggressive Auto-Rebuild threshold) and mostly hands off.",
      init() { ensureStarterTowers("arrow"); tryUnlockAutomation(); },
      step() {
        ensureStarterTowers("arrow");
        tryUnlockAutomation();
        if (autoUnlocked("autoRebuild") && !(G.autoRebuildThreshold > 0)) setAutoRebuildThreshold(5);
        tryAscendGreedy(); // automation doesn't choose classes — still a manual decision
      },
    },
    resetCycler: {
      desc: "Does everything, aggressively, every step — the maximal-coverage generalist.",
      init() { ensureStarterTowers("arrow"); },
      step() {
        ensureStarterTowers("arrow");
        maxAllTowers(true);
        maxUpgradeHero();
        tryAscendGreedy();
        tryPrestigeChain();
        tryUnlockAutomation();
        trySpendShop(ESSENCE_SHOP, "essence");
        trySpendShop(AETHER_SHOP, "aether");
        trySpendConstellation(ALL_CONST_IDS);
        if (riftReady()) triggerRift();
      },
    },
    riftFarmer: {
      desc: "Fires every rift the instant it's off cooldown once tier-5 is reached; otherwise plays generically. Holds off prestiging while a rift boss is alive so it actually gets a chance to die and drop its shard.",
      init() { ensureStarterTowers("arrow"); },
      step() {
        // a token 3-tower defense can't out-DPS a rift boss before it leaks — build a
        // real wall so it actually has a chance to die and drop its shard
        ensureManyTowers("arrow", 12);
        maxAllTowers(true);
        maxUpgradeHero();
        tryAscendGreedy();
        // a reset wipes the board mid-fight, so a rift boss would never die and drop
        // its shard — hold off prestiging until the fight resolves one way or another
        if (!creeps.some((c) => c.rift)) tryPrestigeChain();
        tryUnlockAutomation();
        trySpendConstellation(ALL_CONST_IDS);
        if (riftReady()) triggerRift();
      },
    },
    overflowStress: {
      desc: "Force-feeds near-float64-max amounts through the real addGold()/earn() paths every step, plus adversarial Infinity/NaN calls, to stress-test the v5.0 overflow guards (softCap, finite-guards, clampGain, fmt()) well past anything normal play could produce.",
      init() { ensureStarterTowers("arrow"); },
      step() {
        ensureStarterTowers("arrow");
        // organic-shaped stress: push every lifetime total toward float64's real ~1.8e308
        // ceiling through the SAME guarded functions normal play uses (addGold/earn), not by
        // poking G directly — this is what actually broke pre-v5.0 given enough real hours,
        // just compressed into steps instead of 78 hours of ticks
        addGold(1e307);
        earn("essence", 1e307);
        earn("aether", 1e307);
        earn("astral", 1e307);
        maxAllTowers(true);
        maxUpgradeHero();
        tryAscendGreedy();
        tryPrestigeChain(); // exercises pendingEssence/pendingAether/pendingAstral + doPrestige/doTranscend/doAscendBeyond directly against the inflated totals
        // adversarial direct calls: a stray Infinity/NaN from some OTHER bug should still be
        // a no-op here, not just "growth stays bounded under normal-shaped input"
        if (Math.random() < 0.5) addGold(Infinity);
        if (Math.random() < 0.5) addGold(-Infinity);
        if (Math.random() < 0.5) addGold(NaN);
        if (Math.random() < 0.5) earn("essence", NaN);
        if (Math.random() < 0.5) earn("aether", Infinity);
        if (Math.random() < 0.5) earn("astral", NaN);
      },
    },
    fuzzer: {
      desc: "Mixes intentionally-invalid calls (bad ids, out-of-range cells, unaffordable spends) with normal play to shake out unguarded edge cases.",
      init() { ensureStarterTowers("arrow"); },
      step() {
        ascend("novice");
        ascend("__nonexistent__");
        pay("gold", 1e18);
        selectedCell = { c: 9999, r: 9999 };
        upgradePath(0);
        selectedCell = null;
        doBuildTowerAt("arrow", -5, -5);
        doBuildTowerAt("arrow", 9999, 9999);
        toggleAutomation("autoRebuild");
        buyShopItem(ESSENCE_SHOP, "crit");
        triggerRift();
        ensureStarterTowers("arrow");
        if (Math.random() < 0.3) tryAscendGreedy();
        if (Math.random() < 0.3) tryPrestigeChain();
        if (Math.random() < 0.3) maxAllTowers(true);
      },
    },
  };

  // ---------- runner ----------
  function runBot(name, opts) {
    opts = opts || {};
    const steps = opts.steps || 3000;
    const ticksPerStep = opts.ticksPerStep || 50;
    const dt = opts.dt || 0.1;
    const checkEvery = opts.checkEvery || 20;
    const roundTripEvery = opts.roundTripEvery || 200;

    const bot = BOTS[name];
    if (!bot) throw new Error("unknown bot: " + name + " (known: " + Object.keys(BOTS).join(", ") + ")");

    silenceToast();
    const prevG = G;
    const prevTitleScreenActive = titleScreenActive;
    // v3.17: saves are split into one account file + one file per map, instead of a single
    // SAVE_KEY blob — back up/restore all of them so a bot's save()/load() round-trip
    // checks never touch (or clobber) the real player's progress on any map.
    const backupKeys = [SAVE_KEY, ACCOUNT_KEY].concat(Object.keys(MAPS).map(mapSaveKey));
    const backups = {};
    for (const k of backupKeys) backups[k] = localStorage.getItem(k);
    G = freshState();
    titleScreenActive = false; // bots drive G directly, outside the title-screen flow
    const findings = [];
    try {
      if (bot.init) bot.init();
      for (let i = 0; i < steps; i++) {
        for (let t = 0; t < ticksPerStep; t++) tick(dt);
        try {
          bot.step(i);
        } catch (e) {
          findings.push({ step: i, type: "exception", detail: (e && e.message || String(e)) + "\n" + (e && e.stack || "") });
        }
        // checkAchievements() normally only runs inside updateTop(), which only the
        // rAF render loop calls — bots skip that loop entirely for speed, so it has to
        // be driven here instead or achievements would never fire during a bot run.
        checkAchievements();
        if (i % checkEvery === 0) {
          const problems = checkInvariants();
          if (problems.length) findings.push({ step: i, type: "invariant", detail: problems });
        }
        if (i % roundTripEvery === 0 && i > 0) {
          const rt = checkSaveLoadRoundTrip();
          if (rt.length) findings.push({ step: i, type: "save-load", detail: rt });
        }
      }
    } finally {
      restoreToast();
      for (const k of backupKeys) {
        if (backups[k] === null) localStorage.removeItem(k); else localStorage.setItem(k, backups[k]);
      }
      titleScreenActive = prevTitleScreenActive;
      const finalG = G;
      G = prevG;
      var _final = finalG; // exposed below before G is discarded
    }
    return {
      bot: name,
      desc: bot.desc,
      steps,
      findingsCount: findings.length,
      final: {
        wave: _final.wave, gold: Math.round(_final.gold),
        heroClass: _final.heroClass, heroLevel: _final.heroLevel,
        essenceEarned: Math.round(_final.essenceEarned || 0), aetherEarned: Math.round(_final.aetherEarned || 0),
        astralEarned: Math.round(_final.astralEarned || 0),
        ember: _final.ember, arcane: _final.arcane, verdant: _final.verdant,
        rebuilds: _final.stats.rebuilds, transcends: _final.stats.transcends, ascendsBeyond: _final.stats.ascendsBeyond,
        towersBuilt: Object.keys(_final.towers).length, achievements: Object.keys(_final.achieved || {}).length,
      },
      findings: findings.slice(0, 50),
    };
  }

  // ---------- pacing simulation (v7.3) ----------
  // Plays a whole run the way a person roughly would and records the real milestone log
  // (checkMilestones() from the game), so results read like a playtester's copied log.
  // "Real" time = game time / the speed the player runs at; a player only acts at check-ins.
  // Bots act instantly with perfect information, so times are a LOWER BOUND for a human —
  // the comparisons between variants are the useful part, not the absolute numbers.
  //   cfg: { map, difficulty, archetype, prestige: "greedy"|"patient", checkEvery (real s),
  //          speed: "max"|number, towerCap, maxRealSec, dt, seed }
  const BASE_MIX = ["arrow", "cannon", "frost", "tesla", "venom", "sniper", "harpoon", "siegebreaker", "inferno"];
  function pacerBuild(arch, cap) {
    const mine = (t) => archetypeOf(TOWER_TO_CLASS[t]) === arch;
    const classTowers = Object.keys(TOWER_TO_CLASS).filter((t) => G.towersUnlocked && G.towersUnlocked[t] && mine(t) && TOWER_TYPES[t]);
    const onBoard = (t) => Object.keys(G.towers).filter((k) => G.towers[k].type === t).length;
    // a newly unlocked class tower replaces the cheapest base tower once the board is full
    for (const t of classTowers) {
      if (onBoard(t) > 0 || G.gold < towerCost(t)) continue;
      if (Object.keys(G.towers).length >= cap) {
        const base = Object.keys(G.towers).filter((k) => BASE_MIX.includes(G.towers[k].type));
        if (!base.length) break;
        const [c, r] = base[0].split(",").map(Number);
        sellTowerAt(c, r);
      }
      buildOneOf(t);
    }
    // otherwise fill up with a spread of base towers (least-built type first)
    while (Object.keys(G.towers).length < cap) {
      const t = BASE_MIX.slice().sort((a, b) => onBoard(a) - onBoard(b))[0];
      if (G.gold < towerCost(t) || !buildOneOf(t)) break;
    }
  }
  // greedy: reset the instant any gain exists (the known-degenerate strategy).
  // wall:   reset only once the run has stalled — the base fell 3+ times in the last 2 real
  //         minutes — into the deepest layer whose gain is at least half of what's banked
  //         there already (how a player actually decides: "I've hit the wall, cash out").
  // patient: same as wall, but also waits 10 game-minutes into a run (the v5.2 momentum bonus).
  function pacerPrestige(policy, st, real) {
    if (policy === "greedy") { tryPrestigeChain(); return; }
    // stalled = the base fell 3+ times in the last 2 minutes, OR this run hasn't beaten its best wave
    // in 10 minutes (with the 80% fall setback, falls spread out and the first signal alone can
    // miss a wall a player has clearly been stuck at for hours)
    while (st.falls.length && real - st.falls[0] > 120) st.falls.shift();
    if (G.wave > (st.runBest || 0)) { st.runBest = G.wave; st.lastImprove = real; }
    const stalled = st.falls.length >= 3 || real - (st.lastImprove || 0) >= 600;
    if (!stalled) return;
    if (policy === "patient" && (G.runElapsed || 0) < 600) return;
    const worth = (pending, banked) => pending >= Math.max(1, 0.5 * (banked || 0));
    // goal: a player working toward Tier 5 only takes the layer that buys their NEXT step —
    // Aether pays for Tier 4, so Transcend once the hero is Tier 3; Astral pays for Tier 5, so
    // Ascend Beyond once Tier 4 has been reached. (wall/patient take any layer that's "worth it",
    // which wiped the aether for Tier 4 every ~15 minutes and never got past Tier 3.)
    const tier = (CLASS_TREE[G.heroClass] && CLASS_TREE[G.heroClass].tier) || 1;
    const allowAstral = policy !== "goal" || tier >= 4; // current tier, not "ever reached": an early
    // reset after a first T4 wiped the essence being saved for the next T3 and stalled for hours
    const allowAether = policy !== "goal" || tier >= 3;
    let did = false;
    if (allowAstral && worth(pendingAstral(), G.astralEarned)) { doAscendBeyond(); did = true; }
    else if (allowAether && worth(pendingAether(), G.aetherEarned)) { doTranscend(); did = true; }
    else if (worth(pendingEssence(), G.essenceEarned)) { doPrestige(); did = true; }
    if (did) { st.falls = []; st.runBest = 0; st.lastImprove = real; }
  }
  function pacerAct(cfg, st, real) {
    const arch = cfg.archetype;
    const saving = savingForAscend(arch);
    tryAscendLocked(arch);
    if (!saving) { pacerBuild(arch, cfg.towerCap); maxAllTowers(true); maxUpgradeHero(); }
    if (G.automationsOn && G.automationsUnlocked) {
      for (const id of ["autoHero", "autoTowers", "autoFill"]) if (G.automationsUnlocked[id]) G.automationsOn[id] = !saving;
    }
    // while saving for an ascend, don't spend the currencies it costs on the shop or automations —
    // spending every essence on the shop each check-in starved the T3 ascend for hours
    if (!saving) {
      tryUnlockAutomation(["autoRebuild"]); // prestige timing is the thing being tested; keep it manual
      trySpendShop(ESSENCE_SHOP, "essence");
      trySpendShop(AETHER_SHOP, "aether");
      trySpendConstellation(CONST_IDS[arch]);
    }
    // the post-Tier-5 ladder: summon the Oblivion as soon as it unlocks, otherwise climb rift tiers
    // Auto-Rift would take every cooldown, so it is paused while the Oblivion is unlocked but unbeaten
    const wantOblivion = !cfg.untilMax && typeof oblivionUnlocked === "function" && oblivionUnlocked() && !G.capstoneWins;
    if (G.automationsOn && G.automationsUnlocked && G.automationsUnlocked.autoRift) G.automationsOn.autoRift = !wantOblivion;
    if (wantOblivion && riftReady()) summonOblivion();
    else if (typeof riftReady === "function" && riftReady()) triggerRift();
    // prestige is NOT gated on saving: a T3+ ascend costs essence/aether/astral, which only
    // prestige produces — gating it deadlocked the first version of this bot
    pacerPrestige(cfg.prestige, st, real);
  }
  // A run advances in short chunks (stepPacing), swapping the simulated game state in and out
  // of the page's globals around each chunk, so the page stays responsive and long runs can be
  // polled instead of blocking the tab. runPacingQueue() drives a list of runs in the background.
  function startPacing(cfg) {
    cfg = Object.assign({ map: "straight", difficulty: "normal", archetype: "warrior", prestige: "wall",
      checkEvery: 5, speed: "max", towerCap: 12, maxRealSec: 4 * 3600, dt: 0.2, seed: 1 }, cfg);
    let a = cfg.seed >>> 0;
    const rng = () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const job = { cfg, rng, real: 0, nextAct: 0, ticks: 0, lastFalls: 0, st: { falls: [] }, cpuMs: 0, done: false,
      sim: { G: null, creeps: [], shots: [], floats: [], bags: [], entities: [] } };
    withSim(job, () => {
      G = freshState(); G.mapId = cfg.map; G.difficulty = cfg.difficulty; G.autoPauseOnFail = false;
      creeps = []; shots = []; floats = []; bags = []; entities = [];
      startWave();
    });
    return job;
  }
  // swap the job's simulated world into the page globals, run fn, swap the real world back
  function withSim(job, fn) {
    const real = { G, creeps, shots, floats, bags, entities, title: titleScreenActive, random: Math.random, speed: gameSpeed, saveDisabled };
    silenceToast();
    try {
      saveDisabled = true; // a simulated run must never touch real saves
      titleScreenActive = false; Math.random = job.rng;
      if (job.sim.G) ({ G, creeps, shots, floats, bags, entities } = job.sim);
      fn();
    } finally {
      job.sim = { G, creeps, shots, floats, bags, entities };
      G = real.G; creeps = real.creeps; shots = real.shots; floats = real.floats; bags = real.bags; entities = real.entities;
      titleScreenActive = real.title; Math.random = real.random; gameSpeed = real.speed; saveDisabled = real.saveDisabled;
      restoreToast();
    }
  }
  function stepPacing(job, budgetMs) {
    if (job.done) return true;
    const t0 = performance.now(), cfg = job.cfg;
    withSim(job, () => {
      // cfg.endgame: keep going past Tier 5 until the Oblivion falls (rift ladder pacing, v7.6)
      const finished = () => cfg.untilMax ? false : cfg.endgame ? G.stats.milestones.oblivion : G.stats.milestones.ascendBeyond && G.stats.milestones.tier5;
      while (performance.now() - t0 < budgetMs) {
        if (job.real >= cfg.maxRealSec || finished()) { job.done = true; break; }
        const speed = cfg.speed === "max" ? maxSpeed() : cfg.speed;
        gameSpeed = speed; // speedGoldMult() reads it
        // coarser steps at extreme speeds so a runaway run (see findings in CHANGELOG v7.3) can
        // still be simulated; at normal speeds (≤10×) this is the configured dt
        const dt = Math.min(2, cfg.dt * Math.max(1, speed / 10));
        tick(dt); job.ticks++;
        job.real += dt / speed;
        if (G.stats.baseFalls > job.lastFalls) { job.st.falls.push(job.real); job.lastFalls = G.stats.baseFalls; }
        if (job.real >= job.nextAct) { pacerAct(cfg, job.st, job.real); job.nextAct = job.real + cfg.checkEvery; }
        G.stats.activeSec = job.real; // the milestone log's "active play" = simulated real time
        checkMilestones();
      }
    });
    job.cpuMs += performance.now() - t0;
    return job.done;
  }
  function pacingSummary(job) {
    const g = job.sim.G, ms = {};
    for (const m of MILESTONES) { const r = g.stats.milestones[m.id]; ms[m.id] = r ? Math.round(r.active / 60) : null; }
    return { cfg: job.cfg, minutesTo: ms, ranMinutes: Math.round(job.real / 60), finalHero: g.heroClass, peakWave: g.stats.bestWave,
      rebuilds: g.stats.rebuilds, transcends: g.stats.transcends, ascendsBeyond: g.stats.ascendsBeyond,
      artifacts: Object.keys(g.artifacts || {}).length, ticks: job.ticks, cpuSec: Math.round(job.cpuMs / 1000), done: job.done };
  }
  // blocking convenience for short runs
  function runPacing(cfg) { const job = startPacing(cfg); while (!stepPacing(job, 1e9)); return pacingSummary(job); }
  // background driver: runs each config in ~150ms slices; poll LTI_BOTS.pacing for progress
  const pacing = { queue: [], results: [], current: null, progress: null };
  // MessageChannel rather than setTimeout: a hidden tab throttles chained timers to as little
  // as one per minute, which would stall a long run; message events aren't throttled
  const pacingChan = new MessageChannel();
  const soon = (fn) => { pacingChan.port1.onmessage = () => fn(); pacingChan.port2.postMessage(0); };
  function runPacingQueue(cfgs) {
    pacing.queue.push(...cfgs);
    if (pacing.current) return pacing;
    const slice = () => {
      if (!pacing.current) {
        const cfg = pacing.queue.shift();
        if (!cfg) { pacing.progress = null; return; }
        pacing.current = startPacing(cfg);
      }
      const job = pacing.current;
      let finished;
      try { finished = stepPacing(job, 150); }
      catch (e) { pacing.results.push({ cfg: job.cfg, error: String(e && e.stack || e).slice(0, 400) }); pacing.current = null; soon(slice); return; }
      pacing.progress = { cfg: job.cfg, simMinutes: Math.round(job.real / 60), queued: pacing.queue.length };
      if (finished) { pacing.results.push(pacingSummary(job)); pacing.current = null; }
      soon(slice);
    };
    soon(slice);
    return pacing;
  }

  function runBotSuite(names, opts) {
    names = names || Object.keys(BOTS);
    const results = {};
    for (const n of names) {
      console.log("[bots] running " + n + "...");
      results[n] = runBot(n, opts);
      console.log("[bots] " + n + " done: " + results[n].findingsCount + " findings, final wave " + results[n].final.wave);
    }
    return results;
  }

  window.LTI_BOTS = { BOTS, runBot, runBotSuite, runPacing, runPacingQueue, pacing, startPacing, stepPacing, pacingSummary, withSim, checkInvariants, checkSaveLoadRoundTrip, checkFiniteDisplays };
  console.log('[bots] loaded. Try: LTI_BOTS.runBot("rusher", {steps: 2000}) or LTI_BOTS.runBotSuite()');
})();
