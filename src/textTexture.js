import * as THREE from 'three';
import { getPetalHalfWidthRatio, getLeafHalfWidthRatio } from './lilyGeometry.js';

const FONT_STACK =
  '"Plus Jakarta Sans", "Segoe UI", "Noto Sans", "Microsoft YaHei", "Meiryo", "Malgun Gothic", "Nirmala UI", "Leelawadee UI", "Ebrima", sans-serif';

/**
 * Yields a frame so the browser can repaint the real-time 0-100% loading UI smoothly.
 */
export function yieldToFrame() {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}

function lerpHex(hexA, hexB, t) {
  const ct = Math.max(0, Math.min(1, t));
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.round(ar + (br - ar) * ct);
  const g = Math.round(ag + (bg - ag) * ct);
  const bl = Math.round(ab + (bb - ab) * ct);
  return `rgb(${r}, ${g}, ${bl})`;
}

/**
 * Photo-matched Blue & White Lily botanical color function!
 * Faithfully reproduces the user's reference lily:
 *  - Broad, gleaming pure creamy-snow white outer borders (|u| > ~0.68) & crisp white apex tip
 *  - Feathered longitudinal cerulean & cobalt blue brush-streaks radiating along the petal center
 *  - Delicate pale fresh ivory-white glow right at the deepest throat heart (v < 0.10)
 *  - Subtle deep-cobalt lily freckles near the lower-middle throat
 */
function getPhotoMatchedPetalColor(normU, v, isOuter, isUnderLayer = false) {
  const absU = Math.min(1, Math.abs(normU));

  // Fine feathery longitudinal brush-streaks radiating from base to tip (signature look of the photo!)
  const streakWave =
    0.5 +
    0.26 * Math.sin(normU * 30.0 + v * 2.0) +
    0.16 * Math.sin(normU * 66.0 - v * 3.2) +
    0.10 * Math.cos(normU * 112.0 + v * 1.5);

  // Feathered edge boundary between cerulean blue center and broad pure snow-white margins
  // Streaks extend slightly further outward into the white border for an organic airbrushed look
  const borderEdge = 0.64 + (streakWave - 0.5) * 0.22;
  const radialBlue = Math.max(0, Math.min(1, 1 - Math.pow(absU / Math.max(0.2, borderEdge), 2.15)));

  // Lengthwise envelope: fresh pale white-mint throat at very bottom (v < 0.08),
  // rich painted blue belly from v = 0.12..0.82, feathering smoothly into clean white tip (v > 0.86)
  const baseRamp = Math.max(0, Math.min(1, (v - 0.06) / 0.18));
  const tipFade = Math.max(0, Math.min(1, (0.95 - v) / 0.24));
  const tipCenterStreak = Math.max(0, 1 - absU * 2.8) * Math.max(0, 1 - Math.abs(v - 0.88) * 6.0) * 0.45;

  // Combine central blue intensity with fine longitudinal streak contrast
  let blueAmt = radialBlue * baseRamp * Math.max(tipFade, 0.12) + tipCenterStreak * 0.45;
  blueAmt = blueAmt * (0.72 + 0.46 * streakWave) * (isOuter ? 1.04 : 0.96);
  blueAmt = Math.max(0, Math.min(1, blueAmt));

  // Very deep throat whisper (soft fresh alabaster-cream glow around stamen base, like the photo)
  if (v < 0.095 && absU < 0.45) {
    const tThroat = 1 - v / 0.095;
    return lerpHex('#eef6ff', '#e4f5ea', tThroat * 0.65);
  }

  // Organic deep-cobalt freckle accent in the lower throat heart (like the tiny blue spots in the photo)
  const freckleHash = Math.sin(normU * 197.3 + v * 311.7) * Math.cos(normU * 149.1 - v * 263.9);
  const inFreckleZone = v > 0.15 && v < 0.48 && absU < 0.46;
  if (inFreckleZone && freckleHash > 0.86) {
    return isUnderLayer ? '#11347a' : '#1946a3';
  }

  if (isUnderLayer) {
    // Rich luminous under-weave: clean soft white borders -> sky periwinkle -> deep painted cobalt
    const rimWhite = '#f4f9ff';
    const skyMid = '#6ba7e8';
    const cerulean = '#2466c7';
    const deepCobalt = '#16459c';

    if (blueAmt < 0.34) return lerpHex(rimWhite, skyMid, blueAmt / 0.34);
    if (blueAmt < 0.72) return lerpHex(skyMid, cerulean, (blueAmt - 0.34) / 0.38);
    return lerpHex(cerulean, deepCobalt, (blueAmt - 0.72) / 0.28);
  } else {
    // Crisp top typography: pure gleaming snow white borders -> bright powder sky -> vivid cerulean
    const pureWhite = '#ffffff';
    const powderBlue = '#9bc8f7';
    const brightCerulean = '#3a82df';
    const richCobalt = '#1c56b8';

    if (blueAmt < 0.30) return lerpHex(pureWhite, powderBlue, blueAmt / 0.30);
    if (blueAmt < 0.68) return lerpHex(powderBlue, brightCerulean, (blueAmt - 0.30) / 0.38);
    return lerpHex(brightCerulean, richCobalt, (blueAmt - 0.68) / 0.32);
  }
}

function clipToPetalSilhouette(ctx, W, H, marginScale = 0.48) {
  ctx.beginPath();
  const steps = 84;
  for (let i = 0; i <= steps; i++) {
    const v = i / steps;
    const y = (1 - v) * H;
    const xL = W * (0.5 - marginScale * getPetalHalfWidthRatio(v));
    if (i === 0) ctx.moveTo(xL, y);
    else ctx.lineTo(xL, y);
  }
  for (let i = steps; i >= 0; i--) {
    const v = i / steps;
    const y = (1 - v) * H;
    const xR = W * (0.5 + marginScale * getPetalHalfWidthRatio(v));
    ctx.lineTo(xR, y);
  }
  ctx.closePath();
  ctx.clip();
}

/**
 * ASYNC generator for an ULTRA-DENSE 100% pure-typography CanvasTexture for one Lily petal.
 * Paints 4 tightly interlocked pure-text layers on a transparent canvas (ZERO solid background fill!)
 * while yielding between layers so the real-time 0-100% progress bar updates smoothly!
 */
export async function createDensePetalTypographyTextureAsync(
  petalIndex,
  isOuter,
  languages,
  startCursor = 0,
  onLayerProgress = null,
  resolutionScale = 1
) {
  const W = 1280;
  const H = 2400;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * resolutionScale);
  canvas.height = Math.round(H * resolutionScale);
  const ctx = canvas.getContext('2d');
  if (resolutionScale !== 1) {
    ctx.scale(resolutionScale, resolutionScale);
  }

  // 100% TRANSPARENT CANVAS — ZERO solid fill!
  ctx.clearRect(0, 0, W, H);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const totalLangs = languages.length;
  let cursor = startCursor;
  const hitboxes = [];

  ctx.save();
  clipToPetalSilhouette(ctx, W, H, 0.48);

  // =========================================================================
  // LAYER 1: ULTRA-TIGHT MICRO-TYPOGRAPHY BASE WEAVE (250+ tightly packed rows!)
  // Tighter row spacing (9.6px) with bold 14px words eliminates every pinhole gap,
  // giving a truly solid, velvety pure-text lily petal!
  // =========================================================================
  const microFontSize = 14.5;
  const microStepY = 9.8;
  ctx.font = `700 ${microFontSize}px ${FONT_STACK}`;

  let microCursor = (startCursor + petalIndex * 59) % totalLangs;
  let lastYield = performance.now();

  for (let y = H - 6; y >= 6; y -= microStepY) {
    if (performance.now() - lastYield > 14) {
      if (onLayerProgress) onLayerProgress(((H - y) / H) * 0.36);
      await yieldToFrame();
      lastYield = performance.now();
    }
    const v = 1 - y / H;
    const wRatio = getPetalHalfWidthRatio(v);
    const xLeft = W * (0.5 - 0.486 * wRatio);
    const xRight = W * (0.5 + 0.486 * wRatio);
    if (xRight - xLeft < 8) continue;

    let x = xLeft - ((Math.floor(y) * 23) % 38);
    while (x < xRight + 10) {
      const langData = languages[microCursor % totalLangs];
      microCursor++;
      const phrase = langData.text + '·';
      const measuredW = ctx.measureText(phrase).width;
      const midX = x + measuredW * 0.5;
      const normU = (W * 0.5 - midX) / (W * 0.48 * Math.max(0.05, wRatio));

      ctx.fillStyle = getPhotoMatchedPetalColor(normU, v, isOuter, true);
      ctx.globalAlpha = 0.96;
      ctx.fillText(phrase, x, y);

      x += measuredW + 1;
    }
  }

  if (onLayerProgress) onLayerProgress(0.35);
  await yieldToFrame();

  // =========================================================================
  // LAYER 2: 31 LONGITUDINAL RADIATING BLUE-WHITE BRUSH-STREAK COLUMNS!
  // Lengthwise curved streams of words radiating from throat to tip create the
  // exact painted blue-vein streak texture of the reference lily purely from words!
  // =========================================================================
  ctx.save();
  ctx.font = `700 15px ${FONT_STACK}`;
  lastYield = performance.now();
  for (let lane = -15; lane <= 15; lane++) {
    if (performance.now() - lastYield > 14) {
      if (onLayerProgress) onLayerProgress(0.36 + ((lane + 15) / 31) * 0.30);
      await yieldToFrame();
      lastYield = performance.now();
    }
    const laneU = lane / 15.5;
    let y = H - 14;
    let vCur = (startCursor + petalIndex * 73 + (lane + 16) * 13) % totalLangs;
    while (y > 16) {
      const v = 1 - y / H;
      const wRatio = getPetalHalfWidthRatio(v);
      const laneX = W * (0.5 - laneU * 0.475 * wRatio);
      const langData = languages[vCur % totalLangs];
      vCur++;
      const text = langData.text;
      const tw = ctx.measureText(text).width;

      ctx.save();
      ctx.translate(laneX, y);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = getPhotoMatchedPetalColor(laneU, v, isOuter, true);
      ctx.globalAlpha = 0.85;
      ctx.fillText(text, 0, 0);
      ctx.restore();

      y -= tw + 4;
    }
  }
  ctx.restore();

  if (onLayerProgress) onLayerProgress(0.68);
  await yieldToFrame();

  // =========================================================================
  // LAYER 3: CRISP HERO MULTILINGUAL TYPOGRAPHY (92 tightly packed rows!)
  // Displays all 520+ world languages sharply when zooming in, with exact UV
  // hitboxes recorded for hover, click-to-focus, and language search!
  // =========================================================================
  const heroFontSize = 27;
  const heroStepY = 25;
  ctx.font = `700 ${heroFontSize}px ${FONT_STACK}`;
  lastYield = performance.now();

  for (let rowIdx = 0; ; rowIdx++) {
    const y = H - 18 - rowIdx * heroStepY;
    if (y < 16) break;
    if (performance.now() - lastYield > 14) {
      if (onLayerProgress) onLayerProgress(0.66 + ((H - y) / H) * 0.28);
      await yieldToFrame();
      lastYield = performance.now();
    }

    const v = 1 - y / H;
    const wRatio = getPetalHalfWidthRatio(v);
    const halfPx = W * 0.468 * wRatio;
    const xLeft = W * 0.5 - halfPx;
    const xRight = W * 0.5 + halfPx;
    const availW = xRight - xLeft;
    if (availW < 24) continue;

    const rowFontSize = availW < 140 ? Math.max(15, Math.round(availW * 0.16)) : heroFontSize;
    ctx.font = `700 ${rowFontSize}px ${FONT_STACK}`;

    const rowItems = [];
    let usedW = 0;
    const gapPx = 10;
    let safety = 0;

    while (safety < 20) {
      safety++;
      const langData = languages[cursor % totalLangs];
      const tw = ctx.measureText(langData.text).width;

      if (rowItems.length === 0 && tw > availW) {
        rowItems.push({ langData, tw: availW, scaled: true });
        cursor++;
        usedW = availW;
        break;
      }

      if (usedW + (rowItems.length > 0 ? gapPx : 0) + tw <= availW) {
        usedW += (rowItems.length > 0 ? gapPx : 0) + tw;
        rowItems.push({ langData, tw, scaled: false });
        cursor++;
      } else {
        break;
      }
    }

    if (rowItems.length === 0) continue;

    const extraSpace = Math.max(0, availW - usedW);
    const padPerGap = rowItems.length > 1 ? gapPx + extraSpace / (rowItems.length - 1) : 0;
    let drawX = rowItems.length === 1 ? W * 0.5 - rowItems[0].tw * 0.5 : xLeft;

    for (const item of rowItems) {
      const midX = drawX + item.tw * 0.5;
      const normU = (W * 0.5 - midX) / (W * 0.48 * Math.max(0.04, wRatio));
      const absU = Math.min(1, Math.abs(normU));

      const fillCol = getPhotoMatchedPetalColor(normU, v, isOuter, false);

      // Soft color-matched micro-outline (clean azure/ice halo on white borders, subtle cobalt on blue center)
      // so the bright pure-white borders stay luminous creamy white just like the photo!
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineWidth = absU > 0.62 ? 1.8 : 2.4;
      ctx.strokeStyle = absU > 0.62 ? 'rgba(186, 218, 250, 0.55)' : 'rgba(10, 32, 82, 0.55)';
      ctx.globalAlpha = 0.85;
      if (item.scaled) {
        ctx.strokeText(item.langData.text, drawX, y, item.tw);
      } else {
        ctx.strokeText(item.langData.text, drawX, y);
      }

      ctx.fillStyle = fillCol;
      ctx.globalAlpha = 1.0;
      if (item.scaled) {
        ctx.fillText(item.langData.text, drawX, y, item.tw);
      } else {
        ctx.fillText(item.langData.text, drawX, y);
      }
      ctx.restore();

      const uvXMin = drawX / W;
      const uvXMax = (drawX + item.tw) / W;
      const uvYMin = Math.max(0, 1 - (y + rowFontSize * 0.55) / H);
      const uvYMax = Math.min(1, 1 - (y - rowFontSize * 0.55) / H);

      const uMax = Math.max(-1, Math.min(1, (0.5 - uvXMin) / (0.48 * Math.max(0.05, wRatio))));
      const uMin = Math.max(-1, Math.min(1, (0.5 - uvXMax) / (0.48 * Math.max(0.05, wRatio))));

      hitboxes.push({
        petalIndex,
        isOuter,
        data: item.langData,
        uvXMin,
        uvXMax,
        uvYMin,
        uvYMax,
        uMin: Math.min(uMin, uMax),
        uMax: Math.max(uMin, uMax),
        vMin: uvYMin,
        vMax: uvYMax,
      });

      drawX += item.tw + padPerGap;
    }
  }

  // =========================================================================
  // LAYER 4: DOUBLE-PASS PLUSH PURE SNOW-WHITE RIM CALLIGRAPHY
  // Gives every lily petal the signature crisp creamy-white luminous edges
  // seen in the reference photo — sculpted 100% out of words!
  // =========================================================================
  for (const pass of [
    { inset: 0.448, size: 19, alpha: 0.92 },
    { inset: 0.471, size: 22, alpha: 1.0 },
  ]) {
    ctx.font = `italic 700 ${pass.size}px ${FONT_STACK}`;
    for (const side of [-1, 1]) {
      let v = 0.02;
      let rimCursor = (startCursor + petalIndex * 31 + (side > 0 ? 19 : 0) + pass.size) % totalLangs;
      while (v < 0.97) {
        const langData = languages[rimCursor % totalLangs];
        rimCursor++;
        const phrase = langData.text;
        const tw = ctx.measureText(phrase).width;
        const dv = (tw + 6) / H;
        const vNext = Math.min(0.995, v + dv);

        const x0 = W * (0.5 + side * pass.inset * getPetalHalfWidthRatio(v));
        const y0 = (1 - v) * H;
        const x1 = W * (0.5 + side * pass.inset * getPetalHalfWidthRatio(vNext));
        const y1 = (1 - vNext) * H;
        const ang = Math.atan2(y1 - y0, x1 - x0);

        ctx.save();
        ctx.translate((x0 + x1) * 0.5, (y0 + y1) * 0.5);
        ctx.rotate(ang);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = pass.alpha;
        ctx.fillText(phrase, 0, 0);
        ctx.restore();

        v = vNext + 0.001;
      }
    }
  }

  ctx.restore();

  if (onLayerProgress) onLayerProgress(1.0);
  await yieldToFrame();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;

  return { texture, hitboxes, nextCursor: cursor };
}

/**
 * Generates an ULTRA-DENSE pure-typography CanvasTexture for a lance-shaped Lily leaf
 * matching the blue-white floral harmony (rich cerulean-sapphire center + crisp white borders).
 */
export function createDenseLeafTypographyTexture(leafIndex, languages, startCursor = 0, resolutionScale = 1) {
  const W = 640;
  const H = 1536;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(W * resolutionScale);
  canvas.height = Math.round(H * resolutionScale);
  const ctx = canvas.getContext('2d');
  if (resolutionScale !== 1) {
    ctx.scale(resolutionScale, resolutionScale);
  }

  ctx.clearRect(0, 0, W, H);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const totalLangs = languages.length;
  let cursor = startCursor;
  const hitboxes = [];

  ctx.save();
  ctx.beginPath();
  const steps = 60;
  for (let i = 0; i <= steps; i++) {
    const v = i / steps;
    const y = (1 - v) * H;
    const xL = W * (0.5 - 0.48 * getLeafHalfWidthRatio(v));
    if (i === 0) ctx.moveTo(xL, y);
    else ctx.lineTo(xL, y);
  }
  for (let i = steps; i >= 0; i--) {
    const v = i / steps;
    const y = (1 - v) * H;
    const xR = W * (0.5 + 0.48 * getLeafHalfWidthRatio(v));
    ctx.lineTo(xR, y);
  }
  ctx.closePath();
  ctx.clip();

  // Ultra-tight micro-words (zero pinholes!)
  ctx.font = `700 14px ${FONT_STACK}`;
  let mCur = (startCursor + leafIndex * 43) % totalLangs;
  for (let y = H - 6; y >= 6; y -= 9.5) {
    const v = 1 - y / H;
    const wRatio = getLeafHalfWidthRatio(v);
    const xL = W * (0.5 - 0.485 * wRatio);
    const xR = W * (0.5 + 0.485 * wRatio);
    if (xR - xL < 8) continue;

    let x = xL - ((Math.floor(y) * 19) % 34);
    while (x < xR + 8) {
      const phrase = languages[mCur % totalLangs].text + '·';
      mCur++;
      const tw = ctx.measureText(phrase).width;
      const normU = Math.abs((x + tw * 0.5 - W * 0.5) / (W * 0.48 * Math.max(0.05, wRatio)));
      ctx.fillStyle = normU > 0.68 ? '#eef6ff' : lerpHex('#153e8c', '#3c80d6', v * 0.85);
      ctx.globalAlpha = 0.96;
      ctx.fillText(phrase, x, y);
      x += tw + 1;
    }
  }

  // Crisp hero words along the leaf (with exact UV hitboxes recorded for hover & click!)
  const leafHeroSize = 23;
  ctx.font = `700 ${leafHeroSize}px ${FONT_STACK}`;
  for (let y = H - 16; y >= 16; y -= 22) {
    const v = 1 - y / H;
    const wRatio = getLeafHalfWidthRatio(v);
    const xL = W * (0.5 - 0.465 * wRatio);
    const xR = W * (0.5 + 0.465 * wRatio);
    const availW = xR - xL;
    if (availW < 22) continue;

    let x = xL;
    while (x < xR - 14) {
      const langData = languages[cursor % totalLangs];
      cursor++;
      const tw = ctx.measureText(langData.text).width;
      const drawW = Math.min(tw, Math.max(24, xR - x));
      const normU = Math.abs((x + drawW * 0.5 - W * 0.5) / (W * 0.48 * Math.max(0.05, wRatio)));

      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = 'rgba(4, 18, 48, 0.65)';
      ctx.strokeText(langData.text, x, y, drawW);
      ctx.fillStyle = normU > 0.62 || v > 0.80 ? '#ffffff' : '#8ec5fc';
      ctx.globalAlpha = 1.0;
      ctx.fillText(langData.text, x, y, drawW);
      ctx.restore();

      const uvXMin = x / W;
      const uvXMax = (x + drawW) / W;
      const uvYMin = Math.max(0, 1 - (y + leafHeroSize * 0.55) / H);
      const uvYMax = Math.min(1, 1 - (y - leafHeroSize * 0.55) / H);

      const uMax = Math.max(-1, Math.min(1, (0.5 - uvXMin) / (0.48 * Math.max(0.05, wRatio))));
      const uMin = Math.max(-1, Math.min(1, (0.5 - uvXMax) / (0.48 * Math.max(0.05, wRatio))));

      hitboxes.push({
        partType: 'leaf',
        leafIndex,
        data: langData,
        uvXMin,
        uvXMax,
        uvYMin,
        uvYMax,
        uMin: Math.min(uMin, uMax),
        uMax: Math.max(uMin, uMax),
        vMin: uvYMin,
        vMax: uvYMax,
      });

      x += drawW + 9;
    }
  }

  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return { texture, hitboxes, nextCursor: cursor };
}

/**
 * Generates an ULTRA-DENSE pure-text seamless wrap texture for the tubular parts
 * (curved stem, central pistil, 6 arched stamens, and 6 tilted anthers)
 * AND records exact UV hitboxes for every real language phrase so stem & stamens are 100% clickable!
 */
export function createDenseTubularTypographyTexture(languages, paletteType = 'stem') {
  const W = 1024;
  const H = 512;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, W, H);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const palettes = {
    stem: {
      under: ['#153d87', '#1d53b0', '#2b6dd1'],
      top: ['#6ca9eb', '#a3cef9', '#ffffff'],
    },
    stamen: {
      under: ['#dbeafe', '#e8f3ff', '#f3f9ff'],
      top: ['#ffffff', '#f8fbff', '#d8ebff'],
    },
    anther: {
      under: ['#151226', '#1e1b38', '#262447'],
      top: ['#2c2a54', '#3d3e73', '#6078b8'],
    },
  };
  const pal = palettes[paletteType] || palettes.stem;
  const totalLangs = languages.length;
  let cur = paletteType === 'stem' ? 0 : paletteType === 'stamen' ? 120 : 260;
  const hitboxes = [];

  // Ultra-dense under-weave (zero solid fill — 100% tightly packed words!)
  ctx.font = `700 17px ${FONT_STACK}`;
  for (let y = 7; y < H; y += 10.5) {
    let x = -((y * 17) % 42);
    while (x < W + 20) {
      const phrase = languages[cur % totalLangs].text + '·';
      cur++;
      ctx.fillStyle = pal.under[cur % pal.under.length];
      ctx.globalAlpha = 0.98;
      ctx.fillText(phrase, x, y);
      x += ctx.measureText(phrase).width + 1;
    }
  }

  // Crisp top lettering weave (with exact UV hitboxes recorded!)
  const topSize = 24;
  ctx.font = `700 ${topSize}px ${FONT_STACK}`;
  for (let y = 14; y < H; y += 23) {
    let x = 4;
    while (x < W - 8) {
      const langData = languages[cur % totalLangs];
      cur++;
      const phrase = langData.text;
      const tw = ctx.measureText(phrase).width;
      const drawW = Math.min(tw, W - x - 4);
      if (drawW < 18) break;

      ctx.save();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = 'rgba(4, 16, 44, 0.65)';
      ctx.strokeText(phrase, x, y, drawW);
      ctx.fillStyle = pal.top[cur % pal.top.length];
      ctx.globalAlpha = 1.0;
      ctx.fillText(phrase, x, y, drawW);
      ctx.restore();

      hitboxes.push({
        partType: paletteType,
        data: langData,
        uvXMin: x / W,
        uvXMax: (x + drawW) / W,
        uvYMin: Math.max(0, 1 - (y + topSize * 0.55) / H),
        uvYMax: Math.min(1, 1 - (y - topSize * 0.55) / H),
      });

      x += drawW + 10;
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return { texture, hitboxes };
}

/**
 * Creates a razor-sharp, high-contrast 3D glowing callout pill texture displayed directly on the petal
 * when a language is found via search or clicked, so the word stands out unmistakably!
 */
export function createHighlightPhraseTexture(text, langLabel = '', isLocked = false) {
  const W = 768;
  const H = 200;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, W, H);

  // Rounded dark-sapphire frosted pill so busy surrounding micro-words never bleed through!
  const padX = 28;
  const padY = 22;
  const rx = W - padX * 2;
  const ry = H - padY * 2;
  const radius = ry / 2;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(padX + radius, padY);
  ctx.lineTo(padX + rx - radius, padY);
  ctx.arcTo(padX + rx, padY, padX + rx, padY + radius, radius);
  ctx.arcTo(padX + rx, padY + ry, padX + rx - radius, padY + ry, radius);
  ctx.lineTo(padX + radius, padY + ry);
  ctx.arcTo(padX, padY + ry, padX, padY + radius, radius);
  ctx.arcTo(padX, padY, padX + radius, padY, radius);
  ctx.closePath();

  // Outer luminous cyan-white glow halo
  ctx.shadowColor = isLocked ? '#38bdf8' : '#7dd3fc';
  ctx.shadowBlur = isLocked ? 28 : 16;

  // Deep high-contrast sapphire backing inside the pill
  const bgGrad = ctx.createLinearGradient(padX, padY, padX, padY + ry);
  bgGrad.addColorStop(0, isLocked ? 'rgba(6, 26, 68, 0.96)' : 'rgba(8, 28, 72, 0.86)');
  bgGrad.addColorStop(1, isLocked ? 'rgba(3, 14, 40, 0.98)' : 'rgba(4, 16, 46, 0.90)');
  ctx.fillStyle = bgGrad;
  ctx.fill();

  // Crisp glowing border frame
  ctx.shadowBlur = isLocked ? 14 : 8;
  ctx.lineWidth = isLocked ? 5 : 3.5;
  ctx.strokeStyle = isLocked ? '#bae6fd' : '#7dd3fc';
  ctx.stroke();
  ctx.restore();

  // Fit primary phrase cleanly inside pill
  const hasLabel = isLocked && Boolean(langLabel);
  let fontSize = hasLabel ? 62 : 70;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  while (fontSize > 24) {
    ctx.font = `700 ${fontSize}px ${FONT_STACK}`;
    if (ctx.measureText(text).width <= rx - 76) break;
    fontSize -= 2;
  }

  const textY = hasLabel ? H * 0.43 : H * 0.51;
  ctx.save();
  ctx.shadowColor = '#7dd3fc';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, W / 2, textY);
  ctx.restore();

  // Subtle crisp language tag right inside the 3D pill when found via search/click
  if (hasLabel) {
    ctx.save();
    ctx.font = `600 24px ${FONT_STACK}`;
    ctx.fillStyle = '#93c5fd';
    ctx.fillText(langLabel.toUpperCase(), W / 2, H * 0.74, rx - 90);
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Creates a soft radial glow texture for distant ambient blue-white stars.
 */
export function createSoftGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.28, 'rgba(224, 242, 254, 0.85)');
  grad.addColorStop(0.58, 'rgba(59, 130, 246, 0.35)');
  grad.addColorStop(1.0, 'rgba(15, 23, 42, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a crisp 2048x2048 transparent 8x32 texture atlas containing 256 complete,
 * unclipped "I love you" world phrases with zero background boxes for the flying-words intro.
 */
export function createSwirlPhraseAtlasTexture(languages) {
  const cols = 8;
  const rows = 32;
  const cellW = 256;
  const cellH = 64;
  const W = cols * cellW;
  const H = rows * cellH;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const total = cols * rows;
  const step = Math.max(1, Math.floor(languages.length / total));

  for (let i = 0; i < total; i++) {
    const langData = languages[(i * step) % languages.length];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = col * cellW + cellW * 0.5;
    const cy = row * cellH + cellH * 0.5;

    let fontSize = 31;
    while (fontSize > 14) {
      ctx.font = `700 ${fontSize}px ${FONT_STACK}`;
      if (ctx.measureText(langData.text).width <= cellW - 28) break;
      fontSize -= 2;
    }

    // Pure transparent crisp white lettering (tinted cleanly in shader into white & cerulean blue!)
    ctx.save();
    ctx.shadowColor = 'rgba(96, 165, 250, 0.75)';
    ctx.shadowBlur = 9;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(langData.text, cx, cy);
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, cols, rows };
}
