import { world, system, CommandPermissionLevel, CustomCommandStatus, CustomCommandParamType } from "@minecraft/server";

// Koi chat message nahi
const STOP = "query.ground_speed > 0.5 || query.is_sneaking || !query.is_on_ground";
const play = (p, name) => p.playAnimation(`animation.farm.${name}`, { controller: "farm_emote", stopExpression: STOP, blendOutTime: 0.2 });

function sit(p) {
  if (!p.isOnGround || p.getComponent("minecraft:riding")) return;
  play(p, "stop");
  const seat = p.dimension.spawnEntity("farm:seat", p.location);
  if (!seat.getComponent("minecraft:rideable")?.addRider(p)) seat.remove();
}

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
  add("sit", sit);
  add("lay", (p) => play(p, "lay"));
  add("dance", (p, n) => play(p, n === 0 ? "stop" : `dance${n}`), [{ type: CustomCommandParamType.Integer, name: "number" }]);
});

// khali seat hata do
system.runInterval(() => {
  for (const id of ["overworld", "nether", "the_end"]) {
    for (const seat of world.getDimension(id).getEntities({ type: "farm:seat" })) {
      if (!seat.getComponent("minecraft:rideable")?.getRiders().length) seat.remove();
    }
  }
}, 20);
