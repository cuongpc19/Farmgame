// Playtest targeted checks (pt_*): one JS expression, after pt_helpers.js. Defines window.__ck.
// For a quest id: puts the game in each situation a real player meets (goods on the back, on a tray, cash on the
// CASH spot, enough cash or not, at the base or in the field, stuck) and records where the arrow points, plus the
// camera pan at the quest's start. The game is paused (timeScale 0) while a situation is read.
(() => {
  const g = __game;
  const pt = __pt;
  const S = g.debug.state();
  const V = g.player.pos.constructor;
  const SPAWN = new V(5, 0, 5);
  const BASE = new V(-2.5, 0, 24);
  const pans = [];
  const cam0 = g.directCamera.bind(g);
  g.directCamera = (p) => {
    const was = g.lastPanAt;
    cam0(p);
    if (g.lastPanAt !== was) pans.push(pt.name(p));
  };
  const toasts = [];
  const toast0 = g.hud.toast.bind(g.hud);
  g.hud.toast = (m, ...a) => {
    toasts.push(String(m).replace(/\n/g, " / "));
    return toast0(m, ...a);
  };
  const clearTrays = () => {
    for (const h of g.houses) {
      while (h.output.count) h.output.pop();
      h.queue.length = 0;
      if (h.current !== undefined) h.current = null;
    }
  };
  const clearCash = () => {
    while (g.sales.bundles.length) {
      const b = g.sales.bundles.pop();
      b.mesh.parent && b.mesh.parent.remove(b.mesh);
    }
  };
  const R = (k, n) => pt.raw(k, n);
  const P = (k, n) => pt.prod(k, n);
  const full = (k) => R(k, g.player.stack.capacity);
  const at = (where) => {
    if (where === "base") pt.put(BASE);
    else if (where === "field") pt.put(SPAWN);
    else if (where === "mining") pt.face("limestone");
    else if (where === "mining-metal") pt.face("metal");
    else pt.put(where);
  };
  /** name, where, back items, extras: tray mill / forge, cash on the spot. */
  const SIT = [
    ["mining rice, 5 raw rice", "mining", () => R("limestone", 5)],
    ["mining rice, back FULL of raw rice", "mining", () => full("limestone")],
    ["field (spawn, not mining), 10 raw rice", "field", () => R("limestone", 10)],
    ["field (spawn), back FULL raw rice", "field", () => full("limestone")],
    ["field (spawn), empty", "field", () => []],
    ["field (spawn), 6 rice sacks", "field", () => P("limestone", 6)],
    ["base, 10 raw rice", "base", () => R("limestone", 10)],
    ["base, back FULL raw rice", "base", () => full("limestone")],
    ["base, 6 rice sacks (products)", "base", () => P("limestone", 6)],
    ["base, 5 raw copper (Forge goods)", "base", () => R("copper", 5)],
    ["base, 4 raw rice then 4 raw copper", "base", () => [...R("limestone", 4), ...R("copper", 4)]],
    ["base, 4 raw copper then 4 raw rice", "base", () => [...R("copper", 4), ...R("limestone", 4)]],
    ["base, 4 raw rice + 4 rice sacks", "base", () => [...R("limestone", 4), ...P("limestone", 4)]],
    ["base, empty, 5 sacks on MILL tray", "base", () => [], { mill: 5 }],
    ["base, empty, 5 bars on FORGE tray", "base", () => [], { forge: 5 }],
    ["base, 5 raw rice, 5 sacks on MILL tray", "base", () => R("limestone", 5), { mill: 5 }],
    ["base, empty, $60 on CASH spot", "base", () => [], { cash: 60 }],
    ["base, 8 raw rice, $60 on CASH spot", "base", () => R("limestone", 8), { cash: 60 }],
    ["field, empty, $60 on CASH spot", "field", () => [], { cash: 60 }],
    ["base, empty, nothing waiting", "base", () => []],
  ];
  const setup = (s, cash, stuck) => {
    clearTrays();
    clearCash();
    at(s[1]);
    pt.load(s[2]());
    const x = s[3] || {};
    if (x.mill) for (let i = 0; i < x.mill; i++) g.furnace.output.push(pt.ores.limestone.ingotId);
    if (x.forge) for (let i = 0; i < x.forge; i++) g.forge.output.push(pt.ores.copper.ingotId);
    if (x.cash) g.sales.addPallet(x.cash, 2);
    S.cash = cash;
    g.stuckT = stuck ? 31 : 0;
  };
  const read = () => {
    const t = g.arrowTarget();
    const n = pt.name(t);
    const items = g.player.stack.items;
    const raw = items.filter((i) => i < 20000).length;
    const prod = items.filter((i) => i >= 20000 && i < 30000).length;
    let tag = "";
    if (/^(WORKSHOP|FARMSHOP|FARMHANDS|vehicle:|plate:)/.test(n) && (raw || prod)) tag += "  <<BUILDING WHILE CARRYING";
    if (n.startsWith("block:") && g.player.stack.full) tag += "  <<FULL BACK -> FIELD";
    if (n === "none" && g.player.stack.full) tag += "  <<FULL BACK, NO ARROW";
    if (n === "MILL-pad" && raw && !items.some((i) => g.furnace.takes(i))) tag += "  <<WRONG HOUSE";
    if (n === "FORGE-pad" && raw && !items.some((i) => g.forge.takes(i))) tag += "  <<WRONG HOUSE";
    return n + tag;
  };
  const ck = {
    SIT,
    pans,
    toasts,
    /** Start quest `id` (pans recorded) from two places, then every situation with $0 / rich / stuck. */
    quest(id, opts = {}) {
      g.timeScale = 0;
      const out = [];
      const q0 = () => g.quests.cur();
      const start = (where, items) => {
        pans.length = 0;
        toasts.length = 0;
        g.debug.skipTo(id);
        S.quest.begun = "";
        g.quests.started = -1;
        g.quests.cooldown = 0;
        g.lastPanAt = -99;
        g.directT = 0;
        clearTrays();
        clearCash();
        at(where);
        pt.load(items);
        S.cash = opts.startCash ?? 0;
        g.quests.update(0);
        const done = q0()?.id !== id ? " (completed at once -> now " + q0()?.id + ")" : "";
        return "start from " + where + " carrying " + pt.describe(items) + ": pan " + (pans.join(", ") || "none") + (toasts.length ? ", toast '" + toasts.join("' '") + "'" : "") + (g.quests.waiting ? " [card waits: " + g.hud.questText?.textContent + "]" : "") + done;
      };
      out.push(id + " " + (g.debug.quests().find((x) => x[0] === id) || [])[1]);
      out.push("  " + start("base", R("limestone", 8)));
      out.push("  " + start("field", []));
      g.directT = 0;
      if (q0()?.id !== id) {
        g.debug.skipTo(id);
        g.quests.started = S.quest.index;
        g.quests.cooldown = 0;
      }
      const q = q0();
      const cost = g.questCost(q);
      out.push("  questCost " + cost + " (type " + q.type + ", guide " + q.guide.type + ":" + (q.guide.type === "CameraDirecting" ? q.guide.detail : "toast") + ")");
      const variants = opts.variants ?? (cost === null || cost === undefined ? [["$0", 0, false], ["$0 STUCK 30s", 0, true]] : [["$0", 0, false], ["rich", 1e6, false], ["$0 STUCK", 0, true], ["rich STUCK", 1e6, true]]);
      for (const [vn, cash, stuck] of variants) {
        const res = {};
        for (const s of SIT) {
          setup(s, cash, stuck);
          res[s[0]] = read();
        }
        out.push("  [" + vn + "]");
        for (const s of SIT) out.push("    " + s[0].padEnd(42) + " -> " + res[s[0]]);
      }
      clearTrays();
      clearCash();
      pt.load([]);
      return out.join("\n");
    },
  };
  window.__ck = ck;
  return "check ok";
})()
