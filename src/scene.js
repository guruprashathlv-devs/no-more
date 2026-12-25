/**
 * ISS-grade Three.js WebGL render pipeline for NO MORE:
 * - Loads real NASA-derived 2K planetary maps from /textures/ with graceful
 *   procedural FBM fallback so the app never shows a black screen offline.
 * - ACESFilmicToneMapping, SRGBColorSpace, capped DPR, EffectComposer
 *   (RenderPass + restrained UnrealBloomPass + Vignette/Chroma Pass + OutputPass)
 * - 12,000 multi-spectral scintillating stars + Milky Way band in #020408 void
 * - Rim-lit orbiting Moon sharing Earth's exact directional sun vector
 * - Smooth drag-to-orbit with inertia damping, scroll/pinch zoom & screen shake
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
  CLOUD_VERTEX,
  CLOUD_FRAGMENT,
  ATMO_VERTEX,
  ATMO_FRAGMENT,
  AURORA_VERTEX,
  AURORA_FRAGMENT,
  MOON_VERTEX,
  MOON_FRAGMENT,
  SPACE_VERTEX,
  SPACE_FRAGMENT,
  STARFIELD_VERTEX,
  STARFIELD_FRAGMENT,
  CINEMA_PASS_SHADER
} from './shaders.js';
import { VFXSystem } from './vfx.js';
import { GlobalInfrastructure } from './infra.js';
import { CitySkylines } from './citySkylines.js';

function createSolarFlareTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, cx);
  glow.addColorStop(0, 'rgba(255,252,240,1)');
  glow.addColorStop(0.08, 'rgba(255,222,168,0.82)');
  glow.addColorStop(0.26, 'rgba(96,165,250,0.18)');
  glow.addColorStop(0.58, 'rgba(37,99,235,0.04)');
  glow.addColorStop(1, 'rgba(2,4,8,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  const streak = ctx.createLinearGradient(0, cy, size, cy);
  streak.addColorStop(0, 'rgba(96,165,250,0)');
  streak.addColorStop(0.42, 'rgba(191,219,254,0.16)');
  streak.addColorStop(0.5, 'rgba(255,255,255,0.52)');
  streak.addColorStop(0.58, 'rgba(191,219,254,0.16)');
  streak.addColorStop(1, 'rgba(96,165,250,0)');
  ctx.fillStyle = streak;
  ctx.fillRect(0, cy - 2, size, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createPlaceholderTexture() {
  const data = new Uint8Array([0, 0, 0, 255]);
  const tex = new THREE.DataTexture(data, 1, 1);
  tex.needsUpdate = true;
  return tex;
}

export class PlanetScene {
  constructor(container) {
    this.container = container;
    this.width = container.clientWidth || window.innerWidth;
    this.height = container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#020408');

    this.camera = new THREE.PerspectiveCamera(40, this.width / this.height, 0.1, 160);
    // Angled solar key vector for dramatic ~60% lit day / 40% city-lit night terminator on launch
    this.baseSunDir = new THREE.Vector3(4.8, 1.35, 2.25).normalize();

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true
    });
    this.isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '') || window.innerWidth <= 768;
    this.pixelRatio = this.isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.info.autoReset = false;
    container.appendChild(this.renderer.domElement);

    this.maxAnisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    this.useComposer = !this.isMobile;
    this.placeholderTex = createPlaceholderTexture();
    this.loader = new THREE.TextureLoader();
    this.loadedTextures = [];
    this._perfAccum = 0;

    // Initialize state fields before scene builders reference them
    this.frozen = false;
    this.entered = false;
    this.cameraMode = 'orbit'; // 'orbit' | 'drone' | 'photo'
    this.diving = false;
    this.diveTarget = { theta: 1.92, phi: 1.36, radius: 4.3 };
    this.focusedCityId = 'tokyo';
    this.earthSpin = 0.25;
    this.moonAngle = 2.08;
    this.moonPos = new THREE.Vector3();

    this._initPostProcessing();
    this._initSpaceEnvironment();
    this._initEarthLayers();
    this._initMoon();
    this._initCameraControls();
    this._loadPlanetaryTextures();

    this.infra = new GlobalInfrastructure(this.earthSpinGroup);
    this.skylines = new CitySkylines(this.earthSpinGroup);

    this.vfx = new VFXSystem(this.scene, this.renderer);
    this.vfx.effekseer.initIfAvailable(this.renderer).catch(() => {});

    this._onResizeBound = () => this.resize();
    window.addEventListener('resize', this._onResizeBound);
  }

  _initPostProcessing() {
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    // Restrained UnrealBloomPass: high threshold + low strength so oceans & continents stay razor-sharp
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(this.width, this.height),
      0.22,
      0.42,
      0.86
    );
    this.composer.addPass(this.bloomPass);

    this.cinemaPass = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        uChroma: { value: 0.0 },
        uDanger: { value: 0.0 },
        uResolution: { value: new THREE.Vector2(this.width, this.height) }
      },
      vertexShader: CINEMA_PASS_SHADER.vertexShader,
      fragmentShader: CINEMA_PASS_SHADER.fragmentShader
    });
    this.composer.addPass(this.cinemaPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  _initSpaceEnvironment() {
    // Pitch-black void + subtle Milky Way equirectangular dome
    const skyGeo = new THREE.SphereGeometry(72, 48, 32);
    this.spaceUniforms = {
      uStarMap: { value: this.placeholderTex },
      uHasStarMap: { value: 0.0 }
    };
    this.skyDome = new THREE.Mesh(
      skyGeo,
      new THREE.ShaderMaterial({
        vertexShader: SPACE_VERTEX,
        fragmentShader: SPACE_FRAGMENT,
        uniforms: this.spaceUniforms,
        side: THREE.BackSide,
        depthWrite: false
      })
    );
    this.scene.add(this.skyDome);

    // 12,500 multi-spectral scintillating stars (O/B blue-white -> A white -> F/G yellow -> K/M orange-red)
    const starCount = 12500;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const phases = new Float32Array(starCount);

    const spectral = [
      { c: new THREE.Color('#9bb8ff'), w: 0.14 }, // O/B blue-white
      { c: new THREE.Color('#cad8ff'), w: 0.22 }, // A white-blue
      { c: new THREE.Color('#f8f9ff'), w: 0.28 }, // F pure white
      { c: new THREE.Color('#fff2d6'), w: 0.20 }, // G solar cream
      { c: new THREE.Color('#ffd2a1'), w: 0.11 }, // K amber
      { c: new THREE.Color('#ffb082'), w: 0.05 }  // M red-orange
    ];

    const pickSpectral = () => {
      let r = Math.random();
      for (const s of spectral) {
        r -= s.w;
        if (r <= 0) return s.c;
      }
      return spectral[2].c;
    };

    for (let i = 0; i < starCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      // Gently bias 25% of stars toward galactic plane for realistic depth
      const galacticBias = i % 4 === 0 ? (Math.random() - 0.5) * 0.32 : 2 * v - 1;
      const phi = Math.acos(THREE.MathUtils.clamp(galacticBias, -1, 1));
      const r = 34 + Math.random() * 30;

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const col = pickSpectral();
      const mag = Math.pow(Math.random(), 2.2);
      const brightness = 0.45 + mag * 0.55;
      colors[i * 3] = col.r * brightness;
      colors[i * 3 + 1] = col.g * brightness;
      colors[i * 3 + 2] = col.b * brightness;

      sizes[i] = 0.55 + mag * 1.45;
      phases[i] = Math.random() * Math.PI * 2;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.starUniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: this.pixelRatio }
    };
    this.starField = new THREE.Points(
      starGeo,
      new THREE.ShaderMaterial({
        vertexShader: STARFIELD_VERTEX,
        fragmentShader: STARFIELD_FRAGMENT,
        uniforms: this.starUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.starField.rotation.z = 0.48;
    this.scene.add(this.starField);

    // Subtle directional solar flare along exact shared sun direction
    this.flareTex = createSolarFlareTexture();
    const flareMat = new THREE.SpriteMaterial({
      map: this.flareTex,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.sunFlare = new THREE.Sprite(flareMat);
    this.sunFlare.position.copy(this.baseSunDir).multiplyScalar(32);
    this.sunFlare.scale.set(16, 16, 1);
    this.scene.add(this.sunFlare);
  }

  _initEarthLayers() {
    this.earthTiltGroup = new THREE.Group();
    this.earthTiltGroup.rotation.z = THREE.MathUtils.degToRad(23.4);
    this.scene.add(this.earthTiltGroup);

    this.earthSpinGroup = new THREE.Group();
    this.earthTiltGroup.add(this.earthSpinGroup);

    // Layer 1: Physically-Based Earth Surface (day, night city lights, normal, specular, 3D relief)
    const earthGeo = new THREE.SphereGeometry(1.0, 128, 128);
    this.earthUniforms = {
      uDayMap: { value: this.placeholderTex },
      uNightMap: { value: this.placeholderTex },
      uNormalMap: { value: this.placeholderTex },
      uSpecMap: { value: this.placeholderTex },
      uHasDayMap: { value: 0.0 },
      uHasNightMap: { value: 0.0 },
      uHasNormalMap: { value: 0.0 },
      uHasSpecMap: { value: 0.0 },
      uSunDir: { value: this.baseSunDir.clone() },
      uTime: { value: 0 },
      uOceans: { value: 0 },
      uCold: { value: 0 },
      uRotation: { value: 0 },
      uAtmosphere: { value: 0 },
      uFriction: { value: 0 },
      uMagnetosphere: { value: 0 },
      uDarkness: { value: 0 },
      uSoundPulse: { value: 0 },
      uThermalWave: { value: 0 },
      uHabitability: { value: 100 },
      uMeteorBurst: { value: 0 }
    };
    this.earthMesh = new THREE.Mesh(
      earthGeo,
      new THREE.ShaderMaterial({
        vertexShader: EARTH_VERTEX,
        fragmentShader: EARTH_FRAGMENT,
        uniforms: this.earthUniforms
      })
    );
    this.earthSpinGroup.add(this.earthMesh);

    // Layer 2: Volumetric Cyclonic Cloud Deck (silver-lining scattering + friction vortex)
    const cloudGeo = new THREE.SphereGeometry(1.0, 96, 96);
    this.cloudUniforms = {
      uCloudMap: { value: this.placeholderTex },
      uHasCloudMap: { value: 0.0 },
      uSunDir: { value: this.baseSunDir.clone() },
      uTime: { value: 0 },
      uOceans: { value: 0 },
      uAtmosphere: { value: 0 },
      uFriction: { value: 0 },
      uGravity: { value: 0 },
      uCold: { value: 0 },
      uDarkness: { value: 0 }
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
    this.earthSpinGroup.add(this.cloudMesh);

    // Layer 3: 3-State Rayleigh Atmospheric Limb Halo (day blue -> dusk amber -> night indigo)
    const atmoGeo = new THREE.SphereGeometry(1.15, 80, 80);
    this.atmoUniforms = {
      uSunDir: { value: this.baseSunDir.clone() },
      uAtmosphere: { value: 0 },
      uCold: { value: 0 },
      uOceans: { value: 0 },
      uHabitability: { value: 100 },
      uMagnetosphere: { value: 0 }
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

    // Bonus Layer: Dynamic Aurora Ribbons (sweeps across entire globe when MAGNETIC FIELD deleted)
    this.auroraGroup = new THREE.Group();
    this.auroraUniforms = {
      uTime: { value: 0 },
      uMagnetosphere: { value: 0 },
      uAuroraFlash: { value: 0 }
    };
    const auroraMat = new THREE.ShaderMaterial({
      vertexShader: AURORA_VERTEX,
      fragmentShader: AURORA_FRAGMENT,
      uniforms: this.auroraUniforms,
      transparent: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const latitudes = [0.69, -0.69, 0.34, -0.34, 0.0];
    latitudes.forEach((latY, idx) => {
      const r = Math.sqrt(Math.max(0.16, 1.0 - latY * latY)) * 1.10;
      const bandGeo = new THREE.CylinderGeometry(r * 0.94, r * 1.05, idx < 2 ? 0.22 : 0.26, 96, 1, true);
      const mesh = new THREE.Mesh(bandGeo, auroraMat);
      mesh.position.y = latY * 1.07;
      mesh.rotation.x = idx % 2 === 0 ? 0.14 : -0.16;
      mesh.rotation.z = idx * 0.22;
      mesh.userData.globalOnly = idx >= 2;
      this.auroraGroup.add(mesh);
    });
    this.earthTiltGroup.add(this.auroraGroup);
  }

  _initMoon() {
    this.moonPivot = new THREE.Group();
    this.moonPivot.rotation.z = 0.24;
    this.moonPivot.rotation.x = -0.09;
    this.scene.add(this.moonPivot);

    const moonGeo = new THREE.SphereGeometry(0.18, 64, 64);
    this.moonUniforms = {
      uMoonMap: { value: this.placeholderTex },
      uMoonBump: { value: this.placeholderTex },
      uHasMoonMap: { value: 0.0 },
      uHasMoonBump: { value: 0.0 },
      uSunDir: { value: this.baseSunDir.clone() },
      uFracture: { value: 0 }
    };
    this.moonMesh = new THREE.Mesh(
      moonGeo,
      new THREE.ShaderMaterial({
        vertexShader: MOON_VERTEX,
        fragmentShader: MOON_FRAGMENT,
        uniforms: this.moonUniforms,
        transparent: true
      })
    );
    this.moonPivot.add(this.moonMesh);
    this._updateMoonPosition(this.moonAngle);
  }

  _loadTexture(path, isSRGB, onLoad) {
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
      () => {
        // Silent graceful fallback to procedural FBM shading
      }
    );
  }

  _loadPlanetaryTextures() {
    this._loadTexture('./textures/earth_daymap.jpg', true, (tex) => {
      this.earthUniforms.uDayMap.value = tex;
      this.earthUniforms.uHasDayMap.value = 1.0;
    });
    this._loadTexture('./textures/earth_nightmap.jpg', true, (tex) => {
      this.earthUniforms.uNightMap.value = tex;
      this.earthUniforms.uHasNightMap.value = 1.0;
    });
    this._loadTexture('./textures/earth_normal.jpg', false, (tex) => {
      this.earthUniforms.uNormalMap.value = tex;
      this.earthUniforms.uHasNormalMap.value = 1.0;
    });
    this._loadTexture('./textures/earth_specular.jpg', false, (tex) => {
      this.earthUniforms.uSpecMap.value = tex;
      this.earthUniforms.uHasSpecMap.value = 1.0;
    });
    this._loadTexture('./textures/earth_clouds.jpg', true, (tex) => {
      this.cloudUniforms.uCloudMap.value = tex;
      this.cloudUniforms.uHasCloudMap.value = 1.0;
    });
    this._loadTexture('./textures/moon_map.jpg', true, (tex) => {
      this.moonUniforms.uMoonMap.value = tex;
      this.moonUniforms.uHasMoonMap.value = 1.0;
    });
    this._loadTexture('./textures/moon_bump.jpg', false, (tex) => {
      this.moonUniforms.uMoonBump.value = tex;
      this.moonUniforms.uHasMoonBump.value = 1.0;
    });
    this._loadTexture('./textures/stars_milky_way.jpg', true, (tex) => {
      this.spaceUniforms.uStarMap.value = tex;
      this.spaceUniforms.uHasStarMap.value = 1.0;
    });
  }

  _updateMoonPosition(angle) {
    const r = 3.25;
    this.moonMesh.position.set(Math.cos(angle) * r, 0.22, Math.sin(angle) * r);
    this.moonMesh.rotation.y = -angle;
    this.moonMesh.getWorldPosition(this.moonPos);
  }

  _initCameraControls() {
    // Positioned to frame Europe/Africa/Atlantic crescent terminator + glowing golden city lights
    this.spherical = {
      theta: 1.92,
      phi: 1.36,
      radius: 4.3
    };
    this.vel = { theta: 0, phi: 0 };
    this.targetRadius = 4.3;
    this.minRadius = 1.12;
    this.maxRadius = 8.4;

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
        this.diving = false;
        dom.style.cursor = 'grabbing';
      } else if (this.pointers.size === 2) {
        const pts = Array.from(this.pointers.values());
        this.lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      }
    });

    dom.addEventListener('pointermove', (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      const prev = this.pointers.get(e.pointerId);
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.pointers.size === 1 && !this.frozen) {
        this.vel.theta -= dx * 0.00072;
        this.vel.phi -= dy * 0.00072;
      } else if (this.pointers.size === 2 && !this.frozen) {
        const pts = Array.from(this.pointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.lastPinchDist > 0) {
          const delta = this.lastPinchDist - dist;
          this.targetRadius = THREE.MathUtils.clamp(this.targetRadius + delta * 0.0085, this.minRadius, this.maxRadius);
        }
        this.lastPinchDist = dist;
      }
    });

    const endPointer = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.lastPinchDist = 0;
      if (this.pointers.size === 0) {
        this.isDragging = false;
        dom.style.cursor = 'grab';
      }
    };
    dom.addEventListener('pointerup', endPointer);
    dom.addEventListener('pointercancel', endPointer);

    dom.addEventListener(
      'wheel',
      (e) => {
        if (this.frozen) return;
        e.preventDefault();
        this.targetRadius = THREE.MathUtils.clamp(this.targetRadius + e.deltaY * 0.0028, this.minRadius, this.maxRadius);
      },
      { passive: false }
    );
  }

  setEntered(entered) {
    this.entered = entered;
    const isPortrait = this.height > this.width;
    this.targetRadius = entered ? (isPortrait ? 5.5 : 4.65) : (isPortrait ? 4.8 : 4.25);
  }

  setFrozen(frozen) {
    this.frozen = Boolean(frozen);
  }

  setCameraMode(mode) {
    this.cameraMode = mode;
    if (mode === 'drone') {
      this.focusCity(this.focusedCityId, 1.34);
    }
  }

  focusCity(cityId, targetRad = 1.42) {
    this.focusedCityId = cityId;
    const dir = this.skylines?.getCityWorldDirection(cityId);
    if (!dir) return;
    const phi = THREE.MathUtils.clamp(Math.acos(THREE.MathUtils.clamp(dir.y, -1, 1)), 0.28, Math.PI - 0.28);
    const theta = Math.atan2(dir.x, dir.z);
    this.diveTarget = { theta, phi, radius: THREE.MathUtils.clamp(targetRad, this.minRadius, this.maxRadius) };
    this.targetRadius = this.diveTarget.radius;
    this.diving = true;
  }

  returnToOrbit() {
    const isPortrait = this.height > this.width;
    this.diving = false;
    this.cameraMode = 'orbit';
    this.targetRadius = isPortrait ? 5.5 : 4.65;
  }

  getAltitudeKm() {
    // Geometric log-distance mapping from radius [1.12, 8.4] -> [0.5 km, 42,000 km]
    const norm = THREE.MathUtils.clamp((this.spherical.radius - this.minRadius) / (4.85 - this.minRadius), 0, 1.4);
    const km = 0.5 * Math.pow(40000, norm);
    return km;
  }

  getCaptureStream(fps = 60) {
    return typeof this.renderer.domElement.captureStream === 'function'
      ? this.renderer.domElement.captureStream(fps)
      : null;
  }

  triggerVFX(id) {
    this.vfx.trigger(id, this.moonPos);
  }

  getPerfReport() {
    const info = this.renderer.info;
    return {
      calls: info.render.calls,
      triangles: info.render.triangles,
      lines: info.render.lines,
      points: info.render.points,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs ? info.programs.length : 0,
      pixelRatio: this.pixelRatio,
      composerEnabled: this.useComposer
    };
  }

  reset() {
    this.frozen = false;
    this.diving = false;
    this.cameraMode = 'orbit';
    this.earthTiltGroup.rotation.z = THREE.MathUtils.degToRad(23.4);
    this.earthTiltGroup.rotation.x = 0;
    this.vfx.reset();
    const isPortrait = this.height > this.width;
    this.targetRadius = isPortrait ? 5.5 : 4.65;
  }

  captureDataURL() {
    return this.renderer.domElement.toDataURL('image/png');
  }

  resize() {
    this.width = this.container.clientWidth || window.innerWidth;
    this.height = this.container.clientHeight || window.innerHeight;
    this.isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '') || window.innerWidth <= 768;
    this.pixelRatio = this.isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.useComposer = !this.isMobile;
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(this.width, this.height);
    if (this.useComposer) {
      this.composer.setSize(this.width, this.height);
      this.bloomPass.setSize(this.width, this.height);
    }
    this.starUniforms.uPixelRatio.value = this.pixelRatio;
    this.cinemaPass.uniforms.uResolution.value.set(this.width, this.height);
  }

  update(snapshot, dt) {
    const { effects, pulses, telemetry, simTime, timeSlider } = snapshot;

    // Spin slows & locks hard when ROTATION is deleted
    const spinRate = (0.048 + timeSlider * 0.25) * (1.0 - effects.rotation);
    if (!this.frozen) {
      this.earthSpin += dt * spinRate;
      this.moonAngle += dt * (0.12 + timeSlider * 1.15);
    }
    this.earthSpinGroup.rotation.y = this.earthSpin;
    this.cloudMesh.rotation.y += dt * (0.012 + effects.friction * 1.25) * (this.frozen ? 0.1 : 1.0);

    // Axial wobble when MOON is deleted
    this.earthTiltGroup.rotation.z = THREE.MathUtils.degToRad(telemetry.axisTiltDeg);
    this.earthTiltGroup.rotation.x = Math.sin(simTime * 1.35) * effects.moon * 0.30;

    // Update orbiting Moon (same shared directional sun vector)
    this._updateMoonPosition(this.moonAngle);
    this.moonUniforms.uFracture.value = effects.moon;
    this.moonUniforms.uSunDir.value.copy(this.baseSunDir);
    this.moonMesh.visible = effects.moon < 0.96;

    // Aurora ribbons
    this.auroraUniforms.uTime.value = simTime;
    this.auroraUniforms.uMagnetosphere.value = effects.magnetosphere;
    this.auroraUniforms.uAuroraFlash.value = pulses.auroraFlash;
    for (let i = 0; i < this.auroraGroup.children.length; i++) {
      const band = this.auroraGroup.children[i];
      band.rotation.y += dt * (0.11 + effects.friction * 0.5);
      band.visible = band.userData.globalOnly ? effects.magnetosphere > 0.05 || pulses.auroraFlash > 0.05 : true;
    }

    // Earth uniforms
    const sun = this.baseSunDir;
    this.earthUniforms.uSunDir.value.copy(sun);
    this.earthUniforms.uTime.value = simTime;
    this.earthUniforms.uOceans.value = effects.oceans;
    this.earthUniforms.uCold.value = effects.cold;
    this.earthUniforms.uRotation.value = effects.rotation;
    this.earthUniforms.uAtmosphere.value = effects.atmosphere;
    this.earthUniforms.uFriction.value = effects.friction;
    this.earthUniforms.uMagnetosphere.value = effects.magnetosphere;
    this.earthUniforms.uDarkness.value = effects.darkness || 0;
    this.earthUniforms.uSoundPulse.value = pulses.soundPulse || 0;
    this.earthUniforms.uThermalWave.value = pulses.thermalWave;
    this.earthUniforms.uHabitability.value = telemetry.habitabilityPct;
    this.earthUniforms.uMeteorBurst.value = pulses.meteorBurst;

    // Cloud uniforms
    this.cloudUniforms.uSunDir.value.copy(sun);
    this.cloudUniforms.uTime.value = simTime;
    this.cloudUniforms.uOceans.value = effects.oceans;
    this.cloudUniforms.uAtmosphere.value = effects.atmosphere;
    this.cloudUniforms.uFriction.value = effects.friction;
    this.cloudUniforms.uGravity.value = effects.gravity;
    this.cloudUniforms.uCold.value = effects.cold;
    this.cloudUniforms.uDarkness.value = effects.darkness || 0;

    // Atmosphere uniforms
    this.atmoUniforms.uSunDir.value.copy(sun);
    this.atmoUniforms.uAtmosphere.value = effects.atmosphere;
    this.atmoUniforms.uCold.value = effects.cold;
    this.atmoUniforms.uOceans.value = effects.oceans;
    this.atmoUniforms.uHabitability.value = telemetry.habitabilityPct;
    this.atmoUniforms.uMagnetosphere.value = effects.magnetosphere;

    // Update live infrastructure (batched arcs & satellites) & instanced city skylines
    this.infra?.update(snapshot);
    this.skylines?.update(snapshot, simTime, this.spherical.radius);

    // Star scintillation & subtle drift
    this.starUniforms.uTime.value = simTime;
    this.starField.rotation.y += dt * 0.002;

    // Smooth geometric log-distance dive, drone skyline flythrough, or inertia orbit
    if (this.diving && !this.frozen) {
      let dTheta = this.diveTarget.theta - this.spherical.theta;
      while (dTheta > Math.PI) dTheta -= Math.PI * 2;
      while (dTheta < -Math.PI) dTheta += Math.PI * 2;
      const lerpAmt = 1 - Math.exp(-3.4 * dt);
      this.spherical.theta += dTheta * lerpAmt;
      this.spherical.phi = THREE.MathUtils.lerp(this.spherical.phi, this.diveTarget.phi, lerpAmt);
      const logCur = Math.log(Math.max(0.5, this.spherical.radius));
      const logTgt = Math.log(Math.max(0.5, this.diveTarget.radius));
      this.spherical.radius = Math.exp(THREE.MathUtils.lerp(logCur, logTgt, lerpAmt));
      if (Math.abs(dTheta) < 0.008 && Math.abs(this.spherical.radius - this.diveTarget.radius) < 0.02) {
        this.diving = false;
      }
    } else if (this.cameraMode === 'drone' && !this.isDragging && !this.frozen) {
      const dir = this.skylines?.getCityWorldDirection(this.focusedCityId);
      if (dir) {
        const baseTheta = Math.atan2(dir.x, dir.z);
        const basePhi = THREE.MathUtils.clamp(Math.acos(THREE.MathUtils.clamp(dir.y, -1, 1)), 0.3, Math.PI - 0.3);
        const amt = 1 - Math.exp(-2.8 * dt);
        this.spherical.theta = THREE.MathUtils.lerp(this.spherical.theta, baseTheta + Math.sin(simTime * 0.42) * 0.16, amt);
        this.spherical.phi = THREE.MathUtils.lerp(this.spherical.phi, basePhi + Math.cos(simTime * 0.34) * 0.06, amt);
        this.spherical.radius = THREE.MathUtils.lerp(this.spherical.radius, 1.32, 1 - Math.exp(-3.0 * dt));
      }
    } else {
      if (!this.isDragging && !this.frozen && this.spherical.radius > 2.2) {
        this.spherical.theta += dt * (this.entered ? 0.016 : 0.038);
      }
      this.spherical.theta += this.vel.theta;
      this.spherical.phi = THREE.MathUtils.clamp(this.spherical.phi + this.vel.phi, 0.25, Math.PI - 0.25);
      const damping = Math.exp(-5.8 * dt);
      this.vel.theta *= damping;
      this.vel.phi *= damping;
      const logCur = Math.log(Math.max(0.5, this.spherical.radius));
      const logTgt = Math.log(Math.max(0.5, this.targetRadius));
      this.spherical.radius = Math.exp(THREE.MathUtils.lerp(logCur, logTgt, 1 - Math.exp(-5.4 * dt)));
    }

    const r = this.spherical.radius;
    const sinPhi = Math.sin(this.spherical.phi);
    let camX = r * sinPhi * Math.sin(this.spherical.theta);
    let camY = r * Math.cos(this.spherical.phi);
    let camZ = r * sinPhi * Math.cos(this.spherical.theta);

    if (pulses.shake > 0.001) {
      const amp = pulses.shake * THREE.MathUtils.lerp(0.018, 0.095, THREE.MathUtils.clamp((r - 1.12) / 3.0, 0, 1));
      camX += (Math.random() - 0.5) * amp;
      camY += (Math.random() - 0.5) * amp;
      camZ += (Math.random() - 0.5) * amp;
    }

    this.camera.position.set(camX, camY, camZ);
    const lookOffset = this.entered ? THREE.MathUtils.lerp(-0.02, -0.34, THREE.MathUtils.clamp((r - 1.25) / 2.8, 0, 1)) : 0;
    this.camera.lookAt(0, lookOffset, 0);

    this.vfx.update(snapshot, dt, this.camera);

    this.renderer.info.reset();

    // Adaptive rendering: full EffectComposer on desktop, lean single-pass render on mobile
    if (this.useComposer) {
      const danger = THREE.MathUtils.clamp((32 - telemetry.habitabilityPct) / 32, 0, 1);
      this.bloomPass.strength = 0.22 + effects.magnetosphere * 0.14 + effects.rotation * 0.12 + (effects.darkness || 0) * 0.14 + pulses.chroma * 0.10;
      this.cinemaPass.uniforms.uChroma.value = pulses.chroma + effects.moon * 0.05;
      this.cinemaPass.uniforms.uDanger.value = danger;
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // Dev-only 1 Hz draw-call & memory audit log (never logs every frame)
    if (import.meta.env?.DEV) {
      this._perfAccum += dt;
      if (this._perfAccum >= 1.0) {
        this._perfAccum = 0;
        const p = this.getPerfReport();
        console.debug(`[NO MORE perf] calls=${p.calls} tris=${p.triangles} geos=${p.geometries} tex=${p.textures} dpr=${p.pixelRatio} composer=${p.composerEnabled}`);
      }
    }
  }

  dispose() {
    window.removeEventListener('resize', this._onResizeBound);
    this.renderer.setAnimationLoop(null);
    this.infra?.dispose();
    this.skylines?.dispose();
    this.vfx.dispose();
    this.scene.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) {
        if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose());
        else child.material.dispose();
      }
    });
    this.loadedTextures.forEach((t) => t.dispose());
    this.loadedTextures.length = 0;
    this.flareTex?.dispose();
    this.placeholderTex?.dispose();
    this.composer?.renderTarget1?.dispose();
    this.composer?.renderTarget2?.dispose();
    this.bloomPass?.dispose?.();
    this.renderer.dispose();
  }
}
