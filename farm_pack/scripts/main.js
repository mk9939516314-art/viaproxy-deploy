import { world, system, EquipmentSlot, BlockVolume } from "@minecraft/server";

// ===== Auto planter (koi chat message nahi) =====
const STICK = "farm:stick";
const HALF = 50;             // 100 x 100 x 100, bot ya stick ke aas-paas
const WAIT = 200;            // paani / fasal hatne ke 10 second baad
const CROPS = {
  "minecraft:wheat_seeds": "minecraft:wheat",
  "minecraft:beetroot_seeds": "minecraft:beetroot",
  "minecraft:carrot": "minecraft:carrots",
  "minecraft:potato": "minecraft:potatoes",
};
const BOXES = ["minecraft:chest", "minecraft:trapped_chest", "minecraft:barrel"];
const emptySince = new Map();
const soil = new Map();
const chests = new Map();
let found = true; // true = dobara dhoondo

const loadAreas = () => JSON.parse(world.getDynamicProperty("farm:areas") ?? "[]");
const saveAreas = (a) => world.setDynamicProperty("farm:areas", JSON.stringify(a));
const inside = (a, d, l) => a.d === d && Math.abs(a.x - l.x) <= HALF && Math.abs(a.z - l.z) <= HALF;

function setArea(player, dim, loc, remove) {
  const a = { d: dim.id, x: Math.floor(loc.x), y: Math.floor(loc.y), z: Math.floor(loc.z) };
  const old = loadAreas();
  const areas = old.filter((o) => !inside(o, a.d, a));
  if (!remove) areas.push(a);
  saveAreas(areas.slice(-10));
  found = true;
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

const isBot = (p) => p.hasTag("farm_bot") || /^\d+$/.test(p.name); // /bot 1, /bot 2 ...
function centers() {
  const list = loadAreas().slice();
  for (const p of world.getAllPlayers()) {
    if (!isBot(p)) continue;
    const l = p.location;
    list.push({ d: p.dimension.id, x: Math.floor(l.x), y: Math.floor(l.y), z: Math.floor(l.z) });
  }
  return list;
}

// farmland aur chest dhoondna: 16x16x16 tukdon mein, taaki lag na ho
function* discover() {
  for (const c of centers()) {
    const dim = world.getDimension(c.d);
    const { min, max } = dim.heightRange;
    for (let x = c.x - HALF; x < c.x + HALF; x += 16) {
      for (let y = Math.max(min, c.y - HALF); y < Math.min(max, c.y + HALF); y += 16) {
        for (let z = c.z - HALF; z < c.z + HALF; z += 16) {
          try {
            const to = { x: Math.min(x + 15, c.x + HALF - 1), y: Math.min(y + 15, c.y + HALF - 1, max - 1), z: Math.min(z + 15, c.z + HALF - 1) };
            const hits = dim.getBlocks(new BlockVolume({ x, y, z }, to), { includeTypes: ["minecraft:farmland", ...BOXES] }, true);
            for (const l of hits.getBlockLocationIterator()) {
              const t = dim.getBlock(l)?.typeId;
              const entry = { d: c.d, x: l.x, y: l.y, z: l.z };
              const key = `${c.d},${l.x},${l.y},${l.z}`;
              if (t === "minecraft:farmland") soil.set(key, entry);
              else if (BOXES.includes(t)) chests.set(key, entry);
            }
          } catch (e) { console.warn(`SmartFarm scan: ${e}`); }
          yield;
        }
      }
    }
  }
}

const blockAt = (p) => { try { return world.getDimension(p.d).getBlock(p); } catch { return undefined; } };

function* containers() {
  for (const p of chests.values()) {
    const b = blockAt(p);
    if (b && BOXES.includes(b.typeId)) yield b.getComponent("minecraft:inventory")?.container;
  }
  for (const p of world.getAllPlayers()) if (isBot(p)) yield p.getComponent("minecraft:inventory")?.container;
}

function* seedSlots() {
  for (const box of containers()) {
    if (!box) continue;
    for (let s = 0; s < box.size; s++) {
      let item;
      while ((item = box.getItem(s)) && CROPS[item.typeId]) yield { box, s, item };
    }
  }
}

function* plant() {
  const ready = [];
  for (const [key, p] of soil) {
    const b = blockAt(p);
    if (!b) continue;
    if (b.typeId !== "minecraft:farmland") { soil.delete(key); emptySince.delete(key); continue; }
    if (b.above()?.typeId !== "minecraft:air") { emptySince.delete(key); continue; } // paani ya fasal
    if (!emptySince.has(key)) emptySince.set(key, system.currentTick);
    else if (system.currentTick - emptySince.get(key) >= WAIT) ready.push({ key, p });
    yield;
  }
  if (!ready.length) return;
  const seeds = seedSlots();
  for (const { key, p } of ready) {
    const next = seeds.next();
    if (next.done) return; // seeds khatam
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

let planting = false, searching = false, lastSearch = 0, known = 0;
system.runInterval(() => {
  const count = centers().length;
  if (!count) return;
  if (!searching && (found || count !== known || system.currentTick - lastSearch >= 600)) {
    searching = true; found = false; known = count; lastSearch = system.currentTick;
    system.runJob((function* () { try { yield* discover(); } finally { searching = false; } })());
  }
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
