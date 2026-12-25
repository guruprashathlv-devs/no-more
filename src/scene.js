/**
 * Three.js WebGL render pipeline for NO MORE:
 * - ACESFilmicToneMapping + capped DPR
 * - EffectComposer (RenderPass + UnrealBloomPass + Vignette/Chroma Pass + OutputPass)
 * - 6-layer procedural 3D Earth (Crust/Seabed, Specular Ocean, Cloud Deck,
 *   City Lights in crust shader, Rayleigh Atmosphere, Deep Space Environment)
 * - Global Aurora Ribbons for Magnetic Field deletion
 * - Smooth drag-to-orbit with inertia damping, scroll/pinch zoom, idle drift & screen shake
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import {
  CRUST_VERTEX,
  CRUST_FRAGMENT,
  OCEAN_VERTEX,
  OCEAN_FRAGMENT,
  CLOUD_VERTEX,
  CLOUD_FRAGMENT,
  ATMO_VERTEX,
  ATMO_FRAGMENT,
  AURORA_VERTEX,
  AURORA_FRAGMENT,
  MOON_VERTEX,
  MOON_FRAGMENT,
  NEBULA_VERTEX,
  NEBULA_FRAGMENT,
  CINEMA_PASS_SHADER
} from './shaders.js';
import { VFXSystem } from './vfx.js';

function createSolarFlareTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, cx);
  glow.addColorStop(0, 'rgba(255,250,235,1)');
  glow.addColorStop(0.09, 'rgba(255,220,165,0.85)');
  glow.addColorStop(0.28, 'rgba(96,165,250,0.22)');
  glow.addColorStop(0.6, 'rgba(37,99,235,0.05)');
  glow.addColorStop(1, 'rgba(8,17,31,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  // Subtle horizontal anamorphic streak
  const streak = ctx.createLinearGradient(0, cy, size, cy);
  streak.addColorStop(0, 'rgba(96,165,250,0)');
  streak.addColorStop(0.42, 'rgba(191,219,254,0.18)');
  streak.addColorStop(0.5, 'rgba(255,255,255,0.55)');
  streak.addColorStop(0.58, 'rgba(191,219,254,0.18)');
  streak.addColorStop(1, 'rgba(96,165,250,0)');
  ctx.fillStyle = streak;
  ctx.fillRect(0, cy - 3, size, 6);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export class PlanetScene {
  constructor(container) {
    this.container = container;
    this.width = container.clientWidth || window.innerWidth;
    this.height = container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#08111F');

    this.camera = new THREE.PerspectiveCamera(42, this.width / this.height, 0.1, 140);
    this.baseSunDir = new THREE.Vector3(5.2, 1.9, 3.6).normalize();

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true // Enables crisp share-card PNG captures
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(this.width, this.height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.frozen = false;
    this.entered = false;
    this.earthSpin = 0;
    this.moonAngle = 2.05;
    this.moonPos = new THREE.Vector3();

    this._initPostProcessing();
    this._initSpaceEnvironment();
    this._initEarthLayers();
    this._initMoon();
    this._initCameraControls();

    this.vfx = new VFXSystem(this.scene, this.renderer);
    this.vfx.effekseer.initIfAvailable(this.renderer).catch(() => {});

    this._onResizeBound = () => this.resize();
    window.addEventListener('resize', this._onResizeBound);
  }

  _initPostProcessing() {
    this.composer = new EffectComposer(this.renderer);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(this.width, this.height),
      0.26, // refined cinematic strength
      0.48,
      0.84
    );
    this.composer.addPass(this.bloomPass);

    const passConfig = {
      uniforms: {
        tDiffuse: { value: null },
        uChroma: { value: 0.0 },
        uDanger: { value: 0.0 },
        uResolution: { value: new THREE.Vector2(this.width, this.height) }
      },
      vertexShader: CINEMA_PASS_SHADER.vertexShader,
      fragmentShader: CINEMA_PASS_SHADER.fragmentShader
    };
    this.cinemaPass = new ShaderPass(passConfig);
    this.composer.addPass(this.cinemaPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  _initSpaceEnvironment() {
    // 1. Subtle deep-space nebula dust dome
    const nebulaGeo = new THREE.SphereGeometry(62, 32, 24);
    this.nebulaMat = new THREE.ShaderMaterial({
      vertexShader: NEBULA_VERTEX,
      fragmentShader: NEBULA_FRAGMENT,
      uniforms: {
        uTime: { value: 0 }
      },
      side: THREE.BackSide,
      depthWrite: false
    });
    this.nebulaMesh = new THREE.Mesh(nebulaGeo, this.nebulaMat);
    this.scene.add(this.nebulaMesh);

    // 2. Multi-layered procedural starfield
    const createStarLayer = (count, minR, maxR, size, opacity) => {
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const palette = [
        new THREE.Color('#ffffff'),
        new THREE.Color('#dbeafe'),
        new THREE.Color('#93c5fd'),
        new THREE.Color('#fef3c7')
      ];
      for (let i = 0; i < count; i++) {
        const u = Math.random();
        const v = Math.random();
        const theta = 2 * Math.PI * u;
        const phi = Math.acos(2 * v - 1);
        const r = minR + Math.random() * (maxR - minR);
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = r * Math.cos(phi);
        positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

        const col = palette[Math.floor(Math.random() * palette.length)];
        const dim = 0.55 + Math.random() * 0.45;
        colors[i * 3] = col.r * dim;
        colors[i * 3 + 1] = col.g * dim;
        colors[i * 3 + 2] = col.b * dim;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const mat = new THREE.PointsMaterial({
        size,
        vertexColors: true,
        transparent: true,
        opacity,
        depthWrite: false,
        sizeAttenuation: true
      });
      return new THREE.Points(geo, mat);
    };

    this.starGroup = new THREE.Group();
    this.starGroup.add(createStarLayer(2200, 28, 56, 0.085, 0.85));
    this.starGroup.add(createStarLayer(650, 24, 52, 0.145, 0.92));
    this.scene.add(this.starGroup);

    // 3. Directional solar flare sprite placed along key light direction
    this.flareTex = createSolarFlareTexture();
    const flareMat = new THREE.SpriteMaterial({
      map: this.flareTex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.sunFlare = new THREE.Sprite(flareMat);
    this.sunFlare.position.copy(this.baseSunDir).multiplyScalar(28);
    this.sunFlare.scale.set(16, 16, 1);
    this.scene.add(this.sunFlare);
  }

  _initEarthLayers() {
    this.earthTiltGroup = new THREE.Group();
    this.earthTiltGroup.rotation.z = THREE.MathUtils.degToRad(23.4);
    this.scene.add(this.earthTiltGroup);

    this.earthSpinGroup = new THREE.Group();
    this.earthTiltGroup.add(this.earthSpinGroup);

    // Layer 1: Displaced Crust & Seabed (+ Layer 4 Terminator City Lights in fragment shader)
    const crustGeo = new THREE.SphereGeometry(1.0, 144, 144);
    this.crustUniforms = {
      uSunDir: { value: this.baseSunDir.clone() },
      uTime: { value: 0 },
      uOceans: { value: 0 },
      uCold: { value: 0 },
      uRotation: { value: 0 },
      uAtmosphere: { value: 0 },
      uFriction: { value: 0 },
      uMagnetosphere: { value: 0 },
      uThermalWave: { value: 0 },
      uHabitability: { value: 100 },
      uMeteorBurst: { value: 0 }
    };
    this.crustMesh = new THREE.Mesh(
      crustGeo,
      new THREE.ShaderMaterial({
        vertexShader: CRUST_VERTEX,
        fragmentShader: CRUST_FRAGMENT,
        uniforms: this.crustUniforms
      })
    );
    this.earthSpinGroup.add(this.crustMesh);

    // Layer 2: Specular Ocean Sphere
    const oceanGeo = new THREE.SphereGeometry(1.0, 120, 120);
    this.oceanUniforms = {
      uSunDir: { value: this.baseSunDir.clone() },
      uTime: { value: 0 },
      uOceans: { value: 0 },
      uCold: { value: 0 },
      uGravity: { value: 0 },
      uRotation: { value: 0 },
      uAtmosphere: { value: 0 },
      uFriction: { value: 0 },
      uHabitability: { value: 100 }
    };
    this.oceanMesh = new THREE.Mesh(
      oceanGeo,
      new THREE.ShaderMaterial({
        vertexShader: OCEAN_VERTEX,
        fragmentShader: OCEAN_FRAGMENT,
        uniforms: this.oceanUniforms,
        transparent: true,
        depthWrite: true
      })
    );
    this.earthSpinGroup.add(this.oceanMesh);

    // Layer 3: Volumetric Cloud Deck
    const cloudGeo = new THREE.SphereGeometry(1.0, 96, 96);
    this.cloudUniforms = {
      uSunDir: { value: this.baseSunDir.clone() },
      uTime: { value: 0 },
      uOceans: { value: 0 },
      uAtmosphere: { value: 0 },
      uFriction: { value: 0 },
      uGravity: { value: 0 },
      uCold: { value: 0 }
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

    // Layer 5: Rayleigh Atmospheric Scattering Halo
    const atmoGeo = new THREE.SphereGeometry(1.22, 80, 80);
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

    // Bonus Layer: Global Aurora Ribbons (ignites brilliantly when MAGNETIC FIELD is deleted)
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

    const latitudes = [0.68, -0.68, 0.34, -0.34, 0.0];
    latitudes.forEach((latY, idx) => {
      const r = Math.sqrt(Math.max(0.15, 1.0 - latY * latY)) * 1.11;
      const bandGeo = new THREE.CylinderGeometry(r * 0.94, r * 1.06, idx < 2 ? 0.24 : 0.28, 96, 1, true);
      const mesh = new THREE.Mesh(bandGeo, auroraMat);
      mesh.position.y = latY * 1.08;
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
    this.moonPivot.rotation.x = -0.1;
    this.scene.add(this.moonPivot);

    const moonGeo = new THREE.SphereGeometry(0.18, 64, 64);
    this.moonUniforms = {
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
    this._updateMoonPosition(2.05);
  }

  _updateMoonPosition(angle) {
    const r = 3.25;
    this.moonMesh.position.set(Math.cos(angle) * r, 0.18, Math.sin(angle) * r);
    this.moonMesh.rotation.y = -angle;
    this.moonMesh.getWorldPosition(this.moonPos);
  }

  _initCameraControls() {
    this.spherical = {
      theta: 0.52,
      phi: 1.38,
      radius: 4.35
    };
    this.vel = { theta: 0, phi: 0 };
    this.targetRadius = 4.35;
    this.minRadius = 2.05;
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
    this.targetRadius = entered ? (isPortrait ? 5.4 : 4.55) : (isPortrait ? 4.8 : 4.2);
  }

  setFrozen(frozen) {
    this.frozen = Boolean(frozen);
  }

  triggerVFX(id) {
    this.vfx.trigger(id, this.moonPos.clone());
  }

  reset() {
    this.frozen = false;
    this.earthTiltGroup.rotation.z = THREE.MathUtils.degToRad(23.4);
    this.earthTiltGroup.rotation.x = 0;
    this.vfx.reset();
    const isPortrait = this.height > this.width;
    this.targetRadius = isPortrait ? 5.4 : 4.55;
  }

  captureDataURL() {
    return this.renderer.domElement.toDataURL('image/png');
  }

  resize() {
    this.width = this.container.clientWidth || window.innerWidth;
    this.height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height);
    this.composer.setSize(this.width, this.height);
    this.bloomPass.setSize(this.width, this.height);
    this.cinemaPass.uniforms.uResolution.value.set(this.width, this.height);
  }

  update(snapshot, dt) {
    const { effects, pulses, telemetry, simTime, timeSlider } = snapshot;

    // Spin slows/locks sharply when ROTATION is deleted
    const spinRate = (0.065 + timeSlider * 0.28) * (1.0 - effects.rotation);
    if (!this.frozen) {
      this.earthSpin += dt * spinRate;
      this.moonAngle += dt * (0.14 + timeSlider * 1.15);
    }
    this.earthSpinGroup.rotation.y = this.earthSpin;
    this.cloudMesh.rotation.y += dt * (0.015 + effects.friction * 1.35) * (this.frozen ? 0.1 : 1.0);

    // Axial wobble when MOON is deleted
    const tiltRad = THREE.MathUtils.degToRad(telemetry.axisTiltDeg);
    this.earthTiltGroup.rotation.z = tiltRad;
    this.earthTiltGroup.rotation.x = Math.sin(simTime * 1.35) * effects.moon * 0.32;

    // Update orbiting Moon
    this._updateMoonPosition(this.moonAngle);
    this.moonUniforms.uFracture.value = effects.moon;
    this.moonMesh.visible = effects.moon < 0.96;

    // Aurora ribbons: subtle polar wisps normally, global electric storm when magnetosphere deleted
    this.auroraUniforms.uTime.value = simTime;
    this.auroraUniforms.uMagnetosphere.value = effects.magnetosphere;
    this.auroraUniforms.uAuroraFlash.value = pulses.auroraFlash;
    this.auroraGroup.children.forEach((band) => {
      band.rotation.y += dt * (0.12 + effects.friction * 0.55);
      band.visible = band.userData.globalOnly ? effects.magnetosphere > 0.05 || pulses.auroraFlash > 0.05 : true;
    });

    // Update shader uniforms
    const sun = this.baseSunDir;
    this.crustUniforms.uSunDir.value.copy(sun);
    this.crustUniforms.uTime.value = simTime;
    this.crustUniforms.uOceans.value = effects.oceans;
    this.crustUniforms.uCold.value = effects.cold;
    this.crustUniforms.uRotation.value = effects.rotation;
    this.crustUniforms.uAtmosphere.value = effects.atmosphere;
    this.crustUniforms.uFriction.value = effects.friction;
    this.crustUniforms.uMagnetosphere.value = effects.magnetosphere;
    this.crustUniforms.uThermalWave.value = pulses.thermalWave;
    this.crustUniforms.uHabitability.value = telemetry.habitabilityPct;
    this.crustUniforms.uMeteorBurst.value = pulses.meteorBurst;

    this.oceanUniforms.uSunDir.value.copy(sun);
    this.oceanUniforms.uTime.value = simTime;
    this.oceanUniforms.uOceans.value = effects.oceans;
    this.oceanUniforms.uCold.value = effects.cold;
    this.oceanUniforms.uGravity.value = effects.gravity;
    this.oceanUniforms.uRotation.value = effects.rotation;
    this.oceanUniforms.uAtmosphere.value = effects.atmosphere;
    this.oceanUniforms.uFriction.value = effects.friction;
    this.oceanUniforms.uHabitability.value = telemetry.habitabilityPct;

    this.cloudUniforms.uSunDir.value.copy(sun);
    this.cloudUniforms.uTime.value = simTime;
    this.cloudUniforms.uOceans.value = effects.oceans;
    this.cloudUniforms.uAtmosphere.value = effects.atmosphere;
    this.cloudUniforms.uFriction.value = effects.friction;
    this.cloudUniforms.uGravity.value = effects.gravity;
    this.cloudUniforms.uCold.value = effects.cold;

    this.atmoUniforms.uSunDir.value.copy(sun);
    this.atmoUniforms.uAtmosphere.value = effects.atmosphere;
    this.atmoUniforms.uCold.value = effects.cold;
    this.atmoUniforms.uOceans.value = effects.oceans;
    this.atmoUniforms.uHabitability.value = telemetry.habitabilityPct;
    this.atmoUniforms.uMagnetosphere.value = effects.magnetosphere;

    this.nebulaMat.uniforms.uTime.value = simTime;
    this.starGroup.rotation.y += dt * 0.004;

    // Subtle idle drift + inertia camera orbit
    if (!this.isDragging && !this.frozen) {
      this.spherical.theta += dt * (this.entered ? 0.025 : 0.048);
    }
    this.spherical.theta += this.vel.theta;
    this.spherical.phi = THREE.MathUtils.clamp(this.spherical.phi + this.vel.phi, 0.28, Math.PI - 0.28);
    const damping = Math.exp(-5.8 * dt);
    this.vel.theta *= damping;
    this.vel.phi *= damping;
    this.spherical.radius = THREE.MathUtils.lerp(this.spherical.radius, this.targetRadius, 1 - Math.exp(-5.2 * dt));

    const r = this.spherical.radius;
    const sinPhi = Math.sin(this.spherical.phi);
    let camX = r * sinPhi * Math.sin(this.spherical.theta);
    let camY = r * Math.cos(this.spherical.phi);
    let camZ = r * sinPhi * Math.cos(this.spherical.theta);

    // Impact screen-shake impulses whenever a deletion triggers
    if (pulses.shake > 0.001) {
      const amp = pulses.shake * 0.095;
      camX += (Math.random() - 0.5) * amp;
      camY += (Math.random() - 0.5) * amp;
      camZ += (Math.random() - 0.5) * amp;
    }

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(0, this.entered ? -0.34 : 0, 0);

    // Update GPU VFX particles
    this.vfx.update(snapshot, dt, this.camera);

    // Dynamic bloom + chromatic aberration + danger vignette
    const danger = THREE.MathUtils.clamp((32 - telemetry.habitabilityPct) / 32, 0, 1);
    this.bloomPass.strength = 0.24 + effects.magnetosphere * 0.14 + effects.rotation * 0.1 + pulses.chroma * 0.12;
    this.cinemaPass.uniforms.uChroma.value = pulses.chroma + effects.moon * 0.06;
    this.cinemaPass.uniforms.uDanger.value = danger;

    this.composer.render();
  }

  dispose() {
    window.removeEventListener('resize', this._onResizeBound);
    this.vfx.dispose();
    this.flareTex.dispose();
    this.renderer.dispose();
  }
}
