import { world, system, EquipmentSlot, BlockVolume } from "@minecraft/server";

// ===== Auto farm: bot "1" ke aas-paas 50x50x50 (koi chat message nahi) =====
const HALF = 25;
const WAIT = 200;        // paani hatne ke 10 second baad bijai
const GAP = 100;         // button dobara 5 second baad
const CROPS = {
  "minecraft:wheat_seeds": "minecraft:wheat",
  "minecraft:beetroot_seeds": "minecraft:beetroot",
  "minecraft:carrot": "minecraft:carrots",
  "minecraft:potato": "minecraft:potatoes",
};
const GROWN = new Set(Object.values(CROPS));
const BOXES = ["minecraft:chest", "minecraft:trapped_chest", "minecraft:barrel"];
const SWITCHES = ["minecraft:lever", "minecraft:stone_button", "minecraft:wooden_button", "minecraft:polished_blackstone_button",
  ...["spruce", "birch", "jungle", "acacia", "dark_oak", "mangrove", "cherry", "bamboo", "pale_oak", "crimson", "warped"].map((w) => `minecraft:${w}_button`)];

let farm;                // ek baar ka scan
let scanning = false, planting = false, cycling = false, retryAt = 0, noSeeds = false;
const emptySince = new Map();
const bot = () => world.getAllPlayers().find((p) => p.name === "1");
const blockAt = (p) => { try { return world.getDimension(farm.d).getBlock(p); } catch { return undefined; } };

function* scan(at, d) {
  const dim = world.getDimension(d);
  const { min, max } = dim.heightRange;
  const result = { d, at, soil: [], chests: [], switches: [] };
  const types = ["minecraft:farmland", ...BOXES, ...SWITCHES];
  for (let x = at.x - HALF; x < at.x + HALF; x += 10) {
    for (let y = Math.max(min, at.y - HALF); y < Math.min(max, at.y + HALF); y += 10) {
      for (let z = at.z - HALF; z < at.z + HALF; z += 10) {
        try {
          const to = { x: Math.min(x + 9, at.x + HALF - 1), y: Math.min(y + 9, at.y + HALF - 1, max - 1), z: Math.min(z + 9, at.z + HALF - 1) };
          for (const l of dim.getBlocks(new BlockVolume({ x, y, z }, to), { includeTypes: types }, true).getBlockLocationIterator()) {
            const t = dim.getBlock(l)?.typeId;
            const pos = { x: l.x, y: l.y, z: l.z };
            if (t === "minecraft:farmland") result.soil.push(pos);
            else if (BOXES.includes(t)) result.chests.push(pos);
            else if (SWITCHES.includes(t)) result.switches.push(pos);
          }
        } catch (e) { console.warn(`SmartFarm scan: ${e}`); }
        yield;
      }
    }
  }
  farm = result.soil.length ? result : undefined;
  console.warn(`SmartFarm scan done soil=${result.soil.length} chests=${result.chests.length} switches=${result.switches.length}`);
}

function startScan() {
  const p = bot();
  if (!p || scanning) return;
  scanning = true;
  retryAt = system.currentTick + 600;
  const l = p.location;
  const at = { x: Math.floor(l.x), y: Math.floor(l.y), z: Math.floor(l.z) };
  system.runJob((function* () { try { yield* scan(at, p.dimension.id); } finally { scanning = false; } })());
}
// dobara scan chahiye to: /scriptevent farm:scan
system.afterEvents.scriptEventReceive.subscribe(({ id }) => {
  if (id === "farm:scan") { farm = undefined; retryAt = 0; emptySince.clear(); }
});

function* seedSlots() {
  const boxes = farm.chests.map(blockAt).filter((b) => b && BOXES.includes(b.typeId)).map((b) => b.getComponent("minecraft:inventory")?.container);
  boxes.push(bot()?.getComponent("minecraft:inventory")?.container);
  for (const box of boxes) {
    if (!box) continue;
    for (let s = 0; s < box.size; s++) {
      let item;
      while ((item = box.getItem(s)) && CROPS[item.typeId]) yield { box, s, item };
    }
  }
}

function* plant() {
  const ready = [];
  for (const p of farm.soil) {
    const b = blockAt(p);
    if (!b) continue;
    const key = `${p.x},${p.y},${p.z}`;
    if (b.typeId !== "minecraft:farmland" || b.above()?.typeId !== "minecraft:air") { emptySince.delete(key); continue; }
    if (!emptySince.has(key)) emptySince.set(key, system.currentTick);
    else if (system.currentTick - emptySince.get(key) >= WAIT) ready.push({ key, p });
    yield;
  }
  if (!ready.length) return;
  const seeds = seedSlots();
  for (const { key, p } of ready) {
    const next = seeds.next();
    if (next.done) { noSeeds = true; return; }
    noSeeds = false;
    const { box, s, item } = next.value;
    try {
      const b = blockAt(p);
      const up = b?.above();
      if (b?.typeId === "minecraft:farmland" && up?.typeId === "minecraft:air") {
        up.setType(CROPS[item.typeId]);
        if (item.amount > 1) { item.amount -= 1; box.setItem(s, item); }
        else box.setItem(s, undefined);
        emptySince.delete(key);
      }
    } catch (e) { console.warn(`SmartFarm plant: ${e}`); }
    yield;
  }
}

// 100% fasal pak gayi? (seeds khatam hon to khali jagah ko chhod dete hain)
function allGrown() {
  let crops = 0;
  for (const p of farm.soil) {
    const b = blockAt(p);
    if (!b) return false;                       // chunk loaded nahi
    if (b.typeId !== "minecraft:farmland") continue;
    const up = b.above();
    if (up.typeId === "minecraft:air" && noSeeds) continue;
    if (!GROWN.has(up.typeId) || up.permutation.getState("growth") !== 7) return false;
    crops++;
  }
  return crops > 0;
}

function setSwitch(pos, on) {
  const b = blockAt(pos);
  if (!b || !SWITCHES.includes(b.typeId)) return;
  const state = b.typeId === "minecraft:lever" ? "open_bit" : "button_pressed_bit";
  b.setPermutation(b.permutation.withState(state, on));
}
function press() {
  for (const p of farm.switches) {
    try { setSwitch(p, true); } catch (e) { console.warn(`SmartFarm press: ${e}`); }
  }
  const list = farm.switches.slice();
  system.runTimeout(() => { for (const p of list) { try { setSwitch(p, false); } catch {} } }, 20);
}

async function harvest() {
  cycling = true;
  try {
    press();                       // paani aaya
    await system.waitTicks(GAP);
    press();                       // paani hata
    await system.waitTicks(100);
  } finally { cycling = false; }
}

system.runInterval(() => {
  const p = bot();
  if (!p) return;
  if (farm && (p.dimension.id !== farm.d || Math.hypot(p.location.x - farm.at.x, p.location.z - farm.at.z) > 4)) { farm = undefined; retryAt = 0; }
  if (!farm) {
    if (system.currentTick >= retryAt) startScan();
    return;
  }
  if (!cycling && farm.switches.length && allGrown()) harvest().catch((e) => console.warn(`SmartFarm harvest: ${e}`));
  if (!planting) {
    planting = true;
    system.runJob((function* () { try { yield* plant(); } finally { planting = false; } })());
  }
}, 20);

// ===== Creeper: damage hoga, blocks nahi tootenge =====
world.beforeEvents.explosion.subscribe((e) => {
  if (e.source?.typeId === "minecraft:creeper") e.setImpactedBlocks([]);
});

// ===== Haath mein torch = roshni =====
const LIGHTS = {
  "minecraft:torch": 14, "minecraft:soul_torch": 10, "minecraft:copper_torch": 14,
  "minecraft:lantern": 15, "minecraft:soul_lantern": 10, "minecraft:glowstone": 15,
  "minecraft:sea_lantern": 15, "minecraft:shroomlight": 15, "minecraft:lit_pumpkin": 15,
};
const loadLit = () => JSON.parse(world.getDynamicProperty("farm:lit") ?? "{}");
const lit = new Map();

function clear(p) {
  try {
    const b = world.getDimension(p.d).getBlock(p);
    if (!b) return false;
    if (b.typeId.startsWith("minecraft:light_block")) b.setType("minecraft:air");
    return true;
  } catch { return false; }
}
const leftovers = [];
system.run(() => leftovers.push(...Object.values(loadLit())));

system.runInterval(() => {
  let changed = false;
  for (let i = leftovers.length - 1; i >= 0; i--) {
    if (clear(leftovers[i])) { leftovers.splice(i, 1); changed = true; }
  }
  const seen = new Set();
  for (const pl of world.getAllPlayers()) {
    seen.add(pl.id);
    try {
      const eq = pl.getComponent("minecraft:equippable");
      const level = Math.max(
        LIGHTS[eq?.getEquipment(EquipmentSlot.Mainhand)?.typeId] ?? 0,
        LIGHTS[eq?.getEquipment(EquipmentSlot.Offhand)?.typeId] ?? 0);
      const h = pl.getHeadLocation();
      const pos = { d: pl.dimension.id, x: Math.floor(h.x), y: Math.floor(h.y), z: Math.floor(h.z), level };
      const old = lit.get(pl.id);
      if (old && level && ["d", "x", "y", "z", "level"].every((k) => old[k] === pos[k])) continue;
      if (old) { if (!clear(old)) leftovers.push(old); lit.delete(pl.id); changed = true; }
      if (!level) continue;
      const b = pl.dimension.getBlock(pos);
      if (b?.typeId !== "minecraft:air") continue;
      b.setType(`minecraft:light_block_${level}`);
      lit.set(pl.id, pos); changed = true;
    } catch {}
  }
  for (const [id, old] of lit) {
    if (!seen.has(id)) { if (!clear(old)) leftovers.push(old); lit.delete(id); changed = true; }
  }
  if (changed) {
    world.setDynamicProperty("farm:lit", JSON.stringify(Object.fromEntries([...leftovers, ...lit.values()].map((v, i) => [i, v]))));
  }
}, 2);
