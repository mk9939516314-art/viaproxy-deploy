import { world, system, CommandPermissionLevel, CustomCommandStatus, CustomCommandParamType } from "@minecraft/server";

// Koi chat message nahi
const TAG = "farm_emote";
const active = new Map();

// "0" = animation apne aap band nahi hoti; band karna server karta hai
const play = (p, name) => p.playAnimation(`animation.farm.${name}`, { controller: "farm_emote", stopExpression: "0", blendOutTime: 0.2 });

const ease = { easeTime: 0.6, easeType: "InOutSine" };
function cameraOut(p) {
  const h = p.getHeadLocation();
  const yaw = (p.getRotation().y * Math.PI) / 180;
  const len = Math.hypot(1, 0.25);
  const dir = { x: -Math.sin(yaw) / len, y: 0.25 / len, z: Math.cos(yaw) / len };
  let dist = 4;
  const hit = p.dimension.getBlockFromRay(h, dir, { maxDistance: dist, includePassableBlocks: false });
  if (hit) {
    const b = hit.block.location, f = hit.faceLocation;
    dist = Math.max(0.5, Math.hypot(b.x + f.x - h.x, b.y + f.y - h.y, b.z + f.z - h.z) - 0.3);
  }
  p.camera.setCamera("minecraft:free", {
    location: { x: h.x + dir.x * dist, y: h.y + dir.y * dist, z: h.z + dir.z * dist },
    facingLocation: { x: h.x, y: h.y - 0.7, z: h.z },
    easeOptions: ease,
  });
}

function cameraBack(p) {
  const h = p.getHeadLocation(), v = p.getViewDirection();
  p.camera.setCamera("minecraft:free", { location: h, facingLocation: { x: h.x + v.x, y: h.y + v.y, z: h.z + v.z }, easeOptions: ease });
  system.runTimeout(() => {
    if (p.isValid && !active.has(p.id)) p.camera.clear();
  }, 13);
}

const safe = (what, fn) => { try { fn(); } catch (e) { console.warn(`Emote ${what}: ${e}`); } };

function stop(p, camera = true) {
  const s = active.get(p.id);
  if (!s) return;
  active.delete(p.id);
  safe("stop", () => p.removeTag(TAG));
  safe("anim", () => play(p, "stop"));
  if (s.seat?.isValid) safe("seat", () => s.seat.remove());
  if (camera) safe("camera", () => cameraBack(p));
}

function start(p, name) {
  stop(p, false);
  let seat;
  if (name === "sit") {
    if (!p.isOnGround) return p.camera.clear();
    seat = p.dimension.spawnEntity("farm:seat", p.location);
    if (!seat.getComponent("minecraft:rideable")?.addRider(p)) { seat.remove(); return p.camera.clear(); }
  } else {
    safe("anim", () => play(p, name));
  }
  const l = p.location;
  active.set(p.id, { p, seat, name, at: { x: l.x, y: l.y, z: l.z }, dim: p.dimension.id, tick: system.currentTick, shot: false });
  p.addTag(TAG);
}

system.runInterval(() => {
  for (const s of [...active.values()]) {
    const p = s.p;
    if (!p.isValid) { active.delete(p.id); if (s.seat?.isValid) s.seat.remove(); continue; }
    const age = system.currentTick - s.tick;
    // sit mein player seat par aa jaye tab camera lagao
    if (!s.shot && age >= 4) { s.shot = true; safe("camera", () => cameraOut(p)); }
    const l = p.location;
    const moved = s.name === "sit"
      ? age > 10 && !p.getComponent("minecraft:riding")
      : p.isSneaking || p.isJumping || p.dimension.id !== s.dim || Math.hypot(l.x - s.at.x, l.z - s.at.z) > 0.35;
    if (moved) stop(p);
  }
}, 2);

world.afterEvents.playerSpawn.subscribe(({ player }) => {
  safe("join", () => { active.delete(player.id); player.removeTag(TAG); player.camera.clear(); });
});

system.beforeEvents.startup.subscribe(({ customCommandRegistry: reg }) => {
  const add = (name, run, params = []) =>
    reg.registerCommand(
      { name: `farm:${name}`, description: name, permissionLevel: CommandPermissionLevel.Any, cheatsRequired: false, mandatoryParameters: params },
      (origin, arg) => {
        const p = origin.sourceEntity;
        if (p?.typeId !== "minecraft:player") return { status: CustomCommandStatus.Failure };
        if (arg !== undefined && (arg < 0 || arg > 100)) return { status: CustomCommandStatus.Failure };
        system.run(() => run(p, arg));
        return { status: CustomCommandStatus.Success };
      },
    );
  add("sit", (p) => start(p, "sit"));
  add("lay", (p) => start(p, "lay"));
  add("dance", (p, n) => (n === 0 ? stop(p) : start(p, `dance${n}`)), [{ type: CustomCommandParamType.Integer, name: "number" }]);
});

// khali seat hata do
system.runInterval(() => {
  for (const id of ["overworld", "nether", "the_end"]) {
    for (const seat of world.getDimension(id).getEntities({ type: "farm:seat" })) {
      if (!seat.getComponent("minecraft:rideable")?.getRiders().length) seat.remove();
    }
  }
}, 40);
