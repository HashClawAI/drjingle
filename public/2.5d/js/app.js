import { readScenes, sceneKey, homeScene } from "./home-look.js?v=7";
import { Live2DMeshStage, SHIRT_PRESETS } from "./mesh_rig.js?v=21";
import { catalog } from "./catalog.js?v=15";
import {
  WebcamFaceTracker,
  MicLipSyncDriver,
  StoryboardDirector,
  mandarinVoices,
  DEFAULT_STORYBOARD,
  POSE_DEFAULT_EXPR,
  IdleLifeController,
} from "./drivers.js?v=11";

const POSE_ICONS = {
  idle: "🙂",
  wave: "👋",
  adjust_glasses: "🤓",
  clap: "👏",
  cheer: "✊",
  shrug: "🤷",
  thumbs_up: "👍",
  thinking: "🤔",
  present: "💁",
  heart: "🫶",
  arms_crossed: "😎",
  namaste: "🙏",
  peace: "✌️",
};

const PARAM_DEFS = [
  { key: "angleX", label: "头部左右 Yaw", min: -32, max: 32, step: 0.5, def: 0 },
  { key: "angleY", label: "头部俯仰 Pitch", min: -26, max: 26, step: 0.5, def: 0 },
  { key: "angleZ", label: "头部歪头 Roll", min: -26, max: 26, step: 0.5, def: 0 },
  { key: "eyeLOpen", label: "左眼开合", min: 0, max: 1.25, step: 0.02, def: 1 },
  { key: "eyeROpen", label: "右眼开合", min: 0, max: 1.25, step: 0.02, def: 1 },
  { key: "eyeSmileL", label: "左眼笑眼", min: 0, max: 1, step: 0.02, def: 0 },
  { key: "eyeSmileR", label: "右眼笑眼", min: 0, max: 1, step: 0.02, def: 0 },
  { key: "eyeSquintL", label: "左下睑眯眼", min: 0, max: 1, step: 0.02, def: 0 },
  { key: "eyeSquintR", label: "右下睑眯眼", min: 0, max: 1, step: 0.02, def: 0 },
  { key: "eyeBallX", label: "视线 X", min: -1, max: 1, step: 0.02, def: 0 },
  { key: "eyeBallY", label: "视线 Y", min: -1, max: 1, step: 0.02, def: 0 },
  { key: "pupilScale", label: "瞳孔缩放", min: 0.84, max: 1.18, step: 0.01, def: 1 },
  { key: "browLY", label: "左眉高低", min: -1, max: 1, step: 0.02, def: 0 },
  { key: "browRY", label: "右眉高低", min: -1, max: 1, step: 0.02, def: 0 },
  { key: "glabellaFurrow", label: "眉心锁眉纹", min: 0, max: 1, step: 0.02, def: 0 },
  { key: "noseSneer", label: "鼻翼抽动耸鼻", min: 0, max: 1, step: 0.02, def: 0 },
  { key: "nostrilFlare", label: "鼻孔扩张", min: 0, max: 1, step: 0.02, def: 0 },
  { key: "mouthOpenY", label: "嘴巴张开", min: 0, max: 1.05, step: 0.02, def: 0 },
  { key: "mouthForm", label: "口型 O↔E", min: -1, max: 1, step: 0.02, def: 0 },
  { key: "mouthPucker", label: "嘟嘴圆唇", min: 0, max: 1, step: 0.02, def: 0 },
  { key: "mouthUpperUpL", label: "左上唇露齿", min: 0, max: 1, step: 0.02, def: 0 },
  { key: "mouthUpperUpR", label: "右上唇露齿", min: 0, max: 1, step: 0.02, def: 0 },
  { key: "mouthLowerDownL", label: "左下唇下翻", min: 0, max: 1, step: 0.02, def: 0 },
  { key: "mouthLowerDownR", label: "右下唇下翻", min: 0, max: 1, step: 0.02, def: 0 },
  { key: "mouthRollUpper", label: "上唇内卷抿嘴", min: 0, max: 1, step: 0.02, def: 0 },
  { key: "mouthRollLower", label: "下唇内卷抿嘴", min: 0, max: 1, step: 0.02, def: 0 },
  { key: "mouthSmile", label: "撇嘴↔微笑", min: -1, max: 1, step: 0.02, def: 0.15 },
  { key: "mouthSkewX", label: "歪嘴 X", min: -1, max: 1, step: 0.02, def: 0 },
  { key: "jawShiftX", label: "下颌侧移", min: -1, max: 1, step: 0.02, def: 0 },
  { key: "tongueOut", label: "吐舌头", min: 0, max: 1, step: 0.02, def: 0 },
  { key: "cheekPuffL", label: "左腮鼓气", min: 0, max: 1, step: 0.02, def: 0 },
  { key: "cheekPuffR", label: "右腮鼓气", min: 0, max: 1, step: 0.02, def: 0 },
  { key: "cheekBlush", label: "苹果肌红晕", min: 0, max: 1, step: 0.02, def: 0 },
  { key: "bodyAngleX", label: "身体转身", min: -15, max: 15, step: 0.5, def: 0 },
  { key: "bodyAngleZ", label: "身体侧倾", min: -11, max: 11, step: 0.5, def: 0 },
  { key: "ledGlow", label: "耳机灯环", min: 0, max: 1.4, step: 0.02, def: 0.28 },
];

const WARDROBE_STORAGE_KEY = "live2d_vtuber_wardrobe_v6";

const DEFAULT_FULL_WARDROBE = {
  outfit: "original",
  pants: "original",
  shirt: "white_tee",
  shirtHex: "",
  hair: "orig",
  glasses: "original",
  headphones: "original",
  pin: "original",
  shoes: "original",
};

async function initApp() {
  const canvas = document.getElementById("stageCanvas");
  const statusText = document.getElementById("statusText");

  const stage = new Live2DMeshStage(canvas);
  const webcam = new WebcamFaceTracker(
    document.getElementById("webcamVideo"),
    document.getElementById("pipCanvas")
  );
  const mic = new MicLipSyncDriver();
  const voiceFileLip = new MicLipSyncDriver();
  voiceFileLip.noiseGate = 0.008;
  voiceFileLip.gain = 2.35;

  const director = new StoryboardDirector();
  const idle = new IdleLifeController();

  window.__vtuber = { stage, webcam, mic, voiceFileLip, director, idle };

  try {
    statusText.textContent = "正在加载 13 套 2K 超清原画分层部件、8大类角色衣橱(含10款裤装)与全器官面捕引擎...";
    await stage.loadAssets("./assets");
    statusText.textContent = "就绪 · 13 个动作 · 8 类装扮";
  } catch (err) {
    statusText.textContent = `资源加载失败: ${err.message}`;
    console.error(err);
    return;
  }

  // URL params (?obs=1&bg=transparent&framing=bust&outfit=navy&pants=washed...)
  const urlParams = new URLSearchParams(window.location.search);
  setFramingUI(urlParams.get("framing") || "bust", false);
  const cameraValues = ["zoom", "centerX", "centerY"].map((key) => {
    const value = urlParams.get(key);
    return value?.trim() ? Number(value) : NaN;
  });
  if (cameraValues.every(Number.isFinite)) {
    const [zoom, centerX, centerY] = cameraValues;
    stage.camera.zoom = Math.max(0.55, Math.min(6, zoom));
    stage.camera.centerX = centerX;
    stage.camera.centerY = centerY;
    document.querySelectorAll("#framingGroup .seg-btn").forEach((b) => b.classList.remove("active"));
  }
  if (urlParams.get("bg")) setBackgroundUI(urlParams.get("bg"));
  if (urlParams.get("obs") === "1") {
    if (!urlParams.get("bg")) setBackgroundUI("transparent");
    document.body.classList.add("obs-clean");
  }

  // ===========================================================================
  // 1. RENDER 13-POSE BOTTOM DOCK
  // ===========================================================================
  const homePose = document.getElementById("homePose");
  const status = document.getElementById("homeStatus");
  const save = document.getElementById("applyHome");
  const download = document.getElementById("exportHome");
  const scenes = readScenes(JSON.parse(document.querySelector(".home-editor").dataset.defaults));
  const savedScenes = { ...scenes };
  const labels = { day: "白天", night: "夜晚" };
  let scene = null;
  const bottomDock = document.getElementById("bottomDock");
  function selectPoseUI(poseId, overrideExpr = null) {
    stage.setPose(poseId);
    homePose.value = stage.curPoseId;
    if (scene) updateHomeStatus();
    idle.setExpression(overrideExpr || POSE_DEFAULT_EXPR[poseId] || "neutral");
    bottomDock.querySelectorAll(".expr-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.pose === poseId);
    });
  }

  stage.poseOrder.forEach((pDef) => {
    const btn = document.createElement("button");
    btn.className = `expr-btn ${pDef.id === "idle" ? "active" : ""}`;
    homePose.add(new Option(pDef.label, pDef.id));
    btn.dataset.pose = pDef.id;
    btn.innerHTML = `${POSE_ICONS[pDef.id] || "✨"} ${pDef.label}`;
    btn.addEventListener("click", () => {
      if (director.active) stopStoryboardUI();
      selectPoseUI(pDef.id);
    });
    bottomDock.appendChild(btn);
  });

  // ===========================================================================
  // 2. COMPLETE 8-CATEGORY CHARACTER WARDROBE (INCLUDING 10 HD PANTS STYLES!)
  // ===========================================================================
  const outfitSelect = document.getElementById("outfitSelect");
  const pantsSelect = document.getElementById("pantsSelect");
  const shirtSelect = document.getElementById("shirtSelect");
  const customShirtPicker = document.getElementById("customShirtPicker");
  const shirtSwatches = document.getElementById("shirtSwatches");
  const hairSelect = document.getElementById("hairSelect");
  const glassesSelect = document.getElementById("glassesSelect");
  const headphonesSelect = document.getElementById("headphonesSelect");
  const pinSelect = document.getElementById("pinSelect");
  const shoesSelect = document.getElementById("shoesSelect");

  const populateSelect = (sel, entriesObj) => {
    sel.innerHTML = "";
    Object.entries(entriesObj).forEach(([val, label]) => {
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = label;
      sel.appendChild(opt);
    });
  };

  populateSelect(outfitSelect, catalog.outfit);
  populateSelect(pantsSelect, catalog.pants);
  populateSelect(glassesSelect, catalog.glasses);
  populateSelect(headphonesSelect, catalog.headphones);
  populateSelect(pinSelect, catalog.pin);
  populateSelect(shoesSelect, catalog.shoes);

  // Inner Shirt / Dress Shirt Select + Quick Color Swatches
  const shirtLabels = {};
  Object.entries(SHIRT_PRESETS).forEach(([id, cfg]) => {
    shirtLabels[id] = cfg.label;
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "shirt-dot-btn";
    dot.dataset.shirt = id;
    dot.title = cfg.label;
    const hex = `rgb(${Math.round(cfg.color[0] * 255)}, ${Math.round(cfg.color[1] * 255)}, ${Math.round(cfg.color[2] * 255)})`;
    dot.style.background = cfg.tie
      ? `linear-gradient(135deg, ${hex} 55%, #1e3a6e 55%)`
      : hex;
    dot.addEventListener("click", () => applyWardrobeState({ shirt: id, shirtHex: "" }));
    shirtSwatches.appendChild(dot);
  });
  populateSelect(shirtSelect, shirtLabels);

  // Hairstyle Select
  const hairLabels = {};
  stage.hairList.forEach((h) => {
    hairLabels[h.id] = h.label;
  });
  populateSelect(hairSelect, hairLabels);

  // Active persisted wardrobe state (migrates smoothly from v5 if present)
  let wardrobeState = { ...DEFAULT_FULL_WARDROBE };
  try {
    const saved = JSON.parse(
      localStorage.getItem(WARDROBE_STORAGE_KEY) ||
        localStorage.getItem("live2d_vtuber_wardrobe_v5") ||
        "null"
    );
    if (saved && typeof saved === "object") {
      for (const key of Object.keys(DEFAULT_FULL_WARDROBE)) {
        if (Object.hasOwn(saved,key)) wardrobeState[key] = saved[key];
      }
    }
  } catch (_) {}

  // URL query overrides (great for OBS Browser Source!)
  for (const k of Object.keys(DEFAULT_FULL_WARDROBE)) {
    if (urlParams.has(k)) {
      wardrobeState[k] = urlParams.get(k);
    }
  }

  if (!Object.hasOwn(catalog.outfit, wardrobeState.outfit)) wardrobeState.outfit = "flight";

  function syncWardrobeUI() {
    if (catalog.outfit[wardrobeState.outfit]) outfitSelect.value = wardrobeState.outfit;
    if (catalog.pants[wardrobeState.pants]) pantsSelect.value = wardrobeState.pants;
    if (SHIRT_PRESETS[wardrobeState.shirt]) shirtSelect.value = wardrobeState.shirt;
    if (hairLabels[wardrobeState.hair]) hairSelect.value = wardrobeState.hair;
    if (catalog.glasses[wardrobeState.glasses]) glassesSelect.value = wardrobeState.glasses;
    if (catalog.headphones[wardrobeState.headphones]) headphonesSelect.value = wardrobeState.headphones;
    if (catalog.pin[wardrobeState.pin]) pinSelect.value = wardrobeState.pin;
    if (catalog.shoes[wardrobeState.shoes]) shoesSelect.value = wardrobeState.shoes;
    if (wardrobeState.shirtHex) customShirtPicker.value = wardrobeState.shirtHex;

    shirtSwatches.querySelectorAll(".shirt-dot-btn").forEach((b) => {
      b.classList.toggle(
        "active",
        !wardrobeState.shirtHex && b.dataset.shirt === wardrobeState.shirt
      );
    });
  }

  function applyWardrobeState(patch, persist = true) {
    wardrobeState = { ...wardrobeState, ...patch };

    stage.setWardrobe({
      outfit: catalog.outfit[wardrobeState.outfit] ? wardrobeState.outfit : "original",
      pants: catalog.pants[wardrobeState.pants] ? wardrobeState.pants : "original",
      glasses: catalog.glasses[wardrobeState.glasses] ? wardrobeState.glasses : "original",
      headphones: catalog.headphones[wardrobeState.headphones] ? wardrobeState.headphones : "original",
      pin: catalog.pin[wardrobeState.pin] ? wardrobeState.pin : "original",
      shoes: catalog.shoes[wardrobeState.shoes] ? wardrobeState.shoes : "original",
    });

    if (SHIRT_PRESETS[wardrobeState.shirt]) {
      stage.setShirtStyle(wardrobeState.shirt);
    }
    if (wardrobeState.shirtHex) {
      stage.setCustomShirtHex(wardrobeState.shirtHex);
    }

    if (hairLabels[wardrobeState.hair]) {
      stage.setHairstyle(wardrobeState.hair);
    }

    syncWardrobeUI();
    if (persist && scene) updateHomeStatus();
    if (persist && !scene) {
      try {
        const toSave = { ...wardrobeState };
        if (toSave.hair === "custom") toSave.hair = "orig";
        localStorage.setItem(WARDROBE_STORAGE_KEY, JSON.stringify(toSave));
      } catch (_) {}
    }
  }

  // Initial Wardrobe Restore
  applyWardrobeState({}, false);

  outfitSelect.addEventListener("change", (e) => applyWardrobeState({ outfit: e.target.value }));
  pantsSelect.addEventListener("change", (e) => {
    const val = e.target.value;
    applyWardrobeState({ pants: val });
    if (stage.camera.preset !== "full") {
      setFramingUI("full", true);
      statusText.textContent = `👖 已换上「${catalog.pants[val]}」（已自动切换至全身立绘展示裤装细节）`;
    } else {
      statusText.textContent = `👖 已换上高清光滑边缘裤装：${catalog.pants[val]}`;
    }
  });
  shirtSelect.addEventListener("change", (e) =>
    applyWardrobeState({ shirt: e.target.value, shirtHex: "" })
  );
  customShirtPicker.addEventListener("input", (e) =>
    applyWardrobeState({ shirtHex: e.target.value })
  );
  hairSelect.addEventListener("change", (e) => applyWardrobeState({ hair: e.target.value }));
  glassesSelect.addEventListener("change", (e) => applyWardrobeState({ glasses: e.target.value }));
  headphonesSelect.addEventListener("change", (e) =>
    applyWardrobeState({ headphones: e.target.value })
  );
  pinSelect.addEventListener("change", (e) => applyWardrobeState({ pin: e.target.value }));
  shoesSelect.addEventListener("change", (e) => applyWardrobeState({ shoes: e.target.value }));

  const currentLook = () => homeScene({ ...wardrobeState, pose: stage.curPoseId });
  function updateHomeStatus() {
    const changed = JSON.stringify(currentLook()) !== JSON.stringify(savedScenes[scene]);
    status.textContent = changed
      ? labels[scene] + "有未保存的更改，保存后可预览。"
      : "保存后在本浏览器的中英文首页生效。";
  }
  function editScene(next) {
    if (scene === next) return;
    if (director.active) stopStoryboardUI();
    if (scene) scenes[scene] = currentLook();
    scene = next;
    const { pose, ...clothes } = scenes[scene];
    applyWardrobeState(clothes, false);
    selectPoseUI(Object.hasOwn(stage.poses, pose) ? pose : "idle");
    setFramingUI("full", false);
    document.querySelectorAll("[data-scene]").forEach(button => {
      button.setAttribute("aria-pressed", String(button.dataset.scene === scene));
    });
    document.getElementById("homePreview").href = scene === "day" ? "/zh/" : "/zh/#research";
    save.textContent = "保存" + labels[scene] + "形象";
    save.disabled = download.disabled = false;

  }
  document.querySelectorAll("[data-scene]").forEach(button => {
    button.addEventListener("click", () => editScene(button.dataset.scene));
  });
  homePose.addEventListener("change", () => {
    const pose = homePose.value;
    if (director.active) stopStoryboardUI();
    selectPoseUI(pose);
  });
  function saveHomeLook(exportBoth) {
    if (!scene) return;
    scenes[scene] = currentLook();
    if ((exportBoth ? Object.values(scenes) : [scenes[scene]]).some(look => look.hair === "custom")) {
      status.textContent = "请先选择内置发型。首页不读取本地上传的 PNG。";
      return;
    }
    if (exportBoth) {
      const link = document.createElement("a");
      link.download = "home-look.json";
      link.href = "data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(scenes, null, 2));
      link.click();
      status.textContent = "已导出白天和夜晚的装扮与动作，供发布全站默认配置使用。";
      return;
    }
    try {
      localStorage.setItem(sceneKey(scene), JSON.stringify(scenes[scene]));
      savedScenes[scene] = scenes[scene];
      status.textContent = labels[scene] + "已保存 · " + catalog.outfit[wardrobeState.outfit] + " · " + stage.poses[stage.curPoseId].label;
    } catch {
      status.textContent = "无法保存，请允许本站使用浏览器存储。";
    }
  }
  save.addEventListener("click", () => saveHomeLook(false));
  download.addEventListener("click", () => saveHomeLook(true));
  const FRAMING_ZH = { closeup: "特写", bust: "半身", full: "全身" };
  // Explicit scene links preview changes without overwriting either saved look.
  const preview = urlParams.get("scene");
  if ((preview === "day" || preview === "night") && !urlParams.has("obs")) {
    const overrides = Object.fromEntries(Object.keys(DEFAULT_FULL_WARDROBE)
      .filter(key => urlParams.has(key)).map(key => [key, urlParams.get(key)]));
    if (overrides.outfit && !Object.hasOwn(catalog.outfit, overrides.outfit)) delete overrides.outfit;
    scenes[preview] = homeScene({ ...scenes[preview], ...overrides,
      pose: urlParams.get("pose") || scenes[preview].pose });
    editScene(preview);
    if (Object.hasOwn(FRAMING_ZH, urlParams.get("framing"))) setFramingUI(urlParams.get("framing"), false);
  } else if (![...urlParams.keys()].some(k => ["obs", "bg", "framing", "zoom", ...Object.keys(DEFAULT_FULL_WARDROBE)].includes(k))) {
    editScene("day");
  }
  document.getElementById("resetWardrobeBtn").addEventListener("click", () => {
    applyWardrobeState({ ...DEFAULT_FULL_WARDROBE, outfit: scene === "day" ? "flight" : "original" });
    statusText.textContent = "✅ 已恢复默认全套穿搭";
  });

  document.getElementById("uploadHairInput").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (!hairSelect.querySelector('option[value="custom"]')) {
        const opt = document.createElement("option");
        opt.value = "custom";
        opt.textContent = "自定义导入 PNG";
        hairSelect.appendChild(opt);
        hairLabels.custom = "自定义导入 PNG";
      }
      stage.setCustomHairImage(img);
      wardrobeState.hair = "custom";
      hairSelect.value = "custom";
      if (scene) updateHomeStatus();
      statusText.textContent = `✅ 已加载自定义发型 PNG：${file.name}`;
      URL.revokeObjectURL(url);
    };
    img.src = url;
  });

  // ===========================================================================
  // 3. STORYBOARD DIRECTOR, KARAOKE SUBTITLES & LOCAL VOICE FILE LIP-SYNC
  // ===========================================================================
  const storyboardList = document.getElementById("storyboardList");
  const playStoryboardBtn = document.getElementById("playStoryboardBtn");
  const subtitlePill = document.getElementById("subtitlePill");
  const subShotBadge = document.getElementById("subShotBadge");
  const subText = document.getElementById("subText");
  const voicePlayer = document.getElementById("voicePlayer");
  let voiceGraphAttached = false;
  let voiceAudioCtx = null;

  function ensureVoicePlayerAnalyser() {
    if (voiceGraphAttached) {
      if (voiceAudioCtx && voiceAudioCtx.state === "suspended") {
        voiceAudioCtx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    voiceAudioCtx = new AudioCtx();
    const elemSource = voiceAudioCtx.createMediaElementSource(voicePlayer);
    voiceFileLip.attach(voiceAudioCtx, elemSource);
    elemSource.connect(voiceAudioCtx.destination);
    voiceGraphAttached = true;
  }

  async function playAudioSourceWithLipSync(srcUrl, labelText, autoPose = "present") {
    if (director.active) stopStoryboardUI();
    voicePlayer.classList.remove("hidden");
    ensureVoicePlayerAnalyser();
    if (voiceAudioCtx.state === "suspended") await voiceAudioCtx.resume();
    voicePlayer.src = srcUrl;
    selectPoseUI(autoPose, "happy");
    statusText.textContent = `🎵 正在播放配音：${labelText}`;
    await voicePlayer.play().catch((err) => {
      statusText.textContent = `音频播放提示: ${err.message}`;
    });
  }

  voicePlayer.addEventListener("ended", () => {
    selectPoseUI("idle", "neutral");
    statusText.textContent = "✅ 配音播放完成";
  });

  document.getElementById("playDemoVoiceBtn").addEventListener("click", () => {
    playAudioSourceWithLipSync("./assets/voice/intro.mp3", "云希 · 普通话男声", "present");
  });

  document.getElementById("voiceFileInput").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const blobUrl = URL.createObjectURL(file);
    playAudioSourceWithLipSync(blobUrl, file.name, "present");
  });


  function renderSubtitle(info) {
    if (!info) {
      subtitlePill.classList.add("hidden");
      return;
    }
    subtitlePill.classList.remove("hidden");
    const poseLabel = stage.poses[info.shot.pose]?.label || "";
    subShotBadge.textContent = `${info.shot.title}${poseLabel ? " · " + poseLabel : ""}`;
    const txt = info.text;
    const i = Math.max(0, Math.min(txt.length - 1, info.charIndex));
    const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    subText.innerHTML =
      `<span class="spoken">${esc(txt.slice(0, i))}</span>` +
      `<span class="current">${esc(txt[i] || "")}</span>` +
      `<span>${esc(txt.slice(i + 1))}</span>`;
  }

  function highlightShotCard(shotId) {
    storyboardList.querySelectorAll(".shot-card").forEach((c) => {
      c.classList.toggle("active", c.dataset.shotId === shotId);
    });
  }

  function stopStoryboardUI() {
    director.stop();
    playStoryboardBtn.textContent = "▶️ 连播分镜 (Space)";
    highlightShotCard(null);
    renderSubtitle(null);
  }

  function playShotsUI(shots) {
    if (!voicePlayer.paused) voicePlayer.pause();
    playStoryboardBtn.textContent = "⏹️ 停止分镜";
    director.playShots(shots, {
      onShotChange: (shot) => {
        if (shot.framing) setFramingUI(shot.framing, true);
        selectPoseUI(shot.pose, shot.expr);
        highlightShotCard(shot.id);
        statusText.textContent = `🎬 正在演绎 ${shot.title}（${stage.poses[shot.pose]?.label || ""}）`;
      },
      onSubtitle: renderSubtitle,
      onComplete: () => {
        playStoryboardBtn.textContent = "▶️ 连播分镜 (Space)";
        highlightShotCard(null);
        renderSubtitle(null);
        selectPoseUI("idle", "neutral");
        statusText.textContent = "✅ 分镜连播完成";
      },
    });
  }

  DEFAULT_STORYBOARD.forEach((shot) => {
    const card = document.createElement("div");
    card.className = "shot-card";
    card.dataset.shotId = shot.id;
    const pLabel = stage.poses[shot.pose]?.label || shot.pose;
    card.innerHTML = `
      <div class="shot-head">
        <span>${shot.title}</span>
        <span class="shot-meta">${FRAMING_ZH[shot.framing]} · ${POSE_ICONS[shot.pose] || ""}${pLabel}</span>
      </div>
      <div class="shot-line">${shot.text}</div>
    `;
    card.addEventListener("click", () => playShotsUI([shot]));
    storyboardList.appendChild(card);
  });

  const toggleStoryboardPlay = () => {
    if (director.active) stopStoryboardUI();
    else playShotsUI(DEFAULT_STORYBOARD);
  };
  playStoryboardBtn.addEventListener("click", toggleStoryboardPlay);

  const voiceSelect = document.getElementById("customVoice");
  function refreshVoices() {
    const choices = mandarinVoices(window.speechSynthesis?.getVoices() || []);
    const selected = voiceSelect.value;
    voiceSelect.replaceChildren(new Option(choices.length ? "自动 · " + choices[0].name : "系统普通话", ""));
    for (const v of choices) voiceSelect.add(new Option(v.name,v.voiceURI));
    voiceSelect.value = choices.some(v => v.voiceURI === selected) ? selected : "";
    voiceSelect.onchange = () => {
      director.voice = choices.find(v => v.voiceURI === voiceSelect.value) || null;
    };
    voiceSelect.onchange();
  }
  refreshVoices();
  window.speechSynthesis?.addEventListener("voiceschanged", refreshVoices);

  const customTtsInput = document.getElementById("customTtsInput");
  const triggerCustomSpeak = () => {
    const txt = customTtsInput.value.trim();
    if (!txt) return;
    if (!voicePlayer.paused) voicePlayer.pause();
    playStoryboardBtn.textContent = "⏹️ 停止播报";
    director.speakSingleText(txt, {
      onShotChange: (shot) => {
        selectPoseUI(shot.pose, shot.expr);
        statusText.textContent = `🗣️ 正在播报并自动匹配动作：${stage.poses[shot.pose]?.label || ""}`;
      },
      onSubtitle: renderSubtitle,
      onComplete: () => {
        playStoryboardBtn.textContent = "▶️ 连播分镜 (Space)";
        renderSubtitle(null);
        selectPoseUI("idle", "neutral");
      },
    });
  };
  document.getElementById("speakCustomBtn").addEventListener("click", triggerCustomSpeak);
  customTtsInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") triggerCustomSpeak();
  });

  // ===========================================================================
  // 4. MOUSE GAZE, CAMERA PAN/ZOOM, WEBCAM & MIC BINDINGS
  // ===========================================================================
  let mouseFollow = true;
  const pointer = { nx: 0, ny: 0, curX: 0, curY: 0 };
  let isDragging = false;
  let dragStart = { x: 0, y: 0, camX: 0, camY: 0 };

  window.addEventListener("pointermove", (e) => {
    const bounds = canvas.getBoundingClientRect();
    pointer.nx = ((e.clientX - bounds.left) / bounds.width) * 2 - 1;
    pointer.ny = ((e.clientY - bounds.top) / bounds.height) * 2 - 1;
    if (isDragging) {
      stage.cameraTweenEnabled = false;
      const scale = Math.max(0.1, stage.charScale * stage.camera.zoom);
      stage.camera.centerX = dragStart.camX - (e.clientX - dragStart.x) / scale;
      stage.camera.centerY = dragStart.camY - (e.clientY - dragStart.y) / scale;
    }
  });
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    isDragging = true;
    dragStart = { x: e.clientX, y: e.clientY, camX: stage.camera.centerX, camY: stage.camera.centerY };
  });
  window.addEventListener("pointerup", () => (isDragging = false));
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      stage.cameraTweenEnabled = false;
      stage.camera.zoom = Math.max(0.55, Math.min(6, stage.camera.zoom * Math.exp(-e.deltaY * 0.0012)));
      document.querySelectorAll("#framingGroup .seg-btn").forEach((b) => b.classList.remove("active"));
    },
    { passive: false }
  );

  // Webcam
  const toggleCamBtn = document.getElementById("toggleCamBtn");
  const camControls = document.getElementById("camControls");
  const pipBox = document.getElementById("pipBox");
  const camStatusPill = document.getElementById("camStatusPill");
  const faceTrackTag = document.getElementById("faceTrackTag");

  toggleCamBtn.addEventListener("click", async () => {
    if (webcam.active) {
      webcam.stop();
      toggleCamBtn.classList.remove("running");
      toggleCamBtn.innerHTML = "<span>📷 开启摄像头 AI 面捕</span>";
      camControls.classList.add("hidden");
      pipBox.classList.add("hidden");
      camStatusPill.textContent = "📷 面捕: 未开启";
      camStatusPill.classList.remove("active");
      return;
    }
    try {
      toggleCamBtn.disabled = true;
      await webcam.start("", (msg) => (statusText.textContent = msg));
      toggleCamBtn.classList.add("running");
      toggleCamBtn.innerHTML = "<span>⏹️ 关闭摄像头面捕</span>";
      camControls.classList.remove("hidden");
      pipBox.classList.remove("hidden");
      camStatusPill.textContent = "📷 面捕: 52维追踪中";
      camStatusPill.classList.add("active");
    } catch (err) {
      alert(`无法开启摄像头或加载 MediaPipe：\n${err.message}`);
    } finally {
      toggleCamBtn.disabled = false;
    }
  });

  document.getElementById("calibrateBtn").addEventListener("click", () => {
    webcam.calibrate();
    statusText.textContent = "✅ 已校准当前坐姿与个人眼裂(EAR)基准";
  });
  document.getElementById("mirrorCheck").addEventListener("change", (e) => {
    webcam.mirror = e.target.checked;
    document.getElementById("webcamVideo").classList.toggle("unmirrored", !webcam.mirror);
  });
  document.getElementById("camSensSlider").addEventListener("input", (e) => {
    webcam.sensitivity = parseFloat(e.target.value);
    document.getElementById("camSensVal").textContent = `${webcam.sensitivity.toFixed(2)}x`;
  });
  document.getElementById("camSmoothSlider").addEventListener("input", (e) => {
    webcam.smoothing = parseFloat(e.target.value);
    document.getElementById("camSmoothVal").textContent = webcam.smoothing.toFixed(2);
  });

  // Mic
  const toggleMicBtn = document.getElementById("toggleMicBtn");
  const micControls = document.getElementById("micControls");
  const micStatusPill = document.getElementById("micStatusPill");
  const audioMeterBar = document.getElementById("audioMeterBar");
  const vowelBadge = document.getElementById("vowelBadge");

  toggleMicBtn.addEventListener("click", async () => {
    if (mic.active) {
      mic.stop();
      toggleMicBtn.classList.remove("running");
      toggleMicBtn.innerHTML = "<span>🎙️ 开启麦克风实时口型</span>";
      micControls.classList.add("hidden");
      micStatusPill.textContent = "🎙️ 口型: 未开启";
      micStatusPill.classList.remove("active");
      return;
    }
    try {
      toggleMicBtn.disabled = true;
      await mic.start();
      toggleMicBtn.classList.add("running");
      toggleMicBtn.innerHTML = "<span>⏹️ 关闭麦克风口型</span>";
      micControls.classList.remove("hidden");
      micStatusPill.textContent = "🎙️ 口型: 同步中";
      micStatusPill.classList.add("active");
    } catch (err) {
      alert(`无法获取麦克风权限：\n${err.message}`);
    } finally {
      toggleMicBtn.disabled = false;
    }
  });
  document.getElementById("micGainSlider").addEventListener("input", (e) => {
    mic.gain = parseFloat(e.target.value);
    document.getElementById("micGainVal").textContent = `${mic.gain.toFixed(1)}x`;
  });
  document.getElementById("micGateSlider").addEventListener("input", (e) => {
    mic.noiseGate = parseFloat(e.target.value);
    document.getElementById("micGateVal").textContent = mic.noiseGate.toFixed(3);
  });

  document.getElementById("mouseFollowCheck").addEventListener("change", (e) => (mouseFollow = e.target.checked));
  let ledAudioReactive = true;
  document.getElementById("ledAudioCheck").addEventListener("change", (e) => (ledAudioReactive = e.target.checked));

  function setFramingUI(preset, smooth = true) {
    stage.setFraming(preset, smooth);
    document.querySelectorAll("#framingGroup .seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.framing === preset);
    });
  }
  document.querySelectorAll("#framingGroup .seg-btn").forEach((b) => {
    b.addEventListener("click", () => setFramingUI(b.dataset.framing, true));
  });

  function setBackgroundUI(mode) {
    stage.bgMode = mode;
    document.body.classList.remove("bg-studio", "bg-green", "bg-blue", "bg-transparent");
    document.body.classList.add(`bg-${mode}`);
    document.querySelectorAll("#bgGroup .bg-chip").forEach((c) => {
      c.classList.toggle("active", c.dataset.bg === mode);
    });
  }
  document.querySelectorAll("#bgGroup .bg-chip").forEach((c) => {
    bAddClick(c, () => setBackgroundUI(c.dataset.bg));
  });
  function bAddClick(el, fn) {
    el.addEventListener("click", fn);
  }

  const toggleMeshBtn = document.getElementById("toggleMeshBtn");
  const toggleWireframe = () => {
    stage.showWireframe = !stage.showWireframe;
    toggleMeshBtn.classList.toggle("active", stage.showWireframe);
  };
  toggleMeshBtn.addEventListener("click", toggleWireframe);

  document.getElementById("snapshotBtn").addEventListener("click", () => {
    const prevBg = stage.bgMode;
    const prevWire = stage.showWireframe;
    stage.bgMode = "transparent";
    stage.showWireframe = false;
    stage.render(0.016);
    const link = document.createElement("a");
    link.download = `live2d-vtuber-${stage.curPoseId}-${Date.now()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    stage.bgMode = prevBg;
    stage.showWireframe = prevWire;
    stage.render(0.016);
  });

  // OBS Clean Mode & Modal (includes ALL active wardrobe parameters in generated OBS URL!)
  const toggleObsClean = () => document.body.classList.toggle("obs-clean");
  document.getElementById("obsCleanBtn").addEventListener("click", toggleObsClean);
  document.getElementById("restoreUiBtn").addEventListener("click", toggleObsClean);

  const obsModal = document.getElementById("obsModal");
  const obsUrlInput = document.getElementById("obsUrlInput");
  document.getElementById("obsHelpBtn").addEventListener("click", () => {
    const u = new URL(window.location.origin + window.location.pathname);
    u.searchParams.set("obs", "1");
    u.searchParams.set("bg", "transparent");
    u.searchParams.set("framing", stage.camera.preset || "bust");
    const cameraKeys = ["zoom", "centerX", "centerY"];
    if (!stage.cameraTweenEnabled && cameraKeys.some((k) => stage.camera[k] !== stage.cameraTarget[k])) {
      for (const key of cameraKeys) u.searchParams.set(key, stage.camera[key].toFixed(4));
    }
    for (const [k, v] of Object.entries(wardrobeState)) {
      if (v && v !== DEFAULT_FULL_WARDROBE[k] && v !== "custom") {
        u.searchParams.set(k, v);
      }
    }
    obsUrlInput.value = u.toString();
    obsModal.classList.remove("hidden");
  });
  document.getElementById("closeObsModalBtn").addEventListener("click", () => obsModal.classList.add("hidden"));
  document.getElementById("copyObsUrlBtn").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(obsUrlInput.value);
      document.getElementById("copyObsUrlBtn").textContent = "✅ 已复制";
      setTimeout(() => (document.getElementById("copyObsUrlBtn").textContent = "复制地址"), 1600);
    } catch (_) {
      obsUrlInput.select();
    }
  });

  // Inspector Sliders
  const slidersContainer = document.getElementById("slidersContainer");
  const manualOverrideCheck = document.getElementById("manualOverrideCheck");
  let manualOverride = false;
  const sliderRefs = {};

  PARAM_DEFS.forEach((def) => {
    const row = document.createElement("label");
    row.className = "param-item";
    const nameSpan = document.createElement("span");
    nameSpan.textContent = def.label;
    const input = document.createElement("input");
    input.type = "range";
    input.min = def.min;
    input.max = def.max;
    input.step = def.step;
    input.value = def.def;
    const valSpan = document.createElement("span");
    valSpan.className = "param-val";
    valSpan.textContent = Number(def.def).toFixed(2);
    input.addEventListener("input", () => {
      if (!manualOverride) {
        manualOverride = true;
        manualOverrideCheck.checked = true;
      }
      const v = parseFloat(input.value);
      stage.params[def.key] = v;
      valSpan.textContent = v.toFixed(2);
    });
    row.append(nameSpan, input, valSpan);
    slidersContainer.appendChild(row);
    sliderRefs[def.key] = { input, valSpan };
  });

  manualOverrideCheck.addEventListener("change", (e) => (manualOverride = e.target.checked));
  document.getElementById("resetParamsBtn").addEventListener("click", () => {
    PARAM_DEFS.forEach((d) => {
      stage.params[d.key] = d.def;
      sliderRefs[d.key].input.value = d.def;
      sliderRefs[d.key].valSpan.textContent = Number(d.def).toFixed(2);
    });
  });

  const inspectorBody = document.getElementById("inspectorBody");
  const inspectorArrow = document.getElementById("inspectorArrow");
  document.getElementById("inspectorToggle").addEventListener("click", () => {
    const collapsed = inspectorBody.classList.toggle("hidden");
    inspectorArrow.textContent = collapsed ? "▸" : "▾";
  });

  window.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
    if (e.code === "KeyH") toggleObsClean();
    else if (e.code === "KeyM") toggleWireframe();
    else if (e.code === "KeyC" && webcam.active) {
      webcam.calibrate();
      statusText.textContent = "✅ 已校准当前坐姿与个人眼裂(EAR)基准";
    } else if (e.code === "Space") {
      e.preventDefault();
      toggleStoryboardPlay();
    }
  });

  // ===========================================================================
  // MAIN 60FPS ANIMATION LOOP
  // ===========================================================================
  let lastTime = performance.now();
  let fpsAccum = 0;
  let fpsFrames = 0;
  const fpsPill = document.getElementById("fpsPill");

  function tick(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    fpsAccum += dt;
    fpsFrames++;
    if (fpsAccum >= 0.5) {
      fpsPill.textContent = `${Math.round(fpsFrames / fpsAccum)} FPS`;
      fpsAccum = 0;
      fpsFrames = 0;
    }

    const life = idle.update(dt);
    const hasFace = webcam.update();
    const hasMic = mic.update(dt);
    const isPlayingVoiceFile = voiceGraphAttached && !voicePlayer.paused && !voicePlayer.ended;
    const hasVoiceFile = isPlayingVoiceFile ? voiceFileLip.update(dt) : false;
    const hasStory = director.update(dt);

    if (webcam.active) {
      faceTrackTag.textContent = hasFace ? webcam.detectedTag : "未检测到人脸";
      faceTrackTag.className = hasFace ? "tag-ok" : "tag-warn";
      if (hasFace && webcam.organMetrics) {
        const om = webcam.organMetrics;
        const setBar = (id, v) => {
          const el = document.getElementById(id);
          if (el) el.style.setProperty("--pct", `${Math.round(Math.max(0.08, Math.min(1, v)) * 100)}%`);
        };
        setBar("orgBrows", om.brows);
        setBar("orgEyes", om.eyes);
        setBar("orgGaze", om.gaze);
        setBar("orgNose", om.nose);
        setBar("orgLips", om.lips);
        setBar("orgCheeks", om.cheeks);
      }
    }
    if (hasMic) {
      audioMeterBar.style.width = `${Math.min(100, Math.max(4, Math.round(mic.mouthOpenY * 100)))}%`;
      vowelBadge.textContent = mic.vowelLabel;
    }

    const ptrSmooth = Math.min(1, dt * 8.0);
    pointer.curX += (pointer.nx - pointer.curX) * ptrSmooth;
    pointer.curY += (pointer.ny - pointer.curY) * ptrSmooth;

    const p = stage.params;
    p.breath = life.breath;
    p.eyeSmile = 0;

    if (!manualOverride) {
      const ex = life.expr;

      if (webcam.active && hasFace) {
        const ws = webcam.state;
        p.angleX = ws.angleX + ex.headYawX;
        p.angleY = ws.angleY + ex.headPitchY;
        p.angleZ = ws.angleZ + ex.headTiltZ;
        p.bodyAngleX = ws.bodyAngleX;
        p.bodyAngleY = ws.bodyAngleY;
        p.bodyAngleZ = ws.bodyAngleZ;
        p.bodyShiftX = ws.bodyShiftX;
        p.bodyScaleZ = ws.bodyScaleZ;

        p.eyeLOpen = ws.eyeLOpen * (1 + ex.eyeWide);
        p.eyeROpen = ws.eyeROpen * (1 - ex.winkR) * (1 + ex.eyeWide);
        p.eyeWideL = ws.eyeWideL;
        p.eyeWideR = ws.eyeWideR;
        p.eyeSmileL = Math.max(ws.eyeSmileL, ex.eyeSmileL);
        p.eyeSmileR = Math.max(ws.eyeSmileR, ex.eyeSmileR);
        p.eyeSquintL = ws.eyeSquintL;
        p.eyeSquintR = ws.eyeSquintR;
        p.eyeBallLX = Math.max(-1, Math.min(1, ws.eyeBallLX + ex.gazeBiasX));
        p.eyeBallLY = Math.max(-1, Math.min(1, ws.eyeBallLY + ex.gazeBiasY));
        p.eyeBallRX = Math.max(-1, Math.min(1, ws.eyeBallRX + ex.gazeBiasX));
        p.eyeBallRY = Math.max(-1, Math.min(1, ws.eyeBallRY + ex.gazeBiasY));
        p.eyeBallX = Math.max(-1, Math.min(1, ws.eyeBallX + ex.gazeBiasX));
        p.eyeBallY = Math.max(-1, Math.min(1, ws.eyeBallY + ex.gazeBiasY));
        p.pupilScale = ws.pupilScale;

        p.browLY = Math.max(-1, Math.min(1, ws.browLY + ex.browLY));
        p.browRY = Math.max(-1, Math.min(1, ws.browRY + ex.browRY));
        p.browLAngle = Math.max(-1, Math.min(1, ws.browLAngle + ex.browLAngle));
        p.browRAngle = Math.max(-1, Math.min(1, ws.browRAngle + ex.browRAngle));
        p.browLForm = Math.max(-1, Math.min(1, ws.browLForm + ex.browLForm));
        p.browRForm = Math.max(-1, Math.min(1, ws.browRForm + ex.browRForm));
        p.glabellaFurrow = ws.glabellaFurrow;

        p.noseSneerL = ws.noseSneerL;
        p.noseSneerR = ws.noseSneerR;
        p.noseSneer = ws.noseSneer;
        p.nostrilFlare = ws.nostrilFlare;

        p.mouthOpenY = Math.max(ws.mouthOpenY, ex.mouthOpen);
        p.mouthForm = Math.max(-1, Math.min(1, ws.mouthForm + ex.mouthForm * 0.4));
        p.mouthSmile = idle.preset === "neutral" ? ws.mouthSmile : ex.mouthSmile;
        p.mouthSkewX = Math.max(-1, Math.min(1, ws.mouthSkewX + ex.mouthSkewX));
        p.mouthAsym = Math.max(-1, Math.min(1, ws.mouthAsym + ex.mouthAsym));
        p.mouthShrug = Math.max(ws.mouthShrug, ex.mouthShrug);
        p.mouthUpperUpL = ws.mouthUpperUpL;
        p.mouthUpperUpR = ws.mouthUpperUpR;
        p.mouthLowerDownL = ws.mouthLowerDownL;
        p.mouthLowerDownR = ws.mouthLowerDownR;
        p.mouthPucker = ws.mouthPucker;
        p.mouthRollUpper = ws.mouthRollUpper;
        p.mouthRollLower = ws.mouthRollLower;
        p.mouthDimpleL = ws.mouthDimpleL;
        p.mouthDimpleR = ws.mouthDimpleR;
        p.jawShiftX = ws.jawShiftX;
        p.jawForward = ws.jawForward;
        p.tongueOut = ws.tongueOut;

        p.cheekPuffL = Math.max(ws.cheekPuffL, ex.cheekPuff);
        p.cheekPuffR = Math.max(ws.cheekPuffR, ex.cheekPuff);
        p.cheekPuff = Math.max(ws.cheekPuff, ex.cheekPuff);
        p.cheekLiftL = ws.cheekLiftL;
        p.cheekLiftR = ws.cheekLiftR;
        p.cheekBlush = Math.max(ws.cheekBlush, ex.cheekBlush);
      } else {
        const mx = mouseFollow ? pointer.curX : 0;
        const my = mouseFollow ? pointer.curY : 0;
        const talkEnergy = hasStory
          ? director.mouthOpenY
          : hasVoiceFile
          ? voiceFileLip.mouthOpenY
          : hasMic
          ? mic.mouthOpenY
          : 0;
        const talkNod = talkEnergy * Math.sin(now * 0.011) * 3.6;
        const talkTilt = talkEnergy * Math.cos(now * 0.007) * 2.2;

        p.angleX = mx * 19.0 + life.driftX + ex.headYawX;
        p.angleY = -my * 13.5 + life.driftY + ex.headPitchY + talkNod;
        p.angleZ = mx * 5.0 + life.driftZ + ex.headTiltZ + talkTilt;

        p.bodyAngleX = mx * 7.5 + life.driftX * 0.32;
        p.bodyAngleY = -my * 4.2;
        p.bodyAngleZ = mx * 3.5 + life.driftZ * 0.25;
        p.bodyShiftX = mx * 5.0 + life.bodySwayX;
        p.bodyScaleZ = 0;

        p.eyeLOpen = life.blinkFactor * (1 + ex.eyeWide);
        p.eyeROpen = life.blinkFactor * (1 - ex.winkR) * (1 + ex.eyeWide);
        p.eyeWideL = 0;
        p.eyeWideR = 0;
        p.eyeSmileL = ex.eyeSmileL;
        p.eyeSmileR = ex.eyeSmileR;
        p.eyeSquintL = 0;
        p.eyeSquintR = 0;
        p.eyeBallX = Math.max(-1, Math.min(1, mx * 0.78 + life.saccadeX + ex.gazeBiasX));
        p.eyeBallY = Math.max(-1, Math.min(1, my * 0.72 + life.saccadeY + ex.gazeBiasY));
        p.eyeBallLX = p.eyeBallX;
        p.eyeBallLY = p.eyeBallY;
        p.eyeBallRX = p.eyeBallX;
        p.eyeBallRY = p.eyeBallY;
        p.pupilScale = 1.0;

        p.browLY = ex.browLY + talkEnergy * 0.22;
        p.browRY = ex.browRY + talkEnergy * 0.22;
        p.browLAngle = ex.browLAngle;
        p.browRAngle = ex.browRAngle;
        p.browLForm = ex.browLForm;
        p.browRForm = ex.browRForm;
        p.glabellaFurrow = 0;

        p.mouthOpenY = ex.mouthOpen;
        p.mouthForm = ex.mouthForm;
        p.mouthSmile = ex.mouthSmile;
        p.mouthSkewX = ex.mouthSkewX;
        p.mouthAsym = ex.mouthAsym;
        p.mouthShrug = ex.mouthShrug;
        p.mouthUpperUpL = 0;
        p.mouthUpperUpR = 0;
        p.mouthLowerDownL = 0;
        p.mouthLowerDownR = 0;
        p.mouthPucker = Math.max(0, -p.mouthForm * 0.65);
        p.mouthRollUpper = 0;
        p.mouthRollLower = 0;
        p.mouthDimpleL = 0;
        p.mouthDimpleR = 0;
        p.jawShiftX = 0;
        p.jawForward = 0;
        p.tongueOut = 0;
        p.cheekPuff = ex.cheekPuff;
        p.cheekPuffL = ex.cheekPuff;
        p.cheekPuffR = ex.cheekPuff;
        p.cheekLiftL = Math.max(0, ex.mouthSmile * 0.5);
        p.cheekLiftR = Math.max(0, ex.mouthSmile * 0.5);
        p.cheekBlush = ex.cheekBlush;
        p.noseSneer = 0;
        p.noseSneerL = 0;
        p.noseSneerR = 0;
        p.nostrilFlare = 0;
      }

      // Fuse exact Storyboard / Voice Audio File / Mic Lip-Sync
      let activeVoice = p.mouthOpenY;
      if (hasStory) {
        p.mouthOpenY = director.mouthOpenY;
        p.mouthForm = director.mouthForm;
        activeVoice = director.mouthOpenY;
      } else if (hasVoiceFile) {
        p.mouthOpenY = voiceFileLip.mouthOpenY;
        p.mouthForm = voiceFileLip.mouthOpenY > 0.05 ? voiceFileLip.mouthForm : ex.mouthForm;
        activeVoice = voiceFileLip.mouthOpenY;
      } else if (hasMic) {
        activeVoice = mic.mouthOpenY;
        if (webcam.active && hasFace) {
          p.mouthOpenY = mic.mouthOpenY > 0.04 ? mic.mouthOpenY : webcam.state.mouthOpenY * 0.5;
          p.mouthForm =
            mic.mouthOpenY > 0.07
              ? mic.mouthForm * 0.68 + webcam.state.mouthForm * 0.32
              : webcam.state.mouthForm;
        } else {
          p.mouthOpenY = Math.max(ex.mouthOpen, mic.mouthOpenY);
          p.mouthForm = mic.mouthOpenY > 0.07 ? mic.mouthForm : ex.mouthForm;
        }
      }

      p.ledGlow = ledAudioReactive ? 0.22 + life.breath * 0.14 + activeVoice * 0.95 : 0.24;

      for (const def of PARAM_DEFS) {
        const ref = sliderRefs[def.key];
        if (!ref) continue;
        const val = p[def.key];
        ref.input.value = val;
        ref.valSpan.textContent = val.toFixed(2);
      }
    }

    stage.render(dt);
    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
}

initApp();
