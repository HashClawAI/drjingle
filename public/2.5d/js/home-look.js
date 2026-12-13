import { catalog } from "./catalog.js?v=17";

export const HOME_KEY = "drjingle_home_look_v1";

export function homeLook(saved) {
  const look = {
    pose: typeof saved?.pose === "string" ? saved.pose : "idle",
    hair: saved?.hair ?? "orig",
    shirt: saved?.shirt ?? "white_tee",
    shirtHex: saved?.shirtHex ?? "",
  };
  for (const key of ["outfit", "mask", "glasses", "headphones", "pin", "pants", "shoes"]) {
    look[key] = Object.hasOwn(catalog[key], saved?.[key]) ? saved[key] : "original";
  }
  return look;
}
