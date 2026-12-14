/**
 * v2 High-Precision Multi-Modal Real-Time VTuber Drivers:
 * - Adaptive 1-Euro Filter (`OneEuroFilter`) for zero stationary jitter + instant blink/syllable response.
 * - Hybrid 478-Landmark (EAR + Iris 468/473) + 52 ARKit Blendshapes + 3D Matrix Pose & Depth Solver.
 * - Auto-baseline warmup calibration + manual posture/eye calibration.
 * - Multi-band Formant Vowel Lip-Sync + Rich 8-Action Expression & Gesture System.
 */

const MEDIAPIPE_CDNS = [
  {
    esm: "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm",
    wasm: "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm",
  },
  {
    esm: "https://unpkg.com/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs",
    wasm: "https://unpkg.com/@mediapipe/tasks-vision@0.10.14/wasm",
  },
];

const FACE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

class OneEuroFilter {
  constructor(minCutoff = 1.2, beta = 0.2, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }

  reset() {
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }

  _alpha(cutoff, dt) {
    const tau = 1.0 / (2.0 * Math.PI * cutoff);
    return 1.0 / (1.0 + tau / Math.max(1e-4, dt));
  }

  filter(x, tSec) {
    if (this.xPrev === null || this.tPrev === null) {
      this.xPrev = x;
      this.tPrev = tSec;
      return x;
    }
    const dt = Math.max(0.002, Math.min(0.1, tSec - this.tPrev));
    this.tPrev = tSec;

    const dx = (x - this.xPrev) / dt;
    const aD = this._alpha(this.dCutoff, dt);
    const dxHat = aD * dx + (1.0 - aD) * this.dxPrev;
    this.dxPrev = dxHat;

    const cutoff = this.minCutoff + this.beta * Math.abs(dxHat);
    const a = this._alpha(cutoff, dt);
    const xHat = a * x + (1.0 - a) * this.xPrev;
    this.xPrev = xHat;
    return xHat;
  }
}

export class WebcamFaceTracker {
  constructor(videoEl, overlayCanvas) {
    this.video = videoEl;
    this.overlay = overlayCanvas;
    this.ctx = overlayCanvas ? overlayCanvas.getContext("2d") : null;

    this.landmarker = null;
    this.stream = null;
    this.active = false;
    this.loading = false;
    this.mirror = true;
    this.sensitivity = 1.15;
    this.smoothing = 0.35; // scales 1-Euro minCutoff & beta dynamically

    this.calibration = {
      yaw: 0,
      pitch: 0,
      roll: 0,
      tx: 0,
      ty: 0,
      tz: -45,
      earL: 0.27,
      earR: 0.27,
      browInL: 0.145,
      browInR: 0.145,
      browMidL: 0.165,
      browMidR: 0.165,
      browOutL: 0.150,
      browOutR: 0.150,
      glabellaSpan: 0.23,
      nostrilSpan: 0.39,
      mouthWidth: 0.54,
    };
    this._lastRaw = { ...this.calibration };
    this._warmupFrames = 0;
    this._warmupAccum = null;

    this._lastVideoTime = -1;
    this.faceDetected = false;
    this.detectedTag = "标准";
    this.organMetrics = {
      brows: 0,
      eyes: 1,
      gaze: 0,
      nose: 0,
      lips: 0,
      cheeks: 0,
    };

    this.filters = {};
    this.state = {
      angleX: 0,
      angleY: 0,
      angleZ: 0,
      eyeLOpen: 1,
      eyeROpen: 1,
      eyeSmileL: 0,
      eyeSmileR: 0,
      eyeSquintL: 0,
      eyeSquintR: 0,
      eyeWideL: 0,
      eyeWideR: 0,
      eyeBallX: 0,
      eyeBallY: 0,
      eyeBallLX: 0,
      eyeBallLY: 0,
      eyeBallRX: 0,
      eyeBallRY: 0,
      pupilScale: 1,
      browLY: 0,
      browRY: 0,
      browLAngle: 0,
      browRAngle: 0,
      browLForm: 0,
      browRForm: 0,
      glabellaFurrow: 0,
      mouthOpenY: 0,
      mouthForm: 0,
      mouthSmile: 0.15,
      mouthSkewX: 0,
      mouthAsym: 0,
      mouthShrug: 0,
      mouthUpperUpL: 0,
      mouthUpperUpR: 0,
      mouthLowerDownL: 0,
      mouthLowerDownR: 0,
      mouthPucker: 0,
      mouthRollUpper: 0,
      mouthRollLower: 0,
      mouthDimpleL: 0,
      mouthDimpleR: 0,
      jawShiftX: 0,
      jawForward: 0,
      tongueOut: 0,
      cheekPuff: 0,
      cheekPuffL: 0,
      cheekPuffR: 0,
      cheekLiftL: 0,
      cheekLiftR: 0,
      cheekBlush: 0,
      noseSneer: 0,
      noseSneerL: 0,
      noseSneerR: 0,
      nostrilFlare: 0,
      bodyAngleX: 0,
      bodyAngleY: 0,
      bodyAngleZ: 0,
      bodyShiftX: 0,
      bodyScaleZ: 0,
    };
    this._initFilters();
  }

  _initFilters() {
    // Fast channels (blinks, per-lip articulation, binocular gaze) vs steady pose channels
    const fastKeys = [
      "eyeLOpen",
      "eyeROpen",
      "eyeWideL",
      "eyeWideR",
      "eyeBallX",
      "eyeBallY",
      "eyeBallLX",
      "eyeBallLY",
      "eyeBallRX",
      "eyeBallRY",
      "pupilScale",
      "mouthOpenY",
      "mouthForm",
      "mouthPucker",
      "mouthUpperUpL",
      "mouthUpperUpR",
      "mouthLowerDownL",
      "mouthLowerDownR",
      "mouthRollUpper",
      "mouthRollLower",
      "tongueOut",
    ];
    const medKeys = [
      "eyeSmileL",
      "eyeSmileR",
      "eyeSquintL",
      "eyeSquintR",
      "browLY",
      "browRY",
      "browLAngle",
      "browRAngle",
      "browLForm",
      "browRForm",
      "glabellaFurrow",
      "mouthSmile",
      "mouthSkewX",
      "mouthAsym",
      "mouthShrug",
      "mouthDimpleL",
      "mouthDimpleR",
      "jawShiftX",
      "jawForward",
      "cheekPuff",
      "cheekPuffL",
      "cheekPuffR",
      "cheekLiftL",
      "cheekLiftR",
      "cheekBlush",
      "noseSneer",
      "noseSneerL",
      "noseSneerR",
      "nostrilFlare",
    ];
    const poseKeys = [
      "angleX",
      "angleY",
      "angleZ",
      "bodyAngleX",
      "bodyAngleY",
      "bodyAngleZ",
      "bodyShiftX",
      "bodyScaleZ",
    ];

    for (const k of fastKeys) this.filters[k] = new OneEuroFilter(2.1, 0.62);
    for (const k of medKeys) this.filters[k] = new OneEuroFilter(1.45, 0.36);
    for (const k of poseKeys) this.filters[k] = new OneEuroFilter(1.05, 0.18);
  }

  _filterVal(key, val, tSec) {
    const f = this.filters[key];
    if (!f) return val;
    const smoothScale = Math.max(0.25, 1.45 - this.smoothing * 1.4);
    const articulation = [
      "mouthOpenY",
      "mouthForm",
      "mouthPucker",
      "mouthShrug",
      "mouthUpperUpL",
      "mouthUpperUpR",
      "mouthLowerDownL",
      "mouthLowerDownR",
      "mouthRollUpper",
      "mouthRollLower",
      "eyeLOpen",
      "eyeROpen",
      "eyeSquintL",
      "eyeSquintR",
    ];
    const baseMin = articulation.includes(key) ? 7.8 : key.startsWith("eye") || key.startsWith("brow") ? 2.1 : 1.15;
    f.minCutoff = baseMin * smoothScale;
    return f.filter(val, tSec);
  }

  async _ensureLandmarker(onStatus) {
    if (this.landmarker) return;
    let lastErr = null;
    for (const cdn of MEDIAPIPE_CDNS) {
      try {
        onStatus?.("正在加载 MediaPipe 高精度 52 维面捕引擎...");
        const vision = await import(/* @vite-ignore */ cdn.esm);
        const fileset = await vision.FilesetResolver.forVisionTasks(cdn.wasm);
        this.landmarker = await vision.FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: FACE_MODEL_URL,
            delegate: "GPU",
          },
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: true,
          runningMode: "VIDEO",
          numFaces: 1,
        });
        return;
      } catch (err) {
        lastErr = err;
      }
    }
    throw new Error(
      `MediaPipe 模型加载失败，请检查网络连接 (${lastErr?.message || "CDN 不可达"})`
    );
  }

  async start(deviceId = "", onStatus) {
    if (this.active || this.loading) return;
    this.loading = true;
    try {
      await this._ensureLandmarker(onStatus);
      onStatus?.("正在请求摄像头权限...");
      const constraints = {
        audio: false,
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30 },
          ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: "user" }),
        },
      };
      this.stream = await navigator.mediaDevices.getUserMedia(constraints);
      this.video.srcObject = this.stream;
      await this.video.play();
      this.active = true;
      this._lastVideoTime = -1;
      this._warmupFrames = 0;
      this._warmupAccum = {
        yaw: 0,
        pitch: 0,
        roll: 0,
        tx: 0,
        ty: 0,
        tz: 0,
        earL: 0,
        earR: 0,
        browInL: 0,
        browInR: 0,
        browMidL: 0,
        browMidR: 0,
        browOutL: 0,
        browOutR: 0,
        glabellaSpan: 0,
        nostrilSpan: 0,
        mouthWidth: 0,
      };
      Object.values(this.filters).forEach((f) => f.reset());
      onStatus?.("摄像头全器官微表情面捕已开启（自动校准面部器官基准中...）");
    } finally {
      this.loading = false;
    }
  }

  stop() {
    this.active = false;
    this.faceDetected = false;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.video) this.video.srcObject = null;
    if (this.ctx && this.overlay) {
      this.ctx.clearRect(0, 0, this.overlay.width, this.overlay.height);
    }
  }

  calibrate() {
    this.calibration = {
      ...this.calibration,
      ...this._lastRaw,
      earL: Math.max(0.18, Math.min(0.38, this._lastRaw.earL || 0.27)),
      earR: Math.max(0.18, Math.min(0.38, this._lastRaw.earR || 0.27)),
    };
  }

  _dist2D(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.hypot(dx, dy);
  }

  update() {
    if (!this.active || !this.landmarker || this.video.readyState < 2) return false;

    const nowMs = performance.now();
    const tSec = nowMs * 0.001;
    if (this.video.currentTime === this._lastVideoTime) {
      return this.faceDetected;
    }
    this._lastVideoTime = this.video.currentTime;

    const res = this.landmarker.detectForVideo(this.video, nowMs);
    if (!res.faceLandmarks || res.faceLandmarks.length === 0) {
      this.faceDetected = false;
      this._drawOverlay(null);
      return false;
    }

    this.faceDetected = true;
    const lm = res.faceLandmarks[0];
    this._drawOverlay(lm);

    // =========================================================================
    // 1. 3D HEAD POSE & TRANSLATION / DEPTH FROM 4x4 MATRIX
    // =========================================================================
    let rawYaw = 0;
    let rawPitch = 0;
    let rawRoll = 0;
    let rawTx = 0;
    let rawTy = 0;
    let rawTz = -45;

    if (res.facialTransformationMatrixes && res.facialTransformationMatrixes.length > 0) {
      const m = res.facialTransformationMatrixes[0].data;
      rawPitch = Math.asin(Math.max(-1, Math.min(1, -m[9]))) * (180 / Math.PI);
      rawYaw = Math.atan2(m[8], m[10]) * (180 / Math.PI);
      rawRoll = Math.atan2(m[1], m[5]) * (180 / Math.PI);
      rawTx = m[12];
      rawTy = m[13];
      rawTz = m[14];
    } else {
      const nose = lm[1];
      const leftCheek = lm[234];
      const rightCheek = lm[454];
      const midX = (leftCheek.x + rightCheek.x) * 0.5;
      const spanX = Math.max(0.05, Math.abs(rightCheek.x - leftCheek.x));
      rawYaw = ((nose.x - midX) / (spanX * 0.5)) * 38;
      rawPitch = (0.52 - nose.y) * 55;
      rawRoll = Math.atan2(rightCheek.y - leftCheek.y, rightCheek.x - leftCheek.x) * (180 / Math.PI);
      rawTx = (nose.x - 0.5) * 24;
      rawTz = -12.0 / spanX;
    }

    // =========================================================================
    // 2. MULTI-ORGAN GEOMETRIC LANDMARK MEASUREMENTS (EYES, BROWS, NOSE, LIPS)
    // =========================================================================
    const faceHeight = Math.max(0.02, this._dist2D(lm[10], lm[152]));
    const interOcular = Math.max(0.02, this._dist2D(lm[33], lm[263]));

    // Eyes EAR
    const widthSubjL = Math.max(1e-4, this._dist2D(lm[33], lm[133]));
    const heightSubjL = (this._dist2D(lm[159], lm[145]) + this._dist2D(lm[158], lm[153])) * 0.5;
    const rawEarSubjL = heightSubjL / widthSubjL;

    const widthSubjR = Math.max(1e-4, this._dist2D(lm[362], lm[263]));
    const heightSubjR = (this._dist2D(lm[386], lm[374]) + this._dist2D(lm[385], lm[380])) * 0.5;
    const rawEarSubjR = heightSubjR / widthSubjR;

    const rawEarViewerL = this.mirror ? rawEarSubjR : rawEarSubjL;
    const rawEarViewerR = this.mirror ? rawEarSubjL : rawEarSubjR;

    // 3-Segment Eyebrow-to-Eye-Corner Normalized Distances (rotation-invariant via _dist2D!)
    // Subject Left Eye anchors: inner=133, mid=(33+133)/2, outer=33; Brow: inner=107, arch=105, outer=70
    // Subject Right Eye anchors: inner=362, mid=(362+263)/2, outer=263; Brow: inner=336, arch=334, outer=300
    const eyeMidSubjL = { x: (lm[33].x + lm[133].x) * 0.5, y: (lm[33].y + lm[133].y) * 0.5 };
    const eyeMidSubjR = { x: (lm[362].x + lm[263].x) * 0.5, y: (lm[362].y + lm[263].y) * 0.5 };

    const bInSubjL = this._dist2D(lm[107], lm[133]) / faceHeight;
    const bMidSubjL = this._dist2D(lm[105], eyeMidSubjL) / faceHeight;
    const bOutSubjL = this._dist2D(lm[70], lm[33]) / faceHeight;

    const bInSubjR = this._dist2D(lm[336], lm[362]) / faceHeight;
    const bMidSubjR = this._dist2D(lm[334], eyeMidSubjR) / faceHeight;
    const bOutSubjR = this._dist2D(lm[300], lm[263]) / faceHeight;

    const rawBrowInL = this.mirror ? bInSubjR : bInSubjL;
    const rawBrowInR = this.mirror ? bInSubjL : bInSubjR;
    const rawBrowMidL = this.mirror ? bMidSubjR : bMidSubjL;
    const rawBrowMidR = this.mirror ? bMidSubjL : bMidSubjR;
    const rawBrowOutL = this.mirror ? bOutSubjR : bOutSubjL;
    const rawBrowOutR = this.mirror ? bOutSubjL : bOutSubjR;

    // Glabella (inner brow span), Nostril wing span (129..358), Mouth corner width (61..291)
    const rawGlabellaSpan = this._dist2D(lm[107], lm[336]) / interOcular;
    const rawNostrilSpan = this._dist2D(lm[129], lm[358]) / interOcular;
    const rawMouthWidth = this._dist2D(lm[61], lm[291]) / interOcular;

    this._lastRaw = {
      yaw: rawYaw,
      pitch: rawPitch,
      roll: rawRoll,
      tx: rawTx,
      ty: rawTy,
      tz: rawTz,
      earL: rawEarViewerL,
      earR: rawEarViewerR,
      browInL: rawBrowInL,
      browInR: rawBrowInR,
      browMidL: rawBrowMidL,
      browMidR: rawBrowMidR,
      browOutL: rawBrowOutL,
      browOutR: rawBrowOutR,
      glabellaSpan: rawGlabellaSpan,
      nostrilSpan: rawNostrilSpan,
      mouthWidth: rawMouthWidth,
    };

    // Automatic 12-frame neutral multi-organ warmup when camera first detects face!
    if (this._warmupFrames < 12 && this._warmupAccum) {
      const a = this._warmupAccum;
      for (const k of Object.keys(a)) {
        if (k === "earL" || k === "earR") a[k] += Math.max(0.2, this._lastRaw[k]);
        else a[k] += this._lastRaw[k];
      }
      this._warmupFrames++;
      if (this._warmupFrames === 12) {
        const inv = 1 / 12;
        const nextCal = {};
        for (const k of Object.keys(a)) nextCal[k] = a[k] * inv;
        nextCal.earL = Math.max(0.19, Math.min(0.36, nextCal.earL));
        nextCal.earR = Math.max(0.19, Math.min(0.36, nextCal.earR));
        this.calibration = nextCal;
      }
    }

    const dir = this.mirror ? -1 : 1;
    const sens = this.sensitivity;

    const targetAngleX = Math.max(-32, Math.min(32, (rawYaw - this.calibration.yaw) * dir * 1.28 * sens));
    const targetAngleY = Math.max(-26, Math.min(26, -(rawPitch - this.calibration.pitch) * 1.22 * sens));
    const targetAngleZ = Math.max(-26, Math.min(26, (rawRoll - this.calibration.roll) * dir * 1.08 * sens));

    const dxCm = (rawTx - this.calibration.tx) * dir;
    const dzRatio =
      this.calibration.tz !== 0
        ? (rawTz - this.calibration.tz) / Math.max(15, Math.abs(this.calibration.tz))
        : 0;
    const targetShiftX = Math.max(-18, Math.min(18, dxCm * 1.35 * sens));
    const targetBodyX = Math.max(-15, Math.min(15, dxCm * 0.72 * sens + targetAngleX * 0.34));
    const targetBodyY = Math.max(-11, Math.min(11, targetAngleY * 0.30 + dzRatio * 14.0));
    const targetBodyZ = Math.max(-11, Math.min(11, dxCm * 0.45 * sens + targetAngleZ * 0.25));
    const targetScaleZ = Math.max(-0.08, Math.min(0.10, dzRatio * 0.35));

    // =========================================================================
    // 3. PER-ORGAN HYBRID 52-BLENDSHAPE + 478-LANDMARK MICRO-EXPRESSION SOLVER
    // =========================================================================
    const sh = {};
    if (res.faceBlendshapes && res.faceBlendshapes.length > 0) {
      for (const cat of res.faceBlendshapes[0].categories) {
        sh[cat.categoryName] = cat.score;
      }
    }

    const pickLR = (leftKey, rightKey) =>
      this.mirror ? [sh[rightKey] ?? 0, sh[leftKey] ?? 0] : [sh[leftKey] ?? 0, sh[rightKey] ?? 0];

    const [blinkL, blinkR] = pickLR("eyeBlinkLeft", "eyeBlinkRight");
    const [wideL, wideR] = pickLR("eyeWideLeft", "eyeWideRight");
    const [squintL, squintR] = pickLR("eyeSquintLeft", "eyeSquintRight");
    const [smileL, smileR] = pickLR("mouthSmileLeft", "mouthSmileRight");
    const [frownL, frownR] = pickLR("mouthFrownLeft", "mouthFrownRight");
    const [browUpL, browUpR] = pickLR("browOuterUpLeft", "browOuterUpRight");
    const [browDnL, browDnR] = pickLR("browDownLeft", "browDownRight");
    const [cheekSquintL, cheekSquintR] = pickLR("cheekSquintLeft", "cheekSquintRight");
    const [pressL, pressR] = pickLR("mouthPressLeft", "mouthPressRight");
    const [sneerL, sneerR] = pickLR("noseSneerLeft", "noseSneerRight");
    const [upperUpL, upperUpR] = pickLR("mouthUpperUpLeft", "mouthUpperUpRight");
    const [lowerDnL, lowerDnR] = pickLR("mouthLowerDownLeft", "mouthLowerDownRight");
    const [dimpleL, dimpleR] = pickLR("mouthDimpleLeft", "mouthDimpleRight");
    const [stretchL, stretchR] = pickLR("mouthStretchLeft", "mouthStretchRight");

    // --- ORGAN A: EYES, UPPER/LOWER LIDS, BINOCULAR GAZE & PUPIL DILATION ---
    const solveEyeOpen = (blinkScore, wideScore, rawEar, baseEar) => {
      const bsOpen = 1.0 - Math.max(0, Math.min(1, (blinkScore - 0.05) / 0.48));
      const earNorm = Math.max(0, Math.min(1.24, (rawEar - baseEar * 0.33) / (baseEar * 0.67)));
      const fused = bsOpen * 0.58 + Math.min(1.1, earNorm) * 0.42;
      const snapped = fused < 0.13 ? 0.0 : fused;
      return Math.max(0, Math.min(1.28, snapped * (1.0 + wideScore * 0.36)));
    };

    let targetEyeL = solveEyeOpen(blinkL, wideL, rawEarViewerL, this.calibration.earL);
    let targetEyeR = solveEyeOpen(blinkR, wideR, rawEarViewerR, this.calibration.earR);
    const targetEyeWideL = Math.max(0, Math.min(1, wideL * 1.45));
    const targetEyeWideR = Math.max(0, Math.min(1, wideR * 1.45));

    // Decouple Happy Cheek-Smile Eye (^_^) from Serious Focused Lower-Lid Squint!
    let targetEyeSmileL = Math.max(
      0,
      Math.min(1, (smileL * 0.62 + cheekSquintL * 0.48 + squintL * 0.25 - 0.15) * 1.48)
    );
    let targetEyeSmileR = Math.max(
      0,
      Math.min(1, (smileR * 0.62 + cheekSquintR * 0.48 + squintR * 0.25 - 0.15) * 1.48)
    );
    let targetEyeSquintL = Math.max(0, Math.min(1, (squintL - 0.08) * 1.45));
    let targetEyeSquintR = Math.max(0, Math.min(1, (squintR - 0.08) * 1.45));

    // Protect open eye during intentional single-eye wink
    if (targetEyeL < 0.31 && targetEyeR > 0.44 && blinkL - blinkR > 0.22) {
      targetEyeR = Math.max(0.85, targetEyeR);
      targetEyeSmileR *= 0.28;
      targetEyeSquintR *= 0.35;
    }
    if (targetEyeR < 0.31 && targetEyeL > 0.44 && blinkR - blinkL > 0.22) {
      targetEyeL = Math.max(0.85, targetEyeL);
      targetEyeSmileL *= 0.28;
      targetEyeSquintL *= 0.35;
    }

    // Independent Left & Right Binocular Iris Gaze (468 & 473 + per-eye look blendshapes!)
    let lmGazeSubjLX = 0, lmGazeSubjLY = 0, lmGazeSubjRX = 0, lmGazeSubjRY = 0;
    if (lm[468] && lm[473]) {
      lmGazeSubjLX = ((lm[468].x - lm[33].x) / Math.max(1e-4, lm[133].x - lm[33].x) - 0.5) * 4.2;
      lmGazeSubjRX = ((lm[473].x - lm[362].x) / Math.max(1e-4, lm[263].x - lm[362].x) - 0.5) * 4.2;
      const midY_L = (lm[159].y + lm[145].y) * 0.5;
      const midY_R = (lm[386].y + lm[374].y) * 0.5;
      lmGazeSubjLY = ((lm[468].y - midY_L) / widthSubjL) * 9.0;
      lmGazeSubjRY = ((lm[473].y - midY_R) / widthSubjR) * 9.0;
    }
    const bsSubjLX = ((sh.eyeLookInLeft ?? 0) - (sh.eyeLookOutLeft ?? 0)) * 1.85;
    const bsSubjRX = ((sh.eyeLookOutRight ?? 0) - (sh.eyeLookInRight ?? 0)) * 1.85;
    const bsSubjLY = ((sh.eyeLookDownLeft ?? 0) - (sh.eyeLookUpLeft ?? 0)) * 1.85;
    const bsSubjRY = ((sh.eyeLookDownRight ?? 0) - (sh.eyeLookUpRight ?? 0)) * 1.85;

    const fuseSubjLX = bsSubjLX * 0.65 + lmGazeSubjLX * 0.35;
    const fuseSubjRX = bsSubjRX * 0.65 + lmGazeSubjRX * 0.35;
    const fuseSubjLY = bsSubjLY * 0.72 + lmGazeSubjLY * 0.28;
    const fuseSubjRY = bsSubjRY * 0.72 + lmGazeSubjRY * 0.28;

    const targetGazeLX = Math.max(-1, Math.min(1, this.mirror ? -fuseSubjRX : fuseSubjLX));
    const targetGazeRX = Math.max(-1, Math.min(1, this.mirror ? -fuseSubjLX : fuseSubjRX));
    const targetGazeLY = Math.max(-1, Math.min(1, this.mirror ? fuseSubjRY : fuseSubjLY));
    const targetGazeRY = Math.max(-1, Math.min(1, this.mirror ? fuseSubjLY : fuseSubjRY));
    const targetGazeX = (targetGazeLX + targetGazeRX) * 0.5;
    const targetGazeY = (targetGazeLY + targetGazeRY) * 0.5;

    // Pupil dilation/contraction responds to wide-eyed surprise vs intense squint
    const wideAvg = (targetEyeWideL + targetEyeWideR) * 0.5;
    const squintAvg = (targetEyeSquintL + targetEyeSquintR) * 0.5;
    const targetPupilScale = Math.max(0.84, Math.min(1.18, 1.0 + wideAvg * 0.16 - squintAvg * 0.14));

    // --- ORGAN B: 3-SEGMENT EYEBROWS (INNER / ARCH / OUTER) + GLABELLA FURROW ---
    const browInner = sh.browInnerUp ?? 0;
    // Calibrated landmark brow deltas (positive = raised above resting position)
    const dInL = (rawBrowInL - this.calibration.browInL) * 26.0;
    const dInR = (rawBrowInR - this.calibration.browInR) * 26.0;
    const dMidL = (rawBrowMidL - this.calibration.browMidL) * 25.0;
    const dMidR = (rawBrowMidR - this.calibration.browMidR) * 25.0;
    const dOutL = (rawBrowOutL - this.calibration.browOutL) * 26.0;
    const dOutR = (rawBrowOutR - this.calibration.browOutR) * 26.0;

    const bsBrowLY = (browInner * 0.68 + browUpL * 0.92 - browDnL * 1.35) * 1.55;
    const bsBrowRY = (browInner * 0.68 + browUpR * 0.92 - browDnR * 1.35) * 1.55;
    const lmBrowLY = dInL * 0.32 + dMidL * 0.42 + dOutL * 0.26;
    const lmBrowRY = dInR * 0.32 + dMidR * 0.42 + dOutR * 0.26;

    const targetBrowLY = Math.max(-1, Math.min(1, bsBrowLY * 0.58 + lmBrowLY * 0.42));
    const targetBrowRY = Math.max(-1, Math.min(1, bsBrowRY * 0.58 + lmBrowRY * 0.42));
    const targetBrowLAngle = Math.max(
      -1,
      Math.min(1, (browInner * 1.15 - browUpL * 0.95 - browDnL * 0.85) * 0.85 + (dInL - dOutL) * 0.55)
    );
    const targetBrowRAngle = Math.max(
      -1,
      Math.min(1, (browInner * 1.15 - browUpR * 0.95 - browDnR * 0.85) * 0.85 + (dInR - dOutR) * 0.55)
    );
    const targetBrowLForm = Math.max(
      -1,
      Math.min(1, (browUpL * 0.9 + browInner * 0.4 - browDnL * 1.1) * 0.85 + (dMidL - (dInL + dOutL) * 0.5) * 0.7)
    );
    const targetBrowRForm = Math.max(
      -1,
      Math.min(1, (browUpR * 0.9 + browInner * 0.4 - browDnR * 1.1) * 0.85 + (dMidR - (dInR + dOutR) * 0.5) * 0.7)
    );
    const glabellaPinch = Math.max(0, (this.calibration.glabellaSpan - rawGlabellaSpan) * 8.5);
    const targetGlabella = Math.max(0, Math.min(1, ((browDnL + browDnR) * 0.65 + glabellaPinch * 0.45 - 0.06) * 1.5));

    // --- ORGAN C: NOSE WINGS & NOSTRIL FLARE (INDEPENDENT LEFT / RIGHT) ---
    const targetNoseSneerL = Math.max(0, Math.min(1, (sneerL - 0.04) * 1.75));
    const targetNoseSneerR = Math.max(0, Math.min(1, (sneerR - 0.04) * 1.75));
    const targetNoseSneer = Math.max(targetNoseSneerL, targetNoseSneerR);
    const lmFlare = Math.max(-0.3, Math.min(1, (rawNostrilSpan - this.calibration.nostrilSpan) * 11.5));
    const targetNostrilFlare = Math.max(0, Math.min(1, lmFlare * 0.65 + (sneerL + sneerR) * 0.45));

    // --- ORGAN D: UPPER/LOWER LIPS, PUCKER, LIP ROLL, DIMPLES, JAW & TONGUE ---
    const jawOpen = sh.jawOpen ?? 0;
    const mouthClose = sh.mouthClose ?? 0;
    const funnel = sh.mouthFunnel ?? 0;
    const rawPucker = sh.mouthPucker ?? 0;
    const pucker = Math.max(rawPucker, funnel * 0.86);
    const stretch = (stretchL + stretchR) * 0.5;
    const upperUp = (upperUpL + upperUpR) * 0.5;
    const lowerDown = (lowerDnL + lowerDnR) * 0.5;
    const rollUpper = sh.mouthRollUpper ?? 0;
    const rollLower = sh.mouthRollLower ?? 0;

    const smileAvg = (smileL + smileR) * 0.5;
    const frownAvg = (frownL + frownR) * 0.5;

    const lipGap = Math.max(0, Math.min(1, ((lm[14].y - lm[13].y) / faceHeight - 0.004) * 8.2));
    const lipWidthDelta = (rawMouthWidth - this.calibration.mouthWidth) * 5.2;
    const pressed = Math.min(
      1,
      Math.max(mouthClose * 0.72, (pressL + pressR) * 0.75, (rollUpper + rollLower) * 0.55) *
        (1 - Math.min(1, lipGap * 5)) *
        (1 - pucker * 0.85)
    );
    const round = Math.max(0, Math.min(1, pucker * 0.82 + Math.max(0, -lipWidthDelta) * 0.28 - pressed * 0.75));
    const targetMouthOpen = Math.max(
      0,
      Math.min(
        1.08,
        (jawOpen * 0.88 + lipGap * 0.58 + (upperUp + lowerDown) * 0.16) * (1 - pressed * 0.98) +
          round * Math.min(0.14, lipGap * 0.65) -
          0.011
      )
    );
    const targetMouthForm = Math.max(
      -1,
      Math.min(1, (stretch * 1.02 + smileAvg * 0.62 + lipWidthDelta * 0.28 - round * 2.05) * 1.25)
    );
    const targetMouthSmile = Math.max(
      -1,
      Math.min(
        1,
        0.12 +
          smileAvg * 1.36 +
          (dimpleL + dimpleR) * 0.22 -
          frownAvg * 1.58 -
          (sh.mouthShrugLower ?? 0) * 0.45
      )
    );

    const targetUpperUpL = Math.max(0, Math.min(1, (upperUpL - 0.03) * 1.65));
    const targetUpperUpR = Math.max(0, Math.min(1, (upperUpR - 0.03) * 1.65));
    const targetLowerDnL = Math.max(0, Math.min(1, (lowerDnL - 0.03) * 1.65));
    const targetLowerDnR = Math.max(0, Math.min(1, (lowerDnR - 0.03) * 1.65));
    const targetMouthPucker = Math.max(0, Math.min(1, round * 1.35));
    const targetRollUpper = Math.max(0, Math.min(1, rollUpper * 1.45 + pressed * 0.45));
    const targetRollLower = Math.max(0, Math.min(1, rollLower * 1.45 + pressed * 0.45));
    const targetDimpleL = Math.max(0, Math.min(1, dimpleL * 1.55 + pressL * 0.35));
    const targetDimpleR = Math.max(0, Math.min(1, dimpleR * 1.55 + pressR * 0.35));

    const targetJawShiftX = Math.max(
      -1,
      Math.min(1, ((sh.jawRight ?? 0) - (sh.jawLeft ?? 0)) * (this.mirror ? -2.2 : 2.2))
    );
    const targetJawForward = Math.max(0, Math.min(1, (sh.jawForward ?? 0) * 1.6));

    const rawMouthLat = ((sh.mouthRight ?? 0) - (sh.mouthLeft ?? 0)) * (this.mirror ? -1.9 : 1.9);
    const targetMouthSkewX = Math.max(
      -1,
      Math.min(1, rawMouthLat + targetJawShiftX * 0.65 + (smileR - smileL) * 0.42)
    );
    const targetMouthAsym = Math.max(
      -1,
      Math.min(
        1,
        (smileR - smileL - (frownR - frownL) * 0.65 + (upperUpR - upperUpL) * 0.45 + (dimpleR - dimpleL) * 0.35) *
          1.65
      )
    );
    const targetMouthShrug = Math.max(
      0,
      Math.min(1, (sh.mouthShrugLower ?? 0) * 0.48 + (sh.mouthShrugUpper ?? 0) * 0.25 + pressed * 1.38 - round * 0.42 - 0.04)
    );

    const targetTongue = Math.max(0, Math.min(1, (sh.tongueOut ?? 0) * 1.75));

    // --- ORGAN E: INDEPENDENT LEFT & RIGHT CHEEK PUFF & APPLE-MUSCLE LIFT ---
    const basePuff = Math.max(0, Math.min(1, ((sh.cheekPuff ?? 0) - 0.04) * 1.72));
    // Asymmetric air shift when user puffs one cheek while shifting mouth sideways!
    const puffBiasL = Math.max(0.25, Math.min(1.45, 1.0 - targetMouthSkewX * 0.75));
    const puffBiasR = Math.max(0.25, Math.min(1.45, 1.0 + targetMouthSkewX * 0.75));
    const targetCheekPuffL = Math.max(0, Math.min(1, basePuff * puffBiasL));
    const targetCheekPuffR = Math.max(0, Math.min(1, basePuff * puffBiasR));
    const targetCheekPuff = Math.max(targetCheekPuffL, targetCheekPuffR);

    const targetCheekLiftL = Math.max(
      0,
      Math.min(1, cheekSquintL * 0.85 + smileL * 0.55 + dimpleL * 0.35)
    );
    const targetCheekLiftR = Math.max(
      0,
      Math.min(1, cheekSquintR * 0.85 + smileR * 0.55 + dimpleR * 0.35)
    );
    const targetBlush = Math.max(
      0,
      Math.min(0.88, (smileAvg - 0.38) * 1.45 + targetCheekPuff * 0.45 + (targetCheekLiftL + targetCheekLiftR) * 0.15)
    );

    // Update live per-organ telemetry percentages (0..1) for UI feedback
    this.organMetrics = {
      brows: Math.min(1, (Math.abs(targetBrowLY) + Math.abs(targetBrowRY) + targetGlabella) * 0.55),
      eyes: Math.min(1, (targetEyeL + targetEyeR) * 0.5),
      gaze: Math.min(1, Math.hypot(targetGazeX, targetGazeY)),
      nose: Math.min(1, Math.max(targetNoseSneer, targetNostrilFlare)),
      lips: Math.min(
        1,
        Math.max(
          targetMouthOpen,
          targetMouthPucker,
          Math.abs(targetMouthSmile - 0.12),
          targetRollUpper,
          (targetUpperUpL + targetUpperUpR) * 0.7
        )
      ),
      cheeks: Math.min(1, Math.max(targetCheekPuff, (targetCheekLiftL + targetCheekLiftR) * 0.5)),
    };

    // Identify rich per-organ micro-expression badge!
    if (targetTongue > 0.35) this.detectedTag = "😛 吐舌俏皮";
    else if (targetCheekPuff > 0.32) {
      this.detectedTag =
        targetCheekPuffL - targetCheekPuffR > 0.24
          ? "🐡 左腮鼓气"
          : targetCheekPuffR - targetCheekPuffL > 0.24
          ? "🐡 右腮鼓气"
          : "🐡 双侧鼓腮";
    } else if (Math.abs(targetEyeL - targetEyeR) > 0.46) {
      this.detectedTag = targetEyeL < targetEyeR ? "😉 左眼 Wink" : "😉 右眼 Wink";
    } else if (Math.abs(targetBrowLY - targetBrowRY) > 0.38) {
      this.detectedTag = targetBrowLY > targetBrowRY ? "🤨 左单挑眉" : "🤨 右单挑眉";
    } else if (targetNoseSneer > 0.36 || targetNostrilFlare > 0.48) {
      this.detectedTag = "😤 鼻翼抽动/耸鼻";
    } else if (targetMouthPucker > 0.42) {
      this.detectedTag = "😗 嘟嘴圆唇 O/U";
    } else if (targetRollUpper > 0.48 && targetRollLower > 0.48) {
      this.detectedTag = "🤐 抿唇内卷";
    } else if ((targetUpperUpL + targetUpperUpR) * 0.5 > 0.42 && targetMouthOpen < 0.3) {
      this.detectedTag = "😬 上唇提拉露齿";
    } else if (wideAvg > 0.38 && targetMouthOpen > 0.32) {
      this.detectedTag = "😮 瞪眼惊讶";
    } else if (squintAvg > 0.44 && smileAvg < 0.28) {
      this.detectedTag = "😑 眯眼凝视";
    } else if (targetGlabella > 0.42) {
      this.detectedTag = "😠 锁眉专注";
    } else if (browInner > 0.44 && targetMouthSmile < 0.05) {
      this.detectedTag = "🥺 八字眉微蹙";
    } else if (Math.abs(targetMouthAsym) > 0.36 || Math.abs(targetMouthSkewX) > 0.38) {
      this.detectedTag = "😏 单侧歪嘴笑";
    } else if (targetMouthSmile < -0.22) {
      this.detectedTag = "☹️ 嘴角下撇";
    } else if (smileAvg > 0.45) {
      this.detectedTag = "😄 苹果肌开心笑";
    } else if (targetMouthOpen > 0.16) {
      this.detectedTag = "🗣️ 唇齿说话中";
    } else {
      this.detectedTag = "😊 全器官追踪中";
    }

    // =========================================================================
    // 4. APPLY 1-EURO VELOCITY-ADAPTIVE FILTERING TO ALL 42 ORGAN CHANNELS
    // =========================================================================
    const s = this.state;
    s.angleX = this._filterVal("angleX", targetAngleX, tSec);
    s.angleY = this._filterVal("angleY", targetAngleY, tSec);
    s.angleZ = this._filterVal("angleZ", targetAngleZ, tSec);
    s.bodyAngleX = this._filterVal("bodyAngleX", targetBodyX, tSec);
    s.bodyAngleY = this._filterVal("bodyAngleY", targetBodyY, tSec);
    s.bodyAngleZ = this._filterVal("bodyAngleZ", targetBodyZ, tSec);
    s.bodyShiftX = this._filterVal("bodyShiftX", targetShiftX, tSec);
    s.bodyScaleZ = this._filterVal("bodyScaleZ", targetScaleZ, tSec);

    s.eyeLOpen = this._filterVal("eyeLOpen", targetEyeL, tSec);
    s.eyeROpen = this._filterVal("eyeROpen", targetEyeR, tSec);
    s.eyeWideL = this._filterVal("eyeWideL", targetEyeWideL, tSec);
    s.eyeWideR = this._filterVal("eyeWideR", targetEyeWideR, tSec);
    s.eyeSmileL = this._filterVal("eyeSmileL", targetEyeSmileL, tSec);
    s.eyeSmileR = this._filterVal("eyeSmileR", targetEyeSmileR, tSec);
    s.eyeSquintL = this._filterVal("eyeSquintL", targetEyeSquintL, tSec);
    s.eyeSquintR = this._filterVal("eyeSquintR", targetEyeSquintR, tSec);
    s.eyeBallLX = this._filterVal("eyeBallLX", targetGazeLX, tSec);
    s.eyeBallLY = this._filterVal("eyeBallLY", targetGazeLY, tSec);
    s.eyeBallRX = this._filterVal("eyeBallRX", targetGazeRX, tSec);
    s.eyeBallRY = this._filterVal("eyeBallRY", targetGazeRY, tSec);
    s.eyeBallX = this._filterVal("eyeBallX", targetGazeX, tSec);
    s.eyeBallY = this._filterVal("eyeBallY", targetGazeY, tSec);
    s.pupilScale = this._filterVal("pupilScale", targetPupilScale, tSec);

    s.browLY = this._filterVal("browLY", targetBrowLY, tSec);
    s.browRY = this._filterVal("browRY", targetBrowRY, tSec);
    s.browLAngle = this._filterVal("browLAngle", targetBrowLAngle, tSec);
    s.browRAngle = this._filterVal("browRAngle", targetBrowRAngle, tSec);
    s.browLForm = this._filterVal("browLForm", targetBrowLForm, tSec);
    s.browRForm = this._filterVal("browRForm", targetBrowRForm, tSec);
    s.glabellaFurrow = this._filterVal("glabellaFurrow", targetGlabella, tSec);

    s.noseSneerL = this._filterVal("noseSneerL", targetNoseSneerL, tSec);
    s.noseSneerR = this._filterVal("noseSneerR", targetNoseSneerR, tSec);
    s.noseSneer = this._filterVal("noseSneer", targetNoseSneer, tSec);
    s.nostrilFlare = this._filterVal("nostrilFlare", targetNostrilFlare, tSec);

    s.mouthOpenY = this._filterVal("mouthOpenY", targetMouthOpen, tSec);
    s.mouthForm = this._filterVal("mouthForm", targetMouthForm, tSec);
    s.mouthSmile = this._filterVal("mouthSmile", targetMouthSmile, tSec);
    s.mouthSkewX = this._filterVal("mouthSkewX", targetMouthSkewX, tSec);
    s.mouthAsym = this._filterVal("mouthAsym", targetMouthAsym, tSec);
    s.mouthShrug = this._filterVal("mouthShrug", targetMouthShrug, tSec);
    s.mouthUpperUpL = this._filterVal("mouthUpperUpL", targetUpperUpL, tSec);
    s.mouthUpperUpR = this._filterVal("mouthUpperUpR", targetUpperUpR, tSec);
    s.mouthLowerDownL = this._filterVal("mouthLowerDownL", targetLowerDnL, tSec);
    s.mouthLowerDownR = this._filterVal("mouthLowerDownR", targetLowerDnR, tSec);
    s.mouthPucker = this._filterVal("mouthPucker", targetMouthPucker, tSec);
    s.mouthRollUpper = this._filterVal("mouthRollUpper", targetRollUpper, tSec);
    s.mouthRollLower = this._filterVal("mouthRollLower", targetRollLower, tSec);
    s.mouthDimpleL = this._filterVal("mouthDimpleL", targetDimpleL, tSec);
    s.mouthDimpleR = this._filterVal("mouthDimpleR", targetDimpleR, tSec);
    s.jawShiftX = this._filterVal("jawShiftX", targetJawShiftX, tSec);
    s.jawForward = this._filterVal("jawForward", targetJawForward, tSec);
    s.tongueOut = this._filterVal("tongueOut", targetTongue, tSec);

    s.cheekPuffL = this._filterVal("cheekPuffL", targetCheekPuffL, tSec);
    s.cheekPuffR = this._filterVal("cheekPuffR", targetCheekPuffR, tSec);
    s.cheekPuff = this._filterVal("cheekPuff", targetCheekPuff, tSec);
    s.cheekLiftL = this._filterVal("cheekLiftL", targetCheekLiftL, tSec);
    s.cheekLiftR = this._filterVal("cheekLiftR", targetCheekLiftR, tSec);
    s.cheekBlush = this._filterVal("cheekBlush", targetBlush, tSec);

    return true;
  }

  _drawOverlay(landmarks) {
    if (!this.ctx || !this.overlay) return;
    const w = this.overlay.width;
    const h = this.overlay.height;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);
    if (!landmarks) return;

    ctx.save();
    if (this.mirror) {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }

    const drawLoop = (indices, color, close = true, width = 1.35) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      indices.forEach((idx, i) => {
        const pt = landmarks[idx];
        if (!pt) return;
        if (i === 0) ctx.moveTo(pt.x * w, pt.y * h);
        else ctx.lineTo(pt.x * w, pt.y * h);
      });
      if (close) ctx.closePath();
      ctx.stroke();
    };

    // Face & Jaw Silhouette
    drawLoop(
      [
        10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
        152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
      ],
      "rgba(56, 224, 255, 0.55)"
    );
    // 3-Segment Eyebrows + Glabella Bridge
    drawLoop([70, 63, 105, 66, 107], "#FBBF24", false, 1.7);
    drawLoop([336, 296, 334, 293, 300], "#FBBF24", false, 1.7);
    drawLoop([107, 9, 336], "rgba(251, 191, 36, 0.45)", false, 1.1);
    // Upper & Lower Eyelids
    drawLoop([33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7], "#34D399", true, 1.45);
    drawLoop([362, 398, 384, 385, 386, 387, 388, 466, 263, 249, 390, 373, 374, 380, 381, 382], "#34D399", true, 1.45);
    // Nose Bridge, Tip & Left/Right Nostril Wings!
    drawLoop([168, 6, 197, 195, 5, 4, 1], "rgba(251, 146, 60, 0.78)", false, 1.3);
    drawLoop([129, 98, 97, 2, 326, 327, 358], "#FB923C", false, 1.45);
    // Cheek Apple Muscle Contours
    drawLoop([117, 118, 101, 205, 187], "rgba(251, 113, 133, 0.52)", false, 1.15);
    drawLoop([346, 347, 330, 425, 411], "rgba(251, 113, 133, 0.52)", false, 1.15);
    // Irises & Binocular Pupils (468..472 & 473..477)
    for (const idx of [468, 473]) {
      const p = landmarks[idx];
      if (p) {
        ctx.fillStyle = "#38BDF8";
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Outer & Inner Upper/Lower Lips + Mouth Corners
    drawLoop([61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146], "#F472B6", true, 1.5);
    drawLoop([78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95], "#FB7185", true, 1.25);

    ctx.restore();
  }
}

export class MicLipSyncDriver {
  constructor() {
    this.audioCtx = null;
    this.analyser = null;
    this.stream = null;
    this.active = false;
    this.gain = 2.2;
    this.noiseGate = 0.022;

    this.freqData = null;
    this.timeData = null;

    this.mouthOpenY = 0;
    this.mouthForm = 0.05;
    this.volume = 0;
    this.vowelLabel = "静音";
  }

  async start(deviceId = "") {
    if (this.active) this.stop();
    const constraints = {
      video: false,
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
      },
    };
    this.stream = await navigator.mediaDevices.getUserMedia(constraints);
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    this.audioCtx = new AudioCtx();
    if (this.audioCtx.state === "suspended") {
      await this.audioCtx.resume();
    }
    const source = this.audioCtx.createMediaStreamSource(this.stream);
    this.attach(this.audioCtx, source);
  }

  attach(context, source) {
    this.audioCtx = context;
    this.analyser = context.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.32;
    source.connect(this.analyser);

    this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
    this.timeData = new Float32Array(this.analyser.fftSize);
    this.active = true;
  }

  stop() {
    this.active = false;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.mouthOpenY = 0;
    this.volume = 0;
    this.vowelLabel = "静音";
  }

  update(dt = 1/60) {
    if (!this.active || !this.analyser) return false;

    this.analyser.getFloatTimeDomainData(this.timeData);
    this.analyser.getByteFrequencyData(this.freqData);

    let sumSq = 0;
    for (let i = 0; i < this.timeData.length; i++) {
      sumSq += this.timeData[i] * this.timeData[i];
    }
    const rms = Math.sqrt(sumSq / this.timeData.length);
    this.volume = rms;

    const gated = Math.max(0, rms - this.noiseGate);
    const rawOpen = Math.min(1.0, Math.pow(gated * 7.6 * this.gain, 0.76));

    const rate = 1 - Math.exp(-dt * (rawOpen > this.mouthOpenY ? 44 : 23));
    this.mouthOpenY += (rawOpen - this.mouthOpenY) * rate;
    if (this.mouthOpenY < 0.01) this.mouthOpenY = 0;

    const sampleRate = this.audioCtx.sampleRate || 48000;
    const binHz = sampleRate / this.analyser.fftSize;
    const avgBand = (fLo, fHi) => {
      const i0 = Math.max(1, Math.floor(fLo / binHz));
      const i1 = Math.min(this.freqData.length - 1, Math.ceil(fHi / binHz));
      let s = 0;
      let n = 0;
      for (let i = i0; i <= i1; i++) {
        s += this.freqData[i];
        n++;
      }
      return n > 0 ? s / (n * 255) : 0;
    };

    const low = avgBand(140, 680);
    const mid = avgBand(680, 2100);
    const high = avgBand(2100, 4800);

    if (this.mouthOpenY > 0.07) {
      const total = low + mid + high + 1e-4;
      const highRatio = (high * 1.48 + mid * 0.35 - low * 0.88) / total;
      const targetForm = Math.max(-0.88, Math.min(0.88, highRatio * 1.45));
      this.mouthForm += (targetForm - this.mouthForm) * (1 - Math.exp(-dt * 23));

      if (this.mouthForm < -0.22) this.vowelLabel = "O / U";
      else if (this.mouthForm > 0.28) this.vowelLabel = "E / I";
      else this.vowelLabel = "A";
    } else {
      this.mouthForm += (0.05 - this.mouthForm) * (1 - Math.exp(-dt * 12));
      this.vowelLabel = "静音";
    }

    return true;
  }
}

// =============================================================================
// MANDARIN CHARACTER VISEME ESTIMATOR & TEXT-SYNCED STORYBOARD DIRECTOR
// =============================================================================
const ROUND_VOWEL_CHARS = new Set(
  "我哦噢喔哦多么好说做都走有口手头后楼走狗够厚肉豆透漏口中同动痛空工公红龙风梦朋从总送懂种重用容众穷出书主住路土度苦虎步部补普母木目不服福屋无五午舞雨语鱼玉局去句区需许具举聚"
);
const WIDE_VOWEL_CHARS = new Set(
  "一以已意衣医易艺议义亿你起气汽器机几及极激记鸡基西系细洗喜戏习吸七期齐奇企启体提题地第低递里理李力立利礼米密迷比笔必皮批飞非肥费黑给美每妹谁为位未维味会回惠汇这者着热车彻社设色测册泽特克客课格哥歌个的得德了乐呢么"
);
const OPEN_VOWEL_CHARS = new Set(
  "啊阿大打达搭他她它拿那拉啦发法伐马妈码吗把吧巴爸怕爬花华画话化家加佳嘉假下夏吓沙杀傻查茶察差啥哈卡开凯看刊感敢干赶安按案暗班板办半产厂场长唱常当党挡档方放房防刚钢港高告搞好号毫老劳脑闹跑泡早造草操少烧招照超朝"
);
const PUNCT_PAUSE = new Set("，。！？；：、,.!?;:…—");

function estimateCharViseme(ch) {
  if (!ch || /\s/.test(ch)) return { open: 0.0, form: 0.05, pause: true };
  if (PUNCT_PAUSE.has(ch)) return { open: 0.0, form: 0.1, pause: true };
  if (ROUND_VOWEL_CHARS.has(ch) || /[ouOU]/.test(ch)) return { open: 0.68, form: -0.68, pause: false };
  if (WIDE_VOWEL_CHARS.has(ch) || /[eiEI]/.test(ch)) return { open: 0.52, form: 0.62, pause: false };
  if (OPEN_VOWEL_CHARS.has(ch) || /[aA]/.test(ch)) return { open: 0.88, form: 0.18, pause: false };
  // Deterministic natural Mandarin vowel distribution for other Hanzi
  const code = ch.charCodeAt(0) % 5;
  if (code === 0) return { open: 0.78, form: 0.15, pause: false };
  if (code === 1) return { open: 0.62, form: -0.52, pause: false };
  if (code === 2) return { open: 0.54, form: 0.52, pause: false };
  if (code === 3) return { open: 0.72, form: 0.05, pause: false };
  return { open: 0.60, form: -0.25, pause: false };
}

// Yunxi recordings use [onset ms, duration ms, subtitle offset, characters].
export const DEFAULT_STORYBOARD = [
  {
    id: "shot1",
    title: "分镜 1 · 热情开场",
    framing: "bust",
    pose: "wave",
    expr: "happy",
    text: "哈喽，大家好！欢迎来到我的虚拟主播演播室！",
    cues: [[102,464,0,2],[926,245,3,2],[1171,296,5,1],[2049,348,7,2],[2397,193,9,2],[2616,64,11,1],[2680,64,12,1],[2758,322,13,2],[3093,258,15,2],[3363,580,17,3]],
  },
  {
    id: "shot2",
    title: "分镜 2 · 推镜亮细节",
    framing: "closeup",
    pose: "adjust_glasses",
    expr: "smirk",
    text: "现在边缘高清无毛边，西服完整贴合，还能一键换衬衣和发型。",
    cues: [[102,451,0,2],[578,361,2,2],[952,966,4,5],[2176,438,10,2],[2640,335,12,2],[2988,567,14,2],[3748,180,17,1],[3929,90,18,1],[4045,116,19,1],[4161,322,20,1],[4599,322,21,1],[4921,490,22,2],[5437,206,24,1],[5656,554,25,2]],
  },
  {
    id: "shot3",
    title: "分镜 3 · 功能介绍",
    framing: "bust",
    pose: "present",
    expr: "neutral",
    text: "大家看，十二套专属手势动作，已经和台词口型完全同步啦！",
    cues: [[102,245,0,2],[346,296,2,1],[978,541,4,3],[1519,335,7,2],[1867,245,9,2],[2125,438,11,2],[2808,219,14,2],[3040,77,16,1],[3130,296,17,2],[3439,361,19,2],[3826,271,21,2],[4109,258,23,2],[4367,322,25,1]],
  },
  {
    id: "shot4",
    title: "分镜 4 · 托腮思考",
    framing: "closeup",
    pose: "thinking",
    expr: "thinking",
    text: "嗯，接下来，直播间里还可以聊点什么硬核科技话题呢？",
    cues: [[102,567,0,1],[1094,644,2,3],[2086,567,6,3],[2653,322,9,1],[3001,219,10,1],[3233,155,11,2],[3400,258,13,2],[3671,322,15,2],[4084,322,17,2],[4419,322,19,2],[4754,309,21,2],[5063,168,23,1]],
  },
  {
    id: "shot5",
    title: "分镜 5 · 点赞鼓掌",
    framing: "bust",
    pose: "thumbs_up",
    expr: "happy",
    text: "这个互动方案太赞了，给大家点个赞，一起加油！",
    cues: [[102,284,0,2],[398,258,2,2],[669,296,4,2],[991,271,6,1],[1261,180,7,1],[1442,271,8,1],[2060,129,10,1],[2202,232,11,2],[2460,142,13,1],[2602,90,14,1],[2692,245,15,1],[3310,760,17,4]],
  },
  {
    id: "shot6",
    title: "分镜 6 · 全身比心",
    framing: "full",
    pose: "heart",
    expr: "happy",
    text: "非常感谢大家的支持，比个心，我们直播间不见不散！",
    cues: [[102,477,0,2],[591,271,2,2],[888,232,4,2],[1120,77,6,1],[1210,541,7,2],[2073,155,10,1],[2228,90,11,1],[2318,335,12,1],[3040,284,14,2],[3336,438,16,3],[3800,709,19,4]],
  },
];

export function inferPoseFromText(text) {
  if (/推眼镜|眼镜|细节|专业|拉满/.test(text)) return { pose: "adjust_glasses", expr: "smirk" };
  if (/鼓掌|掌声|厉害|恭喜/.test(text)) return { pose: "clap", expr: "happy" };
  if (/加油|冲|必胜|努力/.test(text)) return { pose: "cheer", expr: "happy" };
  if (/摊手|没办法|无奈|怎么说/.test(text)) return { pose: "shrug", expr: "surprised" };
  if (/点赞|真棒|太赞|厉害|不错/.test(text)) return { pose: "thumbs_up", expr: "happy" };
  if (/思考|想想|为什么|嗯|什么/.test(text)) return { pose: "thinking", expr: "thinking" };
  if (/介绍|大家看|这边|展示|功能/.test(text)) return { pose: "present", expr: "neutral" };
  if (/比心|爱心|喜欢|感谢|支持/.test(text)) return { pose: "heart", expr: "happy" };
  if (/交叉|抱臂|淡定|冷静|自信/.test(text)) return { pose: "arms_crossed", expr: "smirk" };
  if (/合十|拜托|谢谢|感谢|感恩/.test(text)) return { pose: "namaste", expr: "happy" };
  if (/耶|yeah|胜利|打卡|合照/i.test(text)) return { pose: "peace", expr: "wink" };
  if (/大家好|哈喽|你好|欢迎|嗨|再见/.test(text)) return { pose: "wave", expr: "happy" };
  return { pose: "present", expr: "neutral" };
}

// Prefer a natural Mandarin voice on this device for text without a recording.
export function mandarinVoices(voices) {
  const score = ({name}) =>
    /yunxi|云希/i.test(name) ? 6 :
    /natural|neural|premium|自然|神经/i.test(name) ? 5 :
    /enhanced|增强|Siri/i.test(name) ? 4 :
    /yunyang|云扬|xiaoxiao|晓晓|google/i.test(name) ? 3 :
    /tingting|婷婷/i.test(name) ? 2 : 1;
  return voices.filter(v => /^zh[-_](?:hans(?:[-_]cn)?|cn)$/i.test(v.lang))
    .sort((a,b) => score(b) - score(a));
}

export class StoryboardDirector {
  constructor() {
    this.active = false;
    this.shots = [];
    this.shotIndex = -1;
    this.curShot = null;
    this.curCharIndex = 0;
    this.elapsedInShot = 0;
    this.estimatedShotDur = 3.0;
    this.mouthOpenY = 0;
    this.mouthForm = 0.05;
    this.isSpeaking = false;
    this._onShotChange = null;
    this._onSubtitle = null;
    this._onComplete = null;
    this._boundarySeen = false;
    this._fallbackTimer = null;
    this.recording = null;
    this.voice = null;
  }

  playShots(shots, { onShotChange, onSubtitle, onComplete } = {}) {
    this.stop();
    if (!shots || shots.length === 0) return;
    this.shots = shots;
    this.active = true;
    this.shotIndex = -1;
    this._onShotChange = onShotChange;
    this._onSubtitle = onSubtitle;
    this._onComplete = onComplete;
    this._nextShot();
  }

  speakSingleText(text, { onShotChange, onSubtitle, onComplete } = {}) {
    const clean = (text || "").trim();
    if (!clean) return;
    const inferred = inferPoseFromText(clean);
    this.playShots(
      [
        {
          id: "custom",
          title: "台词播报",
          framing: null,
          pose: inferred.pose,
          expr: inferred.expr,
          text: clean,
        },
      ],
      { onShotChange, onSubtitle, onComplete }
    );
  }

  stop() {
    this.active = false;
    this.isSpeaking = false;
    if (this.recording) {
      this.recording.onended = null;
      this.recording.pause();
      this.recording = null;
    }
    this.curShot = null;
    this.mouthOpenY = 0;
    if (this._fallbackTimer) {
      clearTimeout(this._fallbackTimer);
      this._fallbackTimer = null;
    }
    try {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    } catch (_) {}
    this._onSubtitle?.(null);
  }

  _nextShot() {
    if (!this.active) return;
    this.shotIndex++;
    if (this.shotIndex >= this.shots.length) {
      const doneCb = this._onComplete;
      this.stop();
      doneCb?.();
      return;
    }

    const shot = this.shots[this.shotIndex];
    this.curShot = shot;
    this.curCharIndex = 0;
    this.elapsedInShot = 0;
    this._boundarySeen = false;

    // Estimate realistic zh-CN duration (~0.215s per char + 0.25s per punctuation)
    const punctCount = (shot.text.match(/[，。！？；：、,.!?;:…]/g) || []).length;
    this.estimatedShotDur = Math.max(1.8, shot.text.length * 0.215 + punctCount * 0.22);

    this._onShotChange?.(shot, this.shotIndex);
    this._onSubtitle?.({ shot, charIndex: 0, text: shot.text });

    if (this._fallbackTimer) clearTimeout(this._fallbackTimer);

    const advanceAfterPause = () => {
      if (!this.active || this.curShot !== shot) return;
      this.isSpeaking = false;
      this._fallbackTimer = setTimeout(() => {
        if (this.active && this.curShot === shot) this._nextShot();
      }, 360);
    };

    if (shot.cues && typeof Audio !== "undefined") {
      const clip = new Audio(`./assets/voice/${shot.id}.mp3`);
      this.recording = clip;
      this.isSpeaking = true;
      clip.onended = () => {
        if (this.recording !== clip) return;
        this.recording = null;
        advanceAfterPause();
      };
      clip.play().catch(() => {
        if (this.recording !== clip) return;
        this.recording = null;
        this._speak(shot, advanceAfterPause);
      });
      return;
    }
    this._speak(shot, advanceAfterPause);
  }

  _speak(shot, advanceAfterPause) {
    try {
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(shot.text);
        const voice = this.voice || mandarinVoices(window.speechSynthesis.getVoices())[0];
        if (voice) utter.voice = voice;
        utter.lang = voice?.lang || "zh-CN";
        utter.rate = 0.97;
        utter.onstart = () => {
          if (this.curShot === shot) this.isSpeaking = true;
        };
        utter.onboundary = (ev) => {
          if (this.curShot !== shot) return;
          if (typeof ev.charIndex === "number") {
            this._boundarySeen = true;
            this.curCharIndex = ev.charIndex;
            this._onSubtitle?.({ shot, charIndex: this.curCharIndex, text: shot.text });
          }
        };
        utter.onend = advanceAfterPause;
        utter.onerror = advanceAfterPause;
        this.isSpeaking = true;
        window.speechSynthesis.speak(utter);

        // Safety fallback in case browser TTS is muted/blocked
        this._fallbackTimer = setTimeout(advanceAfterPause, (this.estimatedShotDur + 2.2) * 1000);
        return;
      }
    } catch (_) {}

    // Pure timer playback fallback if SpeechSynthesis unavailable
    this.isSpeaking = true;
    this._fallbackTimer = setTimeout(advanceAfterPause, this.estimatedShotDur * 1000);
  }

  update(dt) {
    if (!this.active || !this.curShot) {
      this.mouthOpenY += (0 - this.mouthOpenY) * Math.min(1, dt * 18);
      return false;
    }

    this.elapsedInShot += dt;
    const text = this.curShot.text;

    if (!this.isSpeaking) {
      this.mouthOpenY += (0 - this.mouthOpenY) * Math.min(1, dt * 18);
      return true;
    }

    if (this.recording) {
      const ms = this.recording.currentTime * 1000;
      const cue = this.curShot.cues.find(([start,duration]) => ms >= start && ms < start + duration);
      if (!cue) {
        this.mouthOpenY *= Math.max(0, 1 - dt * 22);
        return true;
      }
      const [start,duration,index,length] = cue;
      const position = (ms - start) * length / duration;
      const next = index + Math.floor(position);
      if (this.curCharIndex !== next) {
        this.curCharIndex = next;
        this._onSubtitle?.({ shot: this.curShot, charIndex: next, text });
      }
      const vis = estimateCharViseme(text[next]);
      const open = vis.open * (0.15 + 0.85 * Math.sin(Math.PI * (position % 1)));
      this.mouthOpenY += (open - this.mouthOpenY) * Math.min(1, dt * 26);
      this.mouthForm += (vis.form - this.mouthForm) * Math.min(1, dt * 16);
      return true;
    }

    // If browser TTS doesn't emit per-character `onboundary` (common on macOS Chinese voices),
    // smoothly advance curCharIndex using calibrated Mandarin speech cadence!
    if (!this._boundarySeen) {
      const progress = Math.min(0.999, this.elapsedInShot / Math.max(0.8, this.estimatedShotDur));
      const estIdx = Math.floor(progress * text.length);
      if (estIdx !== this.curCharIndex) {
        this.curCharIndex = estIdx;
        this._onSubtitle?.({ shot: this.curShot, charIndex: this.curCharIndex, text });
      }
    }

    const ch = text[Math.min(text.length - 1, this.curCharIndex)] || "";
    const vis = estimateCharViseme(ch);

    // Subtle intra-syllable articulation pulse (closes briefly between consecutive characters!)
    const syllablePhase = (this.elapsedInShot * 4.7) % 1.0;
    const env = vis.pause ? 0.0 : Math.sin(syllablePhase * Math.PI) * 0.85 + 0.15;
    const targetOpen = vis.open * env;

    const rateOpen = targetOpen > this.mouthOpenY ? 26 : 16;
    this.mouthOpenY += (targetOpen - this.mouthOpenY) * Math.min(1, dt * rateOpen);
    this.mouthForm += (vis.form - this.mouthForm) * Math.min(1, dt * 14);
    return true;
  }
}

// =============================================================================
// NATURAL IDLE LIFE & 13-POSE EXPRESSION CONTROLLER
// =============================================================================
export const POSE_DEFAULT_EXPR = {
  idle: "neutral",
  wave: "happy",
  adjust_glasses: "smirk",
  clap: "happy",
  cheer: "happy",
  shrug: "shrug",
  thumbs_up: "happy",
  thinking: "thinking",
  present: "neutral",
  heart: "love",
  arms_crossed: "smirk",
  namaste: "grateful",
  peace: "wink",
};

export class IdleLifeController {
  constructor() {
    this.time = 0;
    this.nextBlinkAt = 1.8;
    this.blinkTimer = -1;
    this.blinkDuration = 0.16;
    this.pendingDoubleBlink = false;

    this.saccadeTimer = 0;
    this.saccadeTarget = { x: 0, y: 0 };
    this.saccadeCur = { x: 0, y: 0 };

    this.preset = "neutral";

    this.expr = {
      eyeSmileL: 0,
      eyeSmileR: 0,
      winkR: 0,
      eyeWide: 0,
      browLY: 0,
      browRY: 0,
      browLAngle: 0,
      browRAngle: 0,
      browLForm: 0,
      browRForm: 0,
      mouthForm: 0.0,
      mouthSmile: 0.15,
      mouthOpen: 0,
      mouthSkewX: 0,
      mouthAsym: 0,
      mouthShrug: 0,
      cheekPuff: 0,
      cheekBlush: 0,
      headTiltZ: 0,
      headPitchY: 0,
      headYawX: 0,
      gazeBiasX: 0,
      gazeBiasY: 0,
    };
  }

  setExpression(name) {
    this.preset = name || "neutral";
  }

  update(dt) {
    this.time += dt;

    // 1. Organic Blinking
    let blinkFactor = 1.0;
    if (this.blinkTimer < 0 && this.time >= this.nextBlinkAt) {
      this.blinkTimer = 0;
    }
    if (this.blinkTimer >= 0) {
      this.blinkTimer += dt;
      const u = this.blinkTimer / this.blinkDuration;
      if (u >= 1.0) {
        this.blinkTimer = -1;
        if (this.pendingDoubleBlink) {
          this.pendingDoubleBlink = false;
          this.nextBlinkAt = this.time + 0.12;
        } else {
          this.pendingDoubleBlink = Math.random() < 0.18;
          this.nextBlinkAt = this.time + 2.2 + Math.random() * 3.1;
        }
      } else {
        const closeCurve = u < 0.38 ? u / 0.38 : 1.0 - (u - 0.38) / 0.62;
        blinkFactor = Math.max(0, 1.0 - Math.sin(closeCurve * Math.PI * 0.5) * 1.05);
      }
    }

    // 2. Micro-Saccades
    this.saccadeTimer -= dt;
    if (this.saccadeTimer <= 0) {
      this.saccadeTimer = 0.85 + Math.random() * 2.2;
      this.saccadeTarget.x = (Math.random() - 0.5) * 0.25;
      this.saccadeTarget.y = (Math.random() - 0.5) * 0.16;
    }
    this.saccadeCur.x += (this.saccadeTarget.x - this.saccadeCur.x) * Math.min(1, dt * 12);
    this.saccadeCur.y += (this.saccadeTarget.y - this.saccadeCur.y) * Math.min(1, dt * 12);

    const targets = {
      eyeSmileL: 0,
      eyeSmileR: 0,
      winkR: 0,
      eyeWide: 0,
      browLY: 0,
      browRY: 0,
      browLAngle: 0,
      browRAngle: 0,
      browLForm: 0,
      browRForm: 0,
      mouthForm: 0.0,
      mouthSmile: 0.15,
      mouthOpen: 0,
      mouthSkewX: 0,
      mouthAsym: 0,
      mouthShrug: 0,
      cheekPuff: 0,
      cheekBlush: 0,
      headTiltZ: 0,
      headPitchY: 0,
      headYawX: 0,
      gazeBiasX: 0,
      gazeBiasY: 0,
    };

    if (this.preset === "happy") {
      targets.eyeSmileL = 0.72;
      targets.eyeSmileR = 0.72;
      targets.browLY = 0.35;
      targets.browRY = 0.35;
      targets.browLForm = 0.4;
      targets.browRForm = 0.4;
      targets.mouthForm = 0.35;
      targets.mouthSmile = 0.9;
      targets.mouthOpen = 0.24;
      targets.cheekBlush = 0.45;
      targets.headTiltZ = 3.5;
    } else if (this.preset === "love") {
      targets.eyeSmileL = 0.96;
      targets.eyeSmileR = 0.96;
      targets.browLY = 0.42;
      targets.browRY = 0.42;
      targets.mouthSmile = 0.95;
      targets.mouthOpen = 0.28;
      targets.cheekBlush = 0.72;
      targets.headTiltZ = 4.5;
    } else if (this.preset === "wink") {
      targets.winkR = 1.0;
      targets.eyeSmileL = 0.35;
      targets.browLY = 0.48;
      targets.browRY = -0.22;
      targets.browLForm = 0.38;
      targets.mouthSmile = 0.78;
      targets.mouthAsym = -0.4;
      targets.cheekBlush = 0.35;
      targets.headTiltZ = 6.5;
    } else if (this.preset === "smirk") {
      targets.eyeSmileL = 0.25;
      targets.eyeSmileR = 0.15;
      targets.browLY = -0.12;
      targets.browRY = 0.45;
      targets.browRForm = 0.42;
      targets.mouthSmile = 0.55;
      targets.mouthAsym = 0.55;
      targets.mouthSkewX = 0.32;
      targets.headTiltZ = -3.5;
    } else if (this.preset === "surprised") {
      targets.eyeWide = 0.25;
      targets.browLY = 0.85;
      targets.browRY = 0.85;
      targets.browLForm = 0.62;
      targets.browRForm = 0.62;
      targets.mouthOpen = 0.58;
      targets.mouthForm = -0.58;
      targets.headPitchY = 4.0;
    } else if (this.preset === "shrug") {
      targets.browLY = 0.65;
      targets.browRY = 0.65;
      targets.browLForm = 0.5;
      targets.browRForm = 0.5;
      targets.mouthSmile = 0.05;
      targets.mouthShrug = 0.4;
      targets.headTiltZ = 6.0;
    } else if (this.preset === "thinking") {
      targets.browLY = -0.4;
      targets.browRY = 0.52;
      targets.browLAngle = -0.45;
      targets.browRAngle = 0.3;
      targets.browRForm = 0.45;
      targets.mouthSmile = 0.05;
      targets.mouthSkewX = 0.42;
      targets.mouthShrug = 0.35;
      targets.headTiltZ = -6.0;
      targets.headPitchY = 4.5;
      targets.gazeBiasX = 0.58;
      targets.gazeBiasY = -0.52;
    } else if (this.preset === "grateful") {
      targets.eyeSmileL = 0.88;
      targets.eyeSmileR = 0.88;
      targets.browLY = 0.28;
      targets.browRY = 0.28;
      targets.mouthSmile = 0.82;
      targets.cheekBlush = 0.42;
      targets.headPitchY = -5.0;
    } else if (this.preset === "pout") {
      targets.eyeSmileL = 0.2;
      targets.eyeSmileR = 0.2;
      targets.browLY = -0.5;
      targets.browRY = -0.5;
      targets.browLAngle = 0.65;
      targets.browRAngle = 0.65;
      targets.mouthSmile = -0.82;
      targets.mouthForm = -0.42;
      targets.mouthShrug = 0.65;
      targets.cheekPuff = 0.9;
      targets.cheekBlush = 0.52;
      targets.headPitchY = -4.0;
    }

    const rate = Math.min(1, dt * 10.0);
    for (const k of Object.keys(targets)) {
      this.expr[k] += (targets[k] - this.expr[k]) * rate;
    }

    const breath = 0.5 + 0.5 * Math.sin((this.time * Math.PI * 2) / 3.8);
    const driftX = Math.sin(this.time * 0.71) * 2.2 + Math.sin(this.time * 1.29 + 0.7) * 0.9;
    const driftY = Math.cos(this.time * 0.58) * 1.6 + Math.sin(this.time * 1.13) * 0.6;
    const driftZ = Math.sin(this.time * 0.49 + 1.1) * 1.5;
    const bodySwayX = Math.sin(this.time * 0.46) * 2.0;

    return {
      breath,
      blinkFactor,
      driftX,
      driftY,
      driftZ,
      bodySwayX,
      saccadeX: this.saccadeCur.x,
      saccadeY: this.saccadeCur.y,
      expr: this.expr,
    };
  }
}
