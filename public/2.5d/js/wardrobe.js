import { paintFlight, flightWaist } from "./flight-jacket.js?v=1";
import { jacketHems } from "./jacket-hems.js?v=1";
import { paintHeadphones } from "./headphones.js?v=5";

// Shadow, nylon midtone and highlight for the moving sleeves.
const flightTones = [[135,37,0],[246,90,8],[255,172,85]];

const jackets = {
  navy: [0.72, 0.94, 1.32, 0],
  forest: [0.77, 1.1, 0.88, 0],
  sand: [1.6, 1.39, 1.07, 29],
  burgundy: [1.35, 0.68, 0.8, 9],
  midnight: [0.5, 0.63, 0.91, 0],
  slate: [1.04, 1.1, 1.17, 9],
  olive: [1.0, 1.01, 0.63, 10],
  plum: [1.14, 0.76, 1.2, 11],
  cream: [1.6, 1.52, 1.3, 50],
};

// 10 HD Tailored & Casual Trousers Styles ([rMul, gMul, bMul, lift, fabricMode])
const trousers = {
  navy:     [0.72, 0.95, 1.42,  4, "wool"],
  grey:     [1.48, 1.52, 1.58, 32, "wool"],
  khaki:    [1.72, 1.48, 1.08, 42, "twill"],
  denim:    [0.64, 0.96, 1.58, 10, "denim"],
  washed:   [0.95, 1.38, 1.98, 28, "washed"],
  corduroy: [1.46, 1.02, 0.72, 18, "corduroy"],
  olive:    [0.98, 1.14, 0.78, 15, "twill"],
  cream:    [1.75, 1.68, 1.48, 64, "linen"],
  coffee:   [1.22, 0.96, 0.80, 11, "check"],
};

const footwear = {
  white: [1.12, 1.08, 1.03, 92],
  sage: [0.83, 1.04, 0.91, 32],
  oxblood: [1.28, 0.6, 0.67, 14],
  gum: [0.66, 0.78, 1.18, 17],
  silver: [1.25, 1.3, 1.37, 22],
  sand: [1.25, 1.04, 0.78, 45],
  black: [0.69, 0.72, 0.76, 1],
};

const pins = {
  star: ["★", "#254e66", "#ffdf9f"],
  pearl: ["●", "#755967", "#ffece0"],
  leaf: ["❧", "#234c41", "#b6de8a"],
  diamond: ["◆", "#243650", "#b6dcff"],
  rose: ["✿", "#551e31", "#ff97ac"],
  moon: ["☾", "#242941", "#deedf9"],
  wave: ["≈", "#173a54", "#93e2ef"],
};

/**
 * Dresses any wide 2K pose plate (e.g. 1408x2048 covering x1 in [-64..640], y1 in [0..1024])
 * with the full Character Wardrobe:
 * - 10 Suit Jacket fabrics/weaves (including raised/crossed arms!)
 * - 10 Footwear styles (including Cognac double-monk leather straps)
 * - 11 Lapel Pins (including BTC gold coin, official Canton Network badge, or None)
 * - 10 Hanging Headphone models
 */
export function dressWidePose(
  image,
  shirtMaskImg,
  {
    outfit = "original",
    pants = "original",
    shoes = "original",
    pin = "original",
    headphones = "original",
  },
  canton,
  poseXMin,
  lapelRepairs,
  pose,
  flightPlate
) {
  const flight = outfit === "flight";
  const idleFlight = flight && pose.id === "idle";
  // Reuse the complete plate when there are no overlays or colour changes.
  if (
    (outfit === "original" || idleFlight) &&
    pants === "original" &&
    shoes === "original" &&
    pin === "original" &&
    headphones === "original"
  ) {
    return idleFlight ? flightPlate : image;
  }

  const c = document.createElement("canvas");
  c.width = image.width;
  c.height = image.height;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(idleFlight ? flightPlate : image, 0, 0);

  const scale = c.height / 1024;
  const ox = -poseXMin * scale;
  ctx.setTransform(scale, 0, 0, scale, ox, 0);

  if (flight && !idleFlight) flightWaist(ctx,pose,flightPlate,image);

  // Restore the captured fabric at this pose's exact badge position.
  const [pinPx, pinPy] = pose?.pinCenter || [Math.round((348 - poseXMin) * scale), Math.round(341 * scale)];
  if (!flight && pin !== "original" && lapelRepairs && pose?.repairIndex !== undefined) {
    ctx.save();
    ctx.resetTransform();
    ctx.drawImage(lapelRepairs, pose.repairIndex * 80, 0, 80, 64, pinPx - 40, pinPy - 32, 80, 64);
    ctx.restore();
  }

  // Rasterize this pose's jacket tails at the resolution of its body plate.
  const hemStart = Math.round(550 * scale);
  const hemRows = Math.ceil(120 * scale);
  let hemAlpha;
  if (!flight && (outfit !== "original" || pants !== "original")) {
    const mask = document.createElement("canvas");
    mask.width = c.width;
    mask.height = hemRows;
    const hem = mask.getContext("2d");
    hem.setTransform(c.width / 1408, 0, 0, scale / 2, 0, -hemStart);
    hem.fill(new Path2D(jacketHems[pose?.id] ?? jacketHems.idle));
    hemAlpha = hem.getImageData(0, 0, mask.width, mask.height).data;
  }

  // Optional shirt waist-hem mask slice (y in [572..594]) so inner shirt hem never gets tinted by pants!
  let shirtWaistData = null;
  const waistStart = Math.round(572 * scale);
  const waistRows = Math.ceil(24 * scale);
  if (pants !== "original" && shirtMaskImg) {
    const sm = document.createElement("canvas");
    sm.width = c.width;
    sm.height = waistRows;
    const sctx = sm.getContext("2d");
    sctx.drawImage(shirtMaskImg, 0, -waistStart, c.width, c.height);
    shirtWaistData = sctx.getImageData(0, 0, sm.width, sm.height).data;
  }

  // 3. Per-pixel Jacket, Trousers & Footwear Recoloring with Sub-Pixel Anti-Aliased Seams!
  // With stock trousers and shoes only the moving sleeves need colour work.
  const sleevesOnly = flight && pants === "original" && shoes === "original";
  const firstRow = sleevesOnly ? Math.floor(140 * scale) : 0;
  const endRow = sleevesOnly ? Math.ceil(514 * scale) : c.height;
  const pixels = ctx.getImageData(0, firstRow, c.width, endRow - firstRow);
  const d = pixels.data;
  const W = c.width;
  const H = c.height;

  for (let j = firstRow; j < endRow; j++) {
    const y = j / scale;
    if (y < 140) continue;
    if (pants === "original" && j >= hemStart + hemRows && y < 914) continue;

    for (let i = 0; i < W; i++) {
      const k = ((j - firstRow) * W + i) * 4;
      if (d[k + 3] < 6) continue;
      const x = i / scale + poseXMin;
      const r = d[k];
      const g = d[k + 1];
      const b = d[k + 2];
      const l = (r + g + b) / 3;

      // Exact curved ankle/shoe ink-seam contour (sub-pixel anti-aliased!)
      const dxAnkle = Math.abs(x - 288);
      let ankleSeamY;
      if (dxAnkle < 78) {
        const tA = Math.max(0, (78 - dxAnkle) / 45);
        ankleSeamY = 918.0 + 13.5 * Math.pow(tA, 1.35);
      } else {
        const tB = Math.min(1, (dxAnkle - 78) / 16);
        ankleSeamY = 918.0 + 4.0 * tB * tB;
      }
      const shoeCov = y < 912 ? 0 : y > 936 ? 1 : Math.max(0, Math.min(1, (y - ankleSeamY) * 1.15 + 0.5));

      // A. Footwear Recoloring (smoothly blended across ankleSeamY!)
      if (shoes !== "original" && shoeCov > 0.01) {
        const leather = shoes === "cognac";
        let nr = r, ng = g, nb = b;
        if (footwear[shoes]) {
          const [red, green, blue, offset] = footwear[shoes];
          const sole = y > 951 && l > 136;
          const inkKeep = sole ? 1 : Math.max(0.18, Math.min(1, (l - 20) / 14));
          nr = sole && shoes === "gum" ? l * 0.8 : r + ((l * red + offset) - r) * inkKeep;
          ng = sole && shoes === "gum" ? l * 0.56 : g + ((l * green + offset) - g) * inkKeep;
          nb = sole && shoes === "gum" ? l * 0.36 : b + ((l * blue + offset) - b) * inkKeep;
        } else {
          const stripe =
            !leather &&
            l < 124 &&
            Math.abs((x < 288 ? x - 212 : 362 - x) + (y - 951) * 0.64) < 3;
          nr = leather ? l * 1.28 + 22 : stripe ? 230 : l * 0.72 + 16;
          ng = leather ? l * 0.79 + 8 : stripe ? 172 : l * 0.91 + 27;
          nb = leather ? l * 0.52 + 5 : stripe ? 52 : l * 1.18 + 38;
        }
        d[k] = Math.min(255, Math.max(0, r + (nr - r) * shoeCov));
        d[k + 1] = Math.min(255, Math.max(0, g + (ng - g) * shoeCov));
        d[k + 2] = Math.min(255, Math.max(0, b + (nb - b) * shoeCov));
        if (shoeCov >= 0.99) continue;
      }

      let jacketCov = j < hemStart ? 1 : 0;
      if (flight) jacketCov = y < 597 ? 1 : 0;
      if (hemAlpha && j >= hemStart && j < hemStart + hemRows) {
        jacketCov = hemAlpha[((j - hemStart) * W + i) * 4 + 3] / 255;
      }

      if (
        pants !== "original" &&
        trousers[pants] &&
        y >= 574 &&
        shoeCov < 0.99 &&
        x >= 173 &&
        x <= 403
      ) {
        let pantsCov = (1 - jacketCov) * (1 - shoeCov);
        if (pantsCov > 0.01 && shirtWaistData && j >= waistStart && j < waistStart + waistRows) {
          const sVal = (shirtWaistData[((j - waistStart) * W + i) * 4] || 0) / 255;
          pantsCov *= 1 - sVal;
        }
        // Protect warm hands/skin & crisp white shirt pixels, and preserve dark cel-ink outlines!
        if (pantsCov > 0.01 && r <= 132 && b <= 145 && r - g <= 11 && g - r <= 13) {
          const [pR, pG, pB, pLift, pFabric] = trousers[pants];
          // Preserve dark cel-ink outline & fly/crease lines (l <= 23 stays rich dark ink -> silky vector-clean edge!)
          const inkKeep = Math.max(0.14, Math.min(1.0, (l - 22.5) / 14.5));
          let tex = 0;
          if (pFabric === "denim" || pFabric === "washed") {
            // Fine diagonal selvedge denim twill + subtle center-leg whisker highlight on washed jeans
            tex += (Math.sin((x * 1.9 + y * 1.9) * 0.9) * 2.4);
            if (pFabric === "washed") {
              const legCenter = x < 288 ? 228 : 348;
              const thighFade =
                Math.exp(-Math.pow((x - legCenter) / 20, 2)) *
                Math.exp(-Math.pow((y - 725) / 105, 2));
              tex += thighFade * 24.0;
            }
          } else if (pFabric === "corduroy") {
            // Crisp vertical corduroy wales
            tex += Math.sin(x * 2.6) * 4.2;
          } else if (pFabric === "twill") {
            tex += Math.sin((x - y) * 1.6) * 2.2;
          } else if (pFabric === "check") {
            const gx = Math.abs((x % 14) - 7);
            const gy = Math.abs((y % 16) - 8);
            if (gx < 0.65 || gy < 0.65) tex += 9.5;
          } else if (pFabric === "linen") {
            tex += (Math.sin(x * 2.1) + Math.sin(y * 1.8)) * 1.8;
          }
          const curR = d[k], curG = d[k + 1], curB = d[k + 2];
          const tr = curR + (curR * (pR - 1) + pLift + tex) * inkKeep;
          const tg = curG + (curG * (pG - 1) + pLift + tex) * inkKeep;
          const tb = curB + (curB * (pB - 1) + pLift + tex) * inkKeep;
          d[k] = Math.min(255, Math.max(0, curR + (tr - curR) * pantsCov));
          d[k + 1] = Math.min(255, Math.max(0, curG + (tg - curG) * pantsCov));
          d[k + 2] = Math.min(255, Math.max(0, curB + (tb - curB) * pantsCov));
        }
      }

      // C. Suit Jacket Recoloring
      if (outfit === "original" || (flight && (idleFlight || y >= 514)) || jacketCov <= 0.005) continue;
      // Protect hanging headphone earcups
      const ear = ((Math.abs(x - 288) - 40) / 23) ** 2 + ((y - 297) / 36) ** 2;
      if (ear < 1) continue;

      // Protect warm hands/skin, white T-shirt & wrist cuffs, cyan headphone rings, and gold pin
      if (r > 130 || b > 142 || r - g > 10 || g - r > 13) continue;

      if (flight) {
        const tone = Math.max(0, Math.min(2, (l - 24) / 33));
        const low = Math.min(1, Math.floor(tone));
        const weight = jacketCov * Math.min(1, Math.max(0, (l - 19) / 12));
        for (let channel = 0; channel < 3; channel++) {
          const a = flightTones[low][channel], b = flightTones[low+1][channel];
          d[k+channel] += (a + (b-a)*(tone-low) - d[k+channel]) * weight;
        }
        continue;
      }
      const [red, green, blue, lift] = jackets[outfit];
      const inkKeepJ = Math.max(0.18, Math.min(1.0, (l - 22.0) / 13.0));
      const weave = ["navy", "slate", "plum"].includes(outfit)
        ? Math.max(0, 1 - Math.abs(((x + y * 0.065) % 8) - 4) * 2.6) * 17
        : 0;
      const cross = outfit === "slate" && y % 10 < 1 ? 10 : 0;
      const wJ = jacketCov * inkKeepJ;
      d[k] = Math.min(255, Math.max(0, d[k] + (r * (red - 1) + lift + weave + cross) * wJ));
      d[k + 1] = Math.min(255, Math.max(0, d[k + 1] + (g * (green - 1) + lift + weave + cross) * wJ));
      d[k + 2] = Math.min(255, Math.max(0, d[k + 2] + (b * (blue - 1) + lift + weave + cross) * wJ));
    }
  }
  ctx.putImageData(pixels, 0, firstRow);

  // 4. Forest suit silk tie (masked by shirtMaskImg so crossing hands on clap/heart/namaste stay in front!)
  if (outfit === "forest") {
    const tieCanvas = document.createElement("canvas");
    tieCanvas.width = W;
    tieCanvas.height = H;
    const tctx = tieCanvas.getContext("2d");
    tctx.setTransform(scale, 0, 0, scale, ox, 0);
    const silk = tctx.createLinearGradient(279, 0, 299, 0);
    silk.addColorStop(0, "#624437");
    silk.addColorStop(0.45, "#a27d58");
    silk.addColorStop(1, "#50382e");
    tctx.fillStyle = silk;
    tctx.strokeStyle = "#42332c";
    tctx.lineWidth = 0.8;
    for (const points of [
      [[282, 318], [296, 318], [293, 329], [286, 330]],
      [[286, 330], [293, 329], [298, 441], [291, 454], [281, 444]],
    ]) {
      tctx.beginPath();
      points.forEach(([px, py], idx) => (idx ? tctx.lineTo(px, py) : tctx.moveTo(px, py)));
      tctx.closePath();
      tctx.fill();
      tctx.stroke();
    }
    if (shirtMaskImg) {
      // Mask tie by shirt visibility so crossing hands occlude tie cleanly
      const tData = tctx.getImageData(0, 0, W, H);
      const mCanvas = document.createElement("canvas");
      mCanvas.width = W;
      mCanvas.height = H;
      const mctx = mCanvas.getContext("2d");
      mctx.drawImage(shirtMaskImg, 0, 0, W, H);
      const mData = mctx.getImageData(0, 0, W, H).data;
      for (let idx = 0; idx < tData.data.length; idx += 4) {
        tData.data[idx + 3] = (tData.data[idx + 3] * mData[idx]) / 255;
      }
      tctx.putImageData(tData, 0, 0);
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(tieCanvas, 0, 0);
    ctx.restore();
  }

  // 5. Cognac Double-Monk Leather Straps
  if (shoes === "cognac") {
    for (const right of [false, true]) {
      ctx.save();
      if (right) {
        ctx.translate(576, 0);
        ctx.scale(-1, 1);
      }
      ctx.beginPath();
      ctx.moveTo(199, 922);
      ctx.quadraticCurveTo(211, 921, 228, 930);
      ctx.lineTo(215, 954);
      ctx.quadraticCurveTo(207, 960, 183, 953);
      ctx.closePath();
      const vamp = ctx.createLinearGradient(190, 924, 217, 956);
      vamp.addColorStop(0, "#37271e");
      vamp.addColorStop(0.55, "#654535");
      vamp.addColorStop(1, "#3e2b21");
      ctx.fillStyle = vamp;
      ctx.fill();
      ctx.strokeStyle = "#35251d";
      ctx.lineWidth = 1;
      ctx.stroke();
      for (const [bx, by] of [
        [196, 932],
        [190, 944],
      ]) {
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + 23, by + 4);
        ctx.strokeStyle = "#3d2a20";
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.strokeStyle = "#c4a26f";
        ctx.lineWidth = 1;
        ctx.strokeRect(bx + 17, by + 0.5, 4, 4);
      }
      ctx.restore();
    }
  }

  if (flight && !idleFlight) paintFlight(ctx,pose,flightPlate);

  // 6. Custom Headphone Faceplates
  paintHeadphones(ctx, headphones);

  // 7. Lapel Pins (Canton Official Badge, BTC Gold Coin, Enamel Pins, or None)
  const pinX = flight ? 366 : pinPx / scale + poseXMin;
  const pinY = flight ? 330 : pinPy / scale;
  if (pin === "canton" && canton) {
    ctx.save();
    ctx.fillStyle = "#181818";
    ctx.beginPath();
    ctx.translate(pinX, pinY);
    const logoHeight = 27 * canton.height / canton.width;
    ctx.roundRect(-15, -logoHeight / 2 - 1.5, 30, logoHeight + 3, 2);
    ctx.fill();
    ctx.drawImage(canton, -13.5, -logoHeight / 2, 27, logoHeight);
    ctx.restore();
  } else if (pin === "btc" || pins[pin]) {
    ctx.save();
    ctx.translate(pinX, pinY);
    const gold = ctx.createLinearGradient(-8, -11, 7, 10);
    for (const [offset, color] of [
      [0, "#81500e"],
      [0.24, "#fff0ac"],
      [0.52, "#bd7e23"],
      [0.77, "#f0c66b"],
      [1, "#6c420e"],
    ]) {
      gold.addColorStop(offset, color);
    }
    const [icon, body, ink] = pin === "btc" ? ["₿", gold, "#613607"] : pins[pin];
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pin === "btc" ? "#ffe298" : ink;
    ctx.lineWidth = 1;
    ctx.stroke();
    if (pin === "btc") {
      ctx.beginPath();
      ctx.arc(0, 0, 8.8, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 15px sans-serif";
    ctx.fillText(icon, 0, 0.8);
    ctx.restore();
  }

  return c;
}
