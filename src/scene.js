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

function createPlaceholderTexture() {
  const data = new Uint8Array([0, 0, 0, 255]);
  const tex = new THREE.DataTexture(data, 1, 1);
  tex.needsUpdate = true;
  return tex;
}

export function detectQualityTier() {
  if (typeof window === 'undefined') return 'balanced';
  const isSmall = window.innerWidth < 768;
  const isMobileUA = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || '');
  const lowMem = (navigator.deviceMemory || 8) <= 4;
  if (isSmall && (isMobileUA || lowMem)) return 'low';
  if (isMobileUA || lowMem) return 'balanced';
  return 'ultra';
}

export class PlanetScene {
  constructor(container) {
    this.container = container;
    this.width = container.clientWidth || window.innerWidth;
    this.height = container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#020408');

    this.camera = new THREE.PerspectiveCamera(38, this.width / this.height, 0.1, 140);
    // Clean dramatic side-key sun angle showing continents, Atlantic ridge, and golden night cities
    this.baseSunDir = new THREE.Vector3(4.6, 1.4, 2.35).normalize();

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.info.autoReset = false;
    container.appendChild(this.renderer.domElement);

    this.quality = detectQualityTier();
    this.pixelRatio = 1;
    this.useComposer = false;
    this.maxAnisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    this.placeholderTex = createPlaceholderTexture();
    this.loader = new THREE.TextureLoader();
    this.loadedTextures = [];

    this.earthSpin = 0.35;
    this.moonAngle = 2.05;
    this.planetMix = 0; // 0 = Earth, 1 = Mars
    this.activeTool = 'move';
    this.moonPos = new THREE.Vector3();

    this._initPostProcessing();
    this._initStarfield();
    this._initPlanets();
    this._initMoon();
    this._initCameraControls();
    this.applyQualityTier(this.quality);
    this._loadTextures();

    this.vfx = new VFXSystem(this.planetSpinGroup, this.scene);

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

    // EARTH
    const earthGeo = new THREE.SphereGeometry(1.0, 128, 128);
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
      uCityLights: { value: 1 },
      uMissiles: { value: 0 },
      uPeaceGlow: { value: 0 }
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
    const cloudGeo = new THREE.SphereGeometry(1.0, 96, 96);
    this.cloudUniforms = {
      uCloudMap: { value: this.placeholderTex },
      uHasCloudMap: { value: 0 },
      uSunDir: { value: this.baseSunDir.clone() },
      uCloudAlpha: { value: 1 },
      uAtmosphere: { value: 1 }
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
    const marsGeo = new THREE.SphereGeometry(1.0, 96, 96);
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
    const atmoGeo = new THREE.SphereGeometry(1.15, 72, 72);
    this.atmoUniforms = {
      uSunDir: { value: this.baseSunDir.clone() },
      uAtmosphere: { value: 1 },
      uIsMars: { value: 0 },
      uDesert: { value: 0 }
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
      uHasMoonMap: { value: 0 },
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
        dom.style.cursor = this.activeTool === 'eraser' ? 'crosshair' : 'grabbing';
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

      if (this.pointers.size === 1) {
        this.vel.theta -= dx * 0.00072;
        this.vel.phi -= dy * 0.00072;
      } else if (this.pointers.size === 2) {
        const pts = Array.from(this.pointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.lastPinchDist > 0) {
          this.targetRadius = THREE.MathUtils.clamp(this.targetRadius + (this.lastPinchDist - dist) * 0.0085, this.minRadius, this.maxRadius);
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
        this.targetRadius = THREE.MathUtils.clamp(this.targetRadius + e.deltaY * 0.0026, this.minRadius, this.maxRadius);
      },
      { passive: false }
    );
  }

  _defaultRadius() {
    if (this.width < 768) return 4.95; // Portrait framing above bottom sheet
    if (this.width < 1024) return 4.45;
    return 4.05;
  }

  setTool(tool) {
    this.activeTool = tool;
    this.renderer.domElement.style.cursor = tool === 'eraser' ? 'crosshair' : tool === 'brush' ? 'cell' : 'grab';
  }

  zoomStep(delta) {
    this.targetRadius = THREE.MathUtils.clamp(this.targetRadius + delta, this.minRadius, this.maxRadius);
  }

  triggerShockwave(isMoon = false) {
    this.vfx.triggerShockwave(isMoon ? this.moonPos : undefined, isMoon ? '#60a5fa' : '#ffffff');
  }

  reset() {
    this.targetRadius = this._defaultRadius();
    this.vfx.reset();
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

  getPerfReport() {
    const info = this.renderer.info;
    return {
      calls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      quality: this.quality,
      pixelRatio: this.pixelRatio
    };
  }

  update(snapshot, dt) {
    const { planet, smooth, pulses, simTime } = snapshot;

    // Smooth Earth <-> Mars transition
    const isMarsTarget = planet === 'mars' ? 1 : 0;
    this.planetMix = THREE.MathUtils.lerp(this.planetMix, isMarsTarget, 1 - Math.exp(-3.6 * dt));
    const showMars = this.planetMix > 0.5;
    this.earthMesh.visible = !showMars;
    this.cloudMesh.visible = !showMars && smooth.clouds > 0.01 && smooth.atmosphere > 0.01;
    this.marsMesh.visible = showMars;
    this.moonPivot.visible = !showMars && smooth.moonMissing < 0.96;

    // Gentle tactile pop scale on planet swap
    const swapScale = 1.0 - Math.abs(Math.sin(this.planetMix * Math.PI)) * 0.14;
    this.planetSpinGroup.scale.setScalar(swapScale);

    // Calm slow rotation + Moon wobble when deleted
    this.earthSpin += dt * 0.042;
    this.moonAngle += dt * 0.1;
    this.planetSpinGroup.rotation.y = this.earthSpin;
    this.cloudMesh.rotation.y += dt * 0.012;
    this.planetTiltGroup.rotation.z = THREE.MathUtils.degToRad(23.4 + Math.sin(simTime * 1.9) * smooth.moonMissing * 24.0);
    this._updateMoonPos(this.moonAngle);

    // Earth uniforms
    this.earthUniforms.uTime.value = simTime;
    this.earthUniforms.uOceanDrain.value = smooth.oceanDrain;
    this.earthUniforms.uDesert.value = smooth.desert;
    this.earthUniforms.uAtmosphere.value = smooth.atmosphere;
    this.earthUniforms.uColdMissing.value = smooth.coldMissing;
    this.earthUniforms.uCityLights.value = smooth.cityLights;
    this.earthUniforms.uMissiles.value = smooth.missiles;
    this.earthUniforms.uPeaceGlow.value = smooth.peaceGlow;

    // Clouds & Mars
    this.cloudUniforms.uCloudAlpha.value = smooth.clouds * (1.0 - smooth.oceanDrain * 0.65);
    this.cloudUniforms.uAtmosphere.value = smooth.atmosphere;
    this.marsUniforms.uMarsCities.value = smooth.marsCities;

    // Atmosphere (Earth blue <-> Mars amber)
    this.atmoUniforms.uAtmosphere.value = smooth.atmosphere;
    this.atmoUniforms.uIsMars.value = showMars ? 1.0 : 0.0;
    this.atmoUniforms.uDesert.value = smooth.desert;

    // Moon
    this.moonUniforms.uFracture.value = smooth.moonMissing;

    // Stars
    this.starUniforms.uTime.value = simTime;

    // Camera orbit inertia
    if (!this.isDragging) {
      this.spherical.theta += dt * 0.014;
    }
    this.spherical.theta += this.vel.theta;
    this.spherical.phi = THREE.MathUtils.clamp(this.spherical.phi + this.vel.phi, 0.25, Math.PI - 0.25);
    const damp = Math.exp(-5.8 * dt);
    this.vel.theta *= damp;
    this.vel.phi *= damp;
    this.spherical.radius = THREE.MathUtils.lerp(this.spherical.radius, this.targetRadius, 1 - Math.exp(-5.0 * dt));

    const r = this.spherical.radius;
    const sinPhi = Math.sin(this.spherical.phi);
    let cx = r * sinPhi * Math.sin(this.spherical.theta);
    let cy = r * Math.cos(this.spherical.phi);
    let cz = r * sinPhi * Math.cos(this.spherical.theta);

    if (pulses.shake > 0.002) {
      const amp = pulses.shake * 0.075;
      cx += (Math.random() - 0.5) * amp;
      cy += (Math.random() - 0.5) * amp;
      cz += (Math.random() - 0.5) * amp;
    }

    // Offset camera subtly based on viewport layout so the planet stays hero-centered
    const isDesktop = this.width >= 1024;
    const isMobile = this.width < 768;
    const targetX = isDesktop ? 0.36 : 0; // Give clean space for right-side Layers panel
    const targetY = isMobile ? -0.45 : -0.14; // Lift hero globe above bottom sheet / readout

    this.camera.position.set(cx + targetX * 0.25, cy + targetY * 0.12, cz);
    this.camera.lookAt(targetX, targetY, 0);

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
    this.placeholderTex?.dispose();
    this.composer?.renderTarget1?.dispose();
    this.composer?.renderTarget2?.dispose();
    this.bloomPass?.dispose?.();
    this.renderer.dispose();
  }
}
