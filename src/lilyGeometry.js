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
 * @param {number} u - Across petal width in [-1, 1] (0 = midrib, ±1 = petal edge)
 * @param {number} v - Along petal length in [0, 1] (0 = throat base, 1 = pointed recurved tip)
 * @param {boolean} isOuter - Outer whorl (3 slender star petals) vs inner whorl (3 broad petals)
 * @param {number} petalIndex - 0..5
 * @param {number} normalOffset - Optional tiny offset along inner/upper surface normal
 */
export function evaluatePetalPoint(u, v, isOuter, petalIndex, normalOffset = 0) {
  const vc = Math.max(0, Math.min(1, v));
  const uc = Math.max(-1, Math.min(1, u));

  const whorlIdx = Math.floor(petalIndex / 2);
  const angle = (whorlIdx * Math.PI * 2) / 3 + (isOuter ? Math.PI / 3 : 0);

  // Inner petals are lush & broad; outer petals are sleeker & slightly longer (classic 6-star Lily)
  const maxHalfWidth = isOuter ? 1.44 : 1.68;
  const halfWidth = maxHalfWidth * getPetalHalfWidthRatio(vc);

  // Graceful open blooming star-lily arch with smooth reflexed pointed tips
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

  // Silky botanical cross-section: delicate midrib valley, smooth convex wings, gently rolled wavy rim
  const absU = Math.abs(uc);
  const env = Math.sin(vc * Math.PI);
  const midribValley = -0.20 * Math.exp(-Math.pow(absU / 0.24, 1.6));
  const wingArch = 0.28 * Math.sin(absU * Math.PI * 0.82);
  const edgeRoll = -0.22 * Math.pow(absU, 2.6);
  const silkyRuffle =
    (isOuter ? 0.032 : 0.048) * Math.sin(vc * 10.5 + petalIndex * 1.4) * Math.pow(absU, 2.3);

  const surfaceLift = (midribValley + wingArch + edgeRoll + silkyRuffle) * env + normalOffset;

  const localX = uc * halfWidth;
  // Gentle organic wrap so margins sweep smoothly around the petal curvature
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
 * High-resolution curved lily petal BufferGeometry with PROPORTIONAL UV mapping:
 *   uv.x = 0.5 - u * 0.48 * getPetalHalfWidthRatio(v)
 *   uv.y = v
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
