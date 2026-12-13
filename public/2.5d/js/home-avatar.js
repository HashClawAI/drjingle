import { Live2DMeshStage, SHIRT_PRESETS } from "./mesh_rig.js?v=18";
import { HOME_KEY, homeLook } from "./home-look.js?v=18";

async function start(canvas) {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(HOME_KEY)); } catch { /* use defaults */ }
  const look = homeLook(saved ?? JSON.parse(canvas.dataset.look));
  const stage = new Live2DMeshStage(canvas);
  stage.bgMode = "transparent";
  stage.setFraming("full");
  stage.camera.zoom = 1.10;
  await stage.loadAssets("/2.5d/assets", look);
  canvas.dataset.pose = stage.curPoseId;
  stage.setWardrobe(look);
  if (Object.hasOwn(SHIRT_PRESETS, look.shirt)) stage.setShirtStyle(look.shirt);
  if (typeof look.shirtHex === "string" && look.shirtHex) stage.setCustomShirtHex(look.shirtHex);

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const p = stage.params;
  let x = 0, y = 0, targetX = 0, targetY = 0;
  let visible = false, last = 0, frame;
  window.addEventListener("pointermove", e => {
    if (!visible || reduced.matches) return;
    const box = canvas.getBoundingClientRect();
    targetX = Math.tanh((e.clientX - box.left - box.width / 2) / box.width);
    targetY = Math.tanh((e.clientY - box.top - box.height * 0.15) / box.height);
  }, { passive: true });
  const reset = () => { targetX = targetY = 0; };
  document.documentElement.addEventListener("pointerleave", reset);
  window.addEventListener("blur", reset);

  function draw(now) {
    if (!reduced.matches) frame = requestAnimationFrame(draw);
    if (last && now - last < 32) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const ease = 1 - Math.exp(-10 * dt);
    x += (targetX - x) * ease;
    y += (targetY - y) * ease;
    p.angleX = x * 19;
    p.angleY = -y * 13.5;
    p.angleZ = x * 4;
    p.bodyAngleX = x * 7;
    p.bodyAngleY = -y * 4;
    p.eyeBallX = x * 0.8;
    p.eyeBallY = y * 0.75;
    p.breath = reduced.matches ? 0.5 : 0.5 + 0.4 * Math.sin(now / 710);
    p.eyeLOpen = p.eyeROpen = reduced.matches ? 1 : Math.min(1, Math.abs(now % 4100 - 3200) / 95);
    stage.render(dt);
    if (!canvas.hasAttribute("data-ready")) canvas.dataset.ready = "";
  }
  function refresh() {
    cancelAnimationFrame(frame);
    last = 0;
    if (reduced.matches) { reset(); x = y = 0; }
    if (visible && !document.hidden) frame = requestAnimationFrame(draw);
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refresh();
  }).observe(canvas);
  reduced.addEventListener("change", refresh);
  document.addEventListener("visibilitychange", refresh);
}

const canvas = document.getElementById("home-avatar");
canvas.addEventListener("webglcontextlost", () => { canvas.dataset.fallback = ""; });
start(canvas).catch(error => {
  canvas.dataset.fallback = "";
  console.warn("Home avatar", error);
});
