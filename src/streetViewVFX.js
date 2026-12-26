/**
 * NO MORE v5 — Lazily Loaded Live Disaster Street View WebGL Shader Overlay.
 *
 * Synchronizes a transparent GLSL atmospheric & ground-reaction layer + GPU particles
 * directly to the live Street View POV (heading, pitch, zoom) — works both over
 * Google StreetViewPanorama AND over the zero-key interactive fallback horizon!
 */

import * as THREE from 'three';
import { getLocationContext } from './procedural.js';

const SV_OVERLAY_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const SV_OVERLAY_FRAG = /* glsl */ `
uniform float uTime;
uniform float uHeading;
uniform float uPitch;
uniform float uZoom;
uniform float uAspect;
uniform float uIsCoastal;
uniform float uHasGoogleSV;
uniform sampler2D uCrackMap;

uniform float uOceanDrain;
uniform float uAtmosphereMissing;
uniform float uGravityMissing;
uniform float uEmpBlackout;
uniform float uSupervolcano;
uniform float uOxygenCollapse;
uniform float uIceAge;
uniform float uMissiles;
uniform float uSolarFlare;

varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.06;
    a *= 0.48;
  }
  return v;
}

float voronoiEdge(vec2 p) {
  vec2 n = floor(p);
  vec2 f = fract(p);
  float md = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = vec2(hash(n + g), hash(n + g + vec2(13.7, 7.1)));
      vec2 r = g + o - f;
      md = min(md, dot(r, r));
    }
  }
  return sqrt(md);
}

void main() {
  // Screen-space ray angle synchronized to Street View POV (heading, pitch, zoom)
  float fovScale = 1.0 / max(0.65, 0.8 + uZoom * 0.45);
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0) * fovScale;
  float pitchRad = radians(clamp(uPitch, -75.0, 75.0));
  float headRad = radians(uHeading);

  // Horizon Y shifts smoothly with camera pitch
  float horizonY = 0.5 - tan(pitchRad) * 0.62 * (0.8 + uZoom * 0.3);
  float relY = vUv.y - horizonY;
  float isBelow = smoothstep(0.04, -0.08, relY);
  float isAbove = smoothstep(-0.02, 0.16, relY);

  vec3 col = vec3(0.0);
  float alpha = 0.0;

  // --- ZERO-KEY SILHOUETTE BASE (only visible when Google Street View isn't active) ---
  if (uHasGoogleSV < 0.5) {
    float az = atan(p.x, 1.0) + headRad;
    float skyGrad = clamp((relY + 0.05) * 1.4, 0.0, 1.0);
    vec3 skyCol = mix(vec3(0.11, 0.16, 0.24), vec3(0.02, 0.04, 0.08), skyGrad);
    // Warm coastal glow toward ocean heading when normal; bleached desert when drained
    float seaDir = 0.5 + 0.5 * cos(az - radians(95.0));
    vec3 waterCol = mix(vec3(0.03, 0.09, 0.16), vec3(0.08, 0.22, 0.34), seaDir * uIsCoastal);
    // Subtle city skyline silhouette on opposite side
    float bld = step(0.0, (0.04 + 0.08 * hash(vec2(floor(az * 14.0), 3.1))) - relY)
              * step(-0.01, relY) * (1.0 - smoothstep(0.35, 0.85, seaDir * uIsCoastal));
    float ground = mix(0.0, 1.0, isBelow);
    vec3 baseCol = mix(skyCol, waterCol, ground);
    baseCol = mix(baseCol, vec3(0.02, 0.025, 0.04), bld * 0.9);
    // Soft horizon rim
    baseCol += vec3(0.18, 0.28, 0.42) * exp(-pow(relY / 0.045, 2.0)) * 0.42;
    col = baseCol;
    alpha = 0.94;
  }

  // --- 1. OCEANS DELETED: Cracked Seabed / Arid Salt-Flat Ground Shader + Heat Shimmer ---
  if (uOceanDrain > 0.02) {
    float shimmer = sin(vUv.y * 95.0 - uTime * 4.5 + noise(vUv * 8.0 + uTime) * 4.0) * 0.008 * uOceanDrain;
    float depth = max(0.02, -relY + 0.02);
    // Perspective plane projection synced to camera heading & pitch
    vec2 groundUv = vec2((vUv.x - 0.5 + shimmer) / depth * 0.42 + uHeading * 0.028, 0.55 / depth);
    vec4 crackSample = texture2D(uCrackMap, groundUv * 0.85);
    float crackMask = crackSample.r;
    float plateH = crackSample.g;
    float grain = crackSample.b;

    // Bleached ochre salt-flat palette for drained Bay of Bengal / coastal basins
    vec3 saltPlate = mix(vec3(0.56, 0.44, 0.29), vec3(0.76, 0.65, 0.48), plateH * 0.65 + grain * 0.35);
    vec3 fissure = vec3(0.16, 0.11, 0.07);
    vec3 bedCol = mix(saltPlate, fissure, crackMask * 0.85);

    // Distance atmospheric dust fade near horizon
    float hFade = exp(-depth * 4.2);
    bedCol = mix(bedCol, vec3(0.78, 0.66, 0.48), hFade * 0.72);

    // Faint receding mist ribbons
    float mist = fbm(vec2(groundUv.x * 0.6 + uTime * 0.18, relY * 8.0)) * exp(-abs(relY) * 7.0);
    bedCol += vec3(0.85, 0.72, 0.52) * mist * 0.28;

    float bedAlpha = isBelow * uOceanDrain * (uHasGoogleSV > 0.5 ? 0.74 : 0.92);
    col = mix(col, bedCol, bedAlpha);
    alpha = max(alpha, bedAlpha);

    // Harsh bleached desert heat-haze band along horizon
    float haze = exp(-pow(relY / 0.12, 2.0)) * uOceanDrain * 0.38;
    col = mix(col, vec3(0.88, 0.72, 0.48), haze);
    alpha = max(alpha, haze);
  }

  // --- 2. ATMOSPHERE DELETED: Pitch-black space sky + twinkling stars ---
  if (uAtmosphereMissing > 0.02) {
    vec2 starUv = vec2(vUv.x + headRad * 0.35, vUv.y - pitchRad * 0.35) * 42.0;
    vec2 cid = floor(starUv);
    vec2 cf = fract(starUv) - 0.5;
    float rnd = hash(cid);
    float star = step(0.965, rnd) * smoothstep(0.16, 0.01, length(cf)) * (0.65 + 0.35 * sin(uTime * 3.0 + rnd * 40.0));
    float skyA = isAbove * uAtmosphereMissing * (uHasGoogleSV > 0.5 ? 0.82 : 0.95);
    col = mix(col, vec3(0.01, 0.012, 0.02) + vec3(0.92, 0.95, 1.0) * star * 1.4, skyA);
    alpha = max(alpha, skyA);
  }

  // --- 3. SUPERVOLCANO / OXYGEN COLLAPSE: Volumetric FBM ash & amber smog ---
  float smokeAmt = max(uSupervolcano, uOxygenCollapse * 0.8);
  if (smokeAmt > 0.02) {
    float n1 = fbm(vec2(vUv.x * 3.6 + uHeading * 0.015 + uTime * 0.12, vUv.y * 2.4 + uTime * 0.04));
    float n2 = fbm(vec2(vUv.x * 6.2 - uTime * 0.09, vUv.y * 3.8 - uTime * 0.02));
    float density = smoothstep(0.28, 0.88, n1 * 0.65 + n2 * 0.35) * smokeAmt;
    vec3 ashCol = vec3(0.16, 0.15, 0.14);
    vec3 smogCol = vec3(0.58, 0.34, 0.12);
    vec3 cloudCol = mix(ashCol, smogCol, clamp(uOxygenCollapse / max(smokeAmt, 0.01), 0.0, 1.0));
    float sAlpha = density * 0.64;
    col = mix(col, cloudCol, sAlpha);
    alpha = max(alpha, sAlpha);
  }

  // --- 4. LOVE / HOPE / FEAR DELETED: Distant Missile Contrails & Horizon Impact Flashes ---
  if (uMissiles > 0.03) {
    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      float xBase = fract(0.14 + fi * 0.24 + sin(headRad + fi) * 0.08);
      float prog = fract(uTime * (0.28 + fi * 0.05) + fi * 0.27);
      // Curved launch arc rising over skyline then plunging toward horizon
      float arcX = xBase + (prog - 0.5) * 0.18 * (mod(fi, 2.0) == 0.0 ? 1.0 : -1.0);
      float arcY = horizonY + 0.02 + sin(prog * 3.14159) * (0.24 + fi * 0.04);

      float dx = (vUv.x - arcX) * uAspect;
      float dy = vUv.y - arcY;
      float dHead = length(vec2(dx, dy));
      float headGlow = exp(-pow(dHead / 0.016, 2.0)) * uMissiles;

      // Smoke contrail along previous arc segment
      float tTrail = clamp((vUv.x - (xBase - 0.09)) / 0.18, 0.0, 1.0);
      float yTrail = horizonY + 0.02 + sin(tTrail * 3.14159) * (0.24 + fi * 0.04);
      float trailDist = abs(vUv.y - yTrail);
      float trail = exp(-pow(trailDist / 0.0055, 2.0)) * smoothstep(0.0, 0.1, tTrail) * smoothstep(prog + 0.02, prog - 0.02, tTrail);
      trail *= (0.45 + 0.55 * fbm(vUv * 18.0 + uTime * 0.5));

      col += vec3(1.0, 0.72, 0.32) * headGlow * 1.8;
      col += vec3(0.92, 0.90, 0.86) * trail * uMissiles * 0.72;
      alpha = max(alpha, clamp(headGlow + trail * uMissiles * 0.7, 0.0, 1.0));

      // Horizon impact flash when projectile lands
      if (prog > 0.88) {
        float flashT = 1.0 - (prog - 0.88) / 0.12;
        float impactX = xBase + 0.09 * (mod(fi, 2.0) == 0.0 ? 1.0 : -1.0);
        float dFlash = length(vec2((vUv.x - impactX) * uAspect, vUv.y - (horizonY + 0.01)));
        float flash = exp(-pow(dFlash / 0.09, 2.0)) * flashT * uMissiles;
        col += vec3(1.0, 0.62, 0.22) * flash * 1.9;
        alpha = max(alpha, clamp(flash * 0.88, 0.0, 1.0));
      }
    }
  }

  // --- 5. ICE AGE: Crystalline Voronoi Frost Creep around Viewport Edges ---
  if (uIceAge > 0.02) {
    float edgeDist = length((vUv - 0.5) * vec2(1.05, 1.08));
    float vor = voronoiEdge(vUv * 14.0 + uHeading * 0.02);
    float frostMask = smoothstep(0.32, 0.72, edgeDist + (1.0 - vor) * 0.22) * uIceAge;
    vec3 frostCol = mix(vec3(0.62, 0.82, 0.98), vec3(0.92, 0.97, 1.0), vor);
    col = mix(col, frostCol, frostMask * 0.72);
    alpha = max(alpha, frostMask * 0.72);
  }

  // --- 6. EMP BLACKOUT: Deep blackout + pulsing crimson emergency vignette ---
  if (uEmpBlackout > 0.02) {
    float d = length((vUv - 0.5) * 1.45);
    float vig = smoothstep(0.28, 1.05, d) * uEmpBlackout;
    float pulse = 0.5 + 0.5 * sin(uTime * 3.1);
    vec3 empCol = mix(vec3(0.01, 0.012, 0.018), vec3(0.42, 0.04, 0.04), pulse * 0.32);
    col = mix(col, empCol, vig * 0.82);
    alpha = max(alpha, vig * 0.82);
  }

  // --- 7. SOLAR FLARE GLARE ---
  if (uSolarFlare > 0.02) {
    float glare = exp(-pow(length((vUv - vec2(0.5, horizonY + 0.18)) * vec2(uAspect, 1.0)) / 0.45, 2.0));
    col += vec3(1.0, 0.78, 0.42) * glare * uSolarFlare * 0.45;
    alpha = max(alpha, glare * uSolarFlare * 0.35);
  }

  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
`;

export class StreetViewVFXOverlay {
  constructor(containerEl, crackMap, quality = 'balanced') {
    this.container = containerEl;
    this.quality = quality;
    this.enabled = false;
    this.heading = 95;
    this.pitch = 2;
    this.zoom = 1;
    this.hasGoogleSV = false;
    this.location = getLocationContext(13.05, 80.2824);
    this.time = 0;

    // Interactive drag look-around when viewing zero-key fallback
    this._dragging = false;
    this._lastX = 0;
    this._lastY = 0;

    // Wrapper canvas (pointer-events: none so native Street View stays draggable)
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'sv-vfx-canvas';
    this.container.appendChild(this.canvas);

    // Diegetic coastal telemetry tag
    this.tagEl = document.createElement('div');
    this.tagEl.className = 'sv-vfx-tag is-hidden';
    this.container.appendChild(this.tagEl);
    this._lastTag = '';

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: false,
      powerPreference: 'high-performance'
    });
    this.renderer.setClearColor(0x000000, 0);

    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.uniforms = {
      uTime: { value: 0 },
      uHeading: { value: this.heading },
      uPitch: { value: this.pitch },
      uZoom: { value: this.zoom },
      uAspect: { value: 16 / 9 },
      uIsCoastal: { value: 1.0 },
      uHasGoogleSV: { value: 0.0 },
      uCrackMap: { value: crackMap },
      uOceanDrain: { value: 0 },
      uAtmosphereMissing: { value: 0 },
      uGravityMissing: { value: 0 },
      uEmpBlackout: { value: 0 },
      uSupervolcano: { value: 0 },
      uOxygenCollapse: { value: 0 },
      uIceAge: { value: 0 },
      uMissiles: { value: 0 },
      uSolarFlare: { value: 0 }
    };

    const quadGeo = new THREE.PlaneGeometry(2, 2);
    this.quadMat = new THREE.ShaderMaterial({
      vertexShader: SV_OVERLAY_VERT,
      fragmentShader: SV_OVERLAY_FRAG,
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      depthTest: false
    });
    this.scene.add(new THREE.Mesh(quadGeo, this.quadMat));

    // Pooled GPU particles (salt dust / upward gravity debris / horizontal snow) — 1 draw call
    this.particleCount = quality === 'low' ? 140 : quality === 'ultra' ? 320 : 220;
    const pPos = new Float32Array(this.particleCount * 3);
    this.pSeeds = [];
    for (let i = 0; i < this.particleCount; i++) {
      const x = Math.random() * 2 - 1;
      const y = Math.random() * 2 - 1;
      pPos[i * 3] = x;
      pPos[i * 3 + 1] = y;
      pPos[i * 3 + 2] = 0;
      this.pSeeds.push({
        x,
        y,
        speed: 0.14 + Math.random() * 0.42,
        phase: Math.random() * Math.PI * 2
      });
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    this.particleMat = new THREE.PointsMaterial({
      color: '#e8d7b8',
      size: 3.5,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    this.particles = new THREE.Points(pGeo, this.particleMat);
    this.scene.add(this.particles);

    this._onResizeBound = () => this.resize();
    window.addEventListener('resize', this._onResizeBound);
    this._bindFallbackDrag();
    this.resize();
  }

  _bindFallbackDrag() {
    this.container.addEventListener('pointerdown', (e) => {
      if (this.hasGoogleSV) return;
      this._dragging = true;
      this._lastX = e.clientX;
      this._lastY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this._dragging || this.hasGoogleSV) return;
      const dx = e.clientX - this._lastX;
      const dy = e.clientY - this._lastY;
      this._lastX = e.clientX;
      this._lastY = e.clientY;
      this.heading = (this.heading - dx * 0.25 + 360) % 360;
      this.pitch = Math.max(-55, Math.min(55, this.pitch + dy * 0.2));
    });
    window.addEventListener('pointerup', () => {
      this._dragging = false;
    });
  }

  bindGooglePanorama(pano) {
    if (!pano) return;
    this.hasGoogleSV = true;
    const sync = () => {
      const pov = pano.getPov?.();
      if (pov) {
        this.heading = pov.heading ?? this.heading;
        this.pitch = pov.pitch ?? this.pitch;
      }
      this.zoom = pano.getZoom?.() ?? this.zoom;
    };
    pano.addListener?.('pov_changed', sync);
    pano.addListener?.('zoom_changed', sync);
    sync();
  }

  setLocation(lat, lng) {
    const loc = getLocationContext(lat, lng);
    if (loc.id !== this.location.id) {
      this.location = loc;
      this.heading = loc.defaultHeading;
    }
  }

  setQuality(tier) {
    this.quality = tier;
    this.resize();
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const dpr = this.quality === 'low' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.uniforms.uAspect.value = w / Math.max(1, h);
  }

  _buildTagText(smooth) {
    if ((smooth.oceanDrain || 0) > 0.25) {
      return this.location.isCoastal
        ? `${this.location.waterBody}: DRAINED · 0 m SEA LEVEL · SALT DUST ACTIVE`
        : `${this.location.waterBody}: PARCHED · 0% MOISTURE · DUST HAZE`;
    }
    if ((smooth.missiles || 0) > 0.2) {
      return `${this.location.name.toUpperCase()} SKYLINE · BALLISTIC LAUNCHES DETECTED`;
    }
    if ((smooth.atmosphere || 1) < 0.4) {
      return `ATMOSPHERE STRIPPED · VACUUM SKY OVER ${this.location.name.toUpperCase()}`;
    }
    if ((smooth.iceAge || 0) > 0.25) {
      return `RUNAWAY ICE AGE · SUB-ZERO WHITEOUT IN ${this.location.name.toUpperCase()}`;
    }
    if ((smooth.empBlackout || 0) > 0.25) {
      return `EMP BLACKOUT · GRID OFFLINE ACROSS ${this.location.name.toUpperCase()}`;
    }
    if ((smooth.supervolcano || 0) > 0.25) {
      return `SUPERVOLCANO ASH FALL · VISIBILITY CRITICAL`;
    }
    if ((smooth.gravityMissing || 0) > 0.25) {
      return `GRAVITY LOSS · SURFACE DEBRIS LIFTING`;
    }
    return '';
  }

  update(dt, smooth, visible) {
    if (!visible) return;
    this.time += dt;

    const u = this.uniforms;
    u.uTime.value = this.time;
    u.uHeading.value = this.heading;
    u.uPitch.value = this.pitch;
    u.uZoom.value = this.zoom;
    u.uIsCoastal.value = this.location.isCoastal ? 1.0 : 0.35;
    u.uHasGoogleSV.value = this.hasGoogleSV ? 1.0 : 0.0;

    u.uOceanDrain.value = smooth.oceanDrain || 0;
    u.uAtmosphereMissing.value = Math.max(0, 1 - (smooth.atmosphere ?? 1));
    u.uGravityMissing.value = smooth.gravityMissing || 0;
    u.uEmpBlackout.value = smooth.empBlackout || 0;
    u.uSupervolcano.value = smooth.supervolcano || 0;
    u.uOxygenCollapse.value = smooth.oxygenCollapse || 0;
    u.uIceAge.value = smooth.iceAge || 0;
    u.uMissiles.value = smooth.missiles || 0;
    u.uSolarFlare.value = smooth.solarFlare || 0;

    // Pooled particle reaction (salt dust / upward debris / horizontal snow)
    const dustMode = smooth.oceanDrain || 0;
    const snowMode = smooth.iceAge || 0;
    const gravMode = smooth.gravityMissing || 0;
    const pStrength = Math.max(dustMode * 0.72, snowMode * 0.85, gravMode * 0.9);
    this.particles.visible = pStrength > 0.04;

    if (this.particles.visible) {
      this.particleMat.opacity = Math.min(0.85, pStrength);
      if (snowMode >= dustMode && snowMode >= gravMode) {
        this.particleMat.color.set('#eef6ff');
        this.particleMat.size = 3.2;
      } else if (gravMode >= dustMode) {
        this.particleMat.color.set('#cbd5e1');
        this.particleMat.size = 4.2;
      } else {
        this.particleMat.color.set('#e8cfa2');
        this.particleMat.size = 3.4;
      }

      const attr = this.particles.geometry.attributes.position;
      const arr = attr.array;
      for (let i = 0; i < this.particleCount; i++) {
        const s = this.pSeeds[i];
        if (gravMode > 0.2) {
          s.y += dt * s.speed * (0.45 + gravMode);
          s.x += Math.sin(this.time + s.phase) * dt * 0.08;
        } else {
          // Horizontal salt dust or blowing blizzard snow
          s.x -= dt * s.speed * (snowMode > 0.2 ? 0.95 : 0.55);
          s.y += (snowMode > 0.2 ? -0.18 : 0.04) * dt * s.speed;
        }
        if (s.x < -1.05) s.x = 1.05;
        if (s.x > 1.05) s.x = -1.05;
        if (s.y > 1.05) s.y = -1.05;
        if (s.y < -1.05) s.y = 1.05;
        arr[i * 3] = s.x;
        arr[i * 3 + 1] = s.y;
      }
      attr.needsUpdate = true;
    }

    const tag = this._buildTagText(smooth);
    if (tag !== this._lastTag) {
      this._lastTag = tag;
      this.tagEl.textContent = tag;
      this.tagEl.classList.toggle('is-hidden', !tag);
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    window.removeEventListener('resize', this._onResizeBound);
    this.scene.traverse((obj) => {
      obj.geometry?.dispose();
      obj.material?.dispose();
    });
    this.renderer.dispose();
    this.canvas.remove();
    this.tagEl.remove();
  }
}
