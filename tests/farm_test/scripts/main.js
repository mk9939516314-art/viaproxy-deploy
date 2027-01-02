// Asli server par: 3 layer water-harvest farm banata hai aur planter ko check karta hai
import { world, system, GameMode, ItemStack, BlockPermutation } from "@minecraft/server";
import { spawnSimulatedPlayer } from "@minecraft/server-gametest";
const out = (m) => console.warn(`RESULT ${m}`);
const LAYERS = [100, 106, 112], W = 7, L = 14, TOTAL = LAYERS.length * W * L;
const dim = () => world.getDimension("overworld");
const set = (x, y, z, t) => dim().getBlock({ x, y, z }).setType(`minecraft:${t}`);
const sleep = (t) => system.waitTicks(t);
function count(type, dy) {
  let n = 0;
  for (const y of LAYERS) for (let x = 0; x < W; x++) for (let z = 0; z < L; z++)
    if (dim().getBlock({ x, y: y + dy, z })?.typeId === `minecraft:${type}`) n++;
  return n;
}
const water = () => count("water", 1) + count("flowing_water", 1);
function seedsLeft() {
  const c = dim().getBlock({ x: 9, y: 101, z: 0 }).getComponent("minecraft:inventory").container;
  let n = 0;
  for (let i = 0; i < c.size; i++) n += c.getItem(i)?.amount ?? 0;
  return n;
}
async function main() {
  dim().runCommand("tickingarea add circle 0 100 0 4 farmtest true");
  await sleep(200);
  dim().runCommand("gamerule randomtickspeed 0");
  for (const y of LAYERS) {
    for (let x = -3; x <= 9; x++) for (let z = -1; z <= L; z++) set(x, y - 1, z, "stone");
    for (let z = -1; z <= L; z++) { set(-1, y, z, "water"); set(W, y, z, "water"); set(-2, y, z, "stone"); set(W + 1, y, z, "stone"); }
    for (const z of [-1, L]) for (let x = -1; x <= W; x++) { set(x, y, z, "stone"); set(x, y + 1, z, "stone"); }
    for (let x = 0; x < W; x++) for (let z = 0; z < L; z++) set(x, y, z, "farmland");
    for (let z = 0; z < L; z++) {
      const d = dim().getBlock({ x: -1, y: y + 1, z });
      d.setPermutation(BlockPermutation.resolve("minecraft:dispenser", { facing_direction: 5 }));
      d.getComponent("minecraft:inventory").container.setItem(0, new ItemStack("minecraft:water_bucket", 1));
      set(-1, y + 2, z, "redstone_wire");
    }
    set(-1, y + 1, -1, "stone");
    dim().getBlock({ x: -1, y: y + 2, z: -1 }).setPermutation(BlockPermutation.resolve("minecraft:stone_button", { facing_direction: 1 }));
  }
  set(9, 101, 0, "chest");
  const box = dim().getBlock({ x: 9, y: 101, z: 0 }).getComponent("minecraft:inventory").container;
  for (let i = 0; i < box.size; i++) box.setItem(i, new ItemStack("minecraft:wheat_seeds", 64));
  const bot = spawnSimulatedPlayer({ dimension: dim(), x: 8.5, y: 107, z: 10.5 }, "1", GameMode.Survival);
  bot.addEffect("resistance", 20000, { amplifier: 4, showParticles: false });
  out(`built soil=${count("farmland", 0)}/${TOTAL} seeds=${seedsLeft()}`);

  const grow = (skip) => {
    let i = 0;
    for (const y of LAYERS) for (let x = 0; x < W; x++) for (let z = 0; z < L; z++) {
      const b = dim().getBlock({ x, y: y + 1, z });
      if (i++ >= skip && b.typeId === "minecraft:wheat") b.setPermutation(b.permutation.withState("growth", 7));
    }
  };
  for (let round = 1; round <= 2; round++) {
    let t = 0;
    while (count("wheat", 1) < TOTAL && t < 1200) { await sleep(20); t += 20; }
    out(`round${round} planted=${count("wheat", 1)}/${TOTAL} after=${t / 20}s`);
    grow(1); await sleep(100);
    out(`round${round} one_not_grown water=${water()} (0 hona chahiye)`);
    grow(0);
    t = 0;
    while (water() === 0 && t < 200) { await sleep(2); t += 2; }
    out(`round${round} button_auto water_after=${t / 20}s`);
    const on = system.currentTick;
    await sleep(60);
    out(`round${round} water=${water()} wheat=${count("wheat", 1)}`);
    t = 0;
    while (water() > 0 && t < 400) { await sleep(2); t += 2; }
    out(`round${round} water_gone=${(system.currentTick - on) / 20}s_after_start left=${water()}`);
  }
  let t = 0;
  while (count("wheat", 1) < TOTAL && t < 600) { await sleep(20); t += 20; }
  out(`final replant=${count("wheat", 1)}/${TOTAL} farmland=${count("farmland", 0)}`);
  const here = { x: 8.5, y: 101, z: 5.5 };
  const tagged = () => bot.hasTag("farm_emote");
  for (const cmd of ["sit", "lay", "dance 1", "dance 6", "dance 100"]) {
    bot.teleport(here); await sleep(40);
    const r = bot.runCommand(`farm:${cmd}`); await sleep(30);
    const on = tagged(), riding = !!bot.getComponent("minecraft:riding");
    if (cmd === "sit") bot.teleport({ x: 8.5, y: 101, z: 8.5 }); else bot.teleport({ x: 8.5, y: 101, z: 8.5 });
    await sleep(30);
    if (cmd === "sit" && tagged()) { bot.runCommand("farm:dance 0"); await sleep(20); }
    out(`emote "${cmd}" ok=${r.successCount} started=${on} riding=${riding} stopped=${!tagged()}`);
  }
  const v = world.getAllPlayers().find((p) => p.name === "viewer");
  out(`viewer joined=${!!v}`);
  if (v) {
    v.teleport({ x: 8.5, y: 101, z: 5.5 }); await sleep(100);
    for (const cmd of ["lay", "dance 1", "dance 0"]) { const r = v.runCommand(`farm:${cmd}`); await sleep(60); out(`viewer "${cmd}" ok=${r.successCount} tag=${v.hasTag("farm_emote")}`); }
  }
  out("DONE");
}
world.afterEvents.worldLoad.subscribe(() => main().catch((e) => out(`ERROR ${e} ${e.stack} DONE`)));
