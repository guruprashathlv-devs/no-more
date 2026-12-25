/**
 * GPU Particle VFX Suite + EffekseerForWebGL Adapter Hook.
 *
 * Out of the box, renders zero-dependency custom GLSL / BufferGeometry particle systems:
 * - Gravitational shockwave ring (Moon deletion)
 * - Fractured lunar dust arcs (Moon deletion)
 * - Curved orbital escape arcs (Gravity deletion)
 * - Evaporating ocean steam plumes (Oceans deletion)
 * - Meteor streaks across bare crust (Atmosphere deletion)
 * - Crimson thermal shock ring (The Cold deletion)
 *
 * Also exposes an optional adapter for EffekseerForWebGL (effekseer.wasm + .efkefc)
 * placed in /effects/.
 */

import * as THREE from 'three';
import { SHOCKWAVE_VERTEX, SHOCKWAVE_FRAGMENT } from './shaders.js';

function createSoftDiscTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, inner.replace(',1)', ',0.72)'));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

class EffekseerAdapter {
  constructor() {
    this.ready = false;
    this.context = null;
    this.effects = new Map();
  }

  async initIfAvailable(renderer) {
    // Gracefully check if the user loaded effekseer.js / effekseer.wasm into /effects/
    if (typeof window === 'undefined' || !window.effekseer) return false;
    try {
      await new Promise((resolve, reject) => {
        window.effekseer.initRuntime('./effects/effekseer.wasm', resolve, reject);
      });
      this.context = window.effekseer.createContext();
      this.context.init(renderer.getContext(), {
        instanceMaxCount: 2000,
        squareMaxCount: 4000
      });
      this.ready = true;
      return true;
    } catch {
      this.ready = false;
      return false;
    }
  }

  play(effectName, position = new THREE.Vector3()) {
    if (!this.ready || !this.context) return;
    const eff = this.effects.get(effectName);
    if (eff && eff.isLoaded) {
      const handle = this.context.play(eff, position.x, position.y, position.z);
      handle?.setScale(0.35, 0.35, 0.35);
    }
  }

  update(dt, camera) {
    if (!this.ready || !this.context) return;
    this.context.update(dt * 60);
    this.context.setProjectionMatrix(camera.projectionMatrix.elements);
    this.context.setCameraMatrix(camera.matrixWorldInverse.elements);
    this.context.draw();
  }

  dispose() {
    if (this.context && typeof this.context.release === 'function') {
      this.context.release();
    }
    this.ready = false;
  }
}

export class VFXSystem {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.effekseer = new EffekseerAdapter();
    this.discTex = createSoftDiscTexture();
    this.moonShockProgress = 1.0;
    this.thermalShockProgress = 1.0;

    this._initShockwaves();
    this._initMoonDebris();
    this._initGravityEscape();
    this._initOceanSteam();
    this._initMeteors();
  }

  _initShockwaves() {
    const geo = new THREE.PlaneGeometry(1, 1);

    this.moonShockMat = new THREE.ShaderMaterial({
      vertexShader: SHOCKWAVE_VERTEX,
      fragmentShader: SHOCKWAVE_FRAGMENT,
      uniforms: {
        uProgress: { value: 1.0 },
        uColor: { value: new THREE.Color('#60a5fa') }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    this.moonShockMesh = new THREE.Mesh(geo, this.moonShockMat);
    this.moonShockMesh.visible = false;
    this.group.add(this.moonShockMesh);

    this.thermalShockMat = new THREE.ShaderMaterial({
      vertexShader: SHOCKWAVE_VERTEX,
      fragmentShader: SHOCKWAVE_FRAGMENT,
      uniforms: {
        uProgress: { value: 1.0 },
        uColor: { value: new THREE.Color('#ef4444') }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    this.thermalShockMesh = new THREE.Mesh(geo, this.thermalShockMat);
    this.thermalShockMesh.visible = false;
    this.group.add(this.thermalShockMesh);
  }

  _initMoonDebris() {
    const count = 1400;
    this.moonDebrisCount = count;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    this.moonDebrisSeeds = [];

    const cSilver = new THREE.Color('#cbd5e1');
    const cGold = new THREE.Color('#f59e0b');
    const cSlate = new THREE.Color('#64748b');

    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const spread = (Math.random() - 0.5) * 0.28;
      const radius = 2.68 + (Math.random() - 0.5) * 0.42;
      const speed = 0.22 + Math.random() * 0.42;
      const drift = (Math.random() - 0.5) * 0.65;
      const sizePhase = Math.random();

      this.moonDebrisSeeds.push({ theta, spread, radius, speed, drift, sizePhase });
      positions[i * 3] = Math.cos(theta) * radius;
      positions[i * 3 + 1] = spread;
      positions[i * 3 + 2] = Math.sin(theta) * radius;

      const mixCol = i % 9 === 0 ? cGold : i % 3 === 0 ? cSlate : cSilver;
      colors[i * 3] = mixCol.r;
      colors[i * 3 + 1] = mixCol.g;
      colors[i * 3 + 2] = mixCol.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.042,
      map: this.discTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    this.moonDebrisPoints = new THREE.Points(geo, mat);
    this.moonDebrisPoints.visible = false;
    this.moonDebrisPoints.rotation.z = 0.24;
    this.group.add(this.moonDebrisPoints);
  }

  _initGravityEscape() {
    const count = 2200;
    this.escapeCount = count;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    this.escapeSeeds = [];

    const cWater = new THREE.Color('#38bdf8');
    const cDust = new THREE.Color('#e2e8f0');
    const cAmber = new THREE.Color('#f59e0b');

    for (let i = 0; i < count; i++) {
      // Uniform direction on sphere
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const dir = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta)
      );
      // Tangent axis for curved escape arc
      const up = Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      const tangent = new THREE.Vector3().crossVectors(dir, up).normalize();
      const phase = Math.random();
      const speed = 0.28 + Math.random() * 0.55;
      const curl = 0.55 + Math.random() * 0.95;

      this.escapeSeeds.push({ dir, tangent, phase, speed, curl });
      positions[i * 3] = dir.x;
      positions[i * 3 + 1] = dir.y;
      positions[i * 3 + 2] = dir.z;

      const pick = i % 10 === 0 ? cAmber : i % 2 === 0 ? cWater : cDust;
      colors[i * 3] = pick.r;
      colors[i * 3 + 1] = pick.g;
      colors[i * 3 + 2] = pick.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.044,
      map: this.discTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    this.escapePoints = new THREE.Points(geo, mat);
    this.escapePoints.visible = false;
    this.group.add(this.escapePoints);
  }

  _initOceanSteam() {
    const count = 900;
    this.steamCount = count;
    const positions = new Float32Array(count * 3);
    this.steamSeeds = [];

    for (let i = 0; i < count; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const dir = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta)
      );
      this.steamSeeds.push({
        dir,
        phase: Math.random(),
        speed: 0.25 + Math.random() * 0.45,
        swirl: (Math.random() - 0.5) * 0.8
      });
      positions[i * 3] = dir.x * 1.02;
      positions[i * 3 + 1] = dir.y * 1.02;
      positions[i * 3 + 2] = dir.z * 1.02;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      color: '#dcebff',
      size: 0.085,
      map: this.discTex,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    this.steamPoints = new THREE.Points(geo, mat);
    this.steamPoints.visible = false;
    this.group.add(this.steamPoints);
  }

  _initMeteors() {
    const count = 28;
    const positions = new Float32Array(count * 2 * 3);
    const colors = new Float32Array(count * 2 * 3);
    this.meteorSeeds = [];

    for (let i = 0; i < count; i++) {
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      const up = Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      const side = new THREE.Vector3().crossVectors(dir, up).normalize();
      this.meteorSeeds.push({
        target: dir,
        incoming: dir.clone().multiplyScalar(0.85).addScaledVector(side, 0.55).normalize(),
        phase: Math.random(),
        speed: 0.85 + Math.random() * 1.25
      });

      // Tail (dim amber) -> Head (hot white-gold)
      colors[i * 6 + 0] = 0.96;
      colors[i * 6 + 1] = 0.36;
      colors[i * 6 + 2] = 0.12;
      colors[i * 6 + 3] = 1.0;
      colors[i * 6 + 4] = 0.92;
      colors[i * 6 + 5] = 0.68;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.meteorLines = new THREE.LineSegments(geo, mat);
    this.meteorLines.visible = false;
    this.group.add(this.meteorLines);
  }

  trigger(id, moonPos) {
    if (!this._zeroVec) this._zeroVec = new THREE.Vector3();
    if (!this._defaultMoon) this._defaultMoon = new THREE.Vector3(2.7, 0.2, 0);
    this.effekseer.play(id, id === 'moon' && moonPos ? moonPos : this._zeroVec);

    if (id === 'moon') {
      this.moonShockProgress = 0.0;
      this.moonShockMesh.visible = true;
      this.moonShockMesh.position.copy(moonPos || this._defaultMoon);
      this.moonShockMesh.scale.setScalar(4.8);
    } else if (id === 'cold') {
      this.thermalShockProgress = 0.0;
      this.thermalShockMesh.visible = true;
      this.thermalShockMesh.position.set(0, 0, 0);
      this.thermalShockMesh.scale.setScalar(5.4);
    }
  }

  reset() {
    this.moonShockProgress = 1.0;
    this.thermalShockProgress = 1.0;
    this.moonShockMesh.visible = false;
    this.thermalShockMesh.visible = false;
    this.moonDebrisPoints.visible = false;
    this.escapePoints.visible = false;
    this.steamPoints.visible = false;
    this.meteorLines.visible = false;
  }

  update(snapshot, dt, camera) {
    const { effects, simTime, pulses } = snapshot;

    // 1. Expanding gravitational shockwave ring (Moon deletion)
    if (this.moonShockProgress < 1.0) {
      this.moonShockProgress = Math.min(1.0, this.moonShockProgress + dt * 0.72);
      this.moonShockMesh.visible = true;
      this.moonShockMat.uniforms.uProgress.value = this.moonShockProgress;
      this.moonShockMesh.lookAt(camera.position);
      const scale = 2.6 + this.moonShockProgress * 6.2;
      this.moonShockMesh.scale.setScalar(scale);
    } else {
      this.moonShockMesh.visible = false;
    }

    // 2. Crimson thermal wave ring (The Cold deletion)
    if (this.thermalShockProgress < 1.0) {
      this.thermalShockProgress = Math.min(1.0, this.thermalShockProgress + dt * 0.65);
      this.thermalShockMesh.visible = true;
      this.thermalShockMat.uniforms.uProgress.value = this.thermalShockProgress;
      this.thermalShockMesh.lookAt(camera.position);
      const scale = 2.2 + this.thermalShockProgress * 4.8;
      this.thermalShockMesh.scale.setScalar(scale);
    } else {
      this.thermalShockMesh.visible = false;
    }

    // 3. Fractured Moon dust arcs
    if (effects.moon > 0.02) {
      this.moonDebrisPoints.visible = true;
      this.moonDebrisPoints.material.opacity = Math.min(0.92, effects.moon * 1.15);
      const posArr = this.moonDebrisPoints.geometry.attributes.position.array;
      for (let i = 0; i < this.moonDebrisCount; i++) {
        const s = this.moonDebrisSeeds[i];
        const ang = s.theta + simTime * s.speed * (0.28 + effects.moon * 0.35);
        const rad = s.radius + Math.sin(simTime * 0.6 + s.theta) * 0.14 * effects.moon;
        posArr[i * 3] = Math.cos(ang) * rad;
        posArr[i * 3 + 1] = s.spread * (0.6 + effects.moon * 1.2) + Math.sin(ang * 2.0) * 0.08;
        posArr[i * 3 + 2] = Math.sin(ang) * rad;
      }
      this.moonDebrisPoints.geometry.attributes.position.needsUpdate = true;
    } else {
      this.moonDebrisPoints.visible = false;
    }

    // 4. Gravity Escape Arcs
    if (effects.gravity > 0.02) {
      this.escapePoints.visible = true;
      this.escapePoints.material.opacity = Math.min(0.95, effects.gravity * 1.25);
      const posArr = this.escapePoints.geometry.attributes.position.array;
      for (let i = 0; i < this.escapeCount; i++) {
        const s = this.escapeSeeds[i];
        const life = (s.phase + simTime * s.speed * (0.35 + effects.gravity * 0.5)) % 1.0;
        const r = 1.01 + Math.pow(life, 1.15) * (1.85 * effects.gravity + 0.35);
        const curve = Math.pow(life, 1.55) * s.curl * 0.95;
        posArr[i * 3] = s.dir.x * r + s.tangent.x * curve;
        posArr[i * 3 + 1] = s.dir.y * r + s.tangent.y * curve;
        posArr[i * 3 + 2] = s.dir.z * r + s.tangent.z * curve;
      }
      this.escapePoints.geometry.attributes.position.needsUpdate = true;
    } else {
      this.escapePoints.visible = false;
    }

    // 5. Evaporating Ocean Steam Plumes
    if (effects.oceans > 0.02) {
      this.steamPoints.visible = true;
      const steamFade = Math.min(0.22, effects.oceans * 0.28 * (1.0 - effects.oceans * 0.25) + pulses.steamBurst * 0.18);
      this.steamPoints.material.opacity = Math.max(0.04, steamFade);
      const posArr = this.steamPoints.geometry.attributes.position.array;
      for (let i = 0; i < this.steamCount; i++) {
        const s = this.steamSeeds[i];
        const life = (s.phase + simTime * s.speed * 0.55) % 1.0;
        const r = 0.99 + life * (0.28 + effects.oceans * 0.36 + effects.gravity * 0.65);
        const rot = life * s.swirl;
        const cs = Math.cos(rot);
        const sn = Math.sin(rot);
        const x = s.dir.x * cs - s.dir.z * sn;
        const z = s.dir.x * sn + s.dir.z * cs;
        posArr[i * 3] = x * r;
        posArr[i * 3 + 1] = s.dir.y * r;
        posArr[i * 3 + 2] = z * r;
      }
      this.steamPoints.geometry.attributes.position.needsUpdate = true;
    } else {
      this.steamPoints.visible = false;
    }

    // 6. Bare-crust Meteor Streaks (Atmosphere deleted)
    if (effects.atmosphere > 0.05) {
      this.meteorLines.visible = true;
      this.meteorLines.material.opacity = Math.min(0.95, effects.atmosphere * 0.9 + pulses.meteorBurst * 0.35);
      const posArr = this.meteorLines.geometry.attributes.position.array;
      for (let i = 0; i < this.meteorSeeds.length; i++) {
        const m = this.meteorSeeds[i];
        const p = (m.phase + simTime * m.speed * 0.9) % 1.0;
        const headDist = 2.6 - p * 1.62;
        const tailDist = headDist + 0.28;
        const hx = m.target.x + (m.incoming.x - m.target.x) * (1 - p);
        const hy = m.target.y + (m.incoming.y - m.target.y) * (1 - p);
        const hz = m.target.z + (m.incoming.z - m.target.z) * (1 - p);
        const len = Math.hypot(hx, hy, hz) || 1;
        const nx = hx / len;
        const ny = hy / len;
        const nz = hz / len;

        // Tail
        posArr[i * 6 + 0] = nx * tailDist;
        posArr[i * 6 + 1] = ny * tailDist;
        posArr[i * 6 + 2] = nz * tailDist;
        // Head
        posArr[i * 6 + 3] = nx * headDist;
        posArr[i * 6 + 4] = ny * headDist;
        posArr[i * 6 + 5] = nz * headDist;
      }
      this.meteorLines.geometry.attributes.position.needsUpdate = true;
    } else {
      this.meteorLines.visible = false;
    }

    this.effekseer.update(dt, camera);
  }

  dispose() {
    this.discTex.dispose();
    this.effekseer.dispose();
    this.group.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    });
  }
}
