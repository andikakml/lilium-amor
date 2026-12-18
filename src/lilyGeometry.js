import * as THREE from 'three';

/**
 * Shared normalized width profile of an Oriental Lily petal in [0..1] along length v in [0..1].
 * Smooth lanceolate-ovate silhouette: seamless cupped base, lush belly, graceful slender pointed tip.
 */
export function getPetalHalfWidthRatio(v) {
  const vc = Math.max(0, Math.min(1, v));
  const sineArch = Math.sin(Math.pow(vc, 0.78) * Math.PI);
  const tipRefine = 1 - 0.14 * Math.pow(vc, 2.2);
  return Math.max(0, Math.min(1, Math.pow(Math.max(0, sineArch), 0.84) * tipRefine));
}

/**
 * Shared normalized width profile of a graceful lance-shaped Lily leaf in [0..1] along v in [0..1].
 */
export function getLeafHalfWidthRatio(v) {
  const vc = Math.max(0, Math.min(1, v));
  const s = Math.sin(Math.pow(vc, 0.76) * Math.PI);
  return Math.pow(Math.max(0, s), 0.86);
}

/**
 * Evaluates a point on a refined, graceful 3D Oriental Lily petal surface in world coordinates.
 */
export function evaluatePetalPoint(u, v, isOuter, petalIndex, normalOffset = 0) {
  const vc = Math.max(0, Math.min(1, v));
  const uc = Math.max(-1, Math.min(1, u));

  const whorlIdx = Math.floor(petalIndex / 2);
  const angle = (whorlIdx * Math.PI * 2) / 3 + (isOuter ? Math.PI / 3 : 0);

  const maxHalfWidth = isOuter ? 1.44 : 1.68;
  const halfWidth = maxHalfWidth * getPetalHalfWidthRatio(vc);

  const r = isOuter
    ? 0.11 + 5.08 * Math.pow(vc, 1.03)
    : 0.06 + 4.85 * Math.pow(vc, 1.06);

  const y = isOuter
    ? 0.02 + 2.72 * Math.sin(vc * Math.PI * 0.61) - 1.56 * Math.pow(vc, 2.45)
    : 0.10 + 3.25 * Math.sin(vc * Math.PI * 0.64) - 1.38 * Math.pow(vc, 2.65);

  const eps = 0.002;
  const vNext = Math.min(1, vc + eps);
  const rNext = isOuter
    ? 0.11 + 5.08 * Math.pow(vNext, 1.03)
    : 0.06 + 4.85 * Math.pow(vNext, 1.06);
  const yNext = isOuter
    ? 0.02 + 2.72 * Math.sin(vNext * Math.PI * 0.61) - 1.56 * Math.pow(vNext, 2.45)
    : 0.10 + 3.25 * Math.sin(vNext * Math.PI * 0.64) - 1.38 * Math.pow(vNext, 2.65);

  const dr = rNext - r;
  const dy = yNext - y;
  const len = Math.hypot(dr, dy) || 1;
  const nr = -dy / len;
  const ny = dr / len;

  const absU = Math.abs(uc);
  const env = Math.sin(vc * Math.PI);
  const midribValley = -0.20 * Math.exp(-Math.pow(absU / 0.24, 1.6));
  const wingArch = 0.28 * Math.sin(absU * Math.PI * 0.82);
  const edgeRoll = -0.22 * Math.pow(absU, 2.6);
  const silkyRuffle =
    (isOuter ? 0.032 : 0.048) * Math.sin(vc * 10.5 + petalIndex * 1.4) * Math.pow(absU, 2.3);

  const surfaceLift = (midribValley + wingArch + edgeRoll + silkyRuffle) * env + normalOffset;

  const localX = uc * halfWidth;
  const edgeSweep = -0.22 * Math.pow(absU, 2.0) * env;
  const localR = r + nr * surfaceLift + edgeSweep * 0.32;
  const localY = y + ny * surfaceLift;

  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);

  return new THREE.Vector3(
    localX * cosA + localR * sinA,
    localY,
    -localX * sinA + localR * cosA
  );
}

/**
 * Computes the inward/upper surface normal at (u, v) on a lily petal.
 */
export function evaluatePetalNormal(u, v, isOuter, petalIndex) {
  const eps = 0.008;
  const p = evaluatePetalPoint(u, v, isOuter, petalIndex, 0);
  const pu = evaluatePetalPoint(Math.min(1, u + eps), v, isOuter, petalIndex, 0);
  const pv = evaluatePetalPoint(u, Math.min(1, v + eps), isOuter, petalIndex, 0);
  const du = pu.sub(p);
  const dv = pv.sub(p);
  return new THREE.Vector3().crossVectors(dv, du).normalize();
}

/**
 * High-resolution curved lily petal BufferGeometry with PROPORTIONAL UV mapping.
 */
export function createProportionalPetalGeometry(isOuter, petalIndex, uSegs = 44, vSegs = 68) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;
    const wRatio = getPetalHalfWidthRatio(v);

    for (let iu = 0; iu <= uSegs; iu++) {
      const u = (iu / uSegs) * 2 - 1;
      const pt = evaluatePetalPoint(u, v, isOuter, petalIndex, 0);
      positions.push(pt.x, pt.y, pt.z);

      const uvX = 0.5 - u * 0.48 * wRatio;
      const uvY = v;
      uvs.push(uvX, uvY);
    }
  }

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * (uSegs + 1) + iu;
      const b = a + 1;
      const c = a + (uSegs + 1);
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a small curved highlight patch floating slightly above a selected word on a petal.
 */
export function createPetalHighlightPatchGeometry(
  isOuter,
  petalIndex,
  uMin,
  uMax,
  vMin,
  vMax,
  normalOffset = 0.045
) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const uSegs = 10;
  const vSegs = 2;

  for (let iv = 0; iv <= vSegs; iv++) {
    const tv = iv / vSegs;
    const v = THREE.MathUtils.lerp(vMin, vMax, tv);
    for (let iu = 0; iu <= uSegs; iu++) {
      const tu = iu / uSegs;
      const u = THREE.MathUtils.lerp(uMax, uMin, tu);
      const pt = evaluatePetalPoint(u, v, isOuter, petalIndex, normalOffset);
      positions.push(pt.x, pt.y, pt.z);
      uvs.push(tu, tv);
    }
  }

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * (uSegs + 1) + iu;
      const b = a + 1;
      const c = a + (uSegs + 1);
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Evaluates a point along the slender, gently S-curved Lily stem.
 */
export function evaluateStemPoint(t) {
  const y = 0.06 - t * 7.4;
  const x = Math.sin(t * Math.PI * 0.95) * 0.34;
  const z = -Math.sin(t * Math.PI * 0.85) * 0.22;
  return new THREE.Vector3(x, y, z);
}

/**
 * Evaluates a point on a sleek lance-shaped Lily leaf emerging gracefully from the stem.
 */
export function evaluateLeafPoint(u, v, leafConfig, normalOffset = 0) {
  const { stemT, angle, length, maxHalfWidth, droop } = leafConfig;
  const origin = evaluateStemPoint(stemT);

  const vc = Math.max(0, Math.min(1, v));
  const uc = Math.max(-1, Math.min(1, u));

  const halfW = maxHalfWidth * getLeafHalfWidthRatio(vc);
  const r = 0.05 + length * Math.pow(vc, 0.94);
  const y = 0.82 * Math.sin(vc * Math.PI * 0.68) - droop * Math.pow(vc, 2.08);
  const cup = (0.12 * Math.abs(uc) - 0.04) * Math.sin(vc * Math.PI) + normalOffset;

  const localX = uc * halfW;
  const localR = r;
  const localY = y + cup;

  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);

  return new THREE.Vector3(
    origin.x + localX * cosA + localR * sinA,
    origin.y + localY,
    origin.z - localX * sinA + localR * cosA
  );
}

/**
 * Proportional-UV lance-shaped Lily leaf surface geometry.
 */
export function createProportionalLeafGeometry(leafConfig, uSegs = 18, vSegs = 40) {
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iv = 0; iv <= vSegs; iv++) {
    const v = iv / vSegs;
    const wRatio = getLeafHalfWidthRatio(v);

    for (let iu = 0; iu <= uSegs; iu++) {
      const u = (iu / uSegs) * 2 - 1;
      const pt = evaluateLeafPoint(u, v, leafConfig, 0);
      positions.push(pt.x, pt.y, pt.z);

      const uvX = 0.5 - u * 0.48 * wRatio;
      const uvY = v;
      uvs.push(uvX, uvY);
    }
  }

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * (uSegs + 1) + iu;
      const b = a + 1;
      const c = a + (uSegs + 1);
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Computes the upward surface normal at (u, v) on a lily leaf.
 */
export function evaluateLeafNormal(u, v, leafConfig) {
  const eps = 0.01;
  const p = evaluateLeafPoint(u, v, leafConfig, 0);
  const pu = evaluateLeafPoint(Math.min(1, u + eps), v, leafConfig, 0);
  const pv = evaluateLeafPoint(u, Math.min(1, v + eps), leafConfig, 0);
  const du = pu.sub(p);
  const dv = pv.sub(p);
  const n = new THREE.Vector3().crossVectors(dv, du).normalize();
  if (n.y < 0) n.negate();
  return n;
}

/**
 * Creates a small curved highlight patch floating slightly above a selected word on a lily leaf.
 */
export function createLeafHighlightPatchGeometry(
  leafConfig,
  uMin,
  uMax,
  vMin,
  vMax,
  normalOffset = 0.055
) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const uSegs = 8;
  const vSegs = 2;

  for (let iv = 0; iv <= vSegs; iv++) {
    const tv = iv / vSegs;
    const v = THREE.MathUtils.lerp(vMin, vMax, tv);
    for (let iu = 0; iu <= uSegs; iu++) {
      const tu = iu / uSegs;
      const u = THREE.MathUtils.lerp(uMax, uMin, tu);
      const pt = evaluateLeafPoint(u, v, leafConfig, normalOffset);
      positions.push(pt.x, pt.y, pt.z);
      uvs.push(tu, tv);
    }
  }

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * (uSegs + 1) + iu;
      const b = a + 1;
      const c = a + (uSegs + 1);
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Deterministic pseudo-random helper for balanced 3D scatter choreography.
 */
function seededRand(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Converts a grid-indexed petal or leaf BufferGeometry into a non-indexed tile geometry
 * where rectangular word-patch tiles (tileQuadsU x tileQuadsV quads) share scatter attributes
 * so the GPU vertex shader explodes every word patch across 3D space and swirls them smoothly
 * together into the solid 3D lily flower!
 */
export function prepareGridTileAssemblyGeometry(
  indexedGeo,
  uSegs,
  vSegs,
  {
    tileQuadsU = 4,
    tileQuadsV = 3,
    delayBase = 0.05,
    delaySpan = 0.28,
    scatterRadiusMin = 7.2,
    scatterRadiusMax = 15.8,
    seedOffset = 1,
  } = {}
) {
  const nonIndexed = indexedGeo.index ? indexedGeo.toNonIndexed() : indexedGeo.clone();
  const posAttr = nonIndexed.getAttribute('position');
  const vertCount = posAttr.count;

  const tileCenters = new Float32Array(vertCount * 3);
  const scatterPositions = new Float32Array(vertCount * 3);
  const scatterAxes = new Float32Array(vertCount * 3);
  const animParams = new Float32Array(vertCount * 3);

  const tileMap = new Map();
  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const quadIdx = iv * uSegs + iu;
      const baseVert = quadIdx * 6;
      const tU = Math.floor(iu / tileQuadsU);
      const tV = Math.floor(iv / tileQuadsV);
      const key = `${tU}_${tV}`;

      let bucket = tileMap.get(key);
      if (!bucket) {
        bucket = { verts: [], sumX: 0, sumY: 0, sumZ: 0, tV };
        tileMap.set(key, bucket);
      }

      for (let k = 0; k < 6; k++) {
        const vi = baseVert + k;
        if (vi >= vertCount) break;
        bucket.verts.push(vi);
        bucket.sumX += posAttr.getX(vi);
        bucket.sumY += posAttr.getY(vi);
        bucket.sumZ += posAttr.getZ(vi);
      }
    }
  }

  const maxTV = Math.max(1, Math.floor((vSegs - 1) / tileQuadsV));
  let tileIdx = 0;

  for (const bucket of tileMap.values()) {
    tileIdx++;
    const n = bucket.verts.length || 1;
    const cx = bucket.sumX / n;
    const cy = bucket.sumY / n;
    const cz = bucket.sumZ / n;

    const sBase = seedOffset * 971 + tileIdx * 31;
    const r1 = seededRand(sBase + 1);
    const r2 = seededRand(sBase + 2);
    const r3 = seededRand(sBase + 3);
    const r4 = seededRand(sBase + 4);
    const r5 = seededRand(sBase + 5);
    const r6 = seededRand(sBase + 6);

    const radius = scatterRadiusMin + r1 * (scatterRadiusMax - scatterRadiusMin);
    const theta = r2 * Math.PI * 2;
    const phi = Math.acos(2 * r3 - 1);
    const sx = Math.sin(phi) * Math.cos(theta) * radius;
    const sy = Math.cos(phi) * radius * 0.78 + 1.2;
    const sz = Math.sin(phi) * Math.sin(theta) * radius;

    const axRaw = r4 * 2 - 1;
    const ayRaw = r5 * 2 - 1;
    const azRaw = r6 * 2 - 1;
    const aLen = Math.hypot(axRaw, ayRaw, azRaw) || 1;
    const ax = axRaw / aLen;
    const ay = ayRaw / aLen;
    const az = azRaw / aLen;

    const vFrac = bucket.tV / maxTV;
    const delay = Math.min(0.45, delayBase + vFrac * delaySpan * 0.7 + seededRand(sBase + 7) * delaySpan * 0.35);
    const swirl = (seededRand(sBase + 8) > 0.5 ? 1 : -1) * (1.2 + seededRand(sBase + 9) * 1.9);
    const spin = (seededRand(sBase + 10) * 2 - 1) * 5.2;

    for (const vi of bucket.verts) {
      const i3 = vi * 3;
      tileCenters[i3] = cx;
      tileCenters[i3 + 1] = cy;
      tileCenters[i3 + 2] = cz;

      scatterPositions[i3] = sx;
      scatterPositions[i3 + 1] = sy;
      scatterPositions[i3 + 2] = sz;

      scatterAxes[i3] = ax;
      scatterAxes[i3 + 1] = ay;
      scatterAxes[i3 + 2] = az;

      animParams[i3] = delay;
      animParams[i3 + 1] = swirl;
      animParams[i3 + 2] = spin;
    }
  }

  nonIndexed.setAttribute('aTileCenter', new THREE.BufferAttribute(tileCenters, 3));
  nonIndexed.setAttribute('aScatterPos', new THREE.BufferAttribute(scatterPositions, 3));
  nonIndexed.setAttribute('aScatterAxis', new THREE.BufferAttribute(scatterAxes, 3));
  nonIndexed.setAttribute('aAnimParams', new THREE.BufferAttribute(animParams, 3));

  return nonIndexed;
}

/**
 * Converts tubular/center lily geometries (stem, pistil, stamens, anthers) into chunked
 * non-indexed scatter geometries so even the stem & stamens swirl together from scattered words!
 */
export function prepareChunkAssemblyGeometry(
  indexedGeo,
  {
    trianglesPerChunk = 10,
    delayBase = 0.0,
    delaySpan = 0.22,
    scatterRadiusMin = 6.5,
    scatterRadiusMax = 14.0,
    seedOffset = 50,
  } = {}
) {
  const nonIndexed = indexedGeo.index ? indexedGeo.toNonIndexed() : indexedGeo.clone();
  const posAttr = nonIndexed.getAttribute('position');
  const vertCount = posAttr.count;
  const vertsPerChunk = Math.max(3, trianglesPerChunk * 3);

  const tileCenters = new Float32Array(vertCount * 3);
  const scatterPositions = new Float32Array(vertCount * 3);
  const scatterAxes = new Float32Array(vertCount * 3);
  const animParams = new Float32Array(vertCount * 3);

  const totalChunks = Math.max(1, Math.ceil(vertCount / vertsPerChunk));

  for (let c = 0; c < totalChunks; c++) {
    const start = c * vertsPerChunk;
    const end = Math.min(vertCount, start + vertsPerChunk);
    const count = end - start;

    let sumX = 0, sumY = 0, sumZ = 0;
    for (let vi = start; vi < end; vi++) {
      sumX += posAttr.getX(vi);
      sumY += posAttr.getY(vi);
      sumZ += posAttr.getZ(vi);
    }
    const cx = sumX / count;
    const cy = sumY / count;
    const cz = sumZ / count;

    const sBase = seedOffset * 613 + c * 29;
    const r1 = seededRand(sBase + 1);
    const r2 = seededRand(sBase + 2);
    const r3 = seededRand(sBase + 3);
    const r4 = seededRand(sBase + 4);
    const r5 = seededRand(sBase + 5);
    const r6 = seededRand(sBase + 6);

    const radius = scatterRadiusMin + r1 * (scatterRadiusMax - scatterRadiusMin);
    const theta = r2 * Math.PI * 2;
    const phi = Math.acos(2 * r3 - 1);
    const sx = Math.sin(phi) * Math.cos(theta) * radius;
    const sy = Math.cos(phi) * radius * 0.8 + cy * 0.4;
    const sz = Math.sin(phi) * Math.sin(theta) * radius;

    const axRaw = r4 * 2 - 1;
    const ayRaw = r5 * 2 - 1;
    const azRaw = r6 * 2 - 1;
    const aLen = Math.hypot(axRaw, ayRaw, azRaw) || 1;
    const ax = axRaw / aLen;
    const ay = ayRaw / aLen;
    const az = azRaw / aLen;

    const delay = Math.min(
      0.42,
      delayBase + (c / totalChunks) * delaySpan * 0.65 + seededRand(sBase + 7) * delaySpan * 0.35
    );
    const swirl = (seededRand(sBase + 8) > 0.5 ? 1 : -1) * (1.1 + seededRand(sBase + 9) * 1.8);
    const spin = (seededRand(sBase + 10) * 2 - 1) * 4.8;

    for (let vi = start; vi < end; vi++) {
      const i3 = vi * 3;
      tileCenters[i3] = cx;
      tileCenters[i3 + 1] = cy;
      tileCenters[i3 + 2] = cz;

      scatterPositions[i3] = sx;
      scatterPositions[i3 + 1] = sy;
      scatterPositions[i3 + 2] = sz;

      scatterAxes[i3] = ax;
      scatterAxes[i3 + 1] = ay;
      scatterAxes[i3 + 2] = az;

      animParams[i3] = delay;
      animParams[i3 + 1] = swirl;
      animParams[i3 + 2] = spin;
    }
  }

  nonIndexed.setAttribute('aTileCenter', new THREE.BufferAttribute(tileCenters, 3));
  nonIndexed.setAttribute('aScatterPos', new THREE.BufferAttribute(scatterPositions, 3));
  nonIndexed.setAttribute('aScatterAxis', new THREE.BufferAttribute(scatterAxes, 3));
  nonIndexed.setAttribute('aAnimParams', new THREE.BufferAttribute(animParams, 3));

  return nonIndexed;
}
