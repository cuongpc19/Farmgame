/**
 * Typed access to the game data (src/data/game, made by scripts/slimdata.py + stagegen.py from
 * the decoded tables in src/data/orig, with none of the original's writing left in it; what is
 * still the original's is listed in src/data/game/ORIGIN.json). Every string the player reads
 * comes from src/data/text.json.
 *
 * Coordinates: the data uses map cells (x east, z north, 2.5 world units per cell). The
 * game uses three.js world space with the camera looking north, so data +z (north, into
 * the quarry) becomes world −z (up the screen). A block at cell (x, z) sits at world
 * ((x − 500)·2.5, 0, (500 − z)·2.5).
 */
// Stage 1's quarry is ours (a fan, scripts/stagegen.py); stages 2-10 are the decoded maps
// mirrored with their ores dealt again (scripts/stagevar.py).
import stage1Raw from "../data/game/stage1.json";
import stage2Raw from "../data/game/stage2.json";
import stage3Raw from "../data/game/stage3.json";
import stage4Raw from "../data/game/stage4.json";
import stage5Raw from "../data/game/stage5.json";
import stage6Raw from "../data/game/stage6.json";
import stage7Raw from "../data/game/stage7.json";
import stage8Raw from "../data/game/stage8.json";
import stage9Raw from "../data/game/stage9.json";
import stage10Raw from "../data/game/stage10.json";
import economyRaw from "../data/game/economy.json";
import { farmLook } from "./farm";
// Our own wording: the only source of quest, dialogue, blurb, worker, boost, HQ and stage texts.
import textRaw from "../data/text.json";

export const CELL = 2.5;
export const ORIGIN = 500;

/* eslint-disable @typescript-eslint/no-explicit-any */
const E = economyRaw as any;

export type OreCategory = "rock" | "metal" | "jewel";
export interface OreDef {
  key: string;
  id: number;
  name: string;
  category: OreCategory;
  hp: number;
  mineralId: number;
  ingotId: number;
  ingotPrice: number;
  smeltSeconds: number;
  /**
   * Colours (farm.ts FARM): `rock` the model's main colour (stalk, bark, stone), `vein` the raw item's (sheaf, log,
   * fruit, ore, crystal), `ingot` the product's (sack, planks, crate, bar, cut gem).
   */
  rock: number;
  vein?: number;
  ingot: number;
}

export const ORES: Record<string, OreDef> = {};
export const ORE_BY_ID = new Map<number, OreDef>();
for (const [key, o] of Object.entries<any>(E.ores)) {
  const fl = farmLook(key);
  const pal = { rock: fl.main, vein: fl.raw, ingot: fl.product };
  const def: OreDef = {
    key,
    id: o.id,
    // Display names are ours (text.json `ores`, Mars Miner); TEXT is declared further down, so the raw import here.
    name: (textRaw as { ores?: Record<string, string> }).ores?.[key] ?? o.name,
    category: o.category,
    hp: o.hp,
    mineralId: o.mineral.itemId,
    ingotId: o.ingot.itemId,
    ingotPrice: o.ingot.sellPrice,
    smeltSeconds: o.smeltSeconds,
    ...pal,
  };
  ORES[key] = def;
  ORE_BY_ID.set(def.id, def);
}

/** How a hand tool is swung at a cell of this ore (characters.ts Motion): sickle, axe or pickaxe. */
export function motionOfOre(oreId: number): "reap" | "chop" | "dig" {
  const o = ORE_BY_ID.get(oreId);
  const k = o ? farmLook(o.key).kind : "ore";
  return k === "crop" ? "reap" : k === "wood" || k === "fruit" ? "chop" : "dig";
}

export const OIL_ITEM = 30000;
export type ItemKind = "mineral" | "ingot" | "oil";
export function itemKind(item: number): ItemKind {
  if (item >= 30000) return "oil";
  return item >= 20000 ? "ingot" : "mineral";
}
const oreOfItem = new Map<number, OreDef>();
for (const o of Object.values(ORES)) {
  oreOfItem.set(o.mineralId, o);
  oreOfItem.set(o.ingotId, o);
}
export function oreOfItemId(item: number): OreDef | undefined {
  return oreOfItem.get(item);
}
export function itemColor(item: number): number {
  if (item === OIL_ITEM) return 0x2b2f3a;
  const o = oreOfItem.get(item);
  if (!o) return 0xffffff;
  return itemKind(item) === "ingot" ? o.ingot : (o.vein ?? o.rock);
}
export function itemName(item: number): string {
  if (item === OIL_ITEM) return "Fuel Can";
  const o = oreOfItem.get(item);
  if (!o) return "?";
  if (itemKind(item) !== "ingot") return o.name;
  // Products by what they are made of (farm game): a rice sack, planks, a crate of fruit, a bar, a cut gem.
  const kind = farmLook(o.key).kind;
  return kind === "crop" ? `${o.name} Sack` : kind === "wood" ? `${o.name} Planks` : kind === "fruit" ? `${o.name} Crate` : kind === "ore" ? `${o.name} Bar` : kind === "gem" ? `Cut ${o.name}` : `${o.name} Coins`;
}

/* ---------- stages ---------- */

export interface Placed {
  type: string;
  x: number;
  z: number;
  w: number;
  h: number;
  rotY: number;
  /** World centre. */
  wx: number;
  wz: number;
  groupId?: number;
  payType?: string;
  rail?: [number, number][];
  /** The raw stage record (structure-specific fields: bridge points, deposits, return point...). */
  raw?: any;
}

export interface StageDef {
  id: number;
  order: number;
  name: string;
  /** Which block layout this is ("orig" = the decoded one); saves of another layout restart the quarry. */
  layout: string;
  maxWorkers: number;
  clearPercent: number;
  totalDrops: number;
  rentMult: number;
  oreHpMult: number;
  keyOre: string;
  /** Contract card fields. */
  difficulty: string;
  client: string;
  cashTarget: number;
  cashback: { fraction: number; item: string; amount: number }[];
  reward: { item: string; amount: number }[];
  blocks: { cx: number; cz: number; ore: OreDef }[];
  /** `lawn`: grass beside the base where cliff walls used to stand (not walkable; stage 1, stagegen.py). */
  areas: { ground: Placed[]; home: Placed[]; obstacle: Placed[]; lawn: Placed[] };
  buildings: Placed[];
  structures: Placed[];
  spawns: Placed[];
  props: Placed[];
  cafeteria: Placed[];
}

export function cellToWorld(x: number, z: number): { x: number; z: number } {
  return { x: (x - ORIGIN) * CELL, z: (ORIGIN - z) * CELL };
}

function placed(p: any): Placed {
  const w = p.w ?? 1;
  const h = p.h ?? 1;
  const c = cellToWorld(p.x + (w - 1) / 2, p.z + (h - 1) / 2);
  return {
    type: p.type,
    x: p.x,
    z: p.z,
    w,
    h,
    rotY: p.rotY ?? 0,
    wx: c.x,
    wz: c.z,
    raw: p,
    groupId: p.structureGroupId,
    payType: p.expansion?.[0]?.payType,
    rail: p.railWaypoints,
  };
}

const TEXT = textRaw as {
  speakers: Record<string, string>;
  stages: Record<string, string>;
  quests: Record<string, string>;
  dialogue: Record<string, string[]>;
  equipment: Record<string, { name?: string; desc?: string; detail?: string }>;
  /** Ore display names by ore key (Mars Miner). */
  ores?: Record<string, string>;
  upgrades: Record<string, string>;
  workers: Record<string, { name: string; trait: string; desc: string }>;
  /** By boost id. */
  boosts: Record<string, { title: string; description: string }>;
  /** By HQ floor id. */
  floors: Record<string, { name: string; title: string | null }>;
  /** By HQ research node id. */
  research: Record<string, string>;
  /** Quest-guide toasts, by the key slimdata.py puts in the guide's `detail`. */
  toasts: Record<string, string>;
};
/**
 * Pacing knobs, all 1 = the original's economy and pace. Mars Miner (user 2026-10-28: "players should progress much
 * faster than before, reach the quests and get strong more easily"; Quarry Crush at 1 took a median 6 min to the
 * hammer quest, 35 to "Save 2500", 108 to stage 2): half prices, every step of the loop faster, half the counted
 * quests and 3x the quest cash. Quarry Crush history: 2026-10-19 prices x0.8 and faster mining; 2026-10-20 the
 * original's prices with every step of the loop x1.5 (trucks x2), then all 1 the same evening ("economy and progress
 * exactly like the original"). Move the loop's knobs together: mining alone faster made the wheelbarrow feel small.
 * What each one scales when it is not 1:
 * - `price`: everything the player pays (tools, rentals, upgrades, hires, HQ research, the cash
 *   quests and the cashback target that follow them) times this, rounded to a tidy step by
 *   `cheaper`. 1 = the decoded prices (it was 0.8 on 2026-10-19). Earnings are unchanged.
 * - `mining`: every miner (player, hired workers, vehicles) swings this much more often
 *   (`interval` in state.ts); it was 1.5 ("+15%", then "another 30% more chunks from the
 *   start", 1.15 x 1.3). Swing rate rather than damage: ore HP are
 *   multiples of 50, so more damage often saves no hit at the low levels (pickaxe 10 -> 11.5
 *   still needs 5 hits on a 50 HP limestone block). Keep the swing interval above the 0.5 s
 *   pickaxe animation (characters.ts SWING_END): 1 s / 1.5 = 0.67 s.
 * - `truck`: sales trucks drive in and out, load ingots and give up on a part load this much
 *   faster (SalesStand.driveTruck; it was 2).
 * - `pickup`: everything that jumps ONTO a back goes this much faster: chunks off the ground
 *   (Mining.collect delays, Drops pull flight) and the furnace tray, ore storage and oil rack
 *   (PICKUP_TRANSFER in base/common.ts), the auto digger's pile too.
 * - `unload`: everything that jumps OFF a back onto a pad goes this much faster: minerals onto
 *   REFINING, ingots onto SELL, minerals into a minecart (UNLOAD_TRANSFER). Workers too.
 * - `plant`: the furnace smelts, the oil station fills barrels and the auto digger digs this
 *   much faster.
 * - `cargo`: every ore carrier holds this many times the decoded number, upgrades and HQ
 *   research included (`cargo` in state.ts): the player's carriers, the wheelbarrow, loader and
 *   dump truck, carrier workers, the minecart (at 1.5: 5 -> 8, 25 -> 38, 100 -> 150). The menus
 *   show the real numbers. The ATV's oil rack is not an ore carrier and keeps its 5 barrels.
 * - `quest`: quests that count things (ore broken, carried, refined, sold, by category too) ask for this share of
 *   the decoded number, rounded to a multiple of 5 and at least 5 (100 -> 50, 10 metal ores -> 5); the tutorial's
 *   counts of 5 and under stay. Upgrade, hire and stage-progress quests are unchanged.
 * - `reward`: quest rewards paid in cash are this many times the decoded amount.
 */
// Farm game (user 2026-10-28: "level 1 much faster than the old game"): every knob up again from Mars Miner's
// { price 0.5, mining 1.25, truck 2, pickup 1.5, unload 1.5, plant 2, cargo 1.5, quest 0.5, reward 3 }.
export const PACE = { price: 0.4, mining: 1.5, truck: 3, pickup: 2.5, unload: 2.5, plant: 3, cargo: 2, quest: 0.4, reward: 4 };

/**
 * On top of PACE, every stage level (same day; then "this pace for every level, level 1 first"): trees and rocks give
 * way sooner (HP x `hp`; rice is one cut anyway), the farmer runs faster (`walk`), and a stage clears at `clear` %
 * of its cells instead of the data's 80 %.
 */
export const EASE = { hp: 0.6, walk: 1.2, clear: 65 };

export function cheaper(p: number): number {
  if (!(p > 0) || PACE.price === 1) return p;
  const v = p * PACE.price;
  const step = v < 50 ? 1 : v < 500 ? 5 : v < 5000 ? 25 : v < 50000 ? 250 : 2500;
  return Math.max(1, Math.round(v / step) * step);
}

/** Dialogue speaker names by speaker id ("hank" / "sofia" are the internal ids). */
export const SPEAKER_NAMES: Record<string, string> = TEXT.speakers;

function stageFrom(raw: any): StageDef {
  return {
    id: raw.id,
    order: raw.order,
    name: TEXT.stages[String(raw.order)] ?? `Stage ${raw.order}`,
    layout: raw.layoutId ?? "orig",
    maxWorkers: raw.maxWorkerCount,
    clearPercent: raw.clear.progressPercentRequired,
    totalDrops: raw.totals.resolved.dropItems,
    rentMult: raw.heavyEquipmentRentMultiplier ?? 1,
    oreHpMult: raw.oreHpMultiplier ?? 1,
    keyOre: raw.keyResourceOre,
    difficulty: String(raw.difficulty ?? "Normal"),
    client: String(raw.contractType ?? "Standard"),
    cashTarget: cheaper(raw.cashTarget ?? 120000),
    cashback: (raw.clear.cashbackMilestones ?? []).map((c: any) => ({
      fraction: c.cashSpentFractionOfCashTarget,
      item: c.reward?.item ?? "Gear",
      amount: c.reward?.amount ?? 0,
    })),
    reward: (raw.clear.rewardOnClear?.items ?? []).map((i: any) => ({ item: i.item, amount: i.amount })),
    blocks: raw.blocks.map((b: any) => ({ cx: b.x - ORIGIN, cz: ORIGIN - b.z, ore: ORES[b.ore] })),
    areas: {
      ground: raw.areas.ground.map(placed),
      home: raw.areas.home.map(placed),
      obstacle: raw.areas.obstacle.map(placed),
      lawn: (raw.areas.lawn ?? []).map(placed),
    },
    buildings: raw.buildings.map(placed),
    structures: raw.structures.map(placed),
    spawns: raw.spawns.map(placed),
    props: raw.props.map(placed),
    cafeteria: raw.cafeteria.map(placed),
  };
}

/** The ten main stages in order. Past stage 10 the game loops through them again (the original's
 * IsLooped) with harder ore and dearer rentals: see `stageMult`. */
export const STAGES: StageDef[] = [stage1Raw, stage2Raw, stage3Raw, stage4Raw, stage5Raw, stage6Raw, stage7Raw, stage8Raw, stage9Raw, stage10Raw]
  .map(stageFrom)
  .sort((a, b) => a.order - b.order);
/** Which map a stage level plays (1-based level, 10 maps, looped). */
export function stageIndexOf(level: number): number {
  return (Math.max(1, level) - 1) % STAGES.length;
}

/* ---------- equipment & upgrades ---------- */

export interface EquipDef {
  key: string;
  id: number;
  name: string;
  category: "HandTool" | "Vehicle" | "Character";
  sub: string;
  rental: boolean;
  price: number;
  unlock: { type: string; value: number };
  desc: string;
  detail: string;
  tier: number;
  stats: Record<string, number>;
}

export const EQUIP: Record<string, EquipDef> = {};
export const EQUIP_BY_ID = new Map<number, EquipDef>();
for (const [key, q] of Object.entries<any>(E.equipment)) {
  if (!q.reachableInStages1to2 && q.unlock?.type !== "ReachStage") continue;
  const stats: Record<string, number> = {};
  for (const [s, v] of Object.entries<any>(q.stats ?? {})) stats[s] = v.base;
  const d: EquipDef = {
    key,
    id: q.id,
    name: TEXT.equipment[key]?.name ?? q.name,
    category: q.category,
    sub: q.subCategory,
    rental: q.ownership === "Rental",
    price: cheaper(q.price),
    unlock: q.unlock,
    desc: TEXT.equipment[key]?.desc ?? "",
    detail: TEXT.equipment[key]?.detail ?? "",
    tier: q.tier ?? 0,
    stats,
  };
  EQUIP[key] = d;
  EQUIP_BY_ID.set(d.id, d);
}

/** Which upgrade keys belong to which equipment (shown once that equipment is owned/rented). */
export const UPGRADE_OWNER: Record<string, string> = {
  playerMoveSpeed: "player",
  pickaxeAttackPower: "pickaxe",
  sledgeHammerAttackPower: "sledgehammer",
  jackhammerAttackPower: "jackhammer",
  woodenCarrierCargo: "woodenCarrier",
  enhancedBackpackCargo: "cargoPack",
  wheelBarrowCargo: "wheelbarrow",
  smelterSmeltingSpeed: "furnace",
  salesTruckWeightMin: "salesStand",
  hydraulicBreakerAttackPower: "hydraulicBreaker",
  hydraulicBreakerMoveSpeed: "hydraulicBreaker",
  hydraulicBreakerFuelEfficiency: "hydraulicBreaker",
  wheelLoaderCargo: "wheelLoader",
  wheelLoaderMoveSpeed: "wheelLoader",
  wheelLoaderFuelEfficiency: "wheelLoader",
  rollerCrusherAttackPower: "rollerCrusher",
  rollerCrusherMoveSpeed: "rollerCrusher",
  rollerCrusherFuelEfficiency: "rollerCrusher",
  dumpTruckCargo: "dumpTruck",
  dumpTruckMoveSpeed: "dumpTruck",
  dumpTruckFuelEfficiency: "dumpTruck",
  atvMoveSpeed: "allTerrainVehicle",
  // Stages 3+.
  largeHandDrillAttackPower: "largeHandDrill",
  knuckleDrillerAttackPower: "knuckleDriller",
  knuckleDrillerOverheatAddAmount: "knuckleDriller",
  exoskeletonCarrierCargo: "exoCarrier",
  drillCrusherAttackPower: "drillCrusher",
  drillCrusherMoveSpeed: "drillCrusher",
  drillCrusherFuelEfficiency: "drillCrusher",
  crushHammerAttackPower: "crushHammer",
  crushHammerMoveSpeed: "crushHammer",
  crushHammerFuelEfficiency: "crushHammer",
  infernoBreakerAttackPower: "infernoBreaker",
  infernoBreakerMoveSpeed: "infernoBreaker",
  infernoBreakerFuelEfficiency: "infernoBreaker",
  haulTruckCargo: "haulTruck",
  haulTruckMoveSpeed: "haulTruck",
  haulTruckFuelEfficiency: "haulTruck",
  bucketWheelAttackPower: "wheelCrusher",
  bucketWheelCargo: "wheelCrusher",
  bucketWheelMoveSpeed: "wheelCrusher",
  bucketWheelFuelEfficiency: "wheelCrusher",
  fuelTruckFuelAmount: "fuelTruck",
  fuelTruckMoveSpeed: "fuelTruck",
};

export interface UpgradeDef {
  key: string;
  name: string;
  target: string;
  order: number;
  price: number[];
  value: number[];
  /** Second value (Sales Trucks: max load; value = min load). */
  value2?: number[];
  /** Levels up to `from` (START_LEVEL) are the decoded ones; each one past it is worth `step` decoded levels (FAST). */
  from: number;
  step: number;
}
/**
 * The pickaxe hits this many times harder than the original at every level (Mars Miner, user 2026-10-28: instead of
 * the BIG GIFT, "upgraded from the start: two hits and a limestone is done"). With START_LEVEL (Lv.6) that is
 * 12 x 2.1 = 25.2 power, so limestone (50 HP) takes 2 hits; each upgrade adds 0.84. Workers keep their own strength
 * (WorkerUnit.setGear divides it back out).
 */
export const PICKAXE_MUL = 2.1;
export const UPGRADES: Record<string, UpgradeDef> = {};
for (const [key, u] of Object.entries<any>(E.statUpgrades)) {
  const owner = UPGRADE_OWNER[key];
  if (!owner || !(owner === "player" || owner === "furnace" || owner === "salesStand" || EQUIP[owner])) continue;
  UPGRADES[key] = {
    key,
    name: TEXT.upgrades[key] ?? u.name,
    target: u.target,
    order: u.uiOrder ?? 0,
    price: (u.priceToReach as number[]).map(cheaper),
    value: key === "pickaxeAttackPower" ? (u.value as number[]).map((v) => Math.round(v * PICKAXE_MUL * 100) / 100) : u.value,
    value2: u.value2 ?? undefined,
    from: 0,
    step: 1,
  };
}

/**
 * Levels an upgrade starts at (ours). The wheelbarrow comes as if upgraded 4 times: Lv.5, cargo 29
 * (user 2026-10-22: next to the boosts it felt worth little). The pickaxe as if upgraded 5 times (Lv.6, power 12 x
 * PICKAXE_MUL = 25.2: limestone in 2 hits)
 * and the wooden carrier 4 times (Lv.5, cargo 9): user 2026-10-27, "from the first second, smash and carry more".
 * Saves below that are lifted to it.
 * Farm game, 2026-10-29 (the game starts on stage 2 with stage 1's upgrades bought, `fresh`): the Steel Tools Lv.9,
 * farm tools Lv.9 (the crew's), the basket Lv.10 (cargo 14, 28 at PACE.cargo), the wheelbarrow Lv.9 (33, 66: still
 * more than the basket), move speed Lv.6, the Mill and Forge Lv.5 (2.25x), the trucks Lv.7 (4 a load) and the Tractor
 * Lv.5 on all three. The cheapest next ones cost 20-30, so quest 1006 "Buy an Upgrade" x3 is the first sale's cash.
 */
export const START_LEVEL: Record<string, number> = {
  wheelBarrowCargo: 8,
  pickaxeAttackPower: 8,
  sledgeHammerAttackPower: 8,
  woodenCarrierCargo: 9,
  playerMoveSpeed: 5,
  smelterSmeltingSpeed: 4,
  salesTruckWeightMin: 6,
  hydraulicBreakerAttackPower: 4,
  hydraulicBreakerMoveSpeed: 4,
  hydraulicBreakerFuelEfficiency: 4,
};

/** A price on the steps players see (5, 25, 250 …), like `cheaper` but on our own numbers. */
function roundPrice(v: number): number {
  const step = v < 50 ? 1 : v < 500 ? 5 : v < 5000 ? 25 : v < 50000 ? 250 : 2500;
  return Math.max(1, Math.round(v / step) * step);
}
/**
 * Upgrades you can feel (user 2026-10-29 night: "within the first minute the player upgrades once and feels it means a
 * lot; redesign the game"). The decoded curves add about 1 % a level over 100 levels (Steel Tools 54 -> 54.5, walking
 * 6.25 -> 6.3): nothing a player notices. From the level a new game starts at (`from`, state.ts START_LEVEL) ours take
 * big steps, the first ones cheap. Steel Tools 54 -> 95 (bamboo and copper in one chop instead of two), 125 (oranges in
 * one), 165 (silver in 3), 200 (gold in 3), 245 (silver in 2), 300 (gold in 2), then +8 % a level; the basket +4 a level
 * (+8 carried at PACE.cargo), the wheelbarrow +6 (+12), walking +0.3 (5 %) a level for eight levels. The levels below
 * `from` stay the decoded ones. The Chainsaw hits 2.5 times as hard (`CHAINSAW`), so it stays the step after upgraded
 * Steel Tools (base 50 every 0.17 s against 165-200 every 1 s).
 */
const STEPS: Record<string, { from: number; value: (n: number, v: number) => number; price: (n: number) => number }> = {
  sledgeHammerAttackPower: {
    from: 8,
    value: (n) => [95, 125, 165, 200, 245, 300][n - 1] ?? Math.round(300 * 1.08 ** (n - 6)),
    price: (n) => [120, 300, 600, 1000, 1500, 2200][n - 1] ?? roundPrice(2200 * 1.3 ** (n - 6)),
  },
  woodenCarrierCargo: { from: 9, value: (n, v) => v + 4 * n, price: (n) => roundPrice(80 * 1.45 ** (n - 1)) },
  wheelBarrowCargo: { from: 8, value: (n, v) => v + 6 * n, price: (n) => roundPrice(100 * 1.45 ** (n - 1)) },
  playerMoveSpeed: {
    from: 5,
    value: (n, v) => +(v + 0.3 * Math.min(n, 8) + 0.05 * Math.max(0, n - 8)).toFixed(2),
    price: (n) => roundPrice(150 * 1.5 ** (n - 1)),
  },
};
for (const [k, s] of Object.entries(STEPS)) {
  const u = UPGRADES[k];
  if (!u) continue;
  u.value = [...u.value];
  u.price = [...u.price];
  const v0 = Number(u.value[s.from]);
  for (let i = s.from + 1; i < u.value.length; i++) {
    u.value[i] = s.value(i - s.from, v0);
    u.price[i] = s.price(i - s.from);
  }
}
const CHAINSAW = 2.5;
if (UPGRADES.jackhammerAttackPower) UPGRADES.jackhammerAttackPower.value = UPGRADES.jackhammerAttackPower.value.map((v) => Math.round(Number(v) * CHAINSAW * 10) / 10);

/**
 * Every upgrade climbs FAST decoded levels a purchase (user 2026-10-29 night: "upgrades much faster than the original:
 * one upgrade worth 3-5 levels"), at the decoded price of one, from the level a new game starts at: value[i] = the
 * decoded value at from + FAST (i - from); the list ends where the decoded one runs out (25 purchases on most). STEPS'
 * own curves already take steps that size or bigger. The Workshop shows the level reached in decoded levels
 * (Lv.9 -> Lv.13, `shownLevel`).
 */
const FAST = 4;
for (const [k, u] of Object.entries(UPGRADES)) {
  const from = START_LEVEL[k] ?? 0;
  u.from = from;
  u.step = FAST;
  if (k in STEPS) continue;
  const v = u.value;
  const v2 = u.value2;
  const p = u.price;
  const at = (i: number, len: number) => Math.min(len - 1, i <= from ? i : from + (i - from) * FAST);
  const n = from + 1 + Math.floor((v.length - 1 - from) / FAST);
  u.value = Array.from({ length: n }, (_, i) => v[at(i, v.length)]);
  if (v2) u.value2 = Array.from({ length: n }, (_, i) => v2[at(i, v2.length)]);
  u.price = Array.from({ length: n }, (_, i) => p[Math.min(p.length - 1, i)]);
}

/** The level a player sees for upgrade level `L` (0-based): FAST decoded levels a purchase past the start. */
export function shownLevel(key: string, L: number): number {
  const u = UPGRADES[key];
  if (!u || L <= u.from) return L + 1;
  return u.from + 1 + (L - u.from) * u.step;
}



/* ---------- quests, dialogue, workers, boosts ---------- */

export interface QuestDef {
  id: number;
  stage: number;
  type: string;
  text: string;
  target: number;
  condition: number;
  reward: { item: string; amount: number };
  /** The reward grows with the stage level (QuestMultiplierData; groups 2 and 1000). */
  scaled: boolean;
  guide: { type: string; detail: string };
}
/**
 * Our own counts for a few quests (farm game, user 2026-10-28): 1025, half way through stage 1, has the player dig up at
 * least 2 rocks (it was 10 metal ores, 5 at PACE.quest). The opening on stage 2 (2026-10-29 evening, user: "the start is a
 * bit fast, task after task breaks the game up"): harvest 10 rice cells (it was 1), take 20 sheaves to the Mill (5), sell
 * 10 sacks (3), so each card lasts a while instead of a new one every few seconds; "Keep Harvesting" 30 before hiring.
 */
const QUEST_TARGET: Record<number, number> = { 1025: 2, 1001: 10, 1003: 20, 1004: 10, 1028: 30, 1006: 1 };
/**
 * Quests left out (same day): 1013 "Save 300 for a Wheelbarrow", 1014 "Visit the Farm Shop" and 1015 "Rent a Wheelbarrow":
 * the wheelbarrow is free now and comes with the first tool (Game.buyTool), so 1016 "Push the Wheelbarrow" follows 1012.
 * Saves from before 2026-10-29 index the chain with only these left out (`questIndexBefore1029`).
 */
const SKIP_BEFORE_1029 = new Set([1013, 1014, 1015]);
/**
 * A new game starts on stage level START_STAGE (user 2026-10-29: "start on level 2, drop level 1"), with the kit of a
 * player who finished stage 1 (state.ts `fresh`). Of stage 1's quests only the opening stays, played on stage 2's
 * small rice field (stagevar.py RICE_FIELD): 1001-1006 (harvest the rice, gather it, the Mill, sell, the Workshop, buy
 * upgrades) and 1016 "Push the Wheelbarrow"; stage 2's own chain follows. Stage 1's map only comes back as level 11.
 */
export const START_STAGE = 2;
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
/** The chain of that afternoon (saves with qv 2): 1001-1006, 1016, then stage 2's own. */
const SKIP_QV2 = new Set([...SKIP_BEFORE_1029, ...range(1007, 1012), ...range(1017, 1032)]);
/**
 * Since the evening (qv 3; user: "the start is a bit fast; hiring two minutes later; the wheelbarrow a bit later too"):
 * four opening cards with bigger counts (QUEST_TARGET), without 1002 "Gather Up the Harvest" (the Mill quest needs the
 * gathering anyway) and 1005 "Visit the Workshop" (1006 "Buy an Upgrade" takes you there; the "Collect Your Cash" wait
 * moved to it). And `MOVE_AFTER`: the wheelbarrow (1016, delivered when its quest comes up) after 1033 "Work the New
 * Plot"; then 1035 "Sell Cut Gems" and stage 1's 1028 "Keep Harvesting" (30 cells, QUEST_TARGET) before hiring (1034),
 * about two and a half minutes later than it came that afternoon.
 */
const SKIP_QUESTS = new Set([...SKIP_QV2, 1002, 1005].filter((id) => id !== 1028));
const MOVES_QV3: [number, number][] = [
  [1016, 1033],
  [1028, 1035],
  [1034, 1028],
];
/**
 * Since that night (qv 4; user: "within the first minute the player upgrades once and feels it means a lot"): the
 * first upgrade (1006, one is enough now) comes right after the rice reaches the Mill, before selling, paid from the
 * kit's $1,000; then 1033 "Chop the Bamboo" (the arrow leads to the trees), where the stronger Steel Tools show at once
 * (bamboo in one chop instead of two, `STEPS`); then the sale, the wheelbarrow, "Keep Harvesting" and hiring. Stage 2's
 * map is laid out in rings for this (stagevar.py RINGS): rice, bamboo, orange trees and copper, then silver, gold and
 * emeralds deepest, so 1035 "Sell Cut Emeralds" comes after 1042 "Buy the Chainsaw", the tool for that ring.
 */
const MOVE_AFTER: [number, number][] = [
  [1006, 1003],
  [1033, 1006],
  [1035, 1042],
  // Hiring after the first machine (1037): the bamboo goes in one chop now, so it came no later than that afternoon.
  [1034, 1037],
];
/** Group 1 in play order: each moved quest taken out and put back right after its anchor. */
function ordered<T extends { id: number }>(list: T[], moves = MOVE_AFTER): T[] {
  const out = [...list];
  for (const [id, after] of moves) {
    const i = out.findIndex((q) => q.id === id);
    const j = out.findIndex((q) => q.id === after);
    if (i < 0 || j < 0) continue;
    const [q] = out.splice(i, 1);
    out.splice(out.findIndex((x) => x.id === after) + 1, 0, q);
  }
  return out;
}
const COUNTED = new Set(["DestroyOre", "CollectMineral", "ReturnMineralToSmelter", "SellIngot", "DestroyOreByCategory", "SellIngotByCategory"]);
/** "Save {0} for …" follows the cheaper prices it is saving up for; counted quests ask for PACE.quest of their number. */
function questTarget(q: any): number {
  if (q.id in QUEST_TARGET) return QUEST_TARGET[q.id];
  if (q.type === "HoldCurrency") return cheaper(q.target);
  if (COUNTED.has(q.type) && q.target > 5 && PACE.quest !== 1) return Math.max(5, Math.round((q.target * PACE.quest) / 5) * 5);
  return q.target;
}
const questOf = (q: any): QuestDef => ({
  id: q.id,
  stage: typeof q.stage === "number" ? q.stage : parseInt(String(q.stage), 10) || 0,
  type: q.type,
  text: (TEXT.quests[String(q.id)] ?? "").replace("{0}", questTarget(q).toLocaleString("en-US")),
  target: questTarget(q),
  condition: q.condition,
  reward: q.reward?.item === "Money" ? { ...q.reward, amount: Math.round(q.reward.amount * PACE.reward) } : q.reward,
  scaled: !!q.rewardScaledByQuestMultiplier,
  guide: q.guide?.type === "ToastMessage" ? { ...q.guide, detail: TEXT.toasts[q.guide.detail] ?? "" } : q.guide,
});
// Idle-reward claims belong to a meta system we don't have: those cards are left out.
const kept = (g: any[], skip: Set<number>) => g.filter((q) => q.type !== "ClaimRndReward" && !skip.has(q.id));
const played = (g: any[]) => kept(g, SKIP_QUESTS).map(questOf);
/** Group 1's quest ids in the chains saves may hold (the groups after it are the same in all of them). */
const G1_BEFORE: number[] = kept(E.quests.group1, SKIP_BEFORE_1029).map((q) => q.id);
const G1_QV2: number[] = kept(E.quests.group1, SKIP_QV2).map((q) => q.id);
const G1_QV3: number[] = ordered(kept(E.quests.group1, SKIP_QUESTS), MOVES_QV3).map((q) => q.id);
const G1_NOW: number[] = ordered(kept(E.quests.group1, SKIP_QUESTS)).map((q) => q.id);
/**
 * A quest index saved with an older chain (`qv` missing: before 2026-10-29; 2: that afternoon; 3: that evening), in today's chain:
 * the same quest, or the next one of the old chain that today's still has.
 */
export function questIndexFrom(i: number, qv?: number): number {
  const old = qv === 3 ? G1_QV3 : qv === 2 ? G1_QV2 : G1_BEFORE;
  if (i >= old.length) return i - old.length + G1_NOW.length;
  for (let k = i; k < old.length; k++) {
    const j = G1_NOW.indexOf(old[k]);
    if (j >= 0) return j;
  }
  return G1_NOW.length;
}
/**
 * The guide chain as the original runs it: group 1 (stages 1-4) once, group 2 six times, then
 * group 1000 for ever (here 60 rounds, far more than anyone plays). Saves keep an index into this
 * list, so it only ever grows at the end.
 */
export const QUESTS: QuestDef[] = [
  ...ordered(kept(E.quests.group1, SKIP_QUESTS)).map(questOf),
  ...Array.from({ length: 6 }, () => played(E.quests.group2 ?? [])).flat(),
  ...Array.from({ length: 60 }, () => played(E.quests.group1000 ?? [])).flat(),
];
export const QUEST_MULT = (E.quests.multiplierByLevel_forUseMultiplierQuests ?? {}) as Record<string, number>;

export interface DialogueDef {
  id: number;
  type: string;
  lines: string[];
}
export const DIALOGUE: DialogueDef[] = (E.onboardingSequence as any[]).map((d) => ({
  id: d.id,
  type: d.type,
  // ⚠ Same number of lines as the source: some entries are played in parts by position.
  lines: TEXT.dialogue[String(d.id)] ?? [],
}));
// Ours: 1601 tells the player that letting go after mining walks on to the next rock (Game.autoMine).
DIALOGUE.push({ id: 1601, type: "AutoMine", lines: TEXT.dialogue["1601"] ?? [] });

export interface WorkerProfile {
  id: number;
  name: string;
  role: "Mining" | "Carrying";
  tier: number;
  price: number;
  trait: string;
  desc: string;
  stats: { moveSpeed: number; stamina: number; power: number; cargo: number };
  recommended: string[];
}
export const WORKER_PROFILES: WorkerProfile[] = (E.workers.profiles as any[]).map((p) => ({
  id: p.id,
  name: TEXT.workers[String(p.id)]?.name ?? "",
  role: p.role,
  tier: p.tier,
  price: cheaper(p.hirePrice),
  trait: TEXT.workers[String(p.id)]?.trait ?? "",
  desc: TEXT.workers[String(p.id)]?.desc ?? "",
  stats: {
    moveSpeed: p.stats.moveSpeed.value,
    stamina: p.stats.staminaAmount.value,
    power: p.stats.attackPower.value,
    cargo: p.stats.cargo.value,
  },
  recommended: Object.entries<any>(p.stats)
    .filter(([, v]) => v.recommended)
    .map(([k]) => k),
}));
export const WORKER_RULES = {
  hirePriceMult: E.workers.hirePriceStageMultiplier as Record<string, number>,
  recruit: (E.workers.recruit as any[]).find((r) => r.gameMode === "MainStage"),
  onboarding: E.workers.onboardingApplicants as { profileId: number; role: string }[],
  staminaRecoverSeconds: E.workers.staminaRecoverSeconds as number,
};

export const GAMEPLAY = E.gameplayConstants as {
  criticalDamageMultiplier: number;
  miningRangePlayerAndWorker: number;
  minecartCapacity: number;
  minecartLoadWaitSeconds: number;
  minecartUnloadIntervalSeconds: number;
  stackTransferIntervalSeconds: number;
  dropCollectDelaySeconds: number;
  oilStationMaxBarrels: number;
  fuelPerOilBarrel: number;
  oilAbsorbIntervalSeconds: number;
  extraOilStationGenerateIntervalSeconds?: number;
  autoDiggerDigIntervalSeconds: number;
  vehicleEmptyFuelMoveSpeedMulti: number;
  mainClearProgressPercent: number;
};

export const RV_BOOSTS = E.rvBoosts.boosts as any[];
for (const b of RV_BOOSTS) {
  const t = TEXT.boosts[String(b.id)];
  b.title = t?.title ?? "BOOST";
  b.description = t?.description ?? "";
}
export const RV_CONFIG = E.rvBoosts.remoteConfig as Record<string, string>;
export const MANAGEMENT = E.management as any;
for (const f of MANAGEMENT.floors ?? []) {
  const t = TEXT.floors[String(f.id)];
  f.name = t?.name ?? "";
  f.title = t?.title ?? null;
}
for (const n of MANAGEMENT.treeNodes ?? []) {
  n.title = TEXT.research[String(n.id)] ?? "";
  if (typeof n.price === "number") n.price = cheaper(n.price);
}
export const STAGE_MULT = E.stageMultipliers as Record<string, { oreHpMultiplier: number; heavyEquipmentRentMultiplier: number }>;
/** Ore HP / rental price multipliers of a stage level (the table ends at 21; later levels keep its last row). */
export function stageMult(level: number): { oreHpMultiplier: number; heavyEquipmentRentMultiplier: number } {
  const top = Math.max(...Object.keys(STAGE_MULT).map(Number));
  return STAGE_MULT[String(Math.min(Math.max(1, level), top))] ?? { oreHpMultiplier: 1, heavyEquipmentRentMultiplier: 1 };
}
export const ITEM_MULT = E.itemMultipliersByStage as any;
export const REWARDS = E.rewards as any;
/** Per stage ("stage3" …) and structure group: expansion levels, and the ore deposit of an auto digger. */
export const STRUCTURE_INFO = E.structures as Record<string, Record<string, any[]>>;
