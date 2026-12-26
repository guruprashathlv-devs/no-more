/**
 * NO MORE v5 — Procedural PBR Map Generators, Coastal Metadata & Reusable GLSL Chunks.
 * Zero external image/GLB downloads. All maps are tiny seamless offscreen canvases (~2 ms startup).
 */

import * as THREE from 'three';

export const COASTAL_ZONES = [
  { id: 'chennai', name: 'Chennai', waterBody: 'BAY OF BENGAL', lat: 13.05, lng: 80.2824, radiusKm: 120, isCoastal: true, defaultHeading: 95 },
  { id: 'mumbai', name: 'Mumbai', waterBody: 'ARABIAN SEA', lat: 19.076, lng: 72.8777, radiusKm: 110, isCoastal: true, defaultHeading: 265 },
  { id: 'tokyo', name: 'Tokyo', waterBody: 'TOKYO BAY', lat: 35.6762, lng: 139.6503, radiusKm: 120, isCoastal: true, defaultHeading: 145 },
  { id: 'new-york', name: 'New York', waterBody: 'ATLANTIC HARBOR', lat: 40.7128, lng: -74.006, radiusKm: 120, isCoastal: true, defaultHeading: 165 },
  { id: 'sydney', name: 'Sydney', waterBody: 'TASMAN SEA', lat: -33.8688, lng: 151.2093, radiusKm: 120, isCoastal: true, defaultHeading: 90 },
  { id: 'dubai', name: 'Dubai', waterBody: 'PERSIAN GULF', lat: 25.2048, lng: 55.2708, radiusKm: 120, isCoastal: true, defaultHeading: 315 },
  { id: 'london', name: 'London', waterBody: 'RIVER THAMES', lat: 51.5072, lng: -0.1276, radiusKm: 80, isCoastal: true, defaultHeading: 90 },
  { id: 'trichy', name: 'Tiruchirappalli', waterBody: 'CAUVERY BASIN', lat: 10.7905, lng: 78.7047, radiusKm: 90, isCoastal: false, defaultHeading: 180 },
  { id: 'paris', name: 'Paris', waterBody: 'SEINE BASIN', lat: 48.8566, lng: 2.3522, radiusKm: 90, isCoastal: false, defaultHeading: 180 },
  { id: 'cairo', name: 'Cairo', waterBody: 'NILE DELTA', lat: 30.0444, lng: 31.2357, radiusKm: 120, isCoastal: false, defaultHeading: 180 }
];

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function getLocationContext(lat, lng) {
  let nearest = null;
  let minD = Infinity;
  for (let i = 0; i < COASTAL_ZONES.length; i++) {
    const z = COASTAL_ZONES[i];
    const d = haversineKm(lat, lng, z.lat, z.lng);
    if (d < z.radiusKm && d < minD) {
      minD = d;
      nearest = z;
    }
  }
  if (nearest) return nearest;
  return {
    id: 'generic',
    name: `${lat.toFixed(2)}°, ${lng.toFixed(2)}°`,
    waterBody: 'GLOBAL OCEAN BASIN',
    lat,
    lng,
    isCoastal: true,
    defaultHeading: 120
  };
}

function fract(x) {
  return x - Math.floor(x);
}

function hash2(ix, iy, seed = 0) {
  return fract(Math.sin((ix * 127.1 + iy * 311.7 + seed * 74.7)) * 43758.5453123);
}

/**
 * Tileable Voronoi cracked-clay / salt-flat height + crack mask texture (RGBA).
 * R = crack edge mask (1 in fissure, 0 on flat plate)
 * G = cell height bevel
 * B = fine salt grain
 * A = 1
 */
function generateCrackedSeabedTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  const cells = 10;
  const ptsX = new Float32Array(cells * cells);
  const ptsY = new Float32Array(cells * cells);

  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      const idx = cy * cells + cx;
      ptsX[idx] = cx + 0.14 + hash2(cx, cy, 1.3) * 0.72;
      ptsY[idx] = cy + 0.14 + hash2(cx, cy, 7.9) * 0.72;
    }
  }

  for (let y = 0; y < size; y++) {
    const fy = (y / size) * cells;
    const cy = Math.floor(fy);
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells;
      const cx = Math.floor(fx);

      let f1 = 99;
      let f2 = 99;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const ncx = (cx + ox + cells) % cells;
          const ncy = (cy + oy + cells) % cells;
          const idx = ncy * cells + ncx;
          let px = ptsX[idx] + (cx + ox - ncx);
          let py = ptsY[idx] + (cy + oy - ncy);
          const dx = fx - px;
          const dy = fy - py;
          const d = Math.hypot(dx, dy);
          if (d < f1) {
            f2 = f1;
            f1 = d;
          } else if (d < f2) {
            f2 = d;
          }
        }
      }

      const edge = Math.max(0, 1 - (f2 - f1) / 0.11);
      const crack = Math.pow(edge, 1.8);
      const plate = Math.min(1, Math.max(0, 0.35 + (f2 - f1) * 0.95));
      const grain =
        0.5 +
        0.25 * Math.sin(x * 0.31 + y * 0.19) * Math.cos(x * 0.13 - y * 0.29) +
        0.25 * (hash2(x, y, 4.1) - 0.5);

      const p = (y * size + x) * 4;
      data[p] = Math.round(crack * 255);
      data[p + 1] = Math.round(plate * 255);
      data[p + 2] = Math.round(Math.min(1, Math.max(0, grain)) * 255);
      data[p + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Tileable micro-detail tangent-space normal map for close-up terrain sharpness (< 800 km).
 */
function generateMicroNormalTexture(size = 256) {
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * Math.PI * 2;
      const v = (y / size) * Math.PI * 2;
      const n1 = Math.sin(u * 6 + Math.cos(v * 5)) * 0.35;
      const n2 = Math.cos(u * 13 - Math.sin(v * 11)) * 0.22;
      const n3 = Math.sin(u * 23 + v * 19) * 0.14;
      const n4 = (hash2(x, y, 9.7) - 0.5) * 0.26;
      height[y * size + x] = n1 + n2 + n3 + n4;
    }
  }

  const data = new Uint8Array(size * size * 4);
  const strength = 2.4;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (height[y * size + xp] - height[y * size + xm]) * strength;
      const dy = (height[yp * size + x] - height[ym * size + x]) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      const p = (y * size + x) * 4;
      data[p] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      data[p + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      data[p + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      data[p + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralMaps() {
  return {
    crackMap: generateCrackedSeabedTexture(256),
    microNormal: generateMicroNormalTexture(256)
  };
}
