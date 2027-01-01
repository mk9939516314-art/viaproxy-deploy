import { world, system, EquipmentSlot } from "@minecraft/server";

// ===== Auto planter (koi chat message nahi) =====
const STICK = "farm:stick";
const HALF = 100;            // 200 x 200
const HEIGHT = 5;            // center se 5 upar / neeche
const WAIT = 2400;           // 2 minute
const CROPS = {
  "minecraft:wheat_seeds": "minecraft:wheat",
  "minecraft:beetroot_seeds": "minecraft:beetroot",
  "minecraft:carrot": "minecraft:carrots",
  "minecraft:potato": "minecraft:potatoes",
};
const emptySince = new Map();

const loadAreas = () => JSON.parse(world.getDynamicProperty("farm:areas") ?? "[]");
const saveAreas = (a) => world.setDynamicProperty("farm:areas", JSON.stringify(a));
const inside = (a, d, l) => a.d === d && Math.abs(a.x - l.x) <= HALF && Math.abs(a.z - l.z) <= HALF;

function setArea(player, dim, loc, remove) {
  const a = { d: dim.id, x: Math.floor(loc.x), y: Math.floor(loc.y), z: Math.floor(loc.z) };
  const old = loadAreas();
  const areas = old.filter((o) => !inside(o, a.d, a));
  if (!remove) areas.push(a);
  saveAreas(areas.slice(-10));
  cache.clear();
  try {
    player?.playSound(remove ? "note.bass" : "random.levelup");
    dim.spawnParticle("minecraft:villager_happy", { x: a.x + 0.5, y: a.y + 1.5, z: a.z + 0.5 });
  } catch {}
}

const lastUse = new Map();
function useStick(player, block) {
  if ((lastUse.get(player.id) ?? -100) > system.currentTick - 20) return;
  lastUse.set(player.id, system.currentTick);
  const remove = player.isSneaking; // sneak + hit = area band
  system.run(() => setArea(player, block.dimension, block.location, remove));
}
const holding = (p) => p.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand)?.typeId;

world.afterEvents.entityHitBlock.subscribe(({ damagingEntity: p, hitBlock }) => {
  if (p.typeId === "minecraft:player" && holding(p) === STICK) useStick(p, hitBlock);
});
world.beforeEvents.playerInteractWithBlock.subscribe((e) => {
  if (e.itemStack?.typeId === STICK) { e.cancel = true; useStick(e.player, e.block); }
});
world.afterEvents.entitySpawn.subscribe(({ entity }) => {
  try {
    if (entity.typeId !== "minecraft:item" || entity.getComponent("minecraft:item")?.itemStack.typeId !== STICK) return;
    system.runTimeout(() => {
      if (entity.isValid) setArea(undefined, entity.dimension, entity.location, false);
    }, 30);
  } catch {}
});

const cache = new Map(); // poora area sirf har 5 minute mein scan hota hai
function* scan(area) {
  const dim = world.getDimension(area.d);
  const id = `${area.d},${area.x},${area.y},${area.z}`;
  let found = cache.get(id);
  if (!found || system.currentTick - found.at >= 6000) {
    found = { at: system.currentTick, chests: [], soil: [] };
    for (let x = area.x - HALF; x < area.x + HALF; x++) {
      for (let z = area.z - HALF; z < area.z + HALF; z++) {
        for (let y = area.y - HEIGHT; y <= area.y + HEIGHT; y++) {
          let t;
          try { t = dim.getBlock({ x, y, z })?.typeId; } catch { continue; } // unloaded chunk
          if (t === "minecraft:chest" || t === "minecraft:barrel" || t === "minecraft:trapped_chest") found.chests.push({ x, y, z });
          else if (t === "minecraft:farmland") found.soil.push({ x, y, z });
        }
        yield;
      }
    }
    cache.set(id, found);
  }
  const get = (p) => { try { return dim.getBlock(p); } catch { return undefined; } };
  const chests = [], ready = [];
  for (const p of found.chests) { const b = get(p); if (b) chests.push(b); }
  for (const p of found.soil) {
    const b = get(p);
    if (b?.typeId !== "minecraft:farmland") continue;
    const key = `${area.d},${p.x},${p.y},${p.z}`;
    if (b.above()?.typeId !== "minecraft:air") { emptySince.delete(key); continue; }
    if (!emptySince.has(key)) emptySince.set(key, system.currentTick);
    else if (system.currentTick - emptySince.get(key) >= WAIT) ready.push({ key, b });
    yield;
  }
  let c = 0, s = 0;
  for (const { key, b } of ready) {
    let planted = false;
    while (!planted && c < chests.length) {
      let box;
      try { box = chests[c].getComponent("minecraft:inventory")?.container; } catch {}
      if (!box || s >= box.size) { c++; s = 0; continue; }
      const item = box.getItem(s);
      const crop = item && CROPS[item.typeId];
      if (!crop) { s++; continue; }
      try {
        const up = b.above();
        if (b.typeId !== "minecraft:farmland" || up?.typeId !== "minecraft:air") break;
        up.setType(crop);
        if (item.amount > 1) { item.amount -= 1; box.setItem(s, item); }
        else box.setItem(s, undefined);
        emptySince.delete(key);
        planted = true;
      } catch { break; }
    }
    yield;
  }
}

let busy = false;
system.runInterval(() => {
  if (busy) return;
  const areas = loadAreas();
  if (!areas.length) return;
  busy = true;
  system.runJob((function* () {
    try { for (const a of areas) yield* scan(a); }
    finally { busy = false; }
  })());
}, 600);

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
