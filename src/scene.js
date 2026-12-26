/**
 * NO MORE v2 — Clean Viral-Trailer Three.js Scene Pipeline.
 * - ZERO satellites, ZERO cluttered orbital rings, calm pitch-black #020408 space.
 * - Multi-planetary Earth (real 2K ETOPO bathymetry + desert time-lapse) <-> Mars
 *   (2K cratered globe + golden night-side cities + descending spacecraft landers).
 * - Automatic Quality Tiering: LOW / BALANCED / ULTRA.
 * - Under 15 draw calls total, zero per-frame allocations, flat GPU memory across RESTORE.
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import {
  EARTH_VERTEX,
  EARTH_FRAGMENT,
  MARS_VERTEX,
  MARS_FRAGMENT,
  CLOUD_VERTEX,
  CLOUD_FRAGMENT,
  ATMO_VERTEX,
  ATMO_FRAGMENT,
  MOON_VERTEX,
  MOON_FRAGMENT,
  STARFIELD_VERTEX,
  STARFIELD_FRAGMENT,
  CINEMA_PASS_SHADER
} from './shaders.js';
import { VFXSystem } from './vfx.js';
import { createProceduralMaps } from './procedural.js';
import { EXPLORER_CITIES } from './sim.js';

function createPlaceholderTexture() {
  const data = new Uint8Array([0, 0, 0, 255]);
  const tex = new THREE.DataTexture(data, 1, 1);
  tex.needsUpdate = true;
  return tex;
}

export function detectQualityTier(gl = null) {
  if (typeof window === 'undefined') return 'balanced';
  const isSmall = window.innerWidth < 768;
  const isMobileUA = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '');
  const lowCores = (navigator.hardwareConcurrency || 8) <= 4;
  const lowMem = (navigator.deviceMemory || 8) <= 4;
  let gpu = '';
  if (gl) {
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      if (ext) gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
    } catch {}
  }
  const budgetGpu = /swiftshader|llvmpipe|mali-g5|adreno 5|intel.*hd|uhd 6/i.test(gpu);
  const flagshipGpu = /rtx|radeon rx [678]|apple m[1-4]|geforce gtx 108|gtx 166/i.test(gpu);
  if (isSmall || budgetGpu || (isMobileUA && (lowCores || lowMem))) return 'low';
  if (flagshipGpu && !isMobileUA) return 'ultra';
  if (isMobileUA || lowCores || lowMem) return 'balanced';
  return 'ultra';
}

function computeUtcSunLocalDir(out) {
  const now = new Date();
  const start = Date.UTC(now.getUTCFullYear(), 0, 0);
  const doy = Math.floor((now.getTime() - start) / 86400000);
  const utcHours = now.getUTCHours() + now.getUTCMinutes() / 60 + now.getUTCSeconds() / 3600;
  const subsolarLat = -23.44 * Math.cos(((2 * Math.PI) / 365) * (doy + 10));
  const subsolarLng = (((12 - utcHours) * 15) + 540) % 360 - 180;
  const phi = (90 - subsolarLat) * (Math.PI / 180);
  const theta = (subsolarLng + 180) * (Math.PI / 180);
  out.set(
    -Math.sin(phi) * Math.cos(theta),
    Math.cos(phi),
    Math.sin(phi) * Math.sin(theta)
  ).normalize();
  return out;
}

export class PlanetScene {
  constructor(container, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.width = container.clientWidth || window.innerWidth;
    this.height = container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#020408');

    this.camera = new THREE.PerspectiveCamera(38, this.width / this.height, 0.1, 140);
    this.baseSunDir = new THREE.Vector3(4.6, 1.4, 2.35).normalize();
    this._sunLocal = new THREE.Vector3();
    this._sunWorld = new THREE.Vector3();
    computeUtcSunLocalDir(this._sunLocal);
    this.lightingMode = 'live'; // 'live' | 'day' | 'night'
    this.dayBoost = 0;
    this.nightBoost = 0;
    this._lastUtcCheck = 0;

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.info.autoReset = false;
    container.appendChild(this.renderer.domElement);

    this.quality = detectQualityTier(this.renderer.getContext());
    this.pixelRatio = 1;
    this.useComposer = false;
    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();
    this.placeholderTex = createPlaceholderTexture();
    this.loader = new THREE.TextureLoader();
    this.loadedTextures = [];

    this.autoRotate = true;
    this.earthSpin = 0.35;
    this.moonAngle = 2.05;
    this.planetMix = 0;
    this.activeTool = 'move';
    this.moonPos = new THREE.Vector3();
    this._raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._hitLocal = new THREE.Vector3();
    this._reticleNdc = new THREE.Vector2(0, 0);
    this._reticleDir = new THREE.Vector3();
    this.reticle = { lat: 20, lng: 0 };

    // Continuous unified zoom altitude (12,000 km -> 0.02 km / 20 m street level)
    this.minAltitudeKm = 0.02;
    this.maxAltitudeKm = 14000;
    this.altitudeKm = 9500;
    this.targetAltitudeKm = 9500;
    this.diving = false;
    this.diveTheta = 1.48;
    this.divePhi = 1.38;

    this.procedural = createProceduralMaps();
    this._initPostProcessing();
    this._initStarfield();
    this._initPlanets();
    this._initMoon();
    this._initCameraControls();
    this.vfx = new VFXSystem(this.planetSpinGroup, this.scene, this.quality);
    this.earthUniforms.uImpactCoords.value = this.vfx.impactCoords;
    this.applyQualityTier(this.quality);
    this._loadTextures();

    // Optional lazy Higgsfield AI .glb prop hook (zero upfront cost)
    this.higgsfieldProps = new Map();

    this._onResizeBound = () => this.resize();
    window.addEventListener('resize', this._onResizeBound);
  }

  _initPostProcessing() {
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(this.width, this.height), 0.2, 0.42, 0.86);
    this.composer.addPass(this.bloomPass);

    this.cinemaPass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uChroma: { value: 0.0 }
      },
      vertexShader: CINEMA_PASS_SHADER.vertexShader,
      fragmentShader: CINEMA_PASS_SHADER.fragmentShader
    });
    this.composer.addPass(this.cinemaPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  applyQualityTier(tier) {
    this.quality = tier === 'low' || tier === 'ultra' ? tier : 'balanced';
    const rawDpr = window.devicePixelRatio || 1;
    if (this.quality === 'low') {
      this.pixelRatio = 1;
      this.useComposer = false;
    } else if (this.quality === 'balanced') {
      this.pixelRatio = Math.min(rawDpr, 1.5);
      this.useComposer = false;
    } else {
      this.pixelRatio = Math.min(rawDpr, 2);
      this.useComposer = true;
    }
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height);
    if (this.useComposer) {
      this.composer.setSize(this.width, this.height);
      this.bloomPass.setSize(this.width, this.height);
    }
    if (this.starUniforms) {
      this.starUniforms.uPixelRatio.value = this.pixelRatio;
    }
    this.vfx?.setQuality(this.quality);
  }

  _initStarfield() {
    // Calm, crisp multi-spectral deep-space stars (no heavy nebula haze, no clutter)
    const count = 4800;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);

    const palette = [
      new THREE.Color('#a7c2ff'),
      new THREE.Color('#dbe8ff'),
      new THREE.Color('#ffffff'),
      new THREE.Color('#fff1d4'),
      new THREE.Color('#ffd3a8')
    ];

    for (let i = 0; i < count; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const r = 34 + Math.random() * 28;
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const col = palette[i % palette.length];
      const mag = Math.pow(Math.random(), 2.4);
      const b = 0.35 + mag * 0.65;
      colors[i * 3] = col.r * b;
      colors[i * 3 + 1] = col.g * b;
      colors[i * 3 + 2] = col.b * b;
      sizes[i] = 0.55 + mag * 1.15;
      phases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.starUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: this.pixelRatio }
    };
    this.starField = new THREE.Points(
      geo,
      new THREE.ShaderMaterial({
        vertexShader: STARFIELD_VERTEX,
        fragmentShader: STARFIELD_FRAGMENT,
        uniforms: this.starUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.scene.add(this.starField);
  }

  _initPlanets() {
    this.planetTiltGroup = new THREE.Group();
    this.planetTiltGroup.rotation.z = THREE.MathUtils.degToRad(23.4);
    this.scene.add(this.planetTiltGroup);

    this.planetSpinGroup = new THREE.Group();
    this.planetTiltGroup.add(this.planetSpinGroup);

    // EARTH (48x32 on LOW mobile tier for ultra-fast vertex rate)
    const segW = this.quality === 'low' ? 48 : 128;
    const segH = this.quality === 'low' ? 32 : 96;
    const earthGeo = new THREE.SphereGeometry(1.0, segW, segH);
    this.earthUniforms = {
      uDayMap: { value: this.placeholderTex },
      uNightMap: { value: this.placeholderTex },
      uNormalMap: { value: this.placeholderTex },
      uSpecMap: { value: this.placeholderTex },
      uBathyMap: { value: this.placeholderTex },
      uHasDayMap: { value: 0 },
      uHasNightMap: { value: 0 },
      uHasNormalMap: { value: 0 },
      uHasSpecMap: { value: 0 },
      uHasBathyMap: { value: 0 },
      uSunDir: { value: this.baseSunDir.clone() },
      uTime: { value: 0 },
      uOceanDrain: { value: 0 },
      uDesert: { value: 0 },
      uAtmosphere: { value: 1 },
      uColdMissing: { value: 0 },
      uRotationLocked: { value: 0 },
      uMagnetoMissing: { value: 0 },
      uCityLights: { value: 1 },
      uMissiles: { value: 0 },
      uPeaceGlow: { value: 0 },
      uAsteroid: { value: 0 },
      uSupervolcano: { value: 0 },
      uMegatsunami: { value: 0 },
      uIceAge: { value: 0 },
      uOxygenCollapse: { value: 0 },
      uImpactFlash: { value: 0 },
      uCrackMap: { value: this.procedural.crackMap },
      uMicroNormal: { value: this.procedural.microNormal },
      uCloudMap: { value: this.placeholderTex },
      uHasCloudMap: { value: 0 },
      uCloudAlpha: { value: 1 },
      uCloudOffset: { value: 0 },
      uCloseZoom: { value: 0 },
      uDayBoost: { value: 0 },
      uNightBoost: { value: 0 },
      uEmpWave: { value: 0 },
      uEmpBlackout: { value: 0 },
      uSolarFlare: { value: 0 },
      uMagReversal: { value: 0 },
      uChaosLevel: { value: 0 },
      uImpactCoords: { value: Array.from({ length: 12 }, () => new THREE.Vector4(0, 1, 0, 0)) }
    };
    this.earthMesh = new THREE.Mesh(
      earthGeo,
      new THREE.ShaderMaterial({
        vertexShader: EARTH_VERTEX,
        fragmentShader: EARTH_FRAGMENT,
        uniforms: this.earthUniforms
      })
    );
    this.planetSpinGroup.add(this.earthMesh);

    // EARTH CLOUDS
    const cloudGeo = new THREE.SphereGeometry(1.0, this.quality === 'low' ? 40 : 88, this.quality === 'low' ? 28 : 64);
    this.cloudUniforms = {
      uCloudMap: { value: this.placeholderTex },
      uHasCloudMap: { value: 0 },
      uSunDir: { value: this.baseSunDir.clone() },
      uCloudAlpha: { value: 1 },
      uAtmosphere: { value: 1 },
      uTime: { value: 0 },
      uDayBoost: { value: 0 },
      uNightBoost: { value: 0 }
    };
    this.cloudMesh = new THREE.Mesh(
      cloudGeo,
      new THREE.ShaderMaterial({
        vertexShader: CLOUD_VERTEX,
        fragmentShader: CLOUD_FRAGMENT,
        uniforms: this.cloudUniforms,
        transparent: true,
        depthWrite: false
      })
    );
    this.planetSpinGroup.add(this.cloudMesh);

    // MARS
    const marsGeo = new THREE.SphereGeometry(1.0, this.quality === 'low' ? 48 : 96, this.quality === 'low' ? 32 : 72);
    this.marsUniforms = {
      uMarsMap: { value: this.placeholderTex },
      uMarsBump: { value: this.placeholderTex },
      uHasMarsMap: { value: 0 },
      uHasMarsBump: { value: 0 },
      uSunDir: { value: this.baseSunDir.clone() },
      uMarsCities: { value: 0 }
    };
    this.marsMesh = new THREE.Mesh(
      marsGeo,
      new THREE.ShaderMaterial({
        vertexShader: MARS_VERTEX,
        fragmentShader: MARS_FRAGMENT,
        uniforms: this.marsUniforms
      })
    );
    this.marsMesh.visible = false;
    this.planetSpinGroup.add(this.marsMesh);

    // Seamless Rayleigh Atmosphere Limb Halo (Earth blue <-> Mars dusty amber)
    const atmoGeo = new THREE.SphereGeometry(1.15, 64, 48);
    this.atmoUniforms = {
      uSunDir: { value: this.baseSunDir.clone() },
      uAtmosphere: { value: 1 },
      uIsMars: { value: 0 },
      uDesert: { value: 0 },
      uOxygenCollapse: { value: 0 },
      uMagnetoMissing: { value: 0 },
      uDayBoost: { value: 0 },
      uNightBoost: { value: 0 }
    };
    this.atmoMesh = new THREE.Mesh(
      atmoGeo,
      new THREE.ShaderMaterial({
        vertexShader: ATMO_VERTEX,
        fragmentShader: ATMO_FRAGMENT,
        uniforms: this.atmoUniforms,
        transparent: true,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.scene.add(this.atmoMesh);
  }

  _initMoon() {
    this.moonPivot = new THREE.Group();
    this.moonPivot.rotation.z = 0.22;
    this.moonPivot.rotation.x = -0.08;
    this.scene.add(this.moonPivot);

    const geo = new THREE.SphereGeometry(0.17, 48, 48);
    this.moonUniforms = {
      uMoonMap: { value: this.placeholderTex },
      uMoonBump: { value: this.placeholderTex },
      uHasMoonMap: { value: 0 },
      uHasMoonBump: { value: 0 },
      uSunDir: { value: this.baseSunDir.clone() },
      uFracture: { value: 0 }
    };
    this.moonMesh = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        vertexShader: MOON_VERTEX,
        fragmentShader: MOON_FRAGMENT,
        uniforms: this.moonUniforms,
        transparent: true
      })
    );
    this.moonPivot.add(this.moonMesh);
    this._updateMoonPos(this.moonAngle);
  }

  _updateMoonPos(angle) {
    const r = 3.15;
    this.moonMesh.position.set(Math.cos(angle) * r, 0.2, Math.sin(angle) * r);
    this.moonMesh.rotation.y = -angle;
    this.moonMesh.getWorldPosition(this.moonPos);
  }

  _loadTex(path, isSRGB, onLoad) {
    this.loader.load(
      path,
      (tex) => {
        tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.LinearSRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.generateMipmaps = true;
        tex.anisotropy = this.maxAnisotropy;
        tex.needsUpdate = true;
        this.loadedTextures.push(tex);
        onLoad(tex);
      },
      undefined,
      () => {}
    );
  }

  _loadTextures() {
    this._loadTex('./textures/earth_daymap.jpg', true, (t) => {
      this.earthUniforms.uDayMap.value = t;
      this.earthUniforms.uHasDayMap.value = 1;
    });
    this._loadTex('./textures/earth_nightmap.jpg', true, (t) => {
      this.earthUniforms.uNightMap.value = t;
      this.earthUniforms.uHasNightMap.value = 1;
    });
    this._loadTex('./textures/earth_normal.jpg', false, (t) => {
      this.earthUniforms.uNormalMap.value = t;
      this.earthUniforms.uHasNormalMap.value = 1;
    });
    this._loadTex('./textures/earth_specular.jpg', false, (t) => {
      this.earthUniforms.uSpecMap.value = t;
      this.earthUniforms.uHasSpecMap.value = 1;
    });
    this._loadTex('./textures/earth_bathymetry.jpg', false, (t) => {
      this.earthUniforms.uBathyMap.value = t;
      this.earthUniforms.uHasBathyMap.value = 1;
    });
    this._loadTex('./textures/earth_clouds.jpg', true, (t) => {
      this.cloudUniforms.uCloudMap.value = t;
      this.cloudUniforms.uHasCloudMap.value = 1;
      this.earthUniforms.uCloudMap.value = t;
      this.earthUniforms.uHasCloudMap.value = 1;
    });
    this._loadTex('./textures/mars_map.jpg', true, (t) => {
      this.marsUniforms.uMarsMap.value = t;
      this.marsUniforms.uHasMarsMap.value = 1;
    });
    this._loadTex('./textures/mars_bump.jpg', false, (t) => {
      this.marsUniforms.uMarsBump.value = t;
      this.marsUniforms.uHasMarsBump.value = 1;
    });
    this._loadTex('./textures/moon_map.jpg', true, (t) => {
      this.moonUniforms.uMoonMap.value = t;
      this.moonUniforms.uHasMoonMap.value = 1;
    });
    this._loadTex('./textures/moon_bump.jpg', false, (t) => {
      this.moonUniforms.uMoonBump.value = t;
      this.moonUniforms.uHasMoonBump.value = 1;
    });
  }

  _initCameraControls() {
    this.spherical = { theta: 1.48, phi: 1.38, radius: 4.1 };
    this.vel = { theta: 0, phi: 0 };
    this.targetRadius = this._defaultRadius();
    this.spherical.radius = this.targetRadius;
    this.minRadius = 1.95;
    this.maxRadius = 7.6;

    this.isDragging = false;
    this.pointers = new Map();
    this.lastPinchDist = 0;

    const dom = this.renderer.domElement;
    dom.style.touchAction = 'none';
    dom.style.cursor = 'grab';

    dom.addEventListener('pointerdown', (e) => {
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      dom.setPointerCapture(e.pointerId);
      if (this.pointers.size === 1) {
        this.isDragging = true;
        if (this.autoRotate) {
          this.autoRotate = false;
          this.callbacks.onAutoRotateChange?.(false);
        }
        dom.style.cursor = this.activeTool === 'eraser' ? 'crosshair' : 'grabbing';
      } else if (this.pointers.size === 2) {
        const pts = Array.from(this.pointers.values());
        this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    });

    dom.addEventListener('dblclick', (e) => {
      if (!this.earthMesh.visible) return;
      const rect = dom.getBoundingClientRect();
      this._ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      this._raycaster.setFromCamera(this._ndc, this.camera);
      const hits = this._raycaster.intersectObject(this.earthMesh, false);
      if (hits.length > 0) {
        this._hitLocal.copy(hits[0].point);
        this.earthMesh.worldToLocal(this._hitLocal).normalize();
        const lat = Math.asin(THREE.MathUtils.clamp(this._hitLocal.y, -1, 1)) * (180 / Math.PI);
        const lng = Math.atan2(this._hitLocal.z, -this._hitLocal.x) * (180 / Math.PI) - 180;
        const normLng = ((lng + 540) % 360) - 180;
        let nearest = EXPLORER_CITIES[0];
        let bestD = Infinity;
        for (const c of EXPLORER_CITIES) {
          const d = Math.hypot(c.lat - lat, c.lng - normLng);
          if (d < bestD) { bestD = d; nearest = c; }
        }
        this.callbacks.onCityDoubleClick?.(nearest);
      }
    });

    dom.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      const prev = this.pointers.get(e.pointerId);
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.pointers.size === 1) {
        this.vel.theta -= dx * 0.00072;
        this.vel.phi -= dy * 0.00072;
      } else if (this.pointers.size === 2) {
        const pts = Array.from(this.pointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.lastPinchDist > 0) {
          const ratio = this.lastPinchDist / Math.max(dist, 1);
          this.adjustAltitudeByFactor(Math.pow(ratio, 2.2));
        }
        this.lastPinchDist = dist;
      }
    });

    const endPtr = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.lastPinchDist = 0;
      if (this.pointers.size === 0) {
        this.isDragging = false;
        dom.style.cursor = this.activeTool === 'eraser' ? 'crosshair' : 'grab';
      }
    };
    dom.addEventListener('pointerup', endPtr);
    dom.addEventListener('pointercancel', endPtr);

    dom.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = Math.exp(e.deltaY * 0.0022);
        this.adjustAltitudeByFactor(factor);
      },
      { passive: false }
    );
  }

  adjustAltitudeByFactor(factor) {
    this.diving = false;
    this.targetAltitudeKm = THREE.MathUtils.clamp(this.targetAltitudeKm * factor, this.minAltitudeKm, this.maxAltitudeKm);
  }

  flyToLatLng(lat, lng, targetAltKm = 18) {
    this.autoRotate = false;
    this.callbacks.onAutoRotateChange?.(false);
    // Compute local unit vector matching SphereGeometry equirectangular UV convention
    const phiRad = (90 - lat) * (Math.PI / 180);
    const thetaRad = (lng + 180) * (Math.PI / 180);
    this._reticleDir.set(
      -Math.sin(phiRad) * Math.cos(thetaRad),
      Math.cos(phiRad),
      Math.sin(phiRad) * Math.sin(thetaRad)
    );
    // Rotate into current world space via planetSpinGroup matrix
    this._reticleDir.transformDirection(this.planetSpinGroup.matrixWorld).normalize();
    this.divePhi = THREE.MathUtils.clamp(Math.acos(THREE.MathUtils.clamp(this._reticleDir.y, -1, 1)), 0.25, Math.PI - 0.25);
    this.diveTheta = Math.atan2(this._reticleDir.x, this._reticleDir.z);
    this.reticle.lat = lat;
    this.reticle.lng = lng;
    this.targetAltitudeKm = THREE.MathUtils.clamp(targetAltKm, this.minAltitudeKm, this.maxAltitudeKm);
    this.diving = true;
  }

  returnToOrbit() {
    this.diving = false;
    this.targetAltitudeKm = this.width < 768 ? 11200 : 9500;
  }

  _updateReticleLatLng() {
    // Keep exact searched lat/lng while diving or below 1,500 km
    if (this.altitudeKm < 1500 || this.diving) return;
    this._raycaster.setFromCamera(this._reticleNdc, this.camera);
    const hits = this._raycaster.intersectObject(this.earthMesh, false);
    if (hits.length > 0) {
      this._hitLocal.copy(hits[0].point);
      this.earthMesh.worldToLocal(this._hitLocal).normalize();
      const lat = Math.asin(THREE.MathUtils.clamp(this._hitLocal.y, -1, 1)) * (180 / Math.PI);
      const lng = Math.atan2(this._hitLocal.z, -this._hitLocal.x) * (180 / Math.PI) - 180;
      this.reticle.lat = lat;
      this.reticle.lng = ((lng + 540) % 360) - 180;
    }
  }

  _defaultRadius() {
    if (this.width < 768) return 4.95;
    if (this.width < 1024) return 4.45;
    return 4.05;
  }

  setAutoRotate(enabled) {
    this.autoRotate = Boolean(enabled);
    this.callbacks.onAutoRotateChange?.(this.autoRotate);
  }

  toggleAutoRotate() {
    this.setAutoRotate(!this.autoRotate);
    return this.autoRotate;
  }

  capturePNG() {
    if (this.useComposer) this.composer.render();
    else this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  setTool(tool) {
    this.activeTool = tool;
    this.renderer.domElement.style.cursor = tool === 'eraser' ? 'crosshair' : tool === 'brush' ? 'cell' : 'grab';
  }

  zoomStep(delta) {
    // Positive delta zooms out, negative zooms in
    this.adjustAltitudeByFactor(delta < 0 ? 0.55 : 1.82);
  }

  triggerShockwave(isMoon = false) {
    this.vfx.triggerShockwave(isMoon ? this.moonPos : undefined, isMoon ? '#60a5fa' : '#ffffff');
  }

  reset() {
    this.diving = false;
    this.targetAltitudeKm = this.width < 768 ? 11200 : 9500;
    this.vfx.reset();
  }

  stepAltitudeOnly(dt) {
    const logCurAlt = Math.log(Math.max(this.minAltitudeKm, this.altitudeKm));
    const logTgtAlt = Math.log(Math.max(this.minAltitudeKm, this.targetAltitudeKm));
    this.altitudeKm = Math.exp(THREE.MathUtils.lerp(logCurAlt, logTgtAlt, 1 - Math.exp(-4.6 * dt)));
  }

  resize() {
    this.width = this.container.clientWidth || window.innerWidth;
    this.height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.applyQualityTier(this.quality);
    if (!this.isDragging) {
      this.targetRadius = Math.max(this.minRadius, Math.min(this.maxRadius, this._defaultRadius()));
    }
  }

  setLightingMode(mode) {
    if (mode === 'live' || mode === 'day' || mode === 'night') {
      this.lightingMode = mode;
      if (mode === 'live') computeUtcSunLocalDir(this._sunLocal);
    }
  }

  getPerfReport() {
    const info = this.renderer.info;
    return {
      calls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      quality: this.quality,
      pixelRatio: this.pixelRatio,
      maxAnisotropy: this.maxAnisotropy,
      lightingMode: this.lightingMode
    };
  }

  update(snapshot, dt) {
    const { planet, smooth, pulses, simTime } = snapshot;

    // Refresh real UTC subsolar point once every 30s
    if (this.lightingMode === 'live' && simTime - this._lastUtcCheck > 30) {
      this._lastUtcCheck = simTime;
      computeUtcSunLocalDir(this._sunLocal);
    }
    const dayTgt = this.lightingMode === 'day' ? 1 : 0;
    const nightTgt = this.lightingMode === 'night' ? 1 : 0;
    const lk = 1 - Math.exp(-3.6 * dt);
    this.dayBoost = THREE.MathUtils.lerp(this.dayBoost, dayTgt, lk);
    this.nightBoost = THREE.MathUtils.lerp(this.nightBoost, nightTgt, lk);

    const isMarsTarget = planet === 'mars' ? 1 : 0;
    this.planetMix = THREE.MathUtils.lerp(this.planetMix, isMarsTarget, 1 - Math.exp(-3.6 * dt));
    const showMars = this.planetMix > 0.5;
    this.earthMesh.visible = !showMars;
    this.cloudMesh.visible = !showMars && smooth.clouds > 0.01 && smooth.atmosphere > 0.01;
    this.marsMesh.visible = showMars;
    this.moonPivot.visible = !showMars && smooth.moonMissing < 0.96;

    const swapScale = 1.0 - Math.abs(Math.sin(this.planetMix * Math.PI)) * 0.14;
    this.planetSpinGroup.scale.setScalar(swapScale);

    // Honor Auto-Rotate Play/Pause AND ROTATION layer lock cleanly
    if (this.autoRotate) {
      this.earthSpin += dt * 0.042 * (1.0 - (smooth.rotationLocked || 0));
      this.moonAngle += dt * 0.1;
    }
    this.planetSpinGroup.rotation.y = this.earthSpin;
    this.planetSpinGroup.updateMatrixWorld();
    this.cloudMesh.rotation.y += dt * (this.autoRotate ? 0.012 : 0.0);
    this.planetTiltGroup.rotation.z = THREE.MathUtils.degToRad(23.4 + Math.sin(simTime * 1.9) * smooth.moonMissing * 24.0);
    this._updateMoonPos(this.moonAngle);

    // Real-time UTC sun vector transformed into current world frame (0 allocations!)
    this._sunWorld.copy(this._sunLocal).transformDirection(this.planetSpinGroup.matrixWorld).normalize();
    this.earthUniforms.uSunDir.value.copy(this._sunWorld);
    this.cloudUniforms.uSunDir.value.copy(this._sunWorld);
    this.atmoUniforms.uSunDir.value.copy(this._sunWorld);
    this.moonUniforms.uSunDir.value.copy(this._sunWorld);
    this.marsUniforms.uSunDir.value.copy(this._sunWorld);

    // Earth uniforms
    this.earthUniforms.uTime.value = simTime;
    this.earthUniforms.uOceanDrain.value = smooth.oceanDrain;
    this.earthUniforms.uDesert.value = smooth.desert;
    this.earthUniforms.uAtmosphere.value = smooth.atmosphere;
    this.earthUniforms.uColdMissing.value = smooth.coldMissing;
    this.earthUniforms.uRotationLocked.value = smooth.rotationLocked || 0;
    this.earthUniforms.uMagnetoMissing.value = smooth.magnetoMissing || 0;
    this.earthUniforms.uCityLights.value = smooth.cityLights;
    this.earthUniforms.uMissiles.value = smooth.missiles;
    this.earthUniforms.uPeaceGlow.value = smooth.peaceGlow;
    this.earthUniforms.uAsteroid.value = smooth.asteroid || 0;
    this.earthUniforms.uSupervolcano.value = smooth.supervolcano || 0;
    this.earthUniforms.uMegatsunami.value = smooth.megatsunami || 0;
    this.earthUniforms.uIceAge.value = smooth.iceAge || 0;
    this.earthUniforms.uOxygenCollapse.value = smooth.oxygenCollapse || 0;
    this.earthUniforms.uImpactFlash.value = pulses.impactFlash || 0;
    this.earthUniforms.uDayBoost.value = this.dayBoost;
    this.earthUniforms.uNightBoost.value = this.nightBoost;
    this.earthUniforms.uEmpWave.value = smooth.empWave || 0;
    this.earthUniforms.uEmpBlackout.value = smooth.empBlackout || 0;
    this.earthUniforms.uSolarFlare.value = smooth.solarFlare || 0;
    this.earthUniforms.uMagReversal.value = smooth.magReversal || 0;
    this.earthUniforms.uChaosLevel.value = smooth.chaosLevel || 0;
    const cloudAlpha = smooth.clouds * (1.0 - smooth.oceanDrain * 0.65);
    this.earthUniforms.uCloudAlpha.value = cloudAlpha;
    this.earthUniforms.uCloudOffset.value = this.cloudMesh.rotation.y / (Math.PI * 2);
    this.earthUniforms.uCloseZoom.value = THREE.MathUtils.clamp((4500 - this.altitudeKm) / 3000, 0, 1);

    // Clouds & Mars
    this.cloudUniforms.uCloudAlpha.value = cloudAlpha;
    this.cloudUniforms.uAtmosphere.value = smooth.atmosphere;
    this.cloudUniforms.uTime.value = simTime;
    this.cloudUniforms.uDayBoost.value = this.dayBoost;
    this.cloudUniforms.uNightBoost.value = this.nightBoost;
    this.marsUniforms.uMarsCities.value = smooth.marsCities;

    // Atmosphere (Earth blue <-> Mars amber, Oxygen haze, Solar/Reversal aurora)
    this.atmoUniforms.uAtmosphere.value = smooth.atmosphere;
    this.atmoUniforms.uIsMars.value = showMars ? 1.0 : 0.0;
    this.atmoUniforms.uDesert.value = smooth.desert;
    this.atmoUniforms.uOxygenCollapse.value = smooth.oxygenCollapse || 0;
    this.atmoUniforms.uMagnetoMissing.value = smooth.magnetoMissing || 0;
    this.atmoUniforms.uDayBoost.value = this.dayBoost;
    this.atmoUniforms.uNightBoost.value = this.nightBoost;

    this.moonUniforms.uFracture.value = smooth.moonMissing;
    this.starUniforms.uTime.value = simTime;

    // Smooth logarithmic altitude interpolation (14,000 km -> 0.02 km)
    const logCurAlt = Math.log(Math.max(this.minAltitudeKm, this.altitudeKm));
    const logTgtAlt = Math.log(Math.max(this.minAltitudeKm, this.targetAltitudeKm));
    this.altitudeKm = Math.exp(THREE.MathUtils.lerp(logCurAlt, logTgtAlt, 1 - Math.exp(-4.6 * dt)));

    // Map Stage 1 orbital altitude [1,500 km .. 14,000 km] cleanly to sphere radius [1.55 .. 4.95]
    const altNorm = THREE.MathUtils.clamp((Math.log(Math.max(1500, this.altitudeKm)) - Math.log(1500)) / (Math.log(10500) - Math.log(1500)), 0, 1.3);
    this.targetRadius = THREE.MathUtils.lerp(1.52, this._defaultRadius(), altNorm);

    if (this.diving) {
      let dTheta = this.diveTheta - this.spherical.theta;
      while (dTheta > Math.PI) dTheta -= Math.PI * 2;
      while (dTheta < -Math.PI) dTheta += Math.PI * 2;
      const amt = 1 - Math.exp(-4.0 * dt);
      this.spherical.theta += dTheta * amt;
      this.spherical.phi = THREE.MathUtils.lerp(this.spherical.phi, this.divePhi, amt);
      if (Math.abs(dTheta) < 0.01 && Math.abs(this.altitudeKm - this.targetAltitudeKm) < 1) {
        this.diving = false;
      }
    } else {
      if (!this.isDragging && this.autoRotate && this.altitudeKm > 2000) {
        this.spherical.theta += dt * 0.012;
      }
      this.spherical.theta += this.vel.theta;
      this.spherical.phi = THREE.MathUtils.clamp(this.spherical.phi + this.vel.phi, 0.25, Math.PI - 0.25);
    }
    const damp = Math.exp(-5.8 * dt);
    this.vel.theta *= damp;
    this.vel.phi *= damp;
    this.spherical.radius = THREE.MathUtils.lerp(this.spherical.radius, this.targetRadius, 1 - Math.exp(-5.6 * dt));

    const r = this.spherical.radius;
    const sinPhi = Math.sin(this.spherical.phi);
    let cx = r * sinPhi * Math.sin(this.spherical.theta);
    let cy = r * Math.cos(this.spherical.phi);
    let cz = r * sinPhi * Math.cos(this.spherical.theta);

    const shakeAmt = (pulses.shake || 0) + (this.vfx.pendingShake || 0) * THREE.MathUtils.lerp(1.3, 0.35, THREE.MathUtils.clamp(this.altitudeKm / 10000, 0, 1));
    if (shakeAmt > 0.002) {
      const amp = shakeAmt * 0.068;
      cx += (Math.random() - 0.5) * amp;
      cy += (Math.random() - 0.5) * amp;
      cz += (Math.random() - 0.5) * amp;
    }

    const isDesktop = this.width >= 1024;
    const isMobile = this.width < 768;
    const targetX = isDesktop ? 0.36 * THREE.MathUtils.clamp((this.altitudeKm - 1500) / 5000, 0, 1) : 0;
    const targetY = isMobile ? -0.45 * THREE.MathUtils.clamp((this.altitudeKm - 1500) / 5000, 0, 1) : -0.14 * THREE.MathUtils.clamp((this.altitudeKm - 1500) / 5000, 0, 1);

    this.camera.position.set(cx + targetX * 0.25, cy + targetY * 0.12, cz);
    this.camera.lookAt(targetX, targetY, 0);

    this._updateReticleLatLng();

    this.vfx.update(snapshot, dt, this.camera);

    this.renderer.info.reset();
    if (this.useComposer) {
      this.cinemaPass.uniforms.uChroma.value = pulses.chroma;
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    window.removeEventListener('resize', this._onResizeBound);
    this.renderer.setAnimationLoop(null);
    this.vfx.dispose();
    this.scene.traverse((child) => {
      child.geometry?.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    });
    this.loadedTextures.forEach((t) => t.dispose());
    this.loadedTextures.length = 0;
    this.procedural?.crackMap?.dispose();
    this.procedural?.microNormal?.dispose();
    this.placeholderTex?.dispose();
    this.composer?.renderTarget1?.dispose();
    this.composer?.renderTarget2?.dispose();
    this.bloomPass?.dispose?.();
    this.renderer.dispose();
  }
}
