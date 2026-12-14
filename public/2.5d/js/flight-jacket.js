// The flight jacket and moving arm plates share the rig's 576 x 1024 coordinates.
// Preserve the hands and crossing forearms in front of the zipper.
const foreground = {
  arms_crossed: "M130 440L180 426L190 424Q168 408 179 400Q175 390 191 394L191 386Q221 396 233 421L261 417L309 408Q338 407 370 413L419 437L427 492Q410 502 335 502L274 507L265 496L243 487Q189 503 150 493Z",
  thinking: "M140 425L207 388L245 331L292 354L293 382L240 451L307 444L352 440Q392 427 420 438L411 497L273 510L268 501L259 494L215 495Q199 514 187 490L145 473Z",
  clap: "M140 432L244 410Q250 380 267 351L278 336H301L291 364Q311 354 304 380Q310 376 331 390Q329 360 343 360L351 410L429 435L419 500L333 471L335 446L307 440L284 421L255 440L246 470L148 504Z",
  heart: "M141 410L203 390L233 357L266 341Q276 344 289 358Q302 342 311 341L344 357L374 390L437 410L418 477L379 459L367 427Q325 420 315 421L289 432L262 421L207 428L190 455L152 478Z",
  namaste: "M146 442L255 409Q263 364 280 323Q285 320 290 325Q297 317 301 331Q315 369 321 410L425 441L415 505L327 470L310 445L289 431L263 445L250 471L155 504Z",
};

// Wrist edges and sleeve seams in the original pose space. The first pair
// follows the hand, the second pair widens toward the elbow. The last
// vector controls the curve around the wrist, especially on raised arms.
const cuffs = {
  adjust_glasses: [[136,242, 186,257, 117,275, 169,294, -2,2]],
  clap: [[242,412, 252,449, 207,420, 219,481, -3,4], [349,410, 334,452, 383,421, 363,481, -2,0]],
  cheer: [[85,265, 131,270, 68,305, 132,305, 0,12]],
  shrug: [[96,378, 131,365, 89,415, 143,388, 5,10], [449,364, 484,378, 438,388, 487,415, -6,12]],
  thumbs_up: [[85,345, 125,344, 70,382, 133,371, 1,14]],
  thinking: [[257,450, 258,495, 293,447, 296,508, -2,0], [245,330, 294,359, 218,365, 268,399, 0,0]],
  present: [[73,383, 104,365, 70,418, 125,390, 6,14]],
  heart: [[202,393, 208,439, 168,401, 177,454, -2,1], [373,393, 368,440, 411,402, 398,453, 5,2]],
  wave: [[73,340, 115,332, 63,375, 125,358, 3,11]],
  arms_crossed: [[258,484, 260,495, 295,476, 300,505, -1,0], [320,410, 329,452, 283,414, 289,477, 3,0]],
  namaste: [[253,411, 263,457, 216,422, 228,479, -2,2], [319,411, 309,456, 355,421, 341,475, 0,0]],
  peace: [[91,342, 133,339, 78,378, 141,367, 3,12]],
};

// Blend out the baked button clusters on the sleeve side of each seam.
// Each ellipse follows the placket, and stays clear of the hands.
const plackets = {
  shrug:[[95,425,14,4,1.17],[482,425,14,4,-1.17]],
  wave:[[71,384,16,6,1.28]],
  cheer:[[74,311,14,6,1.72]],
  peace:[[86,385,15,5,1.35]],
  thumbs_up:[[77,393,14,5,1.30]],
  present:[[78,427,14,5,1.16]],
  adjust_glasses:[[118,289,21,8,-1.06]],
  clap:[[211,468,24,10,-.32],[372,469,23,10,.26]],
  thinking:[[256,394,21,10,-.8],[304,497,22,8,-.07]],
  heart:[[161,445,23,10,-.26],[413,448,24,10,.26]],
  namaste:[[222,468,22,10,-.32],[357,468,22,10,.32]],
  arms_crossed:[[283,458,20,9,-.35],[306,495,19,8,0]],
};

function paintCuff(ctx, points, shade, base, light) {
  const [ax,ay,bx,by,cx,cy,dx,dy,bendX,bendY] = points;
  const ink = "#181824";
  // Quadratic curves across the wrist and gathered sleeve.
  const curve = (t) => {
    const s = 1-t, bulge = 4*t*s;
    return [s*ax+t*bx+bulge*bendX,s*ay+t*by+bulge*bendY,
            s*cx+t*dx+bulge*bendX*.55,s*cy+t*dy+bulge*bendY*.55];
  };
  const path = new Path2D();
  path.moveTo(ax,ay);
  path.quadraticCurveTo((ax+bx)/2+2*bendX,(ay+by)/2+2*bendY,bx,by);
  path.lineTo(dx,dy);
  path.quadraticCurveTo((cx+dx)/2+1.1*bendX,(cy+dy)/2+1.1*bendY,cx,cy);
  path.closePath();
  ctx.save();
  // The knit wraps the sleeve, with a dark turn at both edges.
  const g = ctx.createLinearGradient((ax+cx)/2,(ay+cy)/2,(bx+dx)/2,(by+dy)/2);
  g.addColorStop(0,shade);
  g.addColorStop(.35,base);
  g.addColorStop(.68,base);
  g.addColorStop(1,shade);
  ctx.fillStyle=g;
  ctx.fill(path);
  ctx.strokeStyle=ink;
  ctx.lineWidth=1.45;
  ctx.stroke(path);
  ctx.clip(path);
  const ribs=Math.round(Math.hypot(bx-ax,by-ay)/3);
  for(let i=1;i<ribs;i++){
    for(const [offset,color,width] of [[0,"#08091657",1.25],[.32,light+"99",.8]]) {
      const [x,y,u,v]=curve((i+offset)/ribs);
      ctx.strokeStyle=color;
      ctx.lineWidth=width;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
    }
  }
  ctx.lineWidth=4;
  ctx.strokeStyle="#0003";
  ctx.stroke(path);
  ctx.restore();
}

function finishSleeves(ctx,pose) {
  const base = "#e4560d";
  for (const [x,y,w,h,angle] of plackets[pose.id] || []) {
    ctx.save();
    ctx.globalCompositeOperation="source-atop";
    ctx.translate(x,y);
    ctx.rotate(angle);
    ctx.scale(w,h);
    const cloth=ctx.createRadialGradient(0,0,0,0,0,1.15);
    cloth.addColorStop(0,base);
    cloth.addColorStop(.72,base);
    cloth.addColorStop(1,base+"00");
    ctx.fillStyle=cloth;
    ctx.fillRect(-1.2,-1.2,2.4,2.4);
    ctx.restore();
  }
  for (const cuff of cuffs[pose.id] || []) {
    paintCuff(ctx,cuff,"#100f14","#333236","#696461");
  }
}

// Place the original pocket and patch along the upper arm. The far edge
// disappears behind the forearm as the elbow comes forward.
const sleevePocket = {
  shrug:        [406,343, 0.82, 0.78, 0.14, 443],
  clap:         [405,342, 0.83, 0.85, 0.09, 422],
  namaste:      [405,342, 0.83, 0.85, 0.09, 422],
  heart:        [412,338, 0.87, 0.82,-0.13, 395],
  thinking:     [402,342, 0.77, 0.85, 0.17, 421],
  arms_crossed: [402,342, 0.77, 0.85, 0.17, 421],
};

function paintSleevePocket(ctx, id, plate) {
  const [x,y,sx,sy,angle,limit] = sleevePocket[id];
  ctx.save();
  ctx.clip(new Path2D(`M384 312H469V${limit+4}Q432 ${limit-8} 384 ${limit+9}Z`));
  ctx.translate(x,y);
  ctx.rotate(angle);
  ctx.scale(sx,sy);
  ctx.translate(-408,-344);
  ctx.clip(new Path2D("M407 345L430 344L437 367L411 370Z M403 380L439 373Q452 402 456 445L419 451Z"));
  ctx.drawImage(plate,-64,0,704,1024);
  ctx.restore();
}

// The plate already has a dropped right sleeve. Reuse that whole sleeve
// when the arm is at rest, keeping the clenched hand for the cheer pose.
export function flightWaist(ctx,pose,plate,source) {
  const resting = !sleevePocket[pose.id];
  const fist = pose.id === "cheer";
  ctx.save();
  ctx.beginPath();
  ctx.rect(0,514,576,510);
  ctx.clip();
  ctx.clearRect(0,514,576,510);
  const right = resting ? "H490V704" : "H396L399 553L398 560L396 566L400 602V704";
  ctx.clip(new Path2D("M176 514"+right+" V1024H165V600L171 560L172 539Z"));
  if (fist) ctx.clip(new Path2D("M0 514H490V597H412V690H490V1024H0Z"));
  ctx.drawImage(plate,-64,0,704,1024);
  ctx.restore();
  if (fist) {
    // Align the fist with the cuff of the bomber rather than the wider blazer.
    ctx.save();
    ctx.clip(new Path2D("M414 595Q433 588 454 596L455 605L469 634L458 670H398V613Z"));
    ctx.drawImage(source,-75,3,704,1024);
    ctx.restore();
  }
}

export function paintFlight(ctx,pose,plate) {
  const resting = !sleevePocket[pose.id];
  ctx.save();
  const arms = foreground[pose.id];
  if (arms) ctx.clip(new Path2D("M0 170H576V700H0Z "+arms),"evenodd");
  // Clear the flared side seams only below the pose's elbows.
  const seamTop = ["cheer", "adjust_glasses"].includes(pose.id) ? 453 : 508;
  ctx.clearRect(140,seamTop,48,514-seamTop);
  if (!resting) ctx.clearRect(385,seamTop,46,514-seamTop);
  const right = resting ? "L490 278V514" : "L417 305Q382 369 387 456L396 514";
  ctx.clip(new Path2D("M159 306L211 224H366 "+right+" H176L182 457Q183 395 159 306Z"));
  ctx.clearRect(150,360,360,154);
  if (resting) ctx.clearRect(370,257,120,105);
  ctx.drawImage(plate,-64,0,704,1024);
  if (arms) {
    ctx.globalCompositeOperation = "source-atop";
    ctx.translate(0,3);
    ctx.fillStyle = "#160b1138";
    ctx.fill(new Path2D(arms));
  }
  ctx.restore();
  // The gap between the fingers reveals the same shirt folds and zipper.
  if (pose.id === "heart") {
    ctx.save();
    ctx.clip(new Path2D("M264 375 Q275 382 288 383Q300 383 312 375 Q328 398 311 406 Q294 409 289 417 Q286 409 268 406 Q249 399 264 375Z"));
    ctx.drawImage(plate,-64,0,704,1024);
    ctx.restore();
  }
  if (!resting) paintSleevePocket(ctx,pose.id,plate);
  finishSleeves(ctx,pose);
}
