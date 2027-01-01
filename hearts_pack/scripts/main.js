import { world, system, HudElement, HudVisibility } from "@minecraft/server";

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (!initialSpawn) return; // sirf join par, respawn par nahi
  player.onScreenDisplay.setHudVisibility(HudVisibility.Hide, [HudElement.Health]);
  system.runTimeout(() => {
    if (player.isValid) {
      player.onScreenDisplay.setHudVisibility(HudVisibility.Reset, [HudElement.Health]);
    }
  }, 100); // 100 ticks = 5 second
});
