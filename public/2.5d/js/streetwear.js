// Draw in character coordinates, with local, supersampled textures for each mesh.
function layer(x, y, width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width * 4;
  canvas.height = height * 4;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(4, 0, 0, 4, -4 * x, -4 * y);
  ctx.lineJoin = ctx.lineCap = "round";
  return ctx;
}

function paint(ctx, path, fill, stroke, width = 1) {
  const shape = new Path2D(path);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill(shape);
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke(shape);
  }
}

function gradient(ctx, x, y, dx, dy, colors) {
  const ramp = ctx.createLinearGradient(x, y, x + dx, y + dy);
  colors.forEach((color, i) => ramp.addColorStop(i / (colors.length - 1), color));
  return ramp;
}

export const maskTints = {
  graphite: [0.19, 0.21, 0.26],
  ivory: [1, 0.98, 0.92],
  glacier: [0.53, 0.82, 1],
  lilac: [0.79, 0.68, 0.94],
};

export function faceMask() {
  const ctx = layer(196, 154, 184, 128);
  for (const side of [1, -1]) {
    ctx.save();
    if (side < 0) ctx.setTransform(-4, 0, 0, 4, 380 * 4, -154 * 4);
    const loop = "M233 202 Q217 192 211 174 Q207 194 235 224";
    paint(ctx, loop, null, "#404350", 3.3);
    paint(ctx, loop, null, "#dddfe6", 1.9);
    ctx.restore();
  }
  const cloth = gradient(ctx, 228, 0, 120, 0, ["#989eab","#d7dce4","#fff","#cdd2de","#888f9e"]);
  paint(ctx, "M226 198 Q253 199 279 188 Q288 184 297 188 Q323 199 350 198 L345 225 Q324 260 288 266 Q252 260 231 225 Z",
    cloth, "#303341", 1.25);
  paint(ctx, "M231 219 Q258 237 288 236 Q318 237 345 219 Q321 258 288 265 Q255 258 231 219", "#46536b38");
  paint(ctx, "M229 201 Q257 202 283 190 Q288 188 293 190 Q319 202 347 201 M234 225 Q266 260 288 261 Q310 260 342 225",
    null, "#575e7177", 0.8);
  paint(ctx, "M288 190 C294 207 291 236 288 262", null, "#626c8055", 1.2);
  paint(ctx, "M287 190 C292 208 289 236 287 261", null, "#ffffffa8", 1);
  return ctx.canvas;
}

export function foldedHood() {
  const ctx = layer(170, 208, 236, 132);
  const fabric = gradient(ctx, 0, 220, 0, 92, ["#ebedf1","#fff","#aaaeb9","#54586a"]);
  paint(ctx, "M185 295 Q181 279 199 264 Q197 249 221 243 Q232 223 254 224 Q288 215 322 224 Q344 223 355 243 Q379 249 377 264 Q395 279 391 295 L350 337 H226 Z", fabric, "#242531", 1.8);
  paint(ctx, "M207 269 Q237 237 288 235 Q339 237 369 269 L340 311 H236 Z", "#606575");
  for (const side of [1,-1]) {
    ctx.save();
    if (side < 0) ctx.setTransform(-4, 0, 0, 4, 406 * 4, -208 * 4);
    paint(ctx, "M186 293 Q203 268 244 262 L267 297 L219 318 Z", fabric, "#484b58", 1);
    paint(ctx, "M201 263 Q220 247 242 249 M197 289 Q216 277 228 277", null, "#555969", 1.2);
    ctx.restore();
  }
  return ctx.canvas;
}

export function hoodieFront() {
  const ctx = layer(240, 280, 96, 320);
  paint(ctx, "M242 285 Q288 324 334 285 L334 305 Q288 346 242 305 Z", "#141a3044");
  paint(ctx, "M244 301 Q288 338 332 301", null, "#ffffff80", 1.3);
  for (const side of [-1,1]) {
    const x = 288 + side * 17;
    const y = side < 0 ? 409 : 394;
    const cord = `M${x} 316 q${side*4} 19 0 41 T${x} ${y}`;
    ctx.beginPath();
    ctx.arc(x,316,3.7,0,Math.PI*2);
    ctx.fillStyle = "#303443";
    ctx.fill();
    ctx.strokeStyle = "#c8cbd2";
    ctx.stroke();
    paint(ctx, cord, null, "#14152491", 4);
    paint(ctx, cord, null, "#eee9da", 2.3);
    paint(ctx, `M${x} ${y-2} v8`, null, "#313541", 3);
    paint(ctx, `M${x-0.6} ${y} v5`, null, "#bec1ce", 0.8);
  }
  paint(ctx, "M242 503 Q261 492 262 466 H314 Q315 492 334 503 V559 H242 Z", "#25263622", "#181a304f", 1.4);
  paint(ctx, "M244 506 Q264 496 265 469 H311 Q312 496 332 506", null, "#ffffff68", 1);
  return ctx.canvas;
}
