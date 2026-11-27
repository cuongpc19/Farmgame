// Playtest bot (pt_*): one JS expression, run after pt_helpers.js with {"evalFile": "scripts/plans/pt_bot.js"}.
// A player who follows the green arrow: each sub-step it reads Game.arrowTarget() and walks there (Nav routes);
// when the arrow shows nothing it does what the quest card says (a sensible money loop). It closes dialogue by
// tapping, taps spotlit targets, buys / hires through the real sheet buttons. Every change is logged in __bot.log.
(() => {
  const g = __game;
  const pt = __pt;
  const S = g.debug.state();
  const V = g.player.pos.constructor;
  const kind = (i) => (i >= 30000 ? "oil" : i >= 20000 ? "ingot" : "mineral");
  const oreOf = (i) => Object.values(pt.ores).find((o) => o.mineralId === i || o.ingotId === i);
  const houseOfItem = (i) => (oreOf(i)?.category === "rock" ? g.furnace : g.forge);
  const hn = (h) => (h === g.furnace ? "MILL" : "FORGE");
  const bot = {
    on: true,
    log: [],
    sent: 0,
    key: "",
    path: [],
    pathGoal: null,
    pathAt: -99,
    uiAt: -99,
    lastT: g.time,
    lastPos: new V(),
    stillT: 0,
    sideT: 0,
    side: new V(),
    trayWait: 0,
    flags: {},
    counts: {},
    snaps: [],
    snapReq: null,
    stopAt: 1032,
    statusAt: 0,
    machineDone: false,
    mode: "harvest",
  };
  window.__bot = bot;
  const L = (s) => bot.log.push("t" + g.time.toFixed(1) + " " + s);
  bot.L = L;

  /* ---------- hooks: toasts, dialogue, pans, quest cards, spotlights, sheets ---------- */
  const toast0 = g.hud.toast.bind(g.hud);
  g.hud.toast = (m, ...a) => {
    L('TOAST "' + String(m).replace(/\n/g, " / ") + '"');
    return toast0(m, ...a);
  };
  const say0 = g.dialogue.say.bind(g.dialogue);
  g.dialogue.say = (sp, lines) => {
    L("DIALOGUE " + sp + ': "' + lines.join(" / ") + '"  [back ' + pt.back() + "]");
    return say0(sp, lines);
  };
  const cam0 = g.directCamera.bind(g);
  g.directCamera = (p) => {
    const was = g.lastPanAt;
    cam0(p);
    if (g.lastPanAt !== was) L("PAN -> " + pt.name(p) + "  [player " + pt.at() + ", back " + pt.back() + ", " + pt.cash() + "]");
  };
  const qd0 = g.hud.questDone.bind(g.hud);
  g.hud.questDone = (r) => {
    L("QUEST DONE (next " + pt.quest() + ") reward " + JSON.stringify(r));
    return qd0(r);
  };
  const spot0 = g.spot.show.bind(g.spot);
  g.spot.show = (el, o) => {
    L("SPOTLIGHT on ." + String(el.className).split(" ")[0] + (o?.hint ? ' hint "' + o.hint + '"' : ""));
    return spot0(el, o);
  };
  for (const [nm, sh] of [["UPGRADE sheet", g.upgradePanel], ["JOB BOARD", g.workersPanel], ["FARMHANDS sheet", g.workerMgmt], ["SHOP sheet", g.shopPanel], ["EQUIP sheet", g.equipPanel]]) {
    if (!sh) continue;
    const o0 = sh.open.bind(sh);
    sh.open = (...a) => {
      L("OPEN " + nm + "  [quest " + pt.quest() + ", back " + pt.back() + ", " + pt.cash() + "]");
      return o0(...a);
    };
  }

  /* ---------- helpers ---------- */
  const me = () => g.controlled();
  const stop = () => {
    bot.steering = false;
    g.input.vec.x = 0;
    g.input.vec.y = 0;
    g.input.active = false;
  };
  const tapAt = (el) => {
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const target = document.elementFromPoint(x, y) || el;
    const o = { bubbles: true, clientX: x, clientY: y, pointerId: 1, isPrimary: true };
    target.dispatchEvent(new PointerEvent("pointerdown", o));
    target.dispatchEvent(new PointerEvent("pointerup", o));
    target.dispatchEvent(new MouseEvent("click", o));
  };
  const visible = (el) => {
    if (!el || !el.isConnected) return false;
    const cs = getComputedStyle(el);
    if (cs.display === "none" || cs.visibility === "hidden") return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const raws = () => me().stack.items.filter((i) => kind(i) === "mineral");
  const prods = () => me().stack.items.filter((i) => kind(i) === "ingot");
  const room = () => me().stack.capacity - me().stack.count - (me().incoming || 0);
  const atBase = () => me().pos.z > g.baseLine;
  const near = (p, r) => Math.hypot(p.x - me().pos.x, p.z - me().pos.z) < r;

  /** The nearest spot (by walking) beside an unbroken block that `want(ore)` likes. */
  const cache = {};
  const cached = (k, ttl, fn) => {
    const c = cache[k];
    if (c && g.time - c.t < ttl) return c.v;
    const v = fn();
    cache[k] = { t: g.time, v };
    return v;
  };
  bot.cache = cache;
  const blockSpot = (want) => cached("block" + (want ? want.toString() + JSON.stringify(g.quests.cur()?.condition) : ""), 0.8, () => blockSpot0(want));
  const blockSpot0 = (want) => {
    const f = g.field;
    const out = [];
    const spot = g.nav.nearest(
      me().pos,
      (x, z) => {
        const ci = Math.round(x / 2.5);
        const cj = Math.round(z / 2.5);
        const cells = [f.at(ci + (x > ci * 2.5 ? 1 : -1), cj), f.at(ci, cj + (z > cj * 2.5 ? 1 : -1))];
        return cells.some((b) => b && (!want || want(g.st.blocks[b.i].ore)));
      },
      g.oreAt,
      g.roomToWalk,
      out,
    );
    return spot;
  };
  const wantFor = (q) => {
    if (q?.type === "DestroyOreByCategory") {
      const cat = ["", "rock", "metal", "jewel"][q.condition];
      return (o) => o.category === cat;
    }
    return null;
  };

  /* ---------- the quest card, read like a player: what to do when the arrow shows nothing ---------- */
  bot.fallback = () => {
    const q = g.quests.cur();
    const st = me().stack;
    const r = raws();
    const pr = prods();
    if (g.inShop) {
      // In the hall with no arrow: buy what the quest names if it can, else leave.
      return { p: g.shopIn.exit.center, why: "leave shop" };
    }
    if (g.driving && !g.driving.mines && !g.driving.carries) return { p: null, why: "dismount", dismount: true };
    const type = q?.type;
    const buyCost = g.questCost(q);
    const canBuy = buyCost !== undefined && buyCost !== null && S.cash >= buyCost;
    if (q && canBuy && type === "FieldUpgrade") return { p: g.upgradeB.zone.center, why: "go buy upgrade" };
    if (q && canBuy && type === "PurchaseLightEquip") return { p: g.shopB.zone.center, why: "go buy tool" };
    if (q && canBuy && type === "RentHeavyEquip") return { p: g.shopB.zone.center, why: "go rent" };
    if (q && type === "HireWorker" && canBuy && !g.workerB.locked) return { p: g.workerB.zone.center, why: "go hire" };
    if (q && type === "EnterBuilding") return { p: q.condition === 105 ? g.upgradeB.zone.center : g.shopB.zone.center, why: "visit building" };
    if (q && type === "VehicleMounted" && !g.driving && g.vehicles.length) {
      const v = g.vehicles.find((x) => !x.empty && (q.condition === 0 || x.key === "wheelbarrow")) || g.vehicles[0];
      return { p: v.pos, why: "mount " + v.key, mount: v };
    }
    // Driving a mining machine after its quest: get off and go on foot (keeps the bot simple).
    if (g.driving && (bot.machineDone || g.driving.empty)) return { p: null, why: "dismount", dismount: true };
    // Cash on the CASH spot while at base.
    if (g.sales.moneyWaiting > 0 && (!g.sales.selling || g.sales.moneyWaiting >= 100) && (atBase() || type === "HoldCurrency")) return { p: g.sales.moneyPos, why: "collect cash" };
    // Unloading: full back, or the quest wants deliveries / sales and we have something.
    const deliverQuest = type === "ReturnMineralToSmelter" || type === "SellIngot" || type === "HoldCurrency" || type === "SellIngotByCategory";
    if (bot.mode === "harvest" && (st.full || (deliverQuest && st.count >= Math.min(st.capacity, 12)))) bot.mode = "unload";
    if (bot.mode === "unload") {
      if (r.length) {
        // The nearer house that takes something on the back.
        const hs = [g.furnace, g.forge].filter((h) => r.some((i) => h.takes(i)));
        hs.sort((a, b) => a.zone.center.distanceTo(me().pos) - b.zone.center.distanceTo(me().pos));
        return { p: hs[0].zone.center, why: "deliver raw to " + hn(hs[0]) };
      }
      // Products on a tray (or being made) and room: pick them up.
      const tray = [g.furnace, g.forge].filter((h) => h.output.count > 0 || h.busy).sort((a, b) => b.output.count - a.output.count)[0];
      if (tray && room() > 0 && bot.trayWait < 25) {
        if (near(tray.trayPos, 2.4)) bot.trayWait += g.time - bot.lastT;
        return { p: tray.trayPos, why: "pick products at " + hn(tray) + " tray" };
      }
      if (pr.length) return { p: g.sales.zone.center, why: "sell products" };
      if (g.sales.cashAhead > 0) return { p: g.sales.moneyPos, why: "wait for cash" };
      bot.mode = "harvest";
      bot.trayWait = 0;
    }
    // Pushing a carrying machine (wheelbarrow) with nothing in it: get off to harvest.
    if (g.driving && !g.driving.mines) return { p: null, why: "dismount", dismount: true };
    if (g.driving && g.driving.mines && !g.driving.empty) {
      const s = blockSpot(wantFor(q));
      return { p: s, why: "drive to block" };
    }
    // Loose goods lying near: pick them up.
    if (room() > 0) {
      const d = cached("drop", 0.6, () => g.nearestDrop(me().pos, null, []));
      if (d && Math.hypot(d.x - me().pos.x, d.z - me().pos.z) < 7) return { p: d, why: "pick up loose goods" };
    }
    if (g.mining.target(g.player)) return { p: null, why: "harvesting" };
    const s = blockSpot(wantFor(q));
    if (s) return { p: s, why: "go harvest" + (wantFor(q) ? " (quest category)" : "") };
    return { p: null, why: "nothing to do" };
  };

  /* ---------- UI: sheets, hall cards, Job Board, HUD buttons ---------- */
  bot.ui = () => {
    if (g.time - bot.uiAt < 0.6) return false;
    const q = g.quests.cur();
    // Stage clear modals: results (tap anywhere), bonus (Claim).
    const m = [...document.querySelectorAll(".m-btn.go")].find(visible);
    if (m) {
      bot.uiAt = g.time;
      L("TAP modal button '" + m.textContent.trim() + "'");
      if (q && q.id >= 1031 && m.textContent.trim() === "SIGN") {
        bot.on = false;
        return true;
      }
      m.click();
      return true;
    }
    const mroot = [...document.querySelectorAll(".modal, .m")].find((e) => visible(e) && e.classList.contains("on"));
    if (mroot) {
      bot.uiAt = g.time;
      mroot.click();
      L("TAP modal (" + mroot.className + ")");
      return true;
    }
    // Upgrade sheet.
    if (g.upgradePanel.isOpen) {
      bot.uiAt = g.time;
      const want = q?.type === "FieldUpgrade";
      const bs = [...g.upgradePanel.body.querySelectorAll("[data-up]")].filter((b) => !b.classList.contains("off") && b.dataset.price);
      bs.sort((a, b) => Number(a.dataset.price) - Number(b.dataset.price));
      // The row the sheet points out (★ BEST PICK) first, as a player would.
      const hot = bs.findIndex((b) => b.closest(".row.hot"));
      if (hot > 0) bs.unshift(...bs.splice(hot, 1));
      if (want && bs.length) {
        L("BUY upgrade " + bs[0].dataset.up + " $" + bs[0].dataset.price + "  [quest " + pt.quest() + "]");
        bs[0].click();
        return true;
      }
      L("CLOSE upgrade sheet (" + (want ? "nothing affordable" : "quest wants no upgrade") + ", " + pt.cash() + ")");
      g.upgradePanel.root.querySelector(".sh-x").click();
      bot.leave = g.upgradeB.zone.center.clone();
      return true;
    }
    if (g.workersPanel.isOpen) {
      bot.uiAt = g.time;
      const bs = [...g.workersPanel.body.querySelectorAll("[data-hire]")].filter((b) => !b.classList.contains("off"));
      const free = bs.find((b) => b.textContent.includes("FREE"));
      const want = q?.type === "HireWorker" || free;
      if (want && bs.length) {
        const b = free || bs[0];
        L("HIRE " + b.dataset.hire + " (" + b.textContent.trim() + ")  [quest " + pt.quest() + "]");
        b.click();
        return true;
      }
      L("CLOSE job board (" + (bs.length ? "quest wants no hire" : "nothing affordable") + ", " + pt.cash() + ")");
      g.workersPanel.root.querySelector(".sh-x").click();
      return true;
    }
    if (g.workerMgmt.isOpen) {
      bot.uiAt = g.time;
      const b = g.workerMgmt.body.querySelector("[data-board]");
      if (q?.type === "HireWorker" && b && !bot.flags["board@" + q.id]) {
        bot.flags["board@" + q.id] = 1;
        L("TAP 'HIRE MORE HANDS!'");
        b.click();
        return true;
      }
      L("CLOSE farmhands sheet");
      g.workerMgmt.root.querySelector(".sh-x").click();
      bot.leave = g.workerB.zone.center.clone();
      return true;
    }
    // In the hall: the item card under the player.
    if (g.inShop) {
      const card = g.shopIn.card;
      const btn = card && visible(card) ? card.querySelector(".ic-buy") : null;
      const key = g.shopIn.active?.key;
      const wants = q && (q.type === "PurchaseLightEquip" || q.type === "RentHeavyEquip");
      if (btn && wants && !btn.classList.contains("off")) {
        bot.uiAt = g.time;
        L("BUY in hall: " + key + " " + btn.textContent.trim() + "  [quest " + pt.quest() + "]");
        btn.click();
        return true;
      }
    }
    // Clear Stage button.
    const nx = document.querySelector(".st-next");
    if (nx && !nx.disabled && nx.classList.contains("ready") && !g.clearing) {
      bot.uiAt = g.time;
      L("TAP 'Clear Stage'");
      nx.click();
      return true;
    }
    return false;
  };

  /* ---------- steering ---------- */
  const steer = (goal, block) => {
    const p = me().pos;
    if (!goal) return stop();
    const d = Math.hypot(goal.x - p.x, goal.z - p.z);
    if (block && !g.driving && g.mining.target(g.player)) return stop();
    if (d < 0.3) return stop();
    if (!bot.pathGoal || Math.hypot(bot.pathGoal.x - goal.x, bot.pathGoal.z - goal.z) > 0.4 || g.time - bot.pathAt > 1.0) {
      bot.pathGoal = goal.clone();
      bot.pathAt = g.time;
      bot.path = [];
      if (!g.inShop) {
        const ok = g.nav.route(p, goal, g.oreAt, g.roomToWalk, bot.path);
        if (!ok) bot.path = [];
      }
    }
    while (bot.path.length > 1 && Math.hypot(bot.path[0].x - p.x, bot.path[0].z - p.z) < 0.4) bot.path.shift();
    const to = bot.path[0] ?? goal;
    let dx = to.x - p.x;
    let dz = to.z - p.z;
    if (bot.sideT > 0) {
      dx = bot.side.x;
      dz = bot.side.z;
    }
    const l = Math.hypot(dx, dz) || 1;
    g.input.vec.x = dx / l;
    g.input.vec.y = dz / l;
    g.input.active = true;
    bot.steering = true;
  };

  bot.lineOf = (an, why) => {
    const q = g.quests.cur();
    const r = raws();
    const pr = prods();
    const tags = [];
    const bld = /^(WORKSHOP|FARMSHOP|FARMHANDS|vehicle:)/.test(an);
    if (bld && (r.length || pr.length)) tags.push("!BUILDING-WHILE-CARRYING(" + r.length + " raw," + pr.length + " prod)");
    if (an === "MILL-pad" && r.length && !r.some((i) => g.furnace.takes(i))) tags.push("!WRONG-HOUSE(mill)");
    if (an === "FORGE-pad" && r.length && !r.some((i) => g.forge.takes(i))) tags.push("!WRONG-HOUSE(forge)");
    if (an === "none" && me().stack.full) tags.push("!FULL-BACK-NO-ARROW");
    if (an.startsWith("block:") && me().stack.full) tags.push("!FULL-BACK-TO-FIELD");
    if (an === "none" && g.sales.moneyWaiting > 0 && atBase()) tags.push("?cash-on-spot-no-arrow");
    if (bld && q) {
      const c = g.questCost(q);
      if (c !== null && c !== undefined && S.cash < c) tags.push("!POINTS-AT-UNAFFORDABLE(cost " + c + ")");
    }
    for (const t of tags) {
      const k = "snap:" + (q && q.id) + ":" + t.split("(")[0];
      if (t.startsWith("!") && !bot.flags[k] && !bot.snapReq) {
        bot.flags[k] = 1;
        bot.snapReq = (q && q.id) + " " + t + " arrow " + an;
      }
    }
    return "q" + pt.quest() + " | ARROW " + an + " | bot " + why + " | " + pt.at() + " | back " + pt.back() + " | " + pt.cash() + " | " + pt.trays() + (g.stuckT >= 30 ? " | STUCK-GUIDE" : "") + (tags.length ? " | " + tags.join(" ") : "");
  };

  bot.tick = () => {
    const dt = g.time - bot.lastT;
    bot.lastT = g.time;
    if (!bot.on) return stop();
    const q = g.quests.cur();
    if (q && q.id >= bot.stopAt) {
      if (!bot.flags.stopped) L("REACHED quest " + q.id + ": bot stops");
      bot.flags.stopped = 1;
      bot.on = false;
      return stop();
    }
    const qk = (q && q.id) + "|" + Math.floor(g.progress() / 2) + "|" + S.quest.progress;
    if (qk !== bot.stallKey) {
      bot.stallKey = qk;
      bot.stallAt = g.time;
    } else if (g.time - bot.stallAt > 900 && !bot.flags["stall" + qk]) {
      bot.flags["stall" + qk] = 1;
      L("BOT STALLED: quest " + qk + " unchanged for 900 s: " + pt.line());
      bot.err = "stalled at " + qk;
    }
    if (g.time - bot.statusAt > 60) {
      bot.statusAt = g.time;
      L("STATUS progress " + g.progress().toFixed(1) + "% workers " + S.run.workers.length + " rentals " + S.run.rentals.join(",") + " upgrades " + JSON.stringify(S.upgrades) + " owned " + S.owned.join(","));
    }
    if (g.dialogue.open) {
      if (g.time - bot.uiAt > 1.0) {
        bot.uiAt = g.time;
        document.querySelector(".dlg").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      }
      return stop();
    }
    if (g.spot.open) {
      if (g.time - bot.uiAt > 1.0 && g.spot.target) {
        bot.uiAt = g.time;
        const r = g.spot.target.getBoundingClientRect();
        g.spot.root.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
        L("TAP spotlit target");
      }
      return stop();
    }
    if (g.directT > 0 || g.clearing || g.hqTower.isOpen || g.hqPanel.isOpen) {
      if ((g.hqTower.isOpen || g.hqPanel.isOpen) && g.time - bot.uiAt > 2) {
        bot.uiAt = g.time;
        const b = [...document.querySelectorAll(".hqt-next, .sh-x, .m-btn")].find(visible);
        if (b) {
          L("TAP " + b.className);
          b.click();
        }
      }
      if (g.clearing) bot.ui();
      return stop();
    }
    if (bot.ui()) return stop();
    if (bot.snapReq && !bot.paused) {
      bot.paused = true;
      bot.ts = g.timeScale;
      g.timeScale = 0;
    }
    // Stepping off a pad after closing its sheet.
    if (bot.leave) {
      if (Math.hypot(bot.leave.x - me().pos.x, bot.leave.z - me().pos.z) > 3.5) bot.leave = null;
      else {
        steer(new V(bot.leave.x, 0, bot.leave.z + 4.5));
        return;
      }
    }
    // Attempts 2-5: the bot kept walking into the parked wheelbarrow (walk-in mount, Game.updateMountAndRefuel) and its
    // load stayed in it when it got off. From attempt 6 on it steps round parked machines unless a quest asks to drive.
    if (q?.type !== "VehicleMounted" && !g.driving) {
      if (g.mountHold >= 0 && g.vehicles.some((v) => Math.hypot(v.pos.x - me().pos.x, v.pos.z - me().pos.z) < v.radius + 1.2)) bot.counts.avoidedMount = (bot.counts.avoidedMount || 0) + 1;
      g.mountHold = -1;
    }
    if (q?.type === "VehicleMounted" && g.driving) bot.machineDone = false;
    if (q && q.id > 1022 && !bot.machineDone && g.driving && g.driving.key !== "wheelbarrow") {
      bot.machineDone = true;
      L("BOT: quest 1022 done, going on foot");
    }
    const t = g.arrowTarget();
    const an = pt.name(t);
    let goal = t;
    let why = "follow arrow";
    let block = an.startsWith("block:");
    if (!t) {
      const f = bot.fallback();
      goal = f.p;
      why = "(no arrow) " + f.why;
      block = f.why === "go harvest" || f.why.startsWith("go harvest") || f.why === "drive to block";
      if (f.dismount) bot.wantDismount = true;
    } else if (g.driving && !g.driving.mines && block) {
      // The arrow says harvest while pushing the wheelbarrow: get off (its load stays in it).
      if (!bot.wantDismount) L("BOT: arrow to a crop while pushing " + g.driving.key + " (load " + me().stack.count + "): getting off");
      bot.wantDismount = true;
    }
    // Pushing the wheelbarrow to a tray / SELL: it takes no products (Vehicle.accepts: raw only), so get off there.
    const productStop = /^(MILL-tray|FORGE-tray|SELL)/.test(goal ? pt.name(goal) : "");
    if (g.driving && !g.driving.mines && productStop && near(goal, 3.2) && !bot.wantDismount) {
      L("BOT: at " + pt.name(goal) + " pushing " + g.driving.key + " (it takes no products; nothing happens): getting off");
      bot.wantDismount = true;
    }
    if (bot.wantDismount && g.driving) {
      stop();
      if (visible(g.hud.exitBtn) && g.time - bot.uiAt > 0.6) {
        bot.uiAt = g.time;
        L("DISMOUNT " + g.driving.key + " (its load " + g.driving.stack.count + ")");
        g.hud.exitBtn.click();
        bot.wantDismount = false;
      }
      return;
    }
    if (!g.driving) bot.wantDismount = false;
    const key = q?.id + "|" + an + "|" + why + "|" + (g.quests.waiting ? 1 : 0);
    if (key !== bot.key) {
      bot.key = key;
      L(bot.lineOf(an, why));
    }
    // Bot unstick: steering but not moving.
    const p = me().pos;
    const moved = Math.hypot(p.x - bot.lastPos.x, p.z - bot.lastPos.z);
    bot.lastPos.copy(p);
    if (bot.steering && moved < 0.002 && !g.mining.target(g.player)) bot.stillT += dt;
    else bot.stillT = 0;
    // Windowed check too: pushed along a crate or wall, the body slides a little but gets nowhere.
    if (!bot.winAt || g.time - bot.winAt > 1.5) {
      if (bot.winPos && bot.steering && bot.sideT <= 0 && Math.hypot(p.x - bot.winPos.x, p.z - bot.winPos.z) < 0.6 && goal && Math.hypot(goal.x - p.x, goal.z - p.z) > 1) bot.stillT = 99;
      bot.winAt = g.time;
      bot.winPos = p.clone();
    }
    if (bot.sideT > 0) bot.sideT -= dt;
    if (bot.stillT > 2.5) {
      bot.stillT = 0;
      // Sidestep across the way to the goal (alternating sides), else a random direction.
      if (goal) {
        const gx = goal.x - p.x;
        const gz = goal.z - p.z;
        const gl = Math.hypot(gx, gz) || 1;
        bot.flip = !bot.flip;
        const k = bot.flip ? 1 : -1;
        bot.side.set((-gz / gl) * k, 0, (gx / gl) * k);
      } else {
        const a = Math.random() * Math.PI * 2;
        bot.side.set(Math.cos(a), 0, Math.sin(a));
      }
      bot.sideT = 1.4;
      bot.counts.unstick = (bot.counts.unstick || 0) + 1;
      if (bot.counts.unstick % 10 === 1) L("BOT unstick #" + bot.counts.unstick + " at " + p.x.toFixed(1) + "," + p.z.toFixed(1) + " goal " + (goal ? pt.name(goal) : "none"));
    }
    steer(goal, block);
  };

  const poll0 = g.input.poll.bind(g.input);
  g.input.poll = () => {
    poll0();
    try {
      bot.tick();
    } catch (e) {
      if (!bot.err) {
        bot.err = String(e && e.stack ? e.stack : e);
        L("BOT ERROR " + bot.err);
      }
    }
  };
  bot.shot = () => {
    g.stage.render = g.stage._render || g.stage.render;
    return bot.snapReq;
  };
  bot.resume = (name) => {
    L("SNAP " + name + " <- " + bot.snapReq);
    bot.snapReq = null;
    bot.paused = false;
    if (bot.norender) g.stage.render = () => {};
    g.timeScale = bot.ts || bot.speed || 20;
    return "resumed";
  };
  bot.dump = () => {
    const out = bot.log.slice(bot.sent);
    bot.sent = bot.log.length;
    return out.join("\n");
  };
  L("BOT start: " + pt.line());
  return "bot ok";
})()
