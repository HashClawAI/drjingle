import { catalog } from "./catalog.js?v=15";

export const HOME_KEY = "drjingle_home_look_v1";

export function homeLook(saved) {
  const look = {
    pose: typeof saved?.pose === "string" ? saved.pose : "idle",
    hair: saved?.hair ?? "orig",
    shirt: saved?.shirt ?? "white_tee",
    shirtHex: saved?.shirtHex ?? "",
  };
  for (const key of ["outfit", "glasses", "headphones", "pin", "pants", "shoes"]) {
    look[key] = Object.hasOwn(catalog[key], saved?.[key]) ? saved[key] : "original";
  }
  return look;
}

// v1 stored one flat night outfit. New saves never overwrite that backup.
export const sceneKey = scene => `drjingle_home_${scene}_v2`;

export function readScenes(defaults, storage) {
  function read(key) {
    try { return JSON.parse((storage ?? window.localStorage).getItem(key)); }
    catch { return null; }
  }
  const day = read(sceneKey("day")) ?? defaults.day ?? { outfit: "flight" };
  const night = read(sceneKey("night")) ?? read(HOME_KEY) ?? defaults.night ?? defaults;
  const scenes = { day: homeScene(day), night: homeScene(night) };
  // Retired garments inherit the scene default without losing the saved pose.
  if (day.outfit && !Object.hasOwn(catalog.outfit, day.outfit)) scenes.day.outfit = "flight";
  return scenes;
}

export function homeScene(source) {
  return { ...homeLook(source), pose: source?.pose || "idle" };
}
