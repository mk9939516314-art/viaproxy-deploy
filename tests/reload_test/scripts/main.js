import { world, system, GameMode } from "@minecraft/server";
import { spawnSimulatedPlayer } from "@minecraft/server-gametest";
const out = (m) => console.warn(`RESULT ${m}`);
const names = () => world.getAllPlayers().map((p) => p.name).sort().join(",");
const dim = () => world.getDimension("overworld");
async function before() {
  dim().runCommand("tickingarea add circle 0 100 0 2 rtest true");
  await system.waitTicks(200);
  dim().getBlock({ x: 0, y: 99, z: 0 }).setType("minecraft:stone");
  const t = spawnSimulatedPlayer({ dimension: dim(), x: 0.5, y: 100, z: 0.5 }, "tester", GameMode.Survival);
  await system.waitTicks(20);
  t.runCommand("farm:bot 1");
  await system.waitTicks(140);
  world.setDynamicProperty("phase", 1);
  out(`before reload players=${names()}`);
  out("READY");
}
async function after() {
  await system.waitTicks(200);
  out(`after reload players=${names()}`);
  const t = world.getAllPlayers().find((p) => p.name === "tester");
  t.runCommand("scriptevent farm:bot chor");
  await system.waitTicks(140);
  out(`chor join players=${names()}`);
  t.runCommand("scriptevent farm:bot chor leave");
  await system.waitTicks(140);
  out(`chor leave players=${names()}`);
  t.runCommand("farm:bot 1 leave");
  await system.waitTicks(40);
  out(`bot1 leave players=${names()}`);
  out("DONE");
}
const fail = (e) => out(`ERROR ${e} ${e.stack} DONE`);
world.afterEvents.worldLoad.subscribe(() => { if (!world.getDynamicProperty("phase")) before().catch(fail); });
system.run(() => { if (world.getDynamicProperty("phase") === 1) after().catch(fail); });
