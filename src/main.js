import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

import './style.css';
import { LOVE_LANGUAGES } from './languages.js';
import {
  evaluatePetalPoint,
  evaluatePetalNormal,
  createProportionalPetalGeometry,
  createPetalHighlightPatchGeometry,
  evaluateStemPoint,
  evaluateLeafPoint,
  evaluateLeafNormal,
  createProportionalLeafGeometry,
  createLeafHighlightPatchGeometry,
  prepareGridTileAssemblyGeometry,
  prepareChunkAssemblyGeometry,
} from './lilyGeometry.js';
import {
  createDensePetalTypographyTextureAsync,
  createDenseLeafTypographyTexture,
  createDenseTubularTypographyTexture,
  createHighlightPhraseTexture,
  createSoftGlowTexture,
  createSwirlPhraseAtlasTexture,
  yieldToFrame,
} from './textTexture.js';

// --- Minimal Silky-Smooth 0-100% Loading DOM ---
const loadingOverlay = document.getElementById('loading-overlay');
const loadingPercentEl = document.getElementById('loading-percent');
const loadingRingEl = document.getElementById('loading-ring-progress');

const RING_CIRCUMFERENCE = 2 * Math.PI * 56; // 351.86
let targetLoadingPercent = 0;
let displayedLoadingPercent = 0;
let loadingAnimActive = true;

function updateLoadingUI(percent) {
  targetLoadingPercent = Math.max(targetLoadingPercent, Math.min(100, percent));
}

function tickLoadingRing() {
  if (!loadingAnimActive) return;

  const diff = targetLoadingPercent - displayedLoadingPercent;
  if (diff > 0.05) {
    // Smooth eased glide toward real asset progress so the counter never jumps abruptly
    displayedLoadingPercent = Math.min(
      targetLoadingPercent,
      displayedLoadingPercent + Math.max(0.35, diff * 0.16)
    );
  } else {
    displayedLoadingPercent = targetLoadingPercent;
  }

  const shownInt = Math.min(100, Math.round(displayedLoadingPercent));
  loadingPercentEl.textContent = String(shownInt);
  const offset = RING_CIRCUMFERENCE * (1 - displayedLoadingPercent / 100);
  loadingRingEl.style.strokeDashoffset = offset.toFixed(2);

  requestAnimationFrame(tickLoadingRing);
}
requestAnimationFrame(tickLoadingRing);

function waitForSmooth100() {
  return new Promise((resolve) => {
    function check() {
      if (displayedLoadingPercent >= 99.6) {
        displayedLoadingPercent = 100;
        loadingPercentEl.textContent = '100';
        loadingRingEl.style.strokeDashoffset = '0';
        loadingAnimActive = false;
        resolve();
      } else {
        requestAnimationFrame(check);
      }
    }
    check();
  });
}

// --- HUD DOM Elements ---
const canvas = document.getElementById('scene-canvas');
const phraseCard = document.getElementById('phrase-card');
const cardRegion = document.getElementById('card-region');
const cardText = document.getElementById('card-text');
const cardRoman = document.getElementById('card-roman');
const cardLang = document.getElementById('card-lang');
const cardCloseBtn = document.getElementById('card-close-btn');

const btnScrollMode = document.getElementById('btn-scroll-mode');
const scrollModeLabel = document.getElementById('scroll-mode-label');
const btnGlowMode = document.getElementById('btn-glow-mode');
const glowModeLabel = document.getElementById('glow-mode-label');
const btnAutoRotate = document.getElementById('btn-autorotate');
const btnZoomIn = document.getElementById('btn-zoom-in');
const btnZoomOut = document.getElementById('btn-zoom-out');
const btnReplay = document.getElementById('btn-replay');
const btnReset = document.getElementById('btn-reset');

const hudSearchEl = document.getElementById('hud-search');
const mobileSearchToggle = document.getElementById('mobile-search-toggle');
const searchInput = document.getElementById('lang-search-input');
const searchClearBtn = document.getElementById('search-clear-btn');
const searchResultsEl = document.getElementById('search-results');

// Mobile / Touch Detection for optimal gesture & portrait framing (keep FULL HD on mobile!)
const isTouchDevice = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
const isMobile = isTouchDevice || window.innerWidth < 768;
const TEXTURE_SCALE = 1.0; // Full 1280x2400 HD on both desktop and mobile!

// --- Scene, Camera & Renderer ---
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x030c22, 0.016);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.08, 120);

function getDefaultCameraPose() {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  // Pull camera gracefully back on narrow portrait phone screens so all 6 petals fit cleanly!
  const portraitScale = aspect < 0.9 ? Math.min(1.56, 0.92 / aspect) : 1.0;
  return {
    pos: new THREE.Vector3(0.35 * portraitScale, 5.1 * portraitScale, 9.6 * portraitScale),
    target: new THREE.Vector3(0, aspect < 0.9 ? 0.28 : 0.72, 0.2),
  };
}

const initialPose = getDefaultCameraPose();
camera.position.copy(initialPose.pos);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(pixelRatio);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

// Multisampled HD RenderTarget so Bloom + Post-Processing stays razor-sharp on mobile Retina screens!
const renderTarget = new THREE.WebGLRenderTarget(
  Math.round(window.innerWidth * pixelRatio),
  Math.round(window.innerHeight * pixelRatio),
  {
    type: THREE.HalfFloatType,
    samples: 4,
  }
);
const composer = new EffectComposer(renderer, renderTarget);
composer.setPixelRatio(pixelRatio);
composer.setSize(window.innerWidth, window.innerHeight);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.22,
  0.42,
  0.86
);
composer.addPass(bloomPass);

// --- OrbitControls (Native 1-finger Rotate + 2-finger Pinch-Zoom & Pan on Mobile!) ---
const controls = new OrbitControls(camera, canvas);
controls.target.copy(initialPose.target);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.enablePan = true;
controls.screenSpacePanning = true;
controls.enableZoom = true; // Enables smooth native 2-finger pinch-to-zoom on mobile!
controls.touches = {
  ONE: THREE.TOUCH.ROTATE,
  TWO: THREE.TOUCH.DOLLY_PAN,
};
controls.minDistance = 1.5;
controls.maxDistance = 28;
controls.maxPolarAngle = Math.PI * 0.92;
controls.minPolarAngle = 0.1;
controls.rotateSpeed = isMobile ? 0.65 : 0.72;
controls.panSpeed = isMobile ? 0.75 : 0.85;
controls.zoomSpeed = 0.9;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.42;

// --- Botanical Studio Lighting ---
const hemiLight = new THREE.HemisphereLight(0xf8fbff, 0x162b5c, 1.48);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xffffff, 1.62);
keyLight.position.set(6, 12, 8);
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.15);
rimLight.position.set(-7, 6, -9);
scene.add(rimLight);

const underFill = new THREE.DirectionalLight(0x60a5fa, 0.7);
underFill.position.set(2, -8, 4);
scene.add(underFill);

const heartGlowLight = new THREE.PointLight(0xeef6ff, 2.3, 13, 1.5);
heartGlowLight.position.set(0, 1.4, 0.25);
scene.add(heartGlowLight);

// --- Root Lily Group & Gracefully Tilted Bloom Head ---
const lilyRoot = new THREE.Group();
scene.add(lilyRoot);

// Gentle natural botanical nod (~13°) so the blooming star-lily faces gracefully outward like a real lily!
const bloomGroup = new THREE.Group();
bloomGroup.rotation.x = 0.22;
lilyRoot.add(bloomGroup);

const interactiveMeshes = [];
const petalMaterials = [];
const otherFlowerMaterials = [];
const primaryHitboxByLang = new Map();
let uniqueSearchEntries = [];
let ambientStars = null;

// --- GPU Scattered-Words -> Solid Lily Formation Shader Engine ---
// uAssemble: 0.0 = all phrase tiles scattered widely in 3D space -> 1.0 = seamlessly fused solid lily!
const assemblyUniform = { value: 0.0 };
let assemblyActive = false;
let assemblyStartTime = 0;
const ASSEMBLY_DURATION_MS = 4100;

function applyAssemblyShader(material) {
  material.customProgramCacheKey = () => 'lily-assemble-v1';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uAssemble = assemblyUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uAssemble;
        attribute vec3 aTileCenter;
        attribute vec3 aScatterPos;
        attribute vec3 aScatterAxis;
        attribute vec3 aAnimParams;

        vec3 rotateAroundAxis(vec3 v, vec3 axis, float angle) {
          float c = cos(angle);
          float s = sin(angle);
          return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
        }`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float asmDelay = aAnimParams.x;
        float asmLocalT = clamp((uAssemble - asmDelay) / max(0.001, 1.0 - asmDelay), 0.0, 1.0);
        float asmInv = 1.0 - asmLocalT;
        float asmEase = 1.0 - asmInv * asmInv * asmInv * asmInv * asmInv;
        float asmScatter = 1.0 - asmEase;

        if (asmScatter > 0.0001) {
          vec3 asmLocalOff = transformed - aTileCenter;
          asmLocalOff = rotateAroundAxis(asmLocalOff, aScatterAxis, aAnimParams.z * asmScatter);
          asmLocalOff *= (1.0 + 0.42 * asmScatter);

          vec3 asmCenter = mix(aTileCenter, aScatterPos, asmScatter);
          float asmSwirl = aAnimParams.y * asmScatter * asmScatter;
          float asmCs = cos(asmSwirl);
          float asmSn = sin(asmSwirl);
          asmCenter = vec3(
            asmCenter.x * asmCs - asmCenter.z * asmSn,
            asmCenter.y + sin(asmScatter * 3.14159265) * 1.15,
            asmCenter.x * asmSn + asmCenter.z * asmCs
          );

          transformed = asmCenter + asmLocalOff;
        }`
      );
  };
}

// --- Soaring Hero "I Love You" Phrase Swarm (makes scattered phrases unmistakably readable mid-flight!) ---
let swirlHeroGroup = null;
const swirlHeroItems = [];

function buildHeroSwirlPhrases() {
  const { texture, cols, rows } = createSwirlPhraseAtlasTexture(LOVE_LANGUAGES);
  swirlHeroGroup = new THREE.Group();
  lilyRoot.add(swirlHeroGroup);

  const count = 110;
  const totalCells = cols * rows;

  for (let i = 0; i < count; i++) {
    const cellIdx = i % totalCells;
    const col = cellIdx % cols;
    const row = Math.floor(cellIdx / cols);

    const planeGeo = new THREE.PlaneGeometry(1.45, 0.36);
    const uvAttr = planeGeo.getAttribute('uv');
    const u0 = col / cols;
    const u1 = (col + 1) / cols;
    // Flip Y for canvas top-down row order
    const v1 = 1 - row / rows;
    const v0 = 1 - (row + 1) / rows;
    uvAttr.setXY(0, u0, v1);
    uvAttr.setXY(1, u1, v1);
    uvAttr.setXY(2, u0, v0);
    uvAttr.setXY(3, u1, v0);
    uvAttr.needsUpdate = true;

    const mat = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const mesh = new THREE.Mesh(planeGeo, mat);
    mesh.frustumCulled = false;

    // Destination right inside one of the 6 lily petals
    const pIdx = i % 6;
    const isOuter = pIdx % 2 === 1;
    const uTarget = ((i * 37) % 100) / 50 - 1;
    const vTarget = 0.14 + (((i * 53) % 100) / 100) * 0.78;
    const destPos = evaluatePetalPoint(uTarget * 0.85, vTarget, isOuter, pIdx, 0.05);
    destPos.applyAxisAngle(new THREE.Vector3(1, 0, 0), 0.22);

    // Wide scattered cosmic start position swirling around viewer
    const radius = 6.2 + ((i * 71) % 100) / 100 * 10.5;
    const theta = (i / count) * Math.PI * 2 * 3.7;
    const phi = Math.acos(2 * (((i * 29) % 100) / 100) - 1);
    const startPos = new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta) * radius,
      Math.cos(phi) * radius * 0.78 + 1.4,
      Math.sin(phi) * Math.sin(theta) * radius
    );

    const startRot = new THREE.Euler(
      (((i * 19) % 100) / 100 - 0.5) * 2.2,
      (((i * 43) % 100) / 100 - 0.5) * 3.1,
      (((i * 61) % 100) / 100 - 0.5) * 1.4
    );

    swirlHeroGroup.add(mesh);
    swirlHeroItems.push({
      mesh,
      mat,
      startPos,
      destPos,
      startRot,
      delay: (((i * 17) % 100) / 100) * 0.22,
      swirl: (i % 2 === 0 ? 1 : -1) * (1.3 + (((i * 31) % 100) / 100) * 1.8),
      baseScale: 0.78 + (((i * 13) % 100) / 100) * 0.72,
    });
  }
}

function updateHeroSwirlPhrases(progress) {
  if (!swirlHeroGroup) return;
  if (progress >= 0.97) {
    swirlHeroGroup.visible = false;
    return;
  }
  swirlHeroGroup.visible = true;

  for (const item of swirlHeroItems) {
    const localT = THREE.MathUtils.clamp((progress - item.delay) / Math.max(0.01, 0.92 - item.delay), 0, 1);
    const inv = 1 - localT;
    const ease = 1 - inv * inv * inv * inv;
    const scatter = 1 - ease;

    // Spiral inward from cosmic startPos -> lily petal destPos
    const x = THREE.MathUtils.lerp(item.destPos.x, item.startPos.x, scatter);
    const y = THREE.MathUtils.lerp(item.destPos.y, item.startPos.y, scatter) + Math.sin(scatter * Math.PI) * 0.9;
    const z = THREE.MathUtils.lerp(item.destPos.z, item.startPos.z, scatter);

    const swirl = item.swirl * scatter * scatter;
    const cs = Math.cos(swirl);
    const sn = Math.sin(swirl);

    item.mesh.position.set(x * cs - z * sn, y, x * sn + z * cs);
    item.mesh.rotation.set(
      item.startRot.x * scatter,
      item.startRot.y * scatter + swirl * 0.5,
      item.startRot.z * scatter
    );

    const scale = item.baseScale * (0.35 + 0.85 * scatter);
    item.mesh.scale.setScalar(scale);

    // Smoothly dissolve right as each soaring phrase merges into the solid petal tapestry!
    const fadeOut = 1 - THREE.MathUtils.smoothstep(localT, 0.62, 0.96);
    const fadeIn = THREE.MathUtils.smoothstep(progress, 0.0, 0.06);
    item.mat.opacity = 0.95 * fadeOut * fadeIn;
  }
}

function startFormationAnimation() {
  selectedHitbox = null;
  hoveredHitbox = null;
  updateCardAndHighlight();
  cancelCameraAnim();

  velAzimuth = 0;
  velVerticalY = 0;
  velPolar = 0;
  velZoom = 0;

  // Position camera slightly wider for an awe-inspiring view of the swirling galaxy of phrases,
  // then glide gracefully inward as the 681-language lily blooms together!
  const pose = getDefaultCameraPose();
  const wideStartPos = pose.pos.clone().multiplyScalar(1.22);
  wideStartPos.y += 0.9;
  camera.position.copy(wideStartPos);
  controls.target.copy(pose.target);
  controls.update();

  assemblyUniform.value = 0.0;
  assemblyActive = true;
  assemblyStartTime = performance.now();
  updateHeroSwirlPhrases(0.0);

  // Smooth camera glide-in synced with the lily assembly
  startCameraFlyTo(pose.pos, pose.target, ASSEMBLY_DURATION_MS * 0.92);
}

function scoreHitboxVisibility(hb) {
  const vMid = (hb.vMin + hb.vMax) * 0.5;
  const uSpan = hb.uMax - hb.uMin;
  // Prefer wide, open mid-belly (v ~ 0.48), inner petals, and generous horizontal width
  const bellyScore = 1 - Math.min(1, Math.abs(vMid - 0.48) * 2.1);
  const innerBonus = hb.isOuter ? 0.0 : 0.35;
  const widthBonus = Math.min(0.4, uSpan * 0.5);
  return bellyScore + innerBonus + widthBonus;
}

// --- 1. Async Builder: 6 Refined Ultra-Dense Photo-Matched Pure-Typography Petals ---
async function buildUltraDenseTextPetalsAsync() {
  let langCursor = 0;

  for (let pIdx = 0; pIdx < 6; pIdx++) {
    const isOuter = pIdx % 2 === 1;
    const basePct = 10 + pIdx * 10; // 10% -> 70%

    updateLoadingUI(basePct);
    await yieldToFrame();

    const { texture, hitboxes, nextCursor } = await createDensePetalTypographyTextureAsync(
      pIdx,
      isOuter,
      LOVE_LANGUAGES,
      langCursor,
      (layerFrac) => {
        updateLoadingUI(basePct + layerFrac * 9.5);
      },
      TEXTURE_SCALE
    );

    langCursor = nextCursor;

    const rawGeo = createProportionalPetalGeometry(isOuter, pIdx, 44, 68);
    const geo = prepareGridTileAssemblyGeometry(rawGeo, 44, 68, {
      tileQuadsU: 4,
      tileQuadsV: 3,
      delayBase: isOuter ? 0.12 : 0.04,
      delaySpan: 0.28,
      scatterRadiusMin: 7.5,
      scatterRadiusMax: 16.5,
      seedOffset: pIdx + 1,
    });
    rawGeo.dispose();

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      emissiveMap: texture,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.72,
      roughness: 0.34,
      metalness: 0.04,
      transparent: true,
      alphaTest: 0.08,
      depthWrite: true,
      side: THREE.DoubleSide,
    });
    applyAssemblyShader(mat);

    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    const taggedHitboxes = hitboxes.map((hb) => ({
      ...hb,
      kind: 'petal',
      partLabel: `Kelopak ${pIdx + 1}`,
      targetMat: mat,
    }));
    mesh.userData = {
      kind: 'petal',
      petalIndex: pIdx,
      isOuter,
      hitboxes: taggedHitboxes,
      partLabel: `Kelopak ${pIdx + 1}`,
    };
    bloomGroup.add(mesh);

    interactiveMeshes.push(mesh);
    petalMaterials.push(mat);

    for (const hb of taggedHitboxes) {
      const existing = primaryHitboxByLang.get(hb.data.lang);
      if (!existing || scoreHitboxVisibility(hb) > scoreHitboxVisibility(existing)) {
        primaryHitboxByLang.set(hb.data.lang, hb);
      }
    }

    updateLoadingUI(basePct + 10);
    await yieldToFrame();
  }

  uniqueSearchEntries = Array.from(primaryHitboxByLang.values());
  return langCursor;
}

// --- 2. Async Builder: Delicate Slender White Pistil, 6 Arched Stamens & Refined Dark Anthers ---
async function buildUltraDenseTextStamensAndPistilAsync() {
  updateLoadingUI(73);
  await yieldToFrame();

  const centerGroup = new THREE.Group();
  bloomGroup.add(centerGroup);

  const { texture: stamenTex, hitboxes: stamenHitboxes } = createDenseTubularTypographyTexture(
    LOVE_LANGUAGES,
    'stamen'
  );
  stamenTex.repeat.set(3, 1);

  const stamenMat = new THREE.MeshStandardMaterial({
    map: stamenTex,
    emissiveMap: stamenTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.88,
    roughness: 0.28,
    transparent: true,
    alphaTest: 0.08,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
  applyAssemblyShader(stamenMat);

  const { texture: antherTex, hitboxes: antherHitboxes } = createDenseTubularTypographyTexture(
    LOVE_LANGUAGES,
    'anther'
  );
  antherTex.repeat.set(1.5, 1);

  const antherMat = new THREE.MeshStandardMaterial({
    map: antherTex,
    emissiveMap: antherTex,
    emissive: new THREE.Color(0x93b4f5),
    emissiveIntensity: 0.24,
    roughness: 0.45,
    transparent: true,
    alphaTest: 0.08,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
  applyAssemblyShader(antherMat);

  otherFlowerMaterials.push(
    { mat: stamenMat, baseEmissive: 0.88 },
    { mat: antherMat, baseEmissive: 0.24 }
  );

  // Delicate slender central Pistil rising gracefully from the throat
  const pistilCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.08, 0),
    new THREE.Vector3(0.03, 0.95, 0.04),
    new THREE.Vector3(-0.02, 1.85, 0.10),
    new THREE.Vector3(0.03, 2.75, 0.16),
  ]);
  const rawPistilGeo = new THREE.TubeGeometry(pistilCurve, 32, 0.046, 12, false);
  const pistilGeo = prepareChunkAssemblyGeometry(rawPistilGeo, {
    trianglesPerChunk: 14,
    delayBase: 0.02,
    delaySpan: 0.2,
    seedOffset: 201,
  });
  rawPistilGeo.dispose();
  const pistilMesh = new THREE.Mesh(pistilGeo, stamenMat);
  pistilMesh.frustumCulled = false;
  pistilMesh.userData = {
    kind: 'tube',
    hitboxes: stamenHitboxes,
    repeatX: 3,
    repeatY: 1,
    partLabel: 'Putik',
    targetMat: stamenMat,
  };
  centerGroup.add(pistilMesh);
  interactiveMeshes.push(pistilMesh);

  // Refined dark-velvet 3-lobed Stigma crown
  const stigmaTop = pistilCurve.getPoint(1);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const rawLobeGeo = new THREE.SphereGeometry(0.075, 14, 14);
    const lobeGeo = prepareChunkAssemblyGeometry(rawLobeGeo, {
      trianglesPerChunk: 18,
      delayBase: 0.14,
      delaySpan: 0.16,
      seedOffset: 210 + i,
    });
    rawLobeGeo.dispose();
    const lobe = new THREE.Mesh(lobeGeo, antherMat);
    lobe.frustumCulled = false;
    lobe.scale.set(1.12, 0.82, 1.12);
    lobe.position.set(stigmaTop.x + Math.cos(a) * 0.045, stigmaTop.y + 0.025, stigmaTop.z + Math.sin(a) * 0.045);
    lobe.userData = {
      kind: 'tube',
      hitboxes: antherHitboxes,
      repeatX: 1.5,
      repeatY: 1,
      partLabel: 'Kepala Putik',
      targetMat: antherMat,
    };
    centerGroup.add(lobe);
    interactiveMeshes.push(lobe);
  }

  // 6 Slender, Gracefully Arched White Stamens + Small Tilted Dark-Indigo Anthers
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI * 2) / 6 + Math.PI / 6;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const heightVar = i % 2 === 0 ? 2.42 : 2.18;
    const spread = i % 2 === 0 ? 1.16 : 0.98;

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cosA * 0.07, 0.12, sinA * 0.07),
      new THREE.Vector3(cosA * 0.28, heightVar * 0.44, sinA * 0.28),
      new THREE.Vector3(cosA * (spread * 0.78), heightVar * 0.84, sinA * (spread * 0.78)),
      new THREE.Vector3(cosA * spread, heightVar, sinA * spread),
    ]);

    const rawFilGeo = new THREE.TubeGeometry(curve, 26, 0.028, 10, false);
    const filGeo = prepareChunkAssemblyGeometry(rawFilGeo, {
      trianglesPerChunk: 14,
      delayBase: 0.06,
      delaySpan: 0.2,
      seedOffset: 220 + i,
    });
    rawFilGeo.dispose();
    const filMesh = new THREE.Mesh(filGeo, stamenMat);
    filMesh.frustumCulled = false;
    filMesh.userData = {
      kind: 'tube',
      hitboxes: stamenHitboxes,
      repeatX: 3,
      repeatY: 1,
      partLabel: `Benang Sari ${i + 1}`,
      targetMat: stamenMat,
    };
    centerGroup.add(filMesh);
    interactiveMeshes.push(filMesh);

    const tip = curve.getPoint(1);
    const rawAntherGeo = new THREE.CapsuleGeometry(0.068, 0.28, 10, 14);
    const antherGeo = prepareChunkAssemblyGeometry(rawAntherGeo, {
      trianglesPerChunk: 22,
      delayBase: 0.15,
      delaySpan: 0.16,
      seedOffset: 240 + i,
    });
    rawAntherGeo.dispose();
    const anther = new THREE.Mesh(antherGeo, antherMat);
    anther.frustumCulled = false;
    anther.position.copy(tip);
    anther.rotation.set(0.32, -angle, Math.PI * 0.42);
    anther.userData = {
      kind: 'tube',
      hitboxes: antherHitboxes,
      repeatX: 1.5,
      repeatY: 1,
      partLabel: `Kepala Sari ${i + 1}`,
      targetMat: antherMat,
    };
    centerGroup.add(anther);
    interactiveMeshes.push(anther);
  }

  updateLoadingUI(80);
  await yieldToFrame();
}

// --- 3. Async Builder: Slender Curved Stem, Smooth Receptacle & 6 Sleek Spiraling Leaves ---
async function buildUltraDenseTextStemAndLeavesAsync(startCursor) {
  const stemGroup = new THREE.Group();
  lilyRoot.add(stemGroup);

  const stemPts = [];
  for (let i = 0; i <= 40; i++) {
    stemPts.push(evaluateStemPoint(i / 40));
  }
  const stemCurve = new THREE.CatmullRomCurve3(stemPts);

  const { texture: stemTex, hitboxes: stemHitboxes } = createDenseTubularTypographyTexture(
    LOVE_LANGUAGES,
    'stem'
  );
  stemTex.repeat.set(5, 1.5);

  const stemMat = new THREE.MeshStandardMaterial({
    map: stemTex,
    emissiveMap: stemTex,
    emissive: new THREE.Color(0xffffff),
    emissiveIntensity: 0.62,
    roughness: 0.4,
    transparent: true,
    alphaTest: 0.08,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
  applyAssemblyShader(stemMat);
  otherFlowerMaterials.push({ mat: stemMat, baseEmissive: 0.62 });

  // Slender graceful stem (100% clickable + swirls into place!)
  const rawStemGeo = new THREE.TubeGeometry(stemCurve, 48, 0.105, 14, false);
  const stemGeo = prepareChunkAssemblyGeometry(rawStemGeo, {
    trianglesPerChunk: 14,
    delayBase: 0.0,
    delaySpan: 0.18,
    seedOffset: 301,
  });
  rawStemGeo.dispose();
  const stemMesh = new THREE.Mesh(stemGeo, stemMat);
  stemMesh.frustumCulled = false;
  stemMesh.userData = {
    kind: 'tube',
    hitboxes: stemHitboxes,
    repeatX: 5,
    repeatY: 1.5,
    partLabel: 'Tangkai',
    targetMat: stemMat,
  };
  stemGroup.add(stemMesh);
  interactiveMeshes.push(stemMesh);

  // Subtle calyx receptacle seamlessly uniting the tilted bloom base & stem
  const rawCalyxGeo = new THREE.CylinderGeometry(0.24, 0.11, 0.42, 16, 1, true);
  const calyxGeo = prepareChunkAssemblyGeometry(rawCalyxGeo, {
    trianglesPerChunk: 8,
    delayBase: 0.02,
    delaySpan: 0.14,
    seedOffset: 309,
  });
  rawCalyxGeo.dispose();
  const calyxMesh = new THREE.Mesh(calyxGeo, stemMat);
  calyxMesh.frustumCulled = false;
  calyxMesh.position.set(0, -0.1, 0);
  calyxMesh.userData = {
    kind: 'tube',
    hitboxes: stemHitboxes,
    repeatX: 5,
    repeatY: 1.5,
    partLabel: 'Pangkal Tangkai',
    targetMat: stemMat,
  };
  bloomGroup.add(calyxMesh);
  interactiveMeshes.push(calyxMesh);

  updateLoadingUI(83);
  await yieldToFrame();

  // 6 Sleek, Harmoniously Proportioned Spiraling Lily Leaves (all 100% clickable + swirl into place!)
  const leafConfigs = [
    { stemT: 0.20, angle: 0.45, length: 2.85, maxHalfWidth: 0.42, droop: 0.92 },
    { stemT: 0.32, angle: 2.25, length: 3.25, maxHalfWidth: 0.46, droop: 1.08 },
    { stemT: 0.45, angle: 4.05, length: 3.15, maxHalfWidth: 0.45, droop: 1.12 },
    { stemT: 0.58, angle: 5.55, length: 2.95, maxHalfWidth: 0.42, droop: 1.08 },
    { stemT: 0.70, angle: 1.30, length: 2.65, maxHalfWidth: 0.38, droop: 1.00 },
    { stemT: 0.82, angle: 3.10, length: 2.25, maxHalfWidth: 0.34, droop: 0.92 },
  ];

  let cursor = startCursor;
  for (let idx = 0; idx < leafConfigs.length; idx++) {
    const cfg = leafConfigs[idx];
    const { texture, hitboxes: leafHitboxes, nextCursor } = createDenseLeafTypographyTexture(
      idx,
      LOVE_LANGUAGES,
      cursor,
      TEXTURE_SCALE
    );
    cursor = nextCursor;

    const rawLeafGeo = createProportionalLeafGeometry(cfg, 18, 40);
    const geo = prepareGridTileAssemblyGeometry(rawLeafGeo, 18, 40, {
      tileQuadsU: 3,
      tileQuadsV: 4,
      delayBase: 0.08 + idx * 0.02,
      delaySpan: 0.24,
      scatterRadiusMin: 7.0,
      scatterRadiusMax: 15.0,
      seedOffset: 400 + idx,
    });
    rawLeafGeo.dispose();

    const mat = new THREE.MeshStandardMaterial({
      map: texture,
      emissiveMap: texture,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.64,
      roughness: 0.38,
      transparent: true,
      alphaTest: 0.08,
      depthWrite: true,
      side: THREE.DoubleSide,
    });
    applyAssemblyShader(mat);
    otherFlowerMaterials.push({ mat, baseEmissive: 0.64 });

    const taggedLeafHitboxes = leafHitboxes.map((hb) => ({
      ...hb,
      kind: 'leaf',
      leafConfig: cfg,
      partLabel: `Daun ${idx + 1}`,
      targetMat: mat,
    }));

    const leafMesh = new THREE.Mesh(geo, mat);
    leafMesh.frustumCulled = false;
    leafMesh.userData = {
      kind: 'leaf',
      leafIndex: idx,
      leafConfig: cfg,
      hitboxes: taggedLeafHitboxes,
      partLabel: `Daun ${idx + 1}`,
    };
    stemGroup.add(leafMesh);
    interactiveMeshes.push(leafMesh);

    updateLoadingUI(84 + ((idx + 1) / leafConfigs.length) * 10);
    await yieldToFrame();
  }
}

// --- 4. Subtle Ambient Blue & White Starlight Backdrop ---
function buildAmbientStars() {
  const count = 220;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const c1 = new THREE.Color('#ffffff');
  const c2 = new THREE.Color('#60a5fa');
  const c3 = new THREE.Color('#bae6fd');
  const tmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const r = 8.5 + Math.random() * 22;
    const theta = Math.random() * Math.PI * 2;
    const y = (Math.random() - 0.5) * 20;
    positions[i * 3] = Math.cos(theta) * r;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = Math.sin(theta) * r;

    const pick = Math.random();
    tmp.copy(pick < 0.4 ? c1 : pick < 0.75 ? c2 : c3);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 0.18,
    map: createSoftGlowTexture(),
    vertexColors: true,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const stars = new THREE.Points(geo, mat);
  scene.add(stars);
  return stars;
}

// --- Dynamic 3D Highlight Callout Pill & Pulsing Beacon (works on Petals, Leaves, Stem & Stamens!) ---
let highlightGroup = null;
let highlightParent = null;
let highlightBeacon = null;
let lastHighlightKey = '';

function setHighlightPatch(hitbox, isLocked = false) {
  const key = hitbox
    ? `${hitbox.kind}_${hitbox.partLabel}_${hitbox.uvXMin.toFixed(4)}_${hitbox.uvYMin.toFixed(4)}_${isLocked ? 1 : 0}`
    : '';
  if (key === lastHighlightKey) return;
  lastHighlightKey = key;

  if (highlightGroup && highlightParent) {
    highlightParent.remove(highlightGroup);
    highlightGroup.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (obj.material.map) obj.material.map.dispose();
        obj.material.dispose();
      }
    });
    highlightGroup = null;
    highlightParent = null;
    highlightBeacon = null;
  }
  if (!hitbox) return;

  highlightGroup = new THREE.Group();
  const tex = createHighlightPhraseTexture(hitbox.data.text, hitbox.data.lang, isLocked);

  if (hitbox.kind === 'petal') {
    highlightParent = bloomGroup;
    highlightParent.add(highlightGroup);

    const uMid = (hitbox.uMin + hitbox.uMax) * 0.5;
    const vMid = (hitbox.vMin + hitbox.vMax) * 0.5;
    const minHalfU = isLocked ? 0.34 : 0.22;
    const minHalfV = isLocked ? 0.056 : 0.032;

    const halfU = Math.max(minHalfU, (hitbox.uMax - hitbox.uMin) * 0.62);
    const halfV = Math.max(minHalfV, (hitbox.vMax - hitbox.vMin) * 0.95);

    const uMin = Math.max(-0.98, uMid - halfU);
    const uMax = Math.min(0.98, uMid + halfU);
    const vMin = Math.max(0.03, vMid - halfV);
    const vMax = Math.min(0.97, vMid + halfV);

    const geo = createPetalHighlightPatchGeometry(
      hitbox.isOuter,
      hitbox.petalIndex,
      uMin,
      uMax,
      vMin,
      vMax,
      isLocked ? 0.085 : 0.055
    );
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 1.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: !isLocked,
    });
    const pillMesh = new THREE.Mesh(geo, mat);
    pillMesh.renderOrder = isLocked ? 25 : 12;
    highlightGroup.add(pillMesh);

    if (isLocked) {
      const centerPt = evaluatePetalPoint(uMid, vMid, hitbox.isOuter, hitbox.petalIndex, 0.05);
      addBeaconAt(centerPt);
    }
  } else if (hitbox.kind === 'leaf') {
    highlightParent = lilyRoot;
    highlightParent.add(highlightGroup);

    const uMid = (hitbox.uMin + hitbox.uMax) * 0.5;
    const vMid = (hitbox.vMin + hitbox.vMax) * 0.5;
    const halfU = Math.max(isLocked ? 0.48 : 0.34, (hitbox.uMax - hitbox.uMin) * 0.72);
    const halfV = Math.max(isLocked ? 0.07 : 0.045, (hitbox.vMax - hitbox.vMin) * 1.1);

    const uMin = Math.max(-0.98, uMid - halfU);
    const uMax = Math.min(0.98, uMid + halfU);
    const vMin = Math.max(0.04, vMid - halfV);
    const vMax = Math.min(0.96, vMid + halfV);

    const geo = createLeafHighlightPatchGeometry(
      hitbox.leafConfig,
      uMin,
      uMax,
      vMin,
      vMax,
      isLocked ? 0.08 : 0.05
    );
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 1.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: !isLocked,
    });
    const pillMesh = new THREE.Mesh(geo, mat);
    pillMesh.renderOrder = isLocked ? 25 : 12;
    highlightGroup.add(pillMesh);

    if (isLocked) {
      const centerPt = evaluateLeafPoint(uMid, vMid, hitbox.leafConfig, 0.05);
      addBeaconAt(centerPt);
    }
  } else if (hitbox.kind === 'tube' && hitbox.localPos) {
    // Crisp camera-facing 3D callout pill sprite anchored right on the clicked stem/stamen/pistil spot!
    highlightParent = lilyRoot;
    highlightParent.add(highlightGroup);

    const spriteMat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
      depthTest: !isLocked,
    });
    const pillSprite = new THREE.Sprite(spriteMat);
    pillSprite.position.copy(hitbox.localPos);
    const wScale = isLocked ? 1.55 : 1.05;
    pillSprite.scale.set(wScale, wScale * (200 / 768), 1);
    pillSprite.renderOrder = isLocked ? 25 : 14;
    highlightGroup.add(pillSprite);

    if (isLocked) {
      addBeaconAt(hitbox.localPos);
    }
  }
}

function addBeaconAt(pos) {
  const beaconMat = new THREE.SpriteMaterial({
    map: createSoftGlowTexture(),
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  });
  highlightBeacon = new THREE.Sprite(beaconMat);
  highlightBeacon.position.copy(pos);
  highlightBeacon.scale.set(1.5, 1.5, 1);
  highlightBeacon.renderOrder = 22;
  highlightGroup.add(highlightBeacon);
}

// --- Interactive Scroll & Glide Engine (Vertical + Horizontal Scroll + Zoom) ---
let scrollMode = 'explore';
let glowEnabled = true;

let velAzimuth = 0;
let velVerticalY = 0;
let velPolar = 0;
let velZoom = 0;
let cameraAnim = null;

function startCameraFlyTo(targetCamPos, targetLookAt, durationMs = 1050) {
  cameraAnim = {
    startTime: performance.now(),
    duration: durationMs,
    fromPos: camera.position.clone(),
    toPos: targetCamPos.clone(),
    fromTarget: controls.target.clone(),
    toTarget: targetLookAt.clone(),
  };
}

function cancelCameraAnim() {
  cameraAnim = null;
}

function pauseAutoRotateOnInteract() {
  if (controls.autoRotate) {
    controls.autoRotate = false;
    btnAutoRotate.classList.remove('active');
  }
}

controls.addEventListener('start', () => {
  cancelCameraAnim();
  pauseAutoRotateOnInteract();
});

// Desktop wheel handler on capture phase so it overrides OrbitControls' wheel
// while preserving native 2-finger pinch-to-zoom & pan on mobile touchscreens!
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    cancelCameraAnim();
    pauseAutoRotateOnInteract();

    const scale = e.deltaMode === 1 ? 26 : e.deltaMode === 2 ? 320 : 1;
    const dx = e.deltaX * scale;
    const dy = e.deltaY * scale;

    if (e.ctrlKey || e.metaKey) {
      velZoom += dy * 0.0085;
      return;
    }

    if (scrollMode === 'explore') {
      if (e.shiftKey && Math.abs(dx) < 1) {
        velAzimuth += dy * 0.00075;
      } else {
        velAzimuth += dx * 0.00078;
        velVerticalY -= dy * 0.0024;
        velPolar += dy * 0.00024;
      }
    } else {
      velZoom += dy * 0.0042;
      velAzimuth += dx * 0.00075;
    }
  },
  { capture: true, passive: false }
);

window.addEventListener('keydown', (e) => {
  if (document.activeElement === searchInput) return;

  if (e.key === 'ArrowRight') {
    cancelCameraAnim();
    pauseAutoRotateOnInteract();
    velAzimuth += 0.045;
  } else if (e.key === 'ArrowLeft') {
    cancelCameraAnim();
    pauseAutoRotateOnInteract();
    velAzimuth -= 0.045;
  } else if (e.key === 'ArrowDown') {
    cancelCameraAnim();
    pauseAutoRotateOnInteract();
    velVerticalY -= 0.16;
    velPolar += 0.015;
  } else if (e.key === 'ArrowUp') {
    cancelCameraAnim();
    pauseAutoRotateOnInteract();
    velVerticalY += 0.16;
    velPolar -= 0.015;
  } else if (e.key === '+' || e.key === '=') {
    cancelCameraAnim();
    velZoom -= 0.45;
  } else if (e.key === '-' || e.key === '_') {
    cancelCameraAnim();
    velZoom += 0.45;
  } else if (e.key === 'r' || e.key === 'R') {
    resetCamera();
  } else if (e.key === 'Escape' && selectedHitbox) {
    selectedHitbox = null;
    updateCardAndHighlight();
  }
});

// --- UV Raycasting for Hover & Click Across All 681 Languages ---
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(-99, -99);
let hoveredHitbox = null;
let selectedHitbox = null;
let pointerDownPos = { x: 0, y: 0 };

function findHitboxInList(list, uvX, uvY) {
  if (!list) return null;

  for (const hb of list) {
    if (uvX >= hb.uvXMin && uvX <= hb.uvXMax && uvY >= hb.uvYMin && uvY <= hb.uvYMax) {
      return hb;
    }
  }

  let best = null;
  let bestDist = 0.055;
  for (const hb of list) {
    const cx = (hb.uvXMin + hb.uvXMax) * 0.5;
    const cy = (hb.uvYMin + hb.uvYMax) * 0.5;
    const d = Math.hypot(uvX - cx, uvY - cy);
    if (d < bestDist) {
      bestDist = d;
      best = hb;
    }
  }
  return best;
}

function resolveHitboxFromIntersection(hit) {
  if (!hit || !hit.uv) return null;
  const ud = hit.object.userData;
  if (!ud || !ud.hitboxes) return null;

  let uvX = hit.uv.x;
  let uvY = hit.uv.y;

  if (ud.kind === 'tube') {
    uvX = (((uvX * (ud.repeatX || 1)) % 1) + 1) % 1;
    uvY = (((uvY * (ud.repeatY || 1)) % 1) + 1) % 1;
  }

  const found = findHitboxInList(ud.hitboxes, uvX, uvY);
  if (!found) return null;

  if (ud.kind === 'tube') {
    lilyRoot.updateWorldMatrix(true, false);
    const localPos = lilyRoot.worldToLocal(hit.point.clone());
    const worldNormal = hit.face
      ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize()
      : new THREE.Vector3(0, 0.3, 1).normalize();
    return {
      ...found,
      kind: 'tube',
      partLabel: ud.partLabel,
      targetMat: ud.targetMat,
      localPos,
      worldNormal,
    };
  }

  return found;
}

function updateCardAndHighlight() {
  const isLocked = Boolean(selectedHitbox);
  const active = selectedHitbox || hoveredHitbox;
  setHighlightPatch(active, isLocked);

  phraseCard.classList.toggle('locked', isLocked);
  cardCloseBtn.classList.toggle('hidden', !isLocked);

  if (active) {
    const loc = active.partLabel || (active.petalIndex !== undefined ? `Kelopak ${active.petalIndex + 1}` : '');
    cardRegion.textContent = isLocked
      ? `Ditemukan · ${active.data.region}${loc ? ` · ${loc}` : ''}`
      : `${active.data.region}${loc ? ` · ${loc}` : ''}`;
    cardText.textContent = active.data.text;
    if (active.data.roman) {
      cardRoman.textContent = active.data.roman;
      cardRoman.classList.remove('hidden');
    } else {
      cardRoman.classList.add('hidden');
    }
    cardLang.textContent = `Bahasa ${active.data.lang}`;
    phraseCard.classList.remove('hidden');
  } else {
    phraseCard.classList.add('hidden');
  }
}

function focusOnHitbox(hitbox) {
  selectedHitbox = hitbox;
  hoveredHitbox = null;
  updateCardAndHighlight();
  pauseAutoRotateOnInteract();

  let worldPt;
  let viewDir;

  if (hitbox.kind === 'petal') {
    const uMid = (hitbox.uMin + hitbox.uMax) * 0.5;
    const vMid = (hitbox.vMin + hitbox.vMax) * 0.5;
    const localPt = evaluatePetalPoint(uMid, vMid, hitbox.isOuter, hitbox.petalIndex, 0.08);
    const localNormal = evaluatePetalNormal(uMid, vMid, hitbox.isOuter, hitbox.petalIndex);

    bloomGroup.updateWorldMatrix(true, false);
    worldPt = localPt.clone().applyMatrix4(bloomGroup.matrixWorld);
    const worldNormal = localNormal.clone().transformDirection(bloomGroup.matrixWorld).normalize();
    if (worldNormal.y < 0.05) worldNormal.negate();
    viewDir = worldNormal.clone().add(new THREE.Vector3(0, 0.28, 0)).normalize();
  } else if (hitbox.kind === 'leaf') {
    const uMid = (hitbox.uMin + hitbox.uMax) * 0.5;
    const vMid = (hitbox.vMin + hitbox.vMax) * 0.5;
    const localPt = evaluateLeafPoint(uMid, vMid, hitbox.leafConfig, 0.06);
    const localNormal = evaluateLeafNormal(uMid, vMid, hitbox.leafConfig);

    lilyRoot.updateWorldMatrix(true, false);
    worldPt = localPt.clone().applyMatrix4(lilyRoot.matrixWorld);
    const worldNormal = localNormal.clone().transformDirection(lilyRoot.matrixWorld).normalize();
    viewDir = worldNormal.clone().add(new THREE.Vector3(0, 0.32, 0)).normalize();
  } else {
    // Tube (stem, pistil, stamen, anther)
    lilyRoot.updateWorldMatrix(true, false);
    worldPt = hitbox.localPos.clone().applyMatrix4(lilyRoot.matrixWorld);
    const toCam = camera.position.clone().sub(worldPt).normalize();
    viewDir = (hitbox.worldNormal ? hitbox.worldNormal.clone().multiplyScalar(0.5).add(toCam.multiplyScalar(0.5)) : toCam)
      .add(new THREE.Vector3(0, 0.14, 0))
      .normalize();
  }

  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const mobileDistBoost = aspect < 0.85 ? 1.28 : 1.0;
  const dist = (hitbox.kind === 'tube' ? 2.65 : 3.2) * mobileDistBoost;
  const destCamPos = worldPt.clone().add(viewDir.multiplyScalar(dist));
  startCameraFlyTo(destCamPos, worldPt, 1000);
}

// Track multi-touch pointers so 2-finger pinch/pan never accidentally triggers word tap!
const activePointers = new Set();
let wasMultiTouch = false;

canvas.addEventListener('pointermove', (e) => {
  // Never run heavy raycasting during touch drags, mouse drags, or mid-assembly animation!
  if (e.pointerType !== 'mouse' || e.buttons !== 0 || assemblyActive || interactiveMeshes.length === 0) return;
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(interactiveMeshes, false);
  let nextHover = null;
  if (hits.length > 0) {
    nextHover = resolveHitboxFromIntersection(hits[0]);
  }

  if (nextHover !== hoveredHitbox) {
    hoveredHitbox = nextHover;
    canvas.style.cursor = hoveredHitbox ? 'pointer' : 'grab';
    updateCardAndHighlight();
  }
});

canvas.addEventListener('pointerdown', (e) => {
  activePointers.add(e.pointerId);
  if (activePointers.size > 1) {
    wasMultiTouch = true;
  } else {
    wasMultiTouch = false;
    pointerDownPos = { x: e.clientX, y: e.clientY };
  }
});

canvas.addEventListener('pointercancel', (e) => {
  activePointers.delete(e.pointerId);
});

canvas.addEventListener('pointerup', (e) => {
  activePointers.delete(e.pointerId);
  if (wasMultiTouch) {
    if (activePointers.size === 0) wasMultiTouch = false;
    return;
  }
  if (assemblyActive || interactiveMeshes.length === 0) return;

  const tapThreshold = e.pointerType === 'touch' ? 14 : 6;
  const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
  if (dist > tapThreshold) return;

  const rect = canvas.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(interactiveMeshes, false);
  if (hits.length > 0) {
    const hb = resolveHitboxFromIntersection(hits[0]);
    if (hb) {
      focusOnHitbox(hb);
      return;
    }
  }
  if (selectedHitbox) {
    selectedHitbox = null;
    updateCardAndHighlight();
  }
});

// --- UI Controls ---
function resetCamera() {
  selectedHitbox = null;
  hoveredHitbox = null;
  updateCardAndHighlight();
  velAzimuth = 0;
  velVerticalY = 0;
  velPolar = 0;
  velZoom = 0;
  const pose = getDefaultCameraPose();
  startCameraFlyTo(pose.pos, pose.target, 1000);
}

btnScrollMode.addEventListener('click', () => {
  scrollMode = scrollMode === 'explore' ? 'zoom' : 'explore';
  if (scrollMode === 'explore') {
    scrollModeLabel.textContent = 'Scroll: Jelajah ↕↔';
    btnScrollMode.classList.add('active');
  } else {
    scrollModeLabel.textContent = 'Scroll: Zoom 🔍';
    btnScrollMode.classList.remove('active');
  }
});

btnGlowMode.addEventListener('click', () => {
  glowEnabled = !glowEnabled;
  glowModeLabel.textContent = glowEnabled ? 'Cahaya' : 'Tajam';
  btnGlowMode.classList.toggle('active', glowEnabled);
  bloomPass.strength = glowEnabled ? 0.22 : 0.0;
});

btnAutoRotate.addEventListener('click', () => {
  controls.autoRotate = !controls.autoRotate;
  btnAutoRotate.classList.toggle('active', controls.autoRotate);
});

btnZoomIn.addEventListener('click', () => {
  cancelCameraAnim();
  velZoom -= 0.75;
});

btnZoomOut.addEventListener('click', () => {
  cancelCameraAnim();
  velZoom += 0.75;
});

btnReplay.addEventListener('click', startFormationAnimation);
btnReset.addEventListener('click', resetCamera);

cardCloseBtn.addEventListener('click', () => {
  selectedHitbox = null;
  hoveredHitbox = null;
  updateCardAndHighlight();
});

// --- Search Across All 681 Languages ---
let currentSearchMatches = [];

function renderSearchResults(query) {
  const q = query.trim().toLowerCase();
  searchClearBtn.classList.toggle('hidden', q.length === 0);

  if (!q) {
    currentSearchMatches = [];
    searchResultsEl.classList.add('hidden');
    searchResultsEl.innerHTML = '';
    return;
  }

  const matches = uniqueSearchEntries.filter(({ data }) => {
    return (
      data.lang.toLowerCase().includes(q) ||
      data.text.toLowerCase().includes(q) ||
      (data.roman && data.roman.toLowerCase().includes(q)) ||
      data.region.toLowerCase().includes(q)
    );
  });
  currentSearchMatches = matches;

  if (matches.length === 0) {
    searchResultsEl.innerHTML = `<li class="search-item"><span class="search-item-meta">Bahasa tidak ditemukan</span></li>`;
    searchResultsEl.classList.remove('hidden');
    return;
  }

  searchResultsEl.innerHTML = '';
  matches.slice(0, 24).forEach((hb) => {
    const li = document.createElement('li');
    li.className = 'search-item';
    li.innerHTML = `
      <span class="search-item-phrase">${hb.data.text}</span>
      <span class="search-item-meta">${hb.data.lang}${hb.data.roman ? ` · ${hb.data.roman}` : ''} · ${hb.data.region}</span>
    `;
    li.addEventListener('click', () => {
      focusOnHitbox(hb);
      searchResultsEl.classList.add('hidden');
      hudSearchEl.classList.remove('open');
      searchInput.blur();
    });
    searchResultsEl.appendChild(li);
  });
  searchResultsEl.classList.remove('hidden');
}

mobileSearchToggle.addEventListener('click', (e) => {
  e.stopPropagation();
  hudSearchEl.classList.add('open');
  setTimeout(() => searchInput.focus(), 40);
});

searchInput.addEventListener('input', (e) => renderSearchResults(e.target.value));
searchInput.addEventListener('focus', () => {
  if (searchInput.value.trim()) renderSearchResults(searchInput.value);
});
searchInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && currentSearchMatches.length > 0) {
    e.preventDefault();
    focusOnHitbox(currentSearchMatches[0]);
    searchResultsEl.classList.add('hidden');
    hudSearchEl.classList.remove('open');
    searchInput.blur();
  } else if (e.key === 'Escape') {
    searchResultsEl.classList.add('hidden');
    hudSearchEl.classList.remove('open');
    searchInput.blur();
  }
});
searchClearBtn.addEventListener('click', () => {
  searchInput.value = '';
  renderSearchResults('');
  selectedHitbox = null;
  updateCardAndHighlight();
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.hud-search')) {
    searchResultsEl.classList.add('hidden');
    hudSearchEl.classList.remove('open');
  }
});

// --- Animation Loop ---
const clock = new THREE.Clock();
const spherical = new THREE.Spherical();
const offsetVec = new THREE.Vector3();

function applySmoothScrollVelocities() {
  if (
    Math.abs(velAzimuth) < 0.00005 &&
    Math.abs(velVerticalY) < 0.00005 &&
    Math.abs(velPolar) < 0.00005 &&
    Math.abs(velZoom) < 0.00005
  ) {
    return;
  }

  if (Math.abs(velVerticalY) >= 0.00005) {
    const minY = -4.6;
    const maxY = 3.0;
    const nextTargetY = THREE.MathUtils.clamp(controls.target.y + velVerticalY, minY, maxY);
    const appliedDy = nextTargetY - controls.target.y;
    controls.target.y = nextTargetY;
    camera.position.y += appliedDy;
    velVerticalY *= 0.88;
  }

  offsetVec.copy(camera.position).sub(controls.target);
  spherical.setFromVector3(offsetVec);

  spherical.theta -= velAzimuth;
  spherical.phi = THREE.MathUtils.clamp(
    spherical.phi + velPolar,
    controls.minPolarAngle,
    controls.maxPolarAngle
  );
  spherical.radius = THREE.MathUtils.clamp(
    spherical.radius + velZoom,
    controls.minDistance,
    controls.maxDistance
  );

  offsetVec.setFromSpherical(spherical);
  camera.position.copy(controls.target).add(offsetVec);

  velAzimuth *= 0.88;
  velPolar *= 0.88;
  velZoom *= 0.86;
}

const colFullBright = new THREE.Color(0xffffff);
const colDimFocusedPetal = new THREE.Color(0x6e8cb5);
const colDimOther = new THREE.Color(0x3a5075);

function updateSpotlightDimming() {
  const activeMat = selectedHitbox ? selectedHitbox.targetMat : null;
  const lerpRate = 0.09;

  for (let i = 0; i < petalMaterials.length; i++) {
    const mat = petalMaterials[i];
    if (!activeMat) {
      mat.color.lerp(colFullBright, lerpRate);
      mat.emissiveIntensity += (0.72 - mat.emissiveIntensity) * lerpRate;
    } else if (mat === activeMat) {
      mat.color.lerp(colDimFocusedPetal, lerpRate);
      mat.emissiveIntensity += (0.30 - mat.emissiveIntensity) * lerpRate;
    } else {
      mat.color.lerp(colDimOther, lerpRate);
      mat.emissiveIntensity += (0.14 - mat.emissiveIntensity) * lerpRate;
    }
  }

  for (const item of otherFlowerMaterials) {
    if (!activeMat) {
      item.mat.color.lerp(colFullBright, lerpRate);
      item.mat.emissiveIntensity += (item.baseEmissive - item.mat.emissiveIntensity) * lerpRate;
    } else if (item.mat === activeMat) {
      item.mat.color.lerp(colDimFocusedPetal, lerpRate);
      item.mat.emissiveIntensity += (item.baseEmissive * 0.52 - item.mat.emissiveIntensity) * lerpRate;
    } else {
      item.mat.color.lerp(colDimOther, lerpRate);
      item.mat.emissiveIntensity += (item.baseEmissive * 0.22 - item.mat.emissiveIntensity) * lerpRate;
    }
  }
}

function animate() {
  requestAnimationFrame(animate);
  const t = clock.getElapsedTime();

  // Drive the post-loading Scattered Words -> Solid 3D Lily Formation Animation!
  if (assemblyActive) {
    const elapsed = performance.now() - assemblyStartTime;
    const p = Math.min(1, elapsed / ASSEMBLY_DURATION_MS);
    assemblyUniform.value = p;
    updateHeroSwirlPhrases(p);
    if (p >= 1) {
      assemblyActive = false;
      assemblyUniform.value = 1.0;
      updateHeroSwirlPhrases(1.0);
    }
  }

  lilyRoot.rotation.z = Math.sin(t * 0.55) * 0.02;
  lilyRoot.rotation.x = Math.cos(t * 0.42) * 0.014;
  lilyRoot.position.y = Math.sin(t * 0.72) * 0.07;

  heartGlowLight.intensity = 2.25 + Math.sin(t * 1.5) * 0.3;

  // Smooth spotlight dimming & pulsing beacon when a searched/clicked language is focused
  updateSpotlightDimming();
  if (highlightBeacon) {
    const pulse = 1.45 + Math.sin(t * 4.2) * 0.22;
    highlightBeacon.scale.set(pulse, pulse, 1);
    highlightBeacon.material.opacity = 0.65 + Math.sin(t * 4.2) * 0.22;
  }

  if (ambientStars) {
    ambientStars.rotation.y = -t * 0.014;
    ambientStars.rotation.x = Math.sin(t * 0.04) * 0.04;
  }

  if (cameraAnim) {
    const elapsed = performance.now() - cameraAnim.startTime;
    const p = Math.min(1, elapsed / cameraAnim.duration);
    const ease = 1 - Math.pow(1 - p, 3);
    camera.position.lerpVectors(cameraAnim.fromPos, cameraAnim.toPos, ease);
    controls.target.lerpVectors(cameraAnim.fromTarget, cameraAnim.toTarget, ease);
    if (p >= 1) {
      cameraAnim = null;
    }
  } else {
    applySmoothScrollVelocities();
  }

  controls.update();
  composer.render();
}

// --- Real-Time 0-100% Async Boot Pipeline ---
async function initSceneWithRealTimeProgress() {
  updateLoadingUI(2);
  await yieldToFrame();

  if (document.fonts && document.fonts.ready) {
    await Promise.race([
      document.fonts.ready,
      new Promise((resolve) => setTimeout(resolve, 1200)),
    ]);
  }
  updateLoadingUI(9);
  await yieldToFrame();

  const afterPetalsCursor = await buildUltraDenseTextPetalsAsync();
  await buildUltraDenseTextStamensAndPistilAsync();
  await buildUltraDenseTextStemAndLeavesAsync(afterPetalsCursor);

  updateLoadingUI(96);
  await yieldToFrame();

  ambientStars = buildAmbientStars();
  buildHeroSwirlPhrases();
  // Keep uAssemble = 0 during shader compile so the very first visible frame starts fully scattered!
  assemblyUniform.value = 0.0;
  updateHeroSwirlPhrases(0.0);
  renderer.compile(scene, camera);
  controls.update();
  composer.render();

  updateLoadingUI(100);
  await waitForSmooth100();
  await new Promise((resolve) => setTimeout(resolve, 160));

  loadingOverlay.classList.add('fade-out');
  startFormationAnimation();
  animate();
}

initSceneWithRealTimeProgress();

// --- Responsive Resize ---
window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const pr = Math.min(window.devicePixelRatio || 1, 2);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h);
  composer.setPixelRatio(pr);
  composer.setSize(w, h);
  bloomPass.setSize(w, h);
});
