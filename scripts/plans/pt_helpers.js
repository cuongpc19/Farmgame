// Playtest helpers (pt_*): one JS expression, run with {"evalFile": "scripts/plans/pt_helpers.js"}.
// Defines window.__pt: names the arrow's target, describes the back / trays / cash, loads goods.
(() => {
  const g = __game;
  const V = g.player.pos.constructor;
  const ores = {};
  for (const b of g.st.blocks) ores[b.ore.key] = b.ore;
  const byItem = new Map();
  for (const o of Object.values(ores)) {
    byItem.set(o.mineralId, { o, raw: true });
    byItem.set(o.ingotId, { o, raw: false });
  }
  const house = (o) => (o.category === "rock" ? "MILL" : "FORGE");
  const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const pt = {
    ores,
    /** Every named spot the arrow may point at. */
    spots() {
      const P = [
        ["CASH", g.sales.moneyPos],
        ["SELL", g.sales.zone.center],
        ["MILL-pad", g.furnace.zone.center],
        ["MILL-tray", g.furnace.trayPos],
        ["FORGE-pad", g.forge.zone.center],
        ["FORGE-tray", g.forge.trayPos],
        ["WORKSHOP", g.upgradeB.zone.center],
        ["FARMSHOP", g.shopB.zone.center],
        ["FARMHANDS", g.workerB.zone.center],
        ["FUEL", g.oil.zone.center],
        ["SHOP-exit", g.shopIn.exit.center],
      ];
      for (const v of g.vehicles) P.push(["vehicle:" + v.key, v.pos]);
      for (const k of ["sledgehammer", "wheelbarrow", "hydraulicBreaker", "rollerCrusher", "cargoPack", "drillCrusher", "allTerrainVehicle", "largeHandDrill"]) {
        const p = g.shopIn.platePos && g.shopIn.platePos(k);
        if (p) P.push(["plate:" + k, p]);
      }
      return P;
    },
    name(t) {
      if (!t) return "none";
      for (const [k, p] of pt.spots()) if (d2(t, p) < 0.6) return k;
      const b = g.nearestBlock(t);
      if (b) {
        const c = g.field.center(b, new V());
        if (d2(t, c) < 0.6) {
          const o = g.st.blocks[b.i].ore;
          return "block:" + o.key + "(" + house(o) + ")";
        }
      }
      return "pt(" + t.x.toFixed(1) + "," + t.z.toFixed(1) + ")";
    },
    where() {
      return pt.name(g.arrowTarget());
    },
    /** "3 raw limestone(MILL), 2 prod copper(FORGE)" */
    describe(items) {
      const c = {};
      for (const it of items) {
        const e = byItem.get(it);
        const k = e ? (e.raw ? "raw " : "prod ") + e.o.key + "(" + house(e.o) + ")" : it === 30000 || it === 30001 ? "fuel" : "item" + it;
        c[k] = (c[k] || 0) + 1;
      }
      return Object.entries(c).map(([k, n]) => n + " " + k).join(", ") || "empty";
    },
    back() {
      const s = g.controlled().stack;
      return s.count + "/" + s.capacity + " [" + pt.describe(s.items) + "]";
    },
    trays() {
      return "MILL q" + g.furnace.pending().length + " tray" + g.furnace.output.count + " | FORGE q" + g.forge.pending().length + " tray" + g.forge.output.count;
    },
    cash() {
      return "$" + Math.floor(g.debug.state().cash) + " spot$" + Math.floor(g.sales.cashAhead || 0) + (g.sales.selling ? " selling" : "");
    },
    quest() {
      const q = g.quests.cur();
      if (!q) return "none";
      return q.id + " '" + q.text + "' " + (g.debug.state().quest.progress) + "/" + q.target + (g.quests.waiting ? " (WAITING)" : "");
    },
    at() {
      const me = g.controlled().pos;
      let best = "field";
      let bd = 3.2;
      for (const [k, p] of pt.spots()) {
        const d = d2(me, p);
        if (d < bd) {
          bd = d;
          best = "@" + k;
        }
      }
      return best + (g.inShop ? " (in shop)" : "") + (g.driving ? " (driving " + g.driving.key + ")" : "");
    },
    line() {
      return "t" + g.time.toFixed(0) + " q" + pt.quest() + " | arrow " + pt.where() + " | " + pt.at() + " | back " + pt.back() + " | " + pt.cash() + " | " + pt.trays() + (g.stuckT >= 30 ? " | STUCK" : "") + (g.busyMining() ? " | busy" : "");
    },
    /** Replace the back's contents with a list of items (ids). */
    load(items) {
      const s = g.player.stack;
      while (s.items.length) s.take(() => true);
      for (const it of items) s.push(it);
    },
    raw(key, n) {
      return Array(n).fill(ores[key].mineralId);
    },
    prod(key, n) {
      return Array(n).fill(ores[key].ingotId);
    },
    /** Put the player at a named spot (or a point), not mining. */
    put(where, dz = 0) {
      const P = Object.fromEntries(pt.spots());
      const p = typeof where === "string" ? P[where] : where;
      g.player.pos.set(p.x, 0, p.z + dz);
      g.minedAt = -99;
      g.autoGoal = null;
    },
    /** Stand right beside the nearest block of a kind of ore (as if mining it): category 'rock' / 'metal' / key. */
    face(pred) {
      const f = typeof pred === "string" ? (b) => g.st.blocks[b.i].ore.key === pred || g.st.blocks[b.i].ore.category === pred : pred;
      const b = g.nearestBlock(g.furnace.zone.center, f);
      const c = g.field.center(b, new V());
      g.player.pos.set(c.x, 0, c.z + 2.5 * 0.9);
      g.minedAt = g.time;
      return g.st.blocks[b.i].ore.key;
    },
    /** Clear the trays / queues and the cash spot. */
    clearBase() {
      for (const h of g.houses) {
        while (h.output.count) h.output.pop();
        h.queue.length = 0;
      }
      if (g.sales.bundles) while (g.sales.moneyWaiting > 0 && g.sales.bundles.length) g.sales.bundles.pop();
    },
    closeDialogue() {
      let n = 0;
      while (g.dialogue.open && n < 80) {
        document.querySelector(".dlg").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
        n++;
      }
      return n;
    },
  };
  window.__pt = pt;
  return "helpers ok; ores: " + Object.values(ores).map((o) => o.key + ":" + o.category + ":" + o.mineralId + "/" + o.ingotId).join(" ");
})()
