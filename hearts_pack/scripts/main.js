import { world, system, HudElement, HudVisibility } from "@minecraft/server";

// creative jaisa HUD; gamemode nahi badalta
const HIDE = [HudElement.Health, HudElement.Hunger, HudElement.Armor, HudElement.ProgressBar, HudElement.AirBubbles];

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (!initialSpawn) return; // sirf join par, respawn par nahi
  player.onScreenDisplay.setHudVisibility(HudVisibility.Hide, HIDE);
  system.runTimeout(() => {
    if (player.isValid) {
      player.onScreenDisplay.setHudVisibility(HudVisibility.Reset, HIDE);
    }
  }, 100); // 100 ticks = 5 second
});
