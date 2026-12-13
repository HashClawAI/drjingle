/**
 * v5 HD Studio WebGL2 Live2D Engine:
 * - Full 2K (1408x2048 wide pose & 1152x2048 facial/hair) Anisotropic-Upscaled + SDF-Smoothed Cel Assets = ZERO毛边!
 * - Premultiplied-alpha texture pipeline (`UNPACK_PREMULTIPLY_ALPHA_WEBGL = true`) + 8px RGB edge-padded assets = ZERO halo!
 * - Layered wardrobe with pose-specific clothing and independent face accessories.
 * - 13 Full-Body Uncut Action Poses + Foreground Hand Overlays (`推眼镜`, `思考`) + 26-Param 3D Head & Spine Rig.
 */
import { foldedHood, hoodieFront, faceMask, maskTints } from "./streetwear.js?v=1";
import { dressWidePose } from "./wardrobe.js?v=17";
import { framesTexture } from "./catalog.js?v=17";

class SpringDamper {
  constructor(stiffness = 140, damping = 22, mass = 1) {
    this.k = stiffness;
    this.c = damping;
    this.m = mass;
    this.pos = 0;
    this.vel = 0;
  }

  step(target, dt) {
    const clampedDt = Math.min(dt, 0.05);
    const sub = clampedDt * 0.5;
    for (let i = 0; i < 2; i++) {
      const force = -this.k * (this.pos - target) - this.c * this.vel;
      const acc = force / this.m;
      this.vel += acc * sub;
      this.pos += this.vel * sub;
    }
    return this.pos;
  }
}

export const SHIRT_PRESETS = {
  white_tee:  { label: "纯白 T恤",        color: [0.96, 0.97, 0.99], mode: 0, collar: false, tie: false },
  black_tee:  { label: "极客深黑 T恤",    color: [0.14, 0.16, 0.19], mode: 1, collar: false, tie: false },
  navy_tee:   { label: "科技海蓝 T恤",    color: [0.16, 0.34, 0.62], mode: 1, collar: false, tie: false },
  cyan_tee:   { label: "青蓝极客 T恤",    color: [0.16, 0.62, 0.76], mode: 1, collar: false, tie: false },
  grey_tee:   { label: "莫兰迪暖灰 T恤",  color: [0.58, 0.58, 0.61], mode: 1, collar: false, tie: false },
  wine_tee:   { label: "复古酒红 T恤",    color: [0.56, 0.15, 0.22], mode: 1, collar: false, tie: false },
  sage_tee: { label: "鼠尾草绿 T恤", color: [0.52, 0.72, 0.61], mode: 1 },
  peach_tee: { label: "蜜桃橙 T恤", color: [1, 0.61, 0.45], mode: 1 },
  hoodie_ink: { label: "Hoodie · 墨黑", color: [0.19, 0.21, 0.27], mode: 1, hood: true },
  hoodie_oat: { label: "Hoodie · 燕麦", color: [0.94, 0.86, 0.72], mode: 1, hood: true },
  hoodie_pine: { label: "Hoodie · 松绿", color: [0.15, 0.51, 0.43], mode: 1, hood: true },
  hoodie_iris: { label: "Hoodie · 鸢尾紫", color: [0.58, 0.48, 0.87], mode: 1, hood: true },
  blue_shirt: { label: "商务浅蓝衬衣",    color: [0.68, 0.84, 0.98], mode: 1, collar: true,  tie: false },
  white_tie:  { label: "白衬衣 + 领带",   color: [0.97, 0.98, 1.00], mode: 1, collar: true,  tie: true  },
};

export class Live2DMeshStage {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    if (!this.gl) {
      throw new Error("当前浏览器不支持 WebGL2，请使用 Chrome / Edge / Safari 或最新版 OBS。");
    }

    this.W = 576;
    this.H = 1024;
    this.poseXMin = -64;
    this.poseXMax = 640;
    this.ready = false;
    this.showWireframe = false;
    this.bgMode = "studio";

    // Smoothly tweened camera for Storyboard Framing (`特写` / `半身` / `全身`)
    this.camera = {
      preset: "bust",
      zoom: 1.82,
      centerX: 288,
      centerY: 262,
    };
    this.cameraTarget = { ...this.camera };
    this.cameraTweenEnabled = false;

    // Active Pose & Cross-fade state
    this.poses = {};
    this.poseOrder = [];
    this.curPoseId = "idle";
    this.prevPoseId = "idle";
    this.poseBlend = 1.0; // 0 -> 1 cross-fade
    this.poseTime = 0.0;

    // Active Hair & Shirt Wardrobe state
    this.hairTextures = {};
    this.hairList = [];
    this.curHairId = "orig";
    this.hairTint = [1.0, 1.0, 1.0];

    this.shirtStyleId = "white_tee";
    this.customShirtColor = null; // [r, g, b] in 0..1

    // Body and face accessories
    this.wardrobe = {
      outfit: "original",
      pants: "original",
      shoes: "original",
      pin: "original",
      headphones: "original",
      glasses: "original",
      mask: "original",
    };
    this.wardrobeRev = 0;
    this.glassesCache = {};
    this.cantonImg = null;

    // 42-Parameter Per-Organ Micro-Expression & Body Kinematics Rig
    this.params = {
      angleX: 0,
      angleY: 0,
      angleZ: 0,
      eyeLOpen: 1.0,
      eyeROpen: 1.0,
      eyeWideL: 0.0,
      eyeWideR: 0.0,
      eyeSmileL: 0.0,
      eyeSmileR: 0.0,
      eyeSquintL: 0.0,
      eyeSquintR: 0.0,
      eyeSmile: 0.0,
      eyeBallX: 0.0,
      eyeBallY: 0.0,
      eyeBallLX: 0.0,
      eyeBallLY: 0.0,
      eyeBallRX: 0.0,
      eyeBallRY: 0.0,
      pupilScale: 1.0,
      browLY: 0.0,
      browRY: 0.0,
      browLAngle: 0.0,
      browRAngle: 0.0,
      browLForm: 0.0,
      browRForm: 0.0,
      glabellaFurrow: 0.0,
      mouthOpenY: 0.0,
      mouthForm: 0.0,
      mouthSmile: 0.15,
      mouthSkewX: 0.0,
      mouthAsym: 0.0,
      mouthShrug: 0.0,
      mouthUpperUpL: 0.0,
      mouthUpperUpR: 0.0,
      mouthLowerDownL: 0.0,
      mouthLowerDownR: 0.0,
      mouthPucker: 0.0,
      mouthRollUpper: 0.0,
      mouthRollLower: 0.0,
      mouthDimpleL: 0.0,
      mouthDimpleR: 0.0,
      jawShiftX: 0.0,
      jawForward: 0.0,
      tongueOut: 0.0,
      cheekPuff: 0.0,
      cheekPuffL: 0.0,
      cheekPuffR: 0.0,
      cheekLiftL: 0.0,
      cheekLiftR: 0.0,
      cheekBlush: 0.0,
      noseSneer: 0.0,
      noseSneerL: 0.0,
      noseSneerR: 0.0,
      nostrilFlare: 0.0,
      bodyAngleX: 0.0,
      bodyAngleY: 0.0,
      bodyAngleZ: 0.0,
      bodyShiftX: 0.0,
      bodyScaleZ: 0.0,
      breath: 0.5,
      ledGlow: 0.25,
      glassesGlint: 0.0,
    };

    // Critically-damped springs (ζ ≈ 0.96 -> silky calm human momentum, zero jelly wobble!)
    this.springs = {
      hairX: new SpringDamper(145, 16.5, 1.0),
      hairY: new SpringDamper(155, 18.0, 1.0),
      hpX: new SpringDamper(170, 22.0, 1.0),
      hpY: new SpringDamper(180, 23.0, 1.0),
      torsoX: new SpringDamper(100, 19.5, 1.0),
      torsoY: new SpringDamper(105, 20.0, 1.0),
      torsoZ: new SpringDamper(95, 19.0, 1.0),
      shiftX: new SpringDamper(90, 18.5, 1.0),
      scaleZ: new SpringDamper(95, 19.0, 1.0),
    };
    this.phys = {
      hairX: 0,
      hairY: 0,
      hpX: 0,
      hpY: 0,
      torsoX: 0,
      torsoY: 0,
      torsoZ: 0,
      shiftX: 0,
      scaleZ: 0,
    };

    this.eyesCanvas = document.createElement("canvas");
    this.eyesCanvas.width = 480;
    this.eyesCanvas.height = 128;
    this.eyesCtx = this.eyesCanvas.getContext("2d");

    this.mouthCanvas = document.createElement("canvas");
    this.mouthCanvas.width = 288;
    this.mouthCanvas.height = 160;
    this.mouthCtx = this.mouthCanvas.getContext("2d");

    this._initShaders();
  }

  setFraming(preset, smooth = false) {
    this.camera.preset = preset;
    let target;
    if (preset === "closeup") {
      target = { preset, zoom: 2.55, centerX: 288, centerY: 196 };
    } else if (preset === "bust") {
      target = { preset, zoom: 1.72, centerX: 288, centerY: 282 };
    } else {
      target = { preset, zoom: 0.94, centerX: 288, centerY: 522 };
    }
    this.cameraTarget = target;
    this.cameraTweenEnabled = smooth;
    if (!smooth) {
      this.camera.zoom = target.zoom;
      this.camera.centerX = target.centerX;
      this.camera.centerY = target.centerY;
    }
  }

  setPose(poseId) {
    if (!this.poses[poseId]) return;
    if (poseId === this.curPoseId) return;
    this.prevPoseId = this.curPoseId;
    this.curPoseId = poseId;
    // Opposing arm silhouettes visibly double when these gestures cross-dissolve.
    const closeHand = (id) => this.poses[id]?.texHandFg || id === "heart";
    this.poseBlend = closeHand(this.prevPoseId) || closeHand(poseId) ? 1.0 : 0.0;
    this.poseTime = 0.0;
  }

  setHairstyle(hairId) {
    this.curHairId = hairId;
  }

  setCustomHairImage(img) {
    if (this.hairTextures.custom) {
      this.gl.deleteTexture(this.hairTextures.custom);
    }
    this.hairTextures.custom = this._createTextureFromImage(img);
    this.curHairId = "custom";
  }

  setShirtStyle(styleId) {
    if (SHIRT_PRESETS[styleId]) {
      const hoodChanged = !!SHIRT_PRESETS[this.shirtStyleId]?.hood !== !!SHIRT_PRESETS[styleId].hood;
      if (hoodChanged && this.wardrobe.outfit === "forest") this.wardrobeRev++;
      this.shirtStyleId = styleId;
      this.customShirtColor = null;
    }
  }

  setCustomShirtHex(hex) {
    const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    if (!m) return;
    this.customShirtColor = [
      parseInt(m[1], 16) / 255,
      parseInt(m[2], 16) / 255,
      parseInt(m[3], 16) / 255,
    ];
  }

  setWardrobe(partial = {}) {
    let bodyChanged = false;
    if (partial.mask !== undefined) {
      this.wardrobe.mask = Object.hasOwn(maskTints, partial.mask) ? partial.mask : "original";
    }
    let glassesChanged = false;
    for (const key of ["outfit", "pants", "shoes", "pin", "headphones"]) {
      if (partial[key] !== undefined && partial[key] !== this.wardrobe[key]) {
        this.wardrobe[key] = partial[key];
        bodyChanged = true;
      }
    }
    if (partial.glasses !== undefined && partial.glasses !== this.wardrobe.glasses) {
      this.wardrobe.glasses = partial.glasses;
      glassesChanged = true;
    }

    if (glassesChanged && this.ready) {
      this._applyGlassesTexture();
    }

    if (bodyChanged) {
      this.wardrobeRev++;
      if (this.ready && this.poses[this.curPoseId]) {
        this._ensurePoseDressed(this.poses[this.curPoseId]);
      }
    }
  }

  _applyGlassesTexture() {
    const gStyle = this.wardrobe.glasses;
    if (gStyle === "original") {
      this.texGlasses = this.texGlassesOrig;
    } else if (gStyle === "none") {
      this.texGlasses = null;
    } else {
      if (!this.glassesCache[gStyle]) {
        const gCanvas = framesTexture(gStyle, 2);
        this.glassesCache[gStyle] = this._createTextureFromImage(gCanvas);
      }
      this.texGlasses = this.glassesCache[gStyle];
    }
  }

  _ensurePoseDressed(poseObj) {
    if (!poseObj || poseObj.dressedRev === this.wardrobeRev) return;
    const isAllOrig =
      this.wardrobe.outfit === "original" &&
      this.wardrobe.pants === "original" &&
      this.wardrobe.shoes === "original" &&
      this.wardrobe.pin === "original" &&
      this.wardrobe.headphones === "original";

    if (isAllOrig) {
      poseObj.texBody = poseObj.texBodyOrig;
      poseObj.dressedRev = this.wardrobeRev;
      return;
    }

    const dressedCanvas = dressWidePose(
      poseObj.rawBodyImg,
      poseObj.rawShirtMaskImg,
      { ...this.wardrobe, hood: SHIRT_PRESETS[this.shirtStyleId]?.hood },
      this.cantonImg,
      this.poseXMin,
      this.lapelRepairs,
      poseObj
    );
    if (poseObj.texBodyDressed) {
      this.gl.deleteTexture(poseObj.texBodyDressed);
    }
    poseObj.texBodyDressed = this._createTextureFromImage(dressedCanvas);
    poseObj.texBody = poseObj.texBodyDressed;
    poseObj.dressedRev = this.wardrobeRev;
  }

  _initShaders() {
    const gl = this.gl;

    const vsCommon = `#version 300 es
      in vec2 a_pos;
      in vec2 a_uv;
      uniform vec2 u_viewSize;
      uniform vec2 u_camCenter;
      uniform float u_camZoom;
      uniform float u_charScale;
      out vec2 v_uv;
      void main() {
        vec2 rel = (a_pos - u_camCenter) * u_charScale * u_camZoom;
        vec2 clip = vec2(rel.x / (u_viewSize.x * 0.5), -rel.y / (u_viewSize.y * 0.5));
        gl_Position = vec4(clip, 0.0, 1.0);
        v_uv = a_uv;
      }
    `;

    // Premultiplied-alpha texture shader (ZERO bilinear edge halo!)
    // At close range soften one-texel alpha steps and restore local ink contrast.
    // All taps stay premultiplied so transparent RGB cannot tint the outline.
    const sampleArtwork = `
      vec4 sampleArtwork(highp sampler2D art, vec2 uv) {
        vec2 size = vec2(textureSize(art, 0));
        vec2 texelPos = uv * size;
        float footprint = max(length(dFdx(texelPos)), length(dFdy(texelPos)));
        vec4 center = texture(art, uv);
        float strength = 1.0 - smoothstep(0.65, 1.15, footprint);
        if (strength <= 0.0) return center;
        vec2 d = 1.25 / size;
        vec4 local = 0.25 * (textureLod(art, uv + d, 0.0)
                           + textureLod(art, uv - d, 0.0)
                           + textureLod(art, uv + vec2(d.x, -d.y), 0.0)
                           + textureLod(art, uv + vec2(-d.x, d.y), 0.0));
        vec4 result = mix(center, local, 0.28 * strength);
        float interior = smoothstep(0.90, 1.0, min(center.a, local.a));
        vec3 detail = clamp(center.rgb - local.rgb, -0.08, 0.08);
        result.rgb = mix(result.rgb, center.rgb + 0.5 * strength * detail, interior);
        return vec4(clamp(result.rgb, vec3(0.0), vec3(result.a)), result.a);
      }
    `;
    const fsTex = `#version 300 es
      precision highp float;
      in vec2 v_uv;
      uniform highp sampler2D u_tex;
      ${sampleArtwork}
      uniform float u_opacity;
      uniform vec3 u_tint;
      out vec4 outColor;
      void main() {
        vec4 c = sampleArtwork(u_tex, v_uv);
        outColor = vec4(c.rgb * u_tint, c.a) * u_opacity;
      }
    `;

    // Pose Body + Real-Time Inner T-Shirt / Dress Shirt / Necktie Shader!
    const fsPose = `#version 300 es
      precision highp float;
      in vec2 v_uv;
      uniform highp sampler2D u_tex;
      ${sampleArtwork}
      uniform sampler2D u_shirtMask;
      uniform highp sampler2D u_shirtOverlay;
      uniform float u_opacity;
      uniform vec3 u_shirtColor;
      uniform float u_recolorMix;
      uniform float u_overlayOpacity;
      uniform vec4 u_led;
      out vec4 outColor;
      void main() {
        vec4 c = sampleArtwork(u_tex, v_uv);
        if (c.a < 0.002) {
          outColor = vec4(0.0);
          return;
        }
        // Unpremultiply strictly for clean shading luminance math inside opaque shirt pixels
        vec3 straightRgb = c.rgb / max(c.a, 0.004);
        float m = texture(u_shirtMask, v_uv).r * u_recolorMix;

        if (m > 0.005) {
          // Preserve 100% of original painted fabric shadows & folds!
          float lum = dot(straightRgb, vec3(0.299, 0.587, 0.114));
          float fold = clamp(lum / 0.92, 0.42, 1.08);
          vec3 recolored = u_shirtColor * fold;
          // Subtle fabric highlight lift for dark shirts so folds remain crisp & readable
          recolored += vec3(0.035) * max(0.0, fold - 0.85) * (1.0 - dot(u_shirtColor, vec3(0.333)));
          straightRgb = mix(straightRgb, clamp(recolored, 0.0, 1.0), m);
        }

        // Optional Dress Shirt Collar / Placket / Necktie overlay clipped cleanly by shirtMask!
        if (u_overlayOpacity > 0.01) {
          vec2 collarUV = (v_uv * vec2(704.0, 1024.0) - vec2(304.0, 280.0)) / vec2(96.0, 320.0);
          vec4 ov = texture(u_shirtOverlay, collarUV);
          float shirtM = texture(u_shirtMask, v_uv).r;
          float ovA = ov.a * shirtM * u_overlayOpacity;
          vec3 ovStraight = ov.rgb / max(ov.a, 0.004);
          straightRgb = mix(straightRgb, ovStraight, ovA);
        }

        // Light only coloured pixels on the active earcup, on the same deforming mesh.
        vec2 ear = v_uv * vec2(704.0, 1024.0) - vec2(352.0, 303.3);
        float side = sign(ear.x);
        ear.x -= side * 49.6;
        float angle = side * 0.245;
        vec2 local = mat2(cos(angle), -sin(angle), sin(angle), cos(angle)) * ear;
        float radius = length(local / vec2(9.8, 21.7));
        float rim = 1.0 - smoothstep(0.10, 0.36, abs(radius - 1.0));
        vec3 hue = straightRgb / max(max(straightRgb.r, straightRgb.g), max(straightRgb.b, 0.01));
        float matchColor = 1.0 - smoothstep(0.22, 0.56, distance(hue, u_led.rgb));
        straightRgb = min(vec3(1.0), straightRgb + u_led.rgb * u_led.a * rim * matchColor * 0.38);
        float finalA = c.a * u_opacity;
        outColor = vec4(straightRgb * finalA, finalA);
      }
    `;

    const vsLine = `#version 300 es
      in vec2 a_pos;
      uniform vec2 u_viewSize;
      uniform vec2 u_camCenter;
      uniform float u_camZoom;
      uniform float u_charScale;
      void main() {
        vec2 rel = (a_pos - u_camCenter) * u_charScale * u_camZoom;
        vec2 clip = vec2(rel.x / (u_viewSize.x * 0.5), -rel.y / (u_viewSize.y * 0.5));
        gl_Position = vec4(clip, 0.0, 1.0);
      }
    `;

    const fsLine = `#version 300 es
      precision highp float;
      uniform vec4 u_color;
      out vec4 outColor;
      void main() {
        outColor = vec4(u_color.rgb * u_color.a, u_color.a);
      }
    `;

    this.progTex = this._createProgram(vsCommon, fsTex);
    this.progPose = this._createProgram(vsCommon, fsPose);
    this.progLine = this._createProgram(vsLine, fsLine);

    this.uTex = {
      viewSize: gl.getUniformLocation(this.progTex, "u_viewSize"),
      camCenter: gl.getUniformLocation(this.progTex, "u_camCenter"),
      camZoom: gl.getUniformLocation(this.progTex, "u_camZoom"),
      charScale: gl.getUniformLocation(this.progTex, "u_charScale"),
      tex: gl.getUniformLocation(this.progTex, "u_tex"),
      opacity: gl.getUniformLocation(this.progTex, "u_opacity"),
      tint: gl.getUniformLocation(this.progTex, "u_tint"),
    };

    this.uPose = {
      viewSize: gl.getUniformLocation(this.progPose, "u_viewSize"),
      camCenter: gl.getUniformLocation(this.progPose, "u_camCenter"),
      camZoom: gl.getUniformLocation(this.progPose, "u_camZoom"),
      charScale: gl.getUniformLocation(this.progPose, "u_charScale"),
      tex: gl.getUniformLocation(this.progPose, "u_tex"),
      shirtMask: gl.getUniformLocation(this.progPose, "u_shirtMask"),
      shirtOverlay: gl.getUniformLocation(this.progPose, "u_shirtOverlay"),
      opacity: gl.getUniformLocation(this.progPose, "u_opacity"),
      shirtColor: gl.getUniformLocation(this.progPose, "u_shirtColor"),
      recolorMix: gl.getUniformLocation(this.progPose, "u_recolorMix"),
      led: gl.getUniformLocation(this.progPose, "u_led"),
      overlayOpacity: gl.getUniformLocation(this.progPose, "u_overlayOpacity"),
    };

    this.uLine = {
      viewSize: gl.getUniformLocation(this.progLine, "u_viewSize"),
      camCenter: gl.getUniformLocation(this.progLine, "u_camCenter"),
      camZoom: gl.getUniformLocation(this.progLine, "u_camZoom"),
      charScale: gl.getUniformLocation(this.progLine, "u_charScale"),
      color: gl.getUniformLocation(this.progLine, "u_color"),
    };
  }

  _createProgram(vsSrc, fsSrc) {
    const gl = this.gl;
    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    return p;
  }

  async loadAssets(basePath = "./assets", home = null) {
    const cacheTag = home ? "?v=14" : "?v=13";
    const manifest = await (await fetch(`${basePath}/manifest_v4.json${cacheTag}`)).json();
    if (manifest.poseXRange) {
      this.poseXMin = manifest.poseXRange[0];
      this.poseXMax = manifest.poseXRange[1];
    }

    if (home) {
      // Resolve against the manifest before constructing any asset paths.
      const pose = manifest.poses.find(p => p.id === home.pose)
        ?? manifest.poses.find(p => p.id === "idle");
      manifest.poses = [pose];
      // Render this single pose at full opacity, even for a reduced-motion first frame.
      this.curPoseId = this.prevPoseId = pose.id;
      this.poseBlend = 1;
      const hair = manifest.hairstyles.find(h => h.id === home.hair)
        ?? manifest.hairstyles.find(h => h.id === "orig");
      manifest.hairstyles = [hair];
      this.setHairstyle(hair.id);
    }

    const loadImg = (relPath) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`Failed to load ${relPath}`));
        if (home && (relPath === "head_bald.png" || relPath.startsWith("poses/pose_") || relPath.startsWith("hair/"))) {
          relPath = "home/" + relPath.replace(".png", ".webp");
        }
        img.src = `${basePath}/${relPath}${cacheTag}`;
      });

    // 1. Load Core 2K Facial & Neck Assets + Official Canton Pin Badge
    const [
      neckImg,
      lapelRepairs,
      headBaldImg,
      irisLImg,
      irisRImg,
      browLImg,
      browRImg,
      glassesImg,
      cantonImg,
    ] = await Promise.all([
      loadImg("neck.png"),
      home?.pin === "original" ? null : loadImg(home ? `home/poses/lapel_${this.curPoseId}.png` : "poses/lapel_repairs.png"),
      loadImg("head_bald.png"),
      loadImg("iris_l.png"),
      loadImg("iris_r.png"),
      loadImg("brow_l.png"),
      loadImg("brow_r.png"),
      home && home.glasses !== "original" ? null : loadImg("glasses.png"),
      home && home.pin !== "canton" ? null : loadImg("canton.png").catch(() => null),
    ]);

    this.cantonImg = cantonImg;
    this.imgs = { irisLImg, irisRImg };
    this.texNeck = this._createTextureFromImage(neckImg);
    this.lapelRepairs = lapelRepairs;
    this.texHead = this._createTextureFromImage(headBaldImg);
    this.texBrowL = this._createTextureFromImage(browLImg);
    this.texBrowR = this._createTextureFromImage(browRImg);
    this.texGlassesOrig = glassesImg ? this._createTextureFromImage(glassesImg) : null;
    this.texGlasses = this.texGlassesOrig;
    this.glassesCache = { original: this.texGlassesOrig, none: null };

    this.texEyes = this._createDynamicTexture(this.eyesCanvas.width, this.eyesCanvas.height);
    this.texMouth = this._createDynamicTexture(this.mouthCanvas.width, this.mouthCanvas.height);
    this.texShadow = this._createNeckShadowTexture();
    this.texBlush = this._createCheekBlushTexture();
    this.texFaceMask = this._createTextureFromImage(faceMask());
    this.texHood = this._createTextureFromImage(foldedHood());
    this.texDrawstrings = this._createTextureFromImage(hoodieFront());
    this.texCollarOnly = this._createDressShirtOverlayTexture(false);
    this.texCollarTie = this._createDressShirtOverlayTexture(true);

    // 2. Load selected hairstyles
    this.hairList = manifest.hairstyles;
    await Promise.all(
      manifest.hairstyles.map(async (h) => {
        if (!h.file) {
          this.hairTextures[h.id] = null;
          return;
        }
        const im = await loadImg(h.file);
        this.hairTextures[h.id] = this._createTextureFromImage(im);
      })
    );

    // 3. Load selected poses + Per-Pose Exact Shirt Masks + Foreground Hands!
    this.poseOrder = manifest.poses;
    await Promise.all(
      manifest.poses.map(async (pDef, repairIndex) => {
        const [bodyIm, shirtIm, handIm] = await Promise.all([
          loadImg(`poses/pose_${pDef.id}.png`),
          loadImg(`poses/shirt_${pDef.id}.png`),
          pDef.hasHandFg ? loadImg(`poses/hand_fg_${pDef.id}.png`) : Promise.resolve(null),
        ]);
        const texOrig = this._createTextureFromImage(bodyIm);
        this.poses[pDef.id] = {
          id: pDef.id,
          label: pDef.label,
          rawBodyImg: bodyIm,
          pinCenter: pDef.pinCenter,
          repairIndex,
          rawShirtMaskImg: shirtIm,
          texBodyOrig: texOrig,
          texBodyDressed: null,
          dressedRev: 0,
          texBody: texOrig,
          texShirtMask: this._createMaskTexture(shirtIm),
          texHandFg: handIm ? this._createTextureFromImage(handIm) : null,
        };
      })
    );

    // 4. Build Deformable Meshes (Wide Uncut Pose Mesh + Dedicated Elastic Neck + Lip-Split Head + Independent Hair!)
    const headAlpha = this._getImageAlphaData(headBaldImg);
    this.meshPose = this._buildWidePoseGridMesh(this.poseXMin, 140, this.poseXMax, 1004, 16, 16);
    this.meshNeck = this._buildRectGridMesh(242, 204, 334, 310, 6, 5, false);
    this.meshHead = this._buildLipSplitHeadMesh(196, 56, 380, 268, 4, 4, headAlpha);
    this.meshHair = this._buildRectGridMesh(194, 42, 382, 184, 6, 6, false);
    this.meshEyes = this._buildRectGridMesh(230, 152, 350, 184, 5, 4, true);
    this.meshMouthInner = this._buildRectGridMesh(252, 212, 324, 252, 4, 4, true);
    this.meshShadow = this._buildRectGridMesh(248, 246, 328, 288, 8, 8, true);
    this.meshBlush = this._buildRectGridMesh(224, 178, 352, 214, 8, 6, true);
    this.meshBrowL = this._buildRectGridMesh(232, 136, 282, 156, 4, 4, false);
    this.meshBrowR = this._buildRectGridMesh(294, 136, 344, 156, 4, 4, false);
    this.meshMask = this._buildRectGridMesh(196, 154, 380, 282, 5, 5, true);
    this.meshHood = this._buildRectGridMesh(170, 208, 406, 340, 8, 6, true);
    this.meshGlasses = this._buildRectGridMesh(212, 150, 364, 192, 6, 6, false);
    this.meshHandFg = this._buildWidePoseGridMesh(135, 140, 343, 351, 6, 6);

    this.ready = true;
  }

  _getImageAlphaData(img) {
    // Downsample to canonical 576x1024 for fast mesh cell alpha checks
    const c = document.createElement("canvas");
    c.width = this.W;
    c.height = this.H;
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0, this.W, this.H);
    const data = ctx.getImageData(0, 0, this.W, this.H).data;
    const alpha = new Uint8Array(this.W * this.H);
    for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3];
    return { width: this.W, height: this.H, alpha };
  }

  _cellHasAlpha(alphaMap, x0, y0, x1, y1, margin = 2) {
    const ax0 = Math.max(0, Math.floor(x0 - margin));
    const ay0 = Math.max(0, Math.floor(y0 - margin));
    const ax1 = Math.min(alphaMap.width - 1, Math.ceil(x1 + margin));
    const ay1 = Math.min(alphaMap.height - 1, Math.ceil(y1 + margin));
    for (let y = ay0; y <= ay1; y += 2) {
      const row = y * alphaMap.width;
      for (let x = ax0; x <= ax1; x += 2) {
        if (alphaMap.alpha[row + x] > 5) return true;
      }
    }
    return false;
  }

  _createTextureFromImage(img) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    // CRITICAL: Premultiply BEFORE mipmap generation -> ZERO bilinear halo fringes!
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  }

  _createMaskTexture(img) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  _createDynamicTexture(w, h) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  _createNeckShadowTexture() {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 64;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(64, 20, 4, 64, 24, 48);
    g.addColorStop(0, "rgba(110, 52, 38, 0.30)");
    g.addColorStop(0.65, "rgba(110, 52, 38, 0.12)");
    g.addColorStop(1, "rgba(110, 52, 38, 0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 64);
    return this._createTextureFromImage(c);
  }

  _createCheekBlushTexture() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 72;
    const ctx = c.getContext("2d");
    const drawB = (cx, cy) => {
      const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 34);
      g.addColorStop(0, "rgba(255, 105, 115, 0.45)");
      g.addColorStop(0.55, "rgba(255, 115, 125, 0.20)");
      g.addColorStop(1, "rgba(255, 115, 125, 0.0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 36, 22, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    drawB(44, 34);
    drawB(212, 34);
    return this._createTextureFromImage(c);
  }

  _createDressShirtOverlayTexture(withTie) {
    // Only the placket, collar and tie use this texture. Crop to their model-space bounds.
    const c = document.createElement("canvas");
    c.width = 96 * 4;
    c.height = 320 * 4;
    const ctx = c.getContext("2d");
    // Preserve the original stroke widths, which were authored at 1.5 pixels per unit.
    ctx.scale(4 / 1.5, 4 / 1.5);
    const px = (x) => (x - 240) * 1.5;
    const py = (y) => (y - 280) * 1.5;

    // 1. Crisp Dress Shirt Center Placket & Subtle Buttons (x1=288, y1=320..585)
    ctx.strokeStyle = "rgba(45, 58, 78, 0.32)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(px(284), py(320));
    ctx.lineTo(px(284), py(586));
    ctx.moveTo(px(292), py(320));
    ctx.lineTo(px(292), py(586));
    ctx.stroke();

    if (!withTie) {
      // Dress shirt buttons along center placket
      for (const by of [356, 408, 460, 512, 562]) {
        ctx.fillStyle = "rgba(245, 248, 255, 0.92)";
        ctx.strokeStyle = "rgba(65, 82, 108, 0.55)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(px(288), py(by), 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 2. Tailored Spread Dress Shirt Collar Points (y1=292..332)
    ctx.fillStyle = "rgba(255, 255, 255, 0.38)";
    ctx.strokeStyle = "rgba(40, 52, 72, 0.62)";
    ctx.lineWidth = 2.4;
    ctx.lineJoin = "round";
    // Left collar flap
    ctx.beginPath();
    ctx.moveTo(px(262), py(292));
    ctx.lineTo(px(288), py(314));
    ctx.lineTo(px(266), py(334));
    ctx.lineTo(px(252), py(312));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Right collar flap
    ctx.beginPath();
    ctx.moveTo(px(314), py(292));
    ctx.lineTo(px(288), py(314));
    ctx.lineTo(px(310), py(334));
    ctx.lineTo(px(324), py(312));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 3. Classic Executive Navy Silk Necktie with Subtle Diagonal Stripes!
    if (withTie) {
      // Tie blade
      const tieGrad = ctx.createLinearGradient(px(275), py(316), px(301), py(560));
      tieGrad.addColorStop(0, "#1E3A6E");
      tieGrad.addColorStop(0.5, "#284E8C");
      tieGrad.addColorStop(1, "#162C54");
      ctx.fillStyle = tieGrad;
      ctx.strokeStyle = "#0F1D3A";
      ctx.lineWidth = 2.4;

      ctx.beginPath();
      ctx.moveTo(px(283), py(326));
      ctx.lineTo(px(293), py(326));
      ctx.lineTo(px(301), py(536));
      ctx.lineTo(px(288), py(566));
      ctx.lineTo(px(275), py(536));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Subtle diagonal silk stripes clipped to tie
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = "rgba(120, 195, 255, 0.24)";
      ctx.lineWidth = 4.5;
      for (let sy1 = 320; sy1 < 590; sy1 += 24) {
        ctx.beginPath();
        ctx.moveTo(px(268), py(sy1));
        ctx.lineTo(px(312), py(sy1 - 24));
        ctx.stroke();
      }
      ctx.restore();

      // Windsor tie knot
      ctx.fillStyle = "#19315E";
      ctx.strokeStyle = "#0F1D3A";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(px(279), py(309));
      ctx.lineTo(px(297), py(309));
      ctx.lineTo(px(293), py(329));
      ctx.lineTo(px(283), py(329));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    return this._createTextureFromImage(c);
  }

  _finalizeMeshBuffers(restVerts, uvs, meta, indices) {
    const gl = this.gl;
    const vCount = restVerts.length / 2;
    const curVerts = new Float32Array(restVerts.length);
    curVerts.set(restVerts);

    const edgeSet = new Set();
    const lineIndices = [];
    const addEdge = (a, b) => {
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      const key = lo * 65536 + hi;
      if (!edgeSet.has(key)) {
        edgeSet.add(key);
        lineIndices.push(lo, hi);
      }
    };
    for (let i = 0; i < indices.length; i += 3) {
      addEdge(indices[i], indices[i + 1]);
      addEdge(indices[i + 1], indices[i + 2]);
      addEdge(indices[i + 2], indices[i]);
    }

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, curVerts, gl.DYNAMIC_DRAW);
    const locPos = gl.getAttribLocation(this.progTex, "a_pos");
    gl.enableVertexAttribArray(locPos);
    gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);

    const uvBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uvs), gl.STATIC_DRAW);
    const locUv = gl.getAttribLocation(this.progTex, "a_uv");
    gl.enableVertexAttribArray(locUv);
    gl.vertexAttribPointer(locUv, 2, gl.FLOAT, false, 0, 0);

    const idxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);

    const lineVao = gl.createVertexArray();
    gl.bindVertexArray(lineVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    const locLinePos = gl.getAttribLocation(this.progLine, "a_pos");
    gl.enableVertexAttribArray(locLinePos);
    gl.vertexAttribPointer(locLinePos, 2, gl.FLOAT, false, 0, 0);
    const lineIdxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lineIdxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(lineIndices), gl.STATIC_DRAW);

    gl.bindVertexArray(null);
    return {
      vCount,
      restVerts: new Float32Array(restVerts),
      curVerts,
      meta,
      indexCount: indices.length,
      lineIndexCount: lineIndices.length,
      vao,
      lineVao,
      posBuf,
    };
  }

  _buildWidePoseGridMesh(x0, y0, x1, y1, stepX, stepY) {
    const cols = Math.ceil((x1 - x0) / stepX);
    const rows = Math.ceil((y1 - y0) / stepY);
    const restVerts = [];
    const uvs = [];
    const meta = [];
    const indices = [];
    const spanX = this.poseXMax - this.poseXMin;

    for (let r = 0; r <= rows; r++) {
      const y = Math.min(y1, y0 + r * stepY);
      for (let c = 0; c <= cols; c++) {
        const x = Math.min(x1, x0 + c * stepX);
        restVerts.push(x, y);
        uvs.push((x - this.poseXMin) / spanX, y / this.H);
        meta.push(0);
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i00 = r * (cols + 1) + c;
        const i10 = i00 + 1;
        const i01 = i00 + (cols + 1);
        const i11 = i01 + 1;
        indices.push(i00, i10, i01, i10, i11, i01);
      }
    }
    return this._finalizeMeshBuffers(restVerts, uvs, meta, indices);
  }

  _lipSeamY(x) {
    const clamped = Math.max(260, Math.min(316, x));
    const t = (clamped - 288.0) / 28.0;
    return 223.7 - 3.5 * t * t;
  }

  _buildLipSplitHeadMesh(x0, y0, x1, y1, stepX, stepY, alphaMap) {
    const cols = Math.round((x1 - x0) / stepX);
    const baseYs = [];
    for (let y = y0; y <= y1; y += stepY) baseYs.push(y);
    const rows = baseYs.length - 1;
    let lipRow = 0;
    let bestDist = 1e9;
    for (let r = 0; r <= rows; r++) {
      const d = Math.abs(baseYs[r] - 222);
      if (d < bestDist) {
        bestDist = d;
        lipRow = r;
      }
    }

    const restVerts = [];
    const uvs = [];
    const meta = [];
    const upperMap = new Int32Array((rows + 1) * (cols + 1)).fill(-1);
    const lowerMap = new Int32Array((rows + 1) * (cols + 1)).fill(-1);

    const vertexPos = (r, c) => {
      const x = x0 + c * stepX;
      let y = baseYs[r];
      const rowDiff = Math.abs(r - lipRow);
      if (rowDiff <= 2) {
        const seamTarget = this._lipSeamY(x);
        const w = rowDiff === 0 ? 1.0 : rowDiff === 1 ? 0.45 : 0.15;
        y += (seamTarget - baseYs[lipRow]) * w;
      }
      return [x, y];
    };

    const getVert = (r, c, forLowerHalf) => {
      const key = r * (cols + 1) + c;
      const [x, y] = vertexPos(r, c);
      const isSplitLip = r === lipRow && x > 260.1 && x < 315.9;
      if (!isSplitLip) {
        if (upperMap[key] !== -1) return upperMap[key];
        const idx = restVerts.length / 2;
        restVerts.push(x, y);
        uvs.push(x / this.W, y / this.H);
        meta.push(0);
        upperMap[key] = idx;
        lowerMap[key] = idx;
        return idx;
      }
      const targetMap = forLowerHalf ? lowerMap : upperMap;
      if (targetMap[key] !== -1) return targetMap[key];
      const idx = restVerts.length / 2;
      restVerts.push(x, y);
      uvs.push(x / this.W, y / this.H);
      meta.push(forLowerHalf ? 1 : -1);
      targetMap[key] = idx;
      return idx;
    };

    const indices = [];
    for (let r = 0; r < rows; r++) {
      const isBelowSeam = r >= lipRow;
      for (let c = 0; c < cols; c++) {
        const cx0 = x0 + c * stepX;
        const cy0 = baseYs[r];
        if (!this._cellHasAlpha(alphaMap, cx0, cy0, cx0 + stepX, cy0 + stepY, 3)) continue;
        const v00 = getVert(r, c, isBelowSeam);
        const v10 = getVert(r, c + 1, isBelowSeam);
        const v01 = getVert(r + 1, c, isBelowSeam);
        const v11 = getVert(r + 1, c + 1, isBelowSeam);
        indices.push(v00, v10, v01, v10, v11, v01);
      }
    }
    return this._finalizeMeshBuffers(restVerts, uvs, meta, indices);
  }

  _buildRectGridMesh(x0, y0, x1, y1, stepX, stepY, localUv = false) {
    const cols = Math.ceil((x1 - x0) / stepX);
    const rows = Math.ceil((y1 - y0) / stepY);
    const restVerts = [];
    const uvs = [];
    const meta = [];
    const indices = [];
    for (let r = 0; r <= rows; r++) {
      const y = Math.min(y1, y0 + r * stepY);
      for (let c = 0; c <= cols; c++) {
        const x = Math.min(x1, x0 + c * stepX);
        restVerts.push(x, y);
        uvs.push(localUv ? (x - x0) / (x1 - x0) : x / this.W, localUv ? (y - y0) / (y1 - y0) : y / this.H);
        meta.push(0);
      }
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i00 = r * (cols + 1) + c;
        const i10 = i00 + 1;
        const i01 = i00 + (cols + 1);
        const i11 = i01 + 1;
        indices.push(i00, i10, i01, i10, i11, i01);
      }
    }
    return this._finalizeMeshBuffers(restVerts, uvs, meta, indices);
  }

  // ===========================================================================
  // KINEMATICS: UNCUT SUIT BODY + POSE MICRO-ANIMATION + ELASTIC NECK + 3D HEAD
  // ===========================================================================

  _applyDepthScale(x, y) {
    const s = 1.0 + this.phys.scaleZ;
    if (Math.abs(s - 1.0) < 1e-4) return [x, y];
    return [288.0 + (x - 288.0) * s, 480.0 + (y - 480.0) * s];
  }

  deformTorsoPoint(x, y, applyPoseMicroAnim = true) {
    const p = this.params;
    const breathLift = (p.breath - 0.5) * 2.0;

    const ankleGrounded = Math.max(0, Math.min(1, (965 - y) / 675));
    const upperW = Math.max(0, Math.min(1, (645 - y) / 355));
    const upperSmooth = upperW * upperW * (3 - 2 * upperW);
    const hipCurve = Math.sin(ankleGrounded * Math.PI) * 0.32;

    let dx = this.phys.shiftX * (upperSmooth * 0.82 + hipCurve * 0.42);
    let dy = 0;

    // 1. Natural Breathing
    if (y < 630) {
      const chestW = Math.exp(-Math.pow((y - 375) / 135, 2));
      dy -= breathLift * 2.1 * upperSmooth;
      dx += ((x - 288) / 145) * breathLift * 1.45 * chestW;
    }

    // 2. Critically-Damped Torso 2.5D Turn & S-Curve Spine Lean
    const bxRad = (this.phys.torsoX * Math.PI) / 180;
    const byRad = (this.phys.torsoY * Math.PI) / 180;
    const bzRad = (this.phys.torsoZ * Math.PI) / 180;

    const torsoDepth = Math.cos(Math.min(1, Math.abs(x - 288) / 165) * (Math.PI * 0.5));
    dx += bxRad * 24.0 * upperSmooth * (0.45 + 0.55 * torsoDepth);
    dy -= byRad * 14.5 * upperSmooth * torsoDepth;

    if (y < 760) {
      const lumW = Math.max(0, Math.min(1, (750 - y) / 440));
      const lumSmooth = lumW * lumW * (3 - 2 * lumW);
      const rot = bzRad * lumSmooth;
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      const rx = x + dx - 288;
      const ry = y + dy - 625;
      dx = 288 + rx * cosR - ry * sinR - x;
      dy = 625 + rx * sinR + ry * cosR - y;
    }

    // 3. Headphone Upper Arch Cervical Hug
    if (y >= 226 && y <= 338 && x >= 218 && x <= 358) {
      const hpW = Math.exp(-Math.pow((y - 294) / 36, 2)) * Math.exp(-Math.pow((x - 288) / 72, 2));
      dx += this.phys.hpX * 1.8 * hpW;
      dy += this.phys.hpY * 2.0 * hpW;
      if (y < 270) {
        const bf = Math.max(0, Math.min(1, (270 - y) / 38)) * 0.25;
        dx += Math.sin((p.angleX * Math.PI) / 180) * 13.0 * bf;
        dy += ((x - 288) / 60) * Math.sin((p.angleZ * Math.PI) / 180) * 9.0 * bf;
      }
    }

    // 4. Pose-Specific Organic Micro-Motion (ONLY on localized raised hand zones — ZERO suit tearing!)
    if (applyPoseMicroAnim) {
      const t = this.poseTime;
      const pid = this.curPoseId;
      if (pid === "wave" && x < 215 && y < 400) {
        // Gentle friendly side-to-side wave of the raised open palm around wrist (118, 345)
        const w = Math.max(0, Math.min(1, (365 - y) / 95)) * Math.max(0, Math.min(1, (205 - x) / 60));
        const ang = Math.sin(t * 7.8) * 0.14 * w;
        const rx = x - 118, ry = y - 345;
        dx += rx * (Math.cos(ang) - 1) - ry * Math.sin(ang);
        dy += rx * Math.sin(ang) + ry * (Math.cos(ang) - 1);
      } else if (pid === "clap" && x > 220 && x < 355 && y > 300 && y < 480) {
        // Rhythmic clapping pulse on the two central hands!
        const w = Math.exp(-Math.pow((x - 288) / 48, 2) - Math.pow((y - 385) / 55, 2));
        const pulse = Math.abs(Math.sin(t * 7.2));
        dx += (x < 288 ? 1 : -1) * pulse * 4.5 * w;
        dy -= pulse * 3.0 * w;
      } else if (pid === "cheer" && x < 225 && y < 420) {
        // Energetic fist pump!
        const w = Math.max(0, Math.min(1, (405 - y) / 110)) * Math.max(0, Math.min(1, (220 - x) / 60));
        dy -= Math.sin(t * 6.5) * 6.5 * w;
      } else if (pid === "thumbs_up" && x < 215 && y < 410) {
        const w = Math.max(0, Math.min(1, (395 - y) / 100)) * Math.max(0, Math.min(1, (210 - x) / 60));
        dy -= Math.sin(t * 4.8) * 4.2 * w;
      } else if (pid === "heart" && x > 210 && x < 366 && y > 330 && y < 470) {
        const w = Math.exp(-Math.pow((x - 288) / 56, 2) - Math.pow((y - 395) / 45, 2));
        const beat = Math.pow(Math.max(0, Math.sin(t * 4.2)), 2);
        dx += ((x - 288) / 45) * beat * 2.5 * w;
        dy -= beat * 2.8 * w;
      } else if (pid === "present" && x < 215 && y < 430) {
        const w = Math.max(0, Math.min(1, (420 - y) / 120)) * Math.max(0, Math.min(1, (210 - x) / 70));
        dy -= Math.sin(t * 3.4) * 3.8 * w;
      } else if (pid === "peace" && x < 215 && y < 410) {
        const w = Math.max(0, Math.min(1, (390 - y) / 100)) * Math.max(0, Math.min(1, (210 - x) / 60));
        const ang = Math.sin(t * 4.4) * 0.08 * w;
        const rx = x - 122, ry = y - 348;
        dx += rx * (Math.cos(ang) - 1) - ry * Math.sin(ang);
        dy += rx * Math.sin(ang) + ry * (Math.cos(ang) - 1);
      } else if (pid === "shrug" && (x < 200 || x > 376) && y < 440) {
        const w = Math.max(0, Math.min(1, (430 - y) / 110));
        dy -= Math.sin(t * 3.2) * 4.0 * w;
      }
    }

    return this._applyDepthScale(x + dx, y + dy);
  }

  deformNeckPoint(x, y) {
    const [hx, hy] = this.deformHeadPoint(x, y, 0, -0.08, true);
    const [tx, ty] = this.deformTorsoPoint(x, y, false);
    const t = Math.max(0, Math.min(1, (y - 238.0) / (292.0 - 238.0)));
    const wt = t * t * (3.0 - 2.0 * t);
    return [hx * (1.0 - wt) + tx * wt, hy * (1.0 - wt) + ty * wt];
  }

  deformHeadPoint(x, y, lipSide = 0, parallaxZ = 0.0, ignoreMorph = false, isHairLayer = false) {
    const p = this.params;
    let lx = x;
    let ly = y;

    if (!ignoreMorph) {
      if (isHairLayer) {
        // Dedicated Independent Hair Sway Physics!
        const hairW = Math.pow(Math.max(0, (158 - y) / 108), 1.35);
        lx += this.phys.hairX * 6.5 * hairW;
        ly += Math.abs(this.phys.hairX) * 1.1 * hairW + this.phys.hairY * 3.4 * hairW;
      } else {
        const open = Math.max(0, Math.min(1.15, p.mouthOpenY));
        const form = Math.max(-1, Math.min(1, p.mouthForm));
        const smile = Math.max(-1, Math.min(1, p.mouthSmile));
        const skewX = Math.max(-1, Math.min(1, p.mouthSkewX));
        const asym = Math.max(-1, Math.min(1, p.mouthAsym));
        const shrug = Math.max(0, Math.min(1, p.mouthShrug));
        const pucker = Math.max(0, Math.min(1, p.mouthPucker || 0));
        const rollU = Math.max(0, Math.min(1, p.mouthRollUpper || 0));
        const rollL = Math.max(0, Math.min(1, p.mouthRollLower || 0));
        const upL = Math.max(0, Math.min(1, p.mouthUpperUpL || 0));
        const upR = Math.max(0, Math.min(1, p.mouthUpperUpR || 0));
        const dnL = Math.max(0, Math.min(1, p.mouthLowerDownL || 0));
        const dnR = Math.max(0, Math.min(1, p.mouthLowerDownR || 0));
        const dimpL = Math.max(0, Math.min(1, p.mouthDimpleL || 0));
        const dimpR = Math.max(0, Math.min(1, p.mouthDimpleR || 0));
        const jawX = Math.max(-1, Math.min(1, p.jawShiftX || 0));
        const jawFwd = Math.max(0, Math.min(1, p.jawForward || 0));

        const puffL = Math.max(0, Math.min(1, p.cheekPuffL || p.cheekPuff || 0));
        const puffR = Math.max(0, Math.min(1, p.cheekPuffR || p.cheekPuff || 0));
        const sneerL = Math.max(0, Math.min(1, p.noseSneerL || p.noseSneer || 0));
        const sneerR = Math.max(0, Math.min(1, p.noseSneerR || p.noseSneer || 0));
        const flare = Math.max(0, Math.min(1, p.nostrilFlare || 0));
        const glabella = Math.max(0, Math.min(1, p.glabellaFurrow || 0));

        // 1. Glabella Furrow Pinch (眉心收紧下压)
        if (glabella > 0.02 && y > 134 && y < 166) {
          const gw = Math.exp(-Math.pow((x - 288) / 18, 2) - Math.pow((y - 150) / 10, 2));
          lx -= (x - 288) * 0.11 * glabella * gw;
          ly += glabella * 1.65 * gw;
        }

        // 2. Independent Left & Right Nostril Wing Lift, Flare & Nose Bridge Wrinkle
        if ((sneerL > 0.01 || sneerR > 0.01 || flare > 0.01) && y > 175 && y < 216) {
          const nwL = Math.exp(-Math.pow((x - 274.5) / 9.5, 2) - Math.pow((y - 199) / 8.5, 2));
          const nwR = Math.exp(-Math.pow((x - 301.5) / 9.5, 2) - Math.pow((y - 199) / 8.5, 2));
          ly -= (sneerL * nwL + sneerR * nwR) * 2.9;
          lx += -(sneerL * 1.15 + flare * 1.65) * nwL + (sneerR * 1.15 + flare * 1.65) * nwR;
          const bridgeW = Math.exp(-Math.pow((x - 288) / 9, 2) - Math.pow((y - 184) / 7, 2));
          ly -= (sneerL + sneerR) * 0.85 * bridgeW;
        }

        // 3. Independent Left & Right Cheek Air Puff
        if ((puffL > 0.01 || puffR > 0.01) && y > 184 && y < 258) {
          const pL = Math.exp(-Math.pow((x - 244) / 22, 2) - Math.pow((y - 218) / 20, 2));
          const pR = Math.exp(-Math.pow((x - 332) / 22, 2) - Math.pow((y - 218) / 20, 2));
          lx += -pL * puffL * 6.2 + pR * puffR * 6.2;
          ly += (pL * puffL + pR * puffR) * 1.4;
        }

        // 4. Fine-Grained Upper & Lower Lip Articulation, Pucker, Roll, Dimples & Lower Jaw!
        if (y > 188 && y <= 268) {
          const mx = (x - 288.0) / 28.0;
          const absMx = Math.abs(mx);
          const sY = this._lipSeamY(x);
          const mzw = Math.exp(-Math.pow((y - 222.5) / 14.5, 2)) * Math.exp(-Math.pow(mx / 1.48, 2));
          const wf = form + smile * 0.25 - pucker * 0.52;
          lx += (wf < 0 ? wf * 6.0 : wf * 3.6) * mx * mzw;
          lx += skewX * 4.5 * Math.exp(-Math.pow((y - 228) / 24, 2)) * Math.exp(-Math.pow((x - 288) / 44, 2));

          // Dimple corner outward/upward pull
          if (dimpL > 0.01 || dimpR > 0.01) {
            const dWL = Math.exp(-Math.pow((x - 260) / 10, 2) - Math.pow((y - 221) / 8, 2));
            const dWR = Math.exp(-Math.pow((x - 316) / 10, 2) - Math.pow((y - 221) / 8, 2));
            lx += -dimpL * 2.2 * dWL + dimpR * 2.2 * dWR;
            ly -= (dimpL * dWL + dimpR * dWR) * 1.3;
          }

          const cw = Math.exp(-Math.pow((absMx - 0.92) / 0.44, 2)) * Math.exp(-Math.pow((y - 221.5) / 10.5, 2));
          const cCenterW = Math.exp(-Math.pow(mx / 0.62, 2)) * Math.exp(-Math.pow((y - 223.0) / 9.5, 2));
          const locSmile = smile + (mx < 0 ? -asym * 0.65 : asym * 0.65);
          ly -= (locSmile - 0.15) * 4.5 * cw;
          if (smile < 0) ly += smile * 2.6 * cCenterW;

          if (shrug > 0.01) {
            ly -= shrug * 3.2 * Math.exp(-Math.pow((x - 288) / 30, 2) - Math.pow((y - 226) / 16, 2));
          }

          const isUpper = lipSide === -1 || (lipSide === 0 && y < sY);
          const isLower = lipSide === 1 || (lipSide === 0 && y > sY);

          // Upper Lip Independent Left/Right Lift (Snarl / Upper Teeth) + Roll-In + Pucker Arch
          if (isUpper) {
            const uProx = Math.exp(-Math.pow((sY - y) / 7.2, 2));
            const uLiftL = upL * Math.exp(-Math.pow((x - 275) / 13, 2));
            const uLiftR = upR * Math.exp(-Math.pow((x - 301) / 13, 2));
            const puckerBow = pucker * 1.45 * Math.exp(-Math.pow((x - 288) / 14, 2));
            ly -= (uLiftL * 3.4 + uLiftR * 3.4 + puckerBow) * uProx;
            // Roll-in pulls upper vermilion slightly down toward lip seam (thinner pressed upper lip!)
            if (rollU > 0.02) {
              ly += rollU * 1.55 * Math.min(1, Math.max(0, (sY - y) / 4.5)) * uProx * Math.exp(-Math.pow(mx / 1.05, 2));
            }
          }

          // Lower Lip Independent Left/Right Pull-Down + Roll-In + Pucker Plump + Jaw Shift
          if (isLower) {
            const db = Math.max(0, y - sY);
            const lProx = Math.exp(-Math.pow(db / 11.5, 2));
            const lDropL = dnL * Math.exp(-Math.pow((x - 275) / 14, 2));
            const lDropR = dnR * Math.exp(-Math.pow((x - 301) / 14, 2));
            const puckerDrop = pucker * 1.65 * Math.exp(-Math.pow((x - 288) / 14, 2));
            ly += (lDropL * 3.6 + lDropR * 3.6 + puckerDrop) * lProx;
            if (rollL > 0.02) {
              ly -= rollL * 1.75 * Math.min(1, db / 4.5) * lProx * Math.exp(-Math.pow(mx / 1.05, 2));
            }
            // Decoupled Lower-Jaw Lateral & Forward Shift!
            if (Math.abs(jawX) > 0.01 || jawFwd > 0.01) {
              const jawW = Math.exp(-Math.pow((x - 288) / 52, 2)) * Math.min(1, db / 8.0);
              lx += jawX * 4.4 * jawW;
              ly += jawFwd * 2.1 * jawW;
            }
          }

          if (open > 0.001) {
            const span = Math.max(0, 1.0 - Math.pow(absMx, form < -0.15 || pucker > 0.3 ? 1.45 : 2.15));
            if (isUpper) {
              ly -= open * 2.1 * span * Math.exp(-Math.pow((sY - y) / 7.5, 2));
            }
            if (isLower) {
              const db = Math.max(0, y - sY);
              const lpW = Math.exp(-Math.pow(db / 12.5, 2));
              const jbW = Math.exp(-Math.pow((x - 288) / 48, 2)) * Math.max(0, 1.0 - db / 56.0);
              ly += open * (8.8 * span * lpW + 5.0 * jbW * (1.0 - 0.45 * lpW));
            }
          }
        }

        // 5. Independent Left & Right Zygomatic Apple-Cheek Muscle Lift
        const sL = Math.max(
          0,
          (p.cheekLiftL || 0) * 0.65 + smile * 0.42 + Math.max(p.eyeSmile, p.eyeSmileL) * 0.45 - asym * 0.2
        );
        const sR = Math.max(
          0,
          (p.cheekLiftR || 0) * 0.65 + smile * 0.42 + Math.max(p.eyeSmile, p.eyeSmileR) * 0.45 + asym * 0.2
        );
        if ((sL > 0.01 || sR > 0.01) && y > 166 && y < 222) {
          const aL = Math.exp(-Math.pow((x - 246) / 20, 2) - Math.pow((y - 194) / 15, 2));
          const aR = Math.exp(-Math.pow((x - 330) / 20, 2) - Math.pow((y - 194) / 15, 2));
          ly -= (sL * aL + sR * aR) * 2.8;
          lx += (-sL * aL + sR * aR) * 0.85;
        }
      }
    }

    // 3D Ellipsoidal Skull Projection
    const nx = (lx - 288.0) / 75.0;
    const ny = (ly - 168.0) / 96.0;
    const radial = Math.min(1.25, Math.sqrt(nx * nx * 0.92 + ny * ny * 0.65));
    let zDepth = Math.cos(Math.min(1.0, radial) * Math.PI * 0.52);
    if (!isHairLayer && Math.abs(nx) > 0.84 && ly > 158 && ly < 224) {
      const ew = Math.min(1, (Math.abs(nx) - 0.84) / 0.18);
      zDepth = zDepth * (1 - ew) - 0.38 * ew;
    }
    const noseBump = isHairLayer
      ? 0
      : 0.25 * Math.exp(-Math.pow((lx - 288) / 17, 2) - Math.pow((ly - 192) / 22, 2));
    const totalZ = zDepth + noseBump + parallaxZ;

    const yawRad = (p.angleX * Math.PI) / 180;
    const pitchRad = (p.angleY * Math.PI) / 180;
    const foreshorten =
      -Math.sin(yawRad) * 4.5 * (nx * nx) * Math.sign(nx || 1) * (nx * Math.sin(yawRad) > 0 ? 0.55 : -0.35);
    lx += Math.sin(yawRad) * 24.0 * totalZ + foreshorten;
    ly += -Math.sin(pitchRad) * 18.5 * totalZ;

    // Lock head onto neck pivot of unscaled torso
    const savedS = this.phys.scaleZ;
    this.phys.scaleZ = 0;
    const [neckAX, neckAY] = this.deformTorsoPoint(288.0, 250.0, false);
    this.phys.scaleZ = savedS;

    const rollRad = ((p.angleZ + this.phys.torsoZ * 0.35) * Math.PI) / 180;
    const cosR = Math.cos(rollRad);
    const sinR = Math.sin(rollRad);
    const dx = lx - 288.0;
    const dy = ly - 250.0;
    return this._applyDepthScale(
      neckAX + dx * cosR - dy * sinR + Math.sin(yawRad) * 3.5,
      neckAY + dx * sinR + dy * cosR - Math.sin(pitchRad) * 2.4
    );
  }

  _renderDynamicEyesTexture() {
    const ctx = this.eyesCtx;
    const S = 4;
    ctx.clearRect(0, 0, this.eyesCanvas.width, this.eyesCanvas.height);
    ctx.save();
    ctx.scale(S, S);
    ctx.translate(-230, -152);

    const p = this.params;

    // Optional Dynamic Glabella Furrow Creases (眉间川字纹) when eyebrows furrow!
    const glab = Math.max(0, Math.min(1, p.glabellaFurrow || 0));
    if (glab > 0.16) {
      const gAlpha = Math.min(0.52, (glab - 0.16) * 0.72);
      ctx.strokeStyle = `rgba(122, 68, 52, ${gAlpha.toFixed(3)})`;
      ctx.lineWidth = 1.05;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(284.4, 153.2);
      ctx.quadraticCurveTo(285.1, 157.0, 284.7, 160.4);
      ctx.moveTo(291.6, 153.2);
      ctx.quadraticCurveTo(290.9, 157.0, 291.3, 160.4);
      ctx.stroke();
    }

    const drawSingleEye = (isLeft, openRaw, localSmile, localSquint, gazeRawX, gazeRawY) => {
      const smile = Math.max(0, Math.min(1, Math.max(p.eyeSmile, localSmile)));
      const squint = Math.max(0, Math.min(1, localSquint || 0));
      const fullArchFade = Math.max(0, Math.min(1, (smile - 0.72) / 0.22));
      const open = Math.max(0, Math.min(1.28, openRaw)) * (1.0 - fullArchFade);

      const xL = isLeft ? 243.8 : 305.5;
      const yL = isLeft ? 169.4 : 168.5;
      const xR = isLeft ? 270.1 : 331.7;
      const yR = isLeft ? 168.5 : 169.4;
      const midY = (yL + yR) * 0.5;
      const cx = isLeft ? 257.3 : 318.2;

      const closedY = smile > 0.35 ? 166.2 - smile * 1.5 : 169.2;
      const curTopY = closedY + (163.1 - closedY) * Math.min(1.24, open);
      // Focused lower-lid squint lifts lower lid cleanly even without smiling!
      const squintBotLift = (smile * 2.55 + squint * 1.65 * (1 - smile * 0.5)) * Math.min(1.0, open);
      const wideBotDrop = Math.max(0, open - 1.0) * 1.45;
      const curBotY = closedY + (170.4 - closedY) * Math.min(1.0, open) - squintBotLift + wideBotDrop;
      const cpTopY = 2.0 * curTopY - midY;
      const cpBotY = 2.0 * curBotY - midY;

      if (open > 0.07) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(xL, yL - smile * 0.5);
        ctx.quadraticCurveTo(cx, cpTopY, xR, yR - smile * 0.5);
        ctx.quadraticCurveTo(cx, cpBotY, xL, yL - smile * 0.5);
        ctx.closePath();
        ctx.clip();

        ctx.fillStyle = "#F7F3EF";
        ctx.fillRect(xL - 2, curTopY - 5, xR - xL + 4, 22);

        const lidGrad = ctx.createLinearGradient(0, curTopY, 0, curTopY + 3.4);
        lidGrad.addColorStop(0, "rgba(150, 122, 112, 0.52)");
        lidGrad.addColorStop(1, "rgba(150, 122, 112, 0.0)");
        ctx.fillStyle = lidGrad;
        ctx.fillRect(xL - 2, curTopY - 1, xR - xL + 4, 4.5);

        const gazeX = Math.max(-1, Math.min(1, gazeRawX)) * 3.85;
        const gazeY = Math.max(-1, Math.min(1, gazeRawY)) * 2.25;
        const pScale = Math.max(0.84, Math.min(1.18, p.pupilScale || 1.0));
        const wideShrink = open > 1.02 ? Math.max(0.90, 1.0 - (open - 1.02) * 0.30) : 1.0;
        const irisScale = wideShrink * pScale;

        const irisImg = isLeft ? this.imgs.irisLImg : this.imgs.irisRImg;
        const sx1 = isLeft ? 240 : 302;
        const sy1 = 160;
        const sw1 = 34;
        const sh1 = 14;
        const dw = sw1 * irisScale;
        const dh = sh1 * irisScale;
        const dx = sx1 + gazeX + (sw1 - dw) * 0.5;
        const dy = sy1 + gazeY + (sh1 - dh) * 0.5;
        ctx.drawImage(irisImg, sx1 * 2, sy1 * 2, sw1 * 2, sh1 * 2, dx, dy, dw, dh);
        ctx.restore();

        // Expressive Upper Eyelid Crease (双眼皮折痕)
        ctx.beginPath();
        ctx.moveTo(xL + 2.2, yL - 2.3 - smile * 0.4);
        ctx.quadraticCurveTo(cx, cpTopY - 2.3, xR - 2.2, yR - 2.3 - smile * 0.4);
        ctx.strokeStyle = "rgba(130, 78, 62, 0.34)";
        ctx.lineWidth = 0.72;
        ctx.lineCap = "round";
        ctx.stroke();

        // Lower Eyelid & Aegyo-sal / Squint Tension Line
        const lowTension = Math.max(smile, squint * 0.85);
        ctx.beginPath();
        ctx.moveTo(xL + 1.4, yL + 0.15 - smile * 0.4);
        ctx.quadraticCurveTo(cx, cpBotY + 0.25, xR - 1.4, yR + 0.15 - smile * 0.4);
        ctx.strokeStyle =
          lowTension > 0.22 ? `rgba(110, 65, 52, ${0.45 + lowTension * 0.36})` : "rgba(138, 88, 70, 0.45)";
        ctx.lineWidth = 0.75 + lowTension * 0.36;
        ctx.lineCap = "round";
        ctx.stroke();
      }

      ctx.beginPath();
      if (open <= 0.07 && smile > 0.35) {
        const archPeakY = 164.2 - smile * 0.85;
        ctx.moveTo(xL + 0.4, yL + 0.4);
        ctx.quadraticCurveTo(cx, 2.0 * archPeakY - midY, xR - 0.4, yR + 0.4);
      } else if (open <= 0.07) {
        ctx.moveTo(xL, yL - 0.2);
        ctx.quadraticCurveTo(cx, 2.0 * 170.2 - midY, xR, yR - 0.2);
      } else {
        ctx.moveTo(xL - 0.3, yL - smile * 0.5);
        ctx.quadraticCurveTo(cx, cpTopY, xR + 0.3, yR - smile * 0.5);
      }
      ctx.strokeStyle = "#261713";
      ctx.lineWidth = open <= 0.07 ? 1.9 : 2.1;
      ctx.lineCap = "round";
      ctx.stroke();
    };

    const gLX = p.eyeBallLX !== undefined && (p.eyeBallLX !== 0 || p.eyeBallRX !== 0) ? p.eyeBallLX : p.eyeBallX;
    const gLY = p.eyeBallLY !== undefined && (p.eyeBallLY !== 0 || p.eyeBallRY !== 0) ? p.eyeBallLY : p.eyeBallY;
    const gRX = p.eyeBallRX !== undefined && (p.eyeBallLX !== 0 || p.eyeBallRX !== 0) ? p.eyeBallRX : p.eyeBallX;
    const gRY = p.eyeBallRY !== undefined && (p.eyeBallLY !== 0 || p.eyeBallRY !== 0) ? p.eyeBallRY : p.eyeBallY;

    drawSingleEye(true, p.eyeLOpen, p.eyeSmileL, p.eyeSquintL, gLX, gLY);
    drawSingleEye(false, p.eyeROpen, p.eyeSmileR, p.eyeSquintR, gRX, gRY);
    ctx.restore();

    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.texEyes);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.eyesCanvas);
  }

  _renderDynamicMouthTexture() {
    const ctx = this.mouthCtx;
    ctx.clearRect(0, 0, this.mouthCanvas.width, this.mouthCanvas.height);

    const p = this.params;
    const lipSnarlReveal = ((p.mouthUpperUpL || 0) + (p.mouthUpperUpR || 0) + (p.mouthLowerDownL || 0) + (p.mouthLowerDownR || 0)) * 0.25;
    const effOpen = Math.max(p.mouthOpenY, lipSnarlReveal);

    if (effOpen <= 0.015) {
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.texMouth);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.mouthCanvas);
      return;
    }

    ctx.save();
    ctx.scale(4, 4);
    ctx.translate(-252, -212);

    const tongueShift = Math.max(0, Math.min(1, p.tongueOut)) * 4.6;
    const pucker = Math.max(0, Math.min(1, p.mouthPucker || 0));
    const cavRx = 29.0 * (1.0 - pucker * 0.42);

    ctx.fillStyle = "#4A181E";
    ctx.beginPath();
    ctx.ellipse(288, 224.5, cavRx, 11.2, 0, 0, Math.PI * 2);
    ctx.fill();

    const tg = ctx.createLinearGradient(0, 222.0, 0, 233 + tongueShift);
    tg.addColorStop(0, "#B85258");
    tg.addColorStop(1, "#E57A7F");
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.ellipse(288, 226.4 + tongueShift * 0.58, 19.5 * (1 - pucker * 0.35), 5.0 + tongueShift * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Upper teeth row (also clearly visible during upper-lip snarl `mouthUpperUpL/R`!)
    const upperTeethDrop = ((p.mouthUpperUpL || 0) + (p.mouthUpperUpR || 0)) * 0.85;
    ctx.fillStyle = "#F6F1EC";
    ctx.beginPath();
    ctx.moveTo(266, 220.4 + upperTeethDrop);
    ctx.quadraticCurveTo(288, 224.4 + upperTeethDrop, 310, 220.4 + upperTeethDrop);
    ctx.lineTo(310, 216.5);
    ctx.lineTo(266, 216.5);
    ctx.closePath();
    ctx.fill();

    // Lower teeth row (visible during wide laugh OR lower-lip pull-down `mouthLowerDownL/R`!)
    const lowerReveal = Math.max(
      p.mouthOpenY > 0.62 && p.mouthForm > 0.18 ? 0.78 : 0,
      Math.min(0.92, ((p.mouthLowerDownL || 0) + (p.mouthLowerDownR || 0)) * 0.85)
    );
    if (lowerReveal > 0.12 && p.tongueOut < 0.22) {
      ctx.fillStyle = `rgba(244, 238, 232, ${lowerReveal.toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(288, 229.4, 14.2 * (1 - pucker * 0.3), 1.65, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.texMouth);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.mouthCanvas);
  }

  updatePhysics(dt) {
    const p = this.params;
    this.poseTime += dt;
    if (this.poseBlend < 1.0) {
      this.poseBlend = Math.min(1.0, this.poseBlend + dt * 5.8);
    }

    if (this.cameraTweenEnabled) {
      const k = Math.min(1, dt * 6.5);
      this.camera.zoom += (this.cameraTarget.zoom - this.camera.zoom) * k;
      this.camera.centerX += (this.cameraTarget.centerX - this.camera.centerX) * k;
      this.camera.centerY += (this.cameraTarget.centerY - this.camera.centerY) * k;
    }

    this.phys.torsoX = this.springs.torsoX.step(p.bodyAngleX, dt);
    this.phys.torsoY = this.springs.torsoY.step(p.bodyAngleY, dt);
    this.phys.torsoZ = this.springs.torsoZ.step(p.bodyAngleZ, dt);
    this.phys.shiftX = this.springs.shiftX.step(p.bodyShiftX, dt);
    this.phys.scaleZ = this.springs.scaleZ.step(p.bodyScaleZ, dt);

    this.phys.hairX = this.springs.hairX.step(-p.angleX * 0.048 - p.angleZ * 0.036, dt);
    this.phys.hairY = this.springs.hairY.step(p.angleY * 0.032 + (p.breath - 0.5) * 0.25, dt);

    this.phys.hpX = this.springs.hpX.step(this.phys.torsoX * 0.055 + p.angleX * 0.018, dt);
    this.phys.hpY = this.springs.hpY.step(-p.angleY * 0.02 + (p.breath - 0.5) * 0.32, dt);
  }

  _updateMeshVertices(mesh, mapFn) {
    const rest = mesh.restVerts;
    const cur = mesh.curVerts;
    const meta = mesh.meta;
    for (let i = 0, m = 0; i < rest.length; i += 2, m++) {
      const [nx, ny] = mapFn(rest[i], rest[i + 1], meta[m]);
      cur[i] = nx;
      cur[i + 1] = ny;
    }
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.posBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, cur);
  }

  _drawMesh(mesh, tex, opacity = 1.0, tint = [1, 1, 1], additive = false) {
    const gl = this.gl;
    gl.blendFunc(gl.ONE, additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.progTex);
    gl.uniform2f(this.uTex.viewSize, this.viewW, this.viewH);
    gl.uniform2f(this.uTex.camCenter, this.camera.centerX, this.camera.centerY);
    gl.uniform1f(this.uTex.camZoom, this.camera.zoom);
    gl.uniform1f(this.uTex.charScale, this.charScale);
    gl.uniform1f(this.uTex.opacity, opacity);
    gl.uniform3f(this.uTex.tint, tint[0], tint[1], tint[2]);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(this.uTex.tex, 0);

    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0);
  }

  _drawPoseWithShirt(poseObj, opacity) {
    this._ensurePoseDressed(poseObj);
    const gl = this.gl;
    const preset = SHIRT_PRESETS[this.shirtStyleId] || SHIRT_PRESETS.white_tee;
    const shirtCol = this.customShirtColor || preset.color;
    const recolorMix = this.customShirtColor ? 1.0 : preset.mode;
    // Forest suit comes with its own silk tie baked behind crossing hands; avoid double-tie overlap
    const hasForestTie = this.wardrobe.outfit === "forest";
    const overlayOp = preset.collar || preset.hood ? 1.0 : 0.0;
    const overlayTex = preset.hood ? this.texDrawstrings : preset.tie && !hasForestTie ? this.texCollarTie : this.texCollarOnly;

    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.progPose);
    gl.uniform2f(this.uPose.viewSize, this.viewW, this.viewH);
    gl.uniform2f(this.uPose.camCenter, this.camera.centerX, this.camera.centerY);
    gl.uniform1f(this.uPose.camZoom, this.camera.zoom);
    gl.uniform1f(this.uPose.charScale, this.charScale);
    gl.uniform1f(this.uPose.opacity, opacity);
    gl.uniform3f(this.uPose.shirtColor, shirtCol[0], shirtCol[1], shirtCol[2]);
    gl.uniform1f(this.uPose.recolorMix, recolorMix);
    gl.uniform1f(this.uPose.overlayOpacity, overlayOp);
    const hp = this.wardrobe.headphones;
    const led = hp === "violet" ? [0.92, 0.61, 1] : hp === "ember" ? [1, 0.55, 0.40] : [0.32, 0.88, 1];
    const intensity = ["original", "violet", "ember"].includes(hp) ? this.params.ledGlow : 0;
    gl.uniform4f(this.uPose.led, ...led, intensity);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, poseObj.texBody);
    gl.uniform1i(this.uPose.tex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, poseObj.texShirtMask);
    gl.uniform1i(this.uPose.shirtMask, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, overlayTex);
    gl.uniform1i(this.uPose.shirtOverlay, 2);

    gl.bindVertexArray(this.meshPose.vao);
    gl.drawElements(gl.TRIANGLES, this.meshPose.indexCount, gl.UNSIGNED_SHORT, 0);
  }

  _drawWireframe(mesh, rgba) {
    const gl = this.gl;
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.progLine);
    gl.uniform2f(this.uLine.viewSize, this.viewW, this.viewH);
    gl.uniform2f(this.uLine.camCenter, this.camera.centerX, this.camera.centerY);
    gl.uniform1f(this.uLine.camZoom, this.camera.zoom);
    gl.uniform1f(this.uLine.charScale, this.charScale);
    gl.uniform4f(this.uLine.color, rgba[0], rgba[1], rgba[2], rgba[3]);
    gl.bindVertexArray(mesh.lineVao);
    gl.drawElements(gl.LINES, mesh.lineIndexCount, gl.UNSIGNED_INT, 0);
  }

  render(dt) {
    if (!this.ready) return;

    const cssW = this.canvas.clientWidth || window.innerWidth;
    const cssH = this.canvas.clientHeight || window.innerHeight;
    // Supersample small OBS/browser views within a 4K pixel budget.
    const dpr = Math.max(1, Math.min(3, Math.max(1.5, window.devicePixelRatio || 1),
      Math.sqrt((3840 * 2160) / (cssW * cssH))));
    const targetW = Math.max(1, Math.round(cssW * dpr));
    const targetH = Math.max(1, Math.round(cssH * dpr));
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    this.viewW = cssW;
    this.viewH = cssH;
    this.charScale = (cssH * 0.92) / this.H;

    this.updatePhysics(dt);
    this._renderDynamicMouthTexture();
    this._renderDynamicEyesTexture();

    const p = this.params;

    // Update Deformable Meshes
    this._updateMeshVertices(this.meshNeck, (x, y) => this.deformNeckPoint(x, y));
    this._updateMeshVertices(this.meshShadow, (x, y) =>
      this.deformNeckPoint(x + p.angleX * 0.24, y - p.angleY * 0.18 + p.mouthOpenY * 3.8)
    );
    this._updateMeshVertices(this.meshPose, (x, y) => this.deformTorsoPoint(x, y, true));

    this._updateMeshVertices(this.meshMouthInner, (x, y) => this.deformHeadPoint(x, y, 0, -0.04));
    this._updateMeshVertices(this.meshHead, (x, y, lipSide) => this.deformHeadPoint(x, y, lipSide, 0.0));
    if (p.cheekBlush > 0.01) {
      this._updateMeshVertices(this.meshBlush, (x, y) => this.deformHeadPoint(x, y, 0, 0.03));
    }
    this._updateMeshVertices(this.meshEyes, (x, y) => this.deformHeadPoint(x, y, 0, 0.05));

    this._updateMeshVertices(this.meshBrowL, (x, y) => {
      const nx = (x - 256.0) / 22.0;
      const lift = -p.browLY * 5.6 - p.browLAngle * nx * 3.5 - (1 - nx * nx) * p.browLForm * 3.2;
      const fx = p.browLY < 0 ? -p.browLY * 2.8 : 0;
      return this.deformHeadPoint(x + fx, y + lift, 0, 0.11);
    });
    this._updateMeshVertices(this.meshBrowR, (x, y) => {
      const nx = (x - 319.5) / 22.0;
      const lift = -p.browRY * 5.6 + p.browRAngle * nx * 3.5 - (1 - nx * nx) * p.browRForm * 3.2;
      const fx = p.browRY < 0 ? p.browRY * 2.8 : 0;
      return this.deformHeadPoint(x + fx, y + lift, 0, 0.11);
    });

    // Independent Swappable Hair Mesh!
    const activeHairTex = this.hairTextures[this.curHairId];
    if (activeHairTex) {
      this._updateMeshVertices(this.meshHair, (x, y) => this.deformHeadPoint(x, y, 0, 0.09, false, true));
    }

    // 3D-Parallax Glasses
    const nudgeY = this.curPoseId === "adjust_glasses" ? -Math.abs(Math.sin(this.poseTime * 3.2)) * 2.2 : 0;
    this._updateMeshVertices(this.meshGlasses, (x, y) => this.deformHeadPoint(x, y + nudgeY, 0, 0.28));

    // Foreground Hand Overlay (for `adjust_glasses` & `thinking` — wrist locked to sleeve cuff, fingers locked to glasses/chin!)
    const curPose = this.poses[this.curPoseId];
    if (curPose?.texHandFg) {
      this._updateMeshVertices(this.meshHandFg, (x, y) => {
        const adjusting = this.curPoseId === "adjust_glasses";
        const wristY = adjusting ? 253 : 338;
        const follow = Math.min(1, Math.max(0, (wristY - y) / 46));
        const weight = follow * follow * (3 - 2 * follow);
        const torso = this.deformTorsoPoint(x, y, true);
        const head = this.deformHeadPoint(x, y + (adjusting ? nudgeY : p.mouthOpenY * 3.2),
          0, adjusting ? 0.28 : 0.22, !adjusting);
        return [torso[0] + weight * (head[0] - torso[0]), torso[1] + weight * (head[1] - torso[1])];
      });
    }

    // =========================================================================
    // RENDER PASSES
    // =========================================================================
    const gl = this.gl;
    gl.viewport(0, 0, targetW, targetH);
    gl.enable(gl.BLEND);

    if (this.bgMode === "green") gl.clearColor(0.0, 1.0, 0.0, 1.0);
    else if (this.bgMode === "blue") gl.clearColor(0.0, 0.28, 0.73, 1.0);
    else gl.clearColor(0.0, 0.0, 0.0, 0.0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    const shirt = SHIRT_PRESETS[this.shirtStyleId];
    if (shirt?.hood) {
      this._updateMeshVertices(this.meshHood, (x, y) => this.deformTorsoPoint(x, y, true));
      this._drawMesh(this.meshHood, this.texHood, 1, this.customShirtColor || shirt.color);
    }

    // 1. Elastic Neck + Chin Shadow (behind T-shirt collar & headphones!)
    this._drawMesh(this.meshNeck, this.texNeck, 1.0);
    this._drawMesh(this.meshShadow, this.texShadow, 0.85);

    // 2. Uncut Full-Body Action Pose + Real-Time Inner T-Shirt / Dress Shirt Shader (with smooth cross-fade!)
    if (this.poseBlend < 0.99 && this.poses[this.prevPoseId]) {
      this._drawPoseWithShirt(this.poses[this.prevPoseId], 1.0 - this.poseBlend);
    }
    if (curPose) {
      this._drawPoseWithShirt(curPose, this.poseBlend);
    }

    // 4. Inner Oral Cavity (behind lip-split head)
    const mouthReveal = Math.max(
      p.mouthOpenY,
      ((p.mouthUpperUpL || 0) + (p.mouthUpperUpR || 0) + (p.mouthLowerDownL || 0) + (p.mouthLowerDownR || 0)) * 0.25
    );
    if (mouthReveal > 0.015) {
      this._drawMesh(this.meshMouthInner, this.texMouth, 1.0);
    }

    // 5. Lip-Split Head Base (Bald Cranium Dome + Face)
    this._drawMesh(this.meshHead, this.texHead, 1.0);

    // 6. Cheek Blush & 4x Supersampled Eyes
    if (p.cheekBlush > 0.01) {
      this._drawMesh(this.meshBlush, this.texBlush, Math.min(1, p.cheekBlush));
    }
    this._drawMesh(this.meshEyes, this.texEyes, 1.0);

    // 7. 3-Segment Articulated Eyebrows
    this._drawMesh(this.meshBrowL, this.texBrowL, 1.0);
    this._drawMesh(this.meshBrowR, this.texBrowR, 1.0);

    const maskTint = maskTints[this.wardrobe.mask];
    if (maskTint) {
      this._updateMeshVertices(this.meshMask, (x, y) => {
        // Follow the jaw while keeping the fabric continuous over the lip split.
        const jawWeight = Math.max(0, Math.min(1, (y - 213) / 50));
        return this.deformHeadPoint(x, y + 5 * jawWeight * p.mouthOpenY, 0, 0.08, true);
      });
      this._drawMesh(this.meshMask, this.texFaceMask, 1, maskTint);
    }

    // 8. Independent Swappable Hairstyle Layer!
    if (activeHairTex) {
      this._drawMesh(this.meshHair, activeHairTex, 1.0, this.hairTint);
    }

    // 9. 3D-Parallax Glasses (11 Swappable Styles or None!)
    if (this.texGlasses) {
      this._drawMesh(this.meshGlasses, this.texGlasses, 1.0);
    }

    // 10. Foreground Hand Overlay (`推眼镜` fingers on glasses / `思考` hand on chin!)
    if (curPose?.texHandFg) {
      this._drawMesh(this.meshHandFg, curPose.texHandFg, this.poseBlend);
    }

    // 11. Optional Wireframe Mesh Inspector
    if (this.showWireframe) {
      this._drawWireframe(this.meshNeck, [1.0, 0.55, 0.35, 0.35]);
      this._drawWireframe(this.meshPose, [0.18, 0.85, 1.0, 0.22]);
      this._drawWireframe(this.meshHead, [0.25, 1.0, 0.72, 0.34]);
      if (activeHairTex) this._drawWireframe(this.meshHair, [0.85, 0.52, 1.0, 0.34]);
      if (this.texGlasses) this._drawWireframe(this.meshGlasses, [1.0, 0.78, 0.22, 0.38]);
    }

    gl.bindVertexArray(null);
  }
}
