import { world, system, GameMode, CommandPermissionLevel, CustomCommandStatus, CustomCommandParamType } from "@minecraft/server";
import { spawnSimulatedPlayer } from "@minecraft/server-gametest";

// Koi chat message nahi
const MAX = 6; // 2 GB RAM: har bot lagbhag ek player jitna load
const live = new Map();
const load = () => JSON.parse(world.getDynamicProperty("farm:bots") ?? "{}");
const save = (b) => world.setDynamicProperty("farm:bots", JSON.stringify(b));

function protect(bot) {
  for (const [effect, amplifier] of [["resistance", 4], ["fire_resistance", 0], ["water_breathing", 0], ["regeneration", 4], ["saturation", 0]]) {
    try { bot.addEffect(effect, 600, { amplifier, showParticles: false }); } catch {}
  }
}

function spawn(id, at) {
  const dimension = world.getDimension(at.d);
  const bot = spawnSimulatedPlayer({ dimension, x: at.x, y: at.y, z: at.z }, String(id), GameMode.Survival);
  live.set(String(id), bot);
  protect(bot);
  try { bot.teleport({ x: at.x, y: at.y, z: at.z }, { dimension, rotation: { x: at.rx, y: at.ry } }); } catch {}
}

function add(id, player) {
  const bots = load();
  if (bots[id] || Object.keys(bots).length >= MAX) return;
  const l = player.location, r = player.getRotation();
  const at = { d: player.dimension.id, x: l.x, y: l.y, z: l.z, rx: r.x, ry: r.y };
  spawn(id, at);
  bots[id] = at;
  save(bots);
}

function leave(id) {
  const bots = load();
  delete bots[id];
  save(bots);
  try { live.get(String(id))?.disconnect(); } catch {}
  live.delete(String(id));
}

system.beforeEvents.startup.subscribe(({ customCommandRegistry: reg }) => {
  reg.registerEnum("farm:botaction", ["leave"]);
  reg.registerCommand(
    {
      name: "farm:bot",
      description: "Bot add / leave",
      permissionLevel: CommandPermissionLevel.GameDirectors,
      cheatsRequired: false,
      mandatoryParameters: [{ type: CustomCommandParamType.Integer, name: "number" }],
      optionalParameters: [{ type: CustomCommandParamType.Enum, name: "farm:botaction" }],
    },
    (origin, id, action) => {
      const player = origin.sourceEntity;
      if (id < 1 || (action !== "leave" && player?.typeId !== "minecraft:player")) return { status: CustomCommandStatus.Failure };
      system.run(() => (action === "leave" ? leave(id) : add(id, player)));
      return { status: CustomCommandStatus.Success };
    },
  );
});

// restart ke baad wapas lao, zinda rakho, jagah se hilne na do
system.runInterval(() => {
  for (const [id, at] of Object.entries(load())) {
    try {
      const bot = live.get(id);
      if (!bot || !bot.isValid) { spawn(id, at); continue; }
      const health = bot.getComponent("minecraft:health");
      if (health && health.currentValue <= 0) bot.respawn();
      protect(bot);
      const l = bot.location;
      if (bot.dimension.id !== at.d || Math.hypot(l.x - at.x, l.y - at.y, l.z - at.z) > 0.7) {
        bot.teleport({ x: at.x, y: at.y, z: at.z }, { dimension: world.getDimension(at.d), rotation: { x: at.rx, y: at.ry } });
      }
    } catch {}
  }
}, 100);
