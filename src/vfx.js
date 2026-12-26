/**
 * NO MORE v5 — AAA Batched VFX Suite (ZERO satellites, ZERO per-frame allocations):
 * 1. Procedural 3D Ballistic Missiles (InstancedMesh: nosecone + fuselage + fins + nozzle)
 *    with up to 120 simultaneous great-circle arcs (LOW: 32, BALANCED: 60, ULTRA: 120)
 *    in 1 single draw call!
 * 2. Vertex-Animated Volumetric FBM Contrails (single batched shader draw call).
 * 3. Detonation Flash Sprites, Tangent-Curved Plasma Shockwave Rings (InstancedMesh),
 *    Live Thermal Crater / Scorch Mark Ring Buffer (stamped onto Earth shader),
 *    and altitude-scaled micro-shake impulses.
 * 4. Mars Landers, Moon Fracture Dust Arcs, Gravity Escape Debris, Asteroid & Ash Plume.
 */

import * as THREE from 'three';
import {
  SHOCKWAVE_VERTEX,
  SHOCKWAVE_FRAGMENT,
  CONTRAIL_VERTEX,
  CONTRAIL_FRAGMENT,
  SURFACE_RING_VERTEX,
  SURFACE_RING_FRAGMENT
} from './shaders.js';

const MAX_MISSILES = 120;
const MAX_RINGS = 12;
const MAX_SCORCH = 12;

function latLngToVec(lat, lng, r, out) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  out.set(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta)
  );
  return out;
}

// 20 major global launch/target hubs across continents
const GLOBAL_HUBS = [
  [40.7, -74.0], [38.9, -77.0], [34.0, -118.2], [37.7, -122.4], [43.6, -79.4],
  [51.5, -0.1], [48.8, 2.3], [52.5, 13.4], [41.9, 12.5], [40.4, -3.7],
  [55.7, 37.6], [30.0, 31.2], [25.2, 55.3], [28.6, 77.2], [19.0, 72.8],
  [13.05, 80.28], [39.9, 116.4], [31.2, 121.5], [35.6, 139.6], [-33.8, 151.2]
];

function createSoftDiscTexture() {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.32, 'rgba(255,230,175,0.75)');
  g.addColorStop(1, 'rgba(255,180,90,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Procedural low-poly ballistic rocket geometry (nosecone + fuselage + 4 swept tail fins)
 * merged into one single BufferGeometry so 120 rockets draw in 1 InstancedMesh call.
 */
function buildMissileGeometry() {
  const verts = [];
  const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
    verts.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  };
  const r = 0.0055;
  const sides = 6;
  const yTail = -0.018;
  const yMid = 0.006;
  const yTip = 0.022;

  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const x0 = Math.cos(a0) * r;
    const z0 = Math.sin(a0) * r;
    const x1 = Math.cos(a1) * r;
    const z1 = Math.sin(a1) * r;

    // Nosecone
    pushTri(x0, yMid, z0, x1, yMid, z1, 0, yTip, 0);
    // Fuselage tube
    pushTri(x0, yTail, z0, x1, yTail, z1, x1, yMid, z1);
    pushTri(x0, yTail, z0, x1, yMid, z1, x0, yMid, z0);
  }
  // 4 swept delta fins
  for (let f = 0; f < 4; f++) {
    const ang = (f / 4) * Math.PI * 2;
    const cx = Math.cos(ang);
    const sz = Math.sin(ang);
    pushTri(cx * r, yTail + 0.012, sz * r, cx * (r * 2.5), yTail - 0.004, sz * (r * 2.5), cx * r, yTail, sz * r);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

export class VFXSystem {
  constructor(earthSpinGroup, scene, quality = 'balanced') {
    this.earthGroup = earthSpinGroup;
    this.scene = scene;
    this.quality = quality;
    this.discTex = createSoftDiscTexture();

    this._dummy = new THREE.Object3D();
    this._up = new THREE.Vector3(0, 1, 0);
    this._xAxis = new THREE.Vector3(1, 0, 0);
    this._scratchPt = new THREE.Vector3();
    this._scratchNext = new THREE.Vector3();
    this._scratchTan = new THREE.Vector3();
    this._scratchNorm = new THREE.Vector3();
    this._scratchQuat = new THREE.Quaternion();
    this._zero = new THREE.Vector3();
    this.shockProgress = 1.0;
    this.pendingShake = 0;

    // Shared crater/scorch ring buffer injected into Earth shader
    this.impactCoords = [];
    for (let i = 0; i < MAX_SCORCH; i++) {
      this.impactCoords.push(new THREE.Vector4(0, 1, 0, 0));
    }
    this._scorchWriteIdx = 0;

    // Ring pool state (tangent-curved impact plasma shockwaves)
    this.rings = [];
    for (let i = 0; i < MAX_RINGS; i++) {
      this.rings.push({ life: 1.0, normal: new THREE.Vector3(0, 1, 0), pos: new THREE.Vector3(0, 1.02, 0), quat: new THREE.Quaternion() });
    }
    this._ringWriteIdx = 0;

    this.activeMissileCount = this._missileBudget(quality);

    this._initShockwave();
    this._initBallisticMissiles();
    this._initSurfaceRings();
    this._initMarsLanders();
    this._initMoonDebris();
    this._initGravityEscape();
    this._initAsteroidAndAsh();
  }

  _missileBudget(tier) {
    if (tier === 'low') return 32;
    if (tier === 'ultra') return 120;
    return 60;
  }

  setQuality(tier) {
    this.quality = tier;
    this.activeMissileCount = this._missileBudget(tier);
    if (this.missileMesh) {
      this.missileMesh.count = this.activeMissileCount;
    }
  }

  _initShockwave() {
    const geo = new THREE.PlaneGeometry(1, 1);
    this.shockMat = new THREE.ShaderMaterial({
      vertexShader: SHOCKWAVE_VERTEX,
      fragmentShader: SHOCKWAVE_FRAGMENT,
      uniforms: {
        uProgress: { value: 1.0 },
        uColor: { value: new THREE.Color('#ffffff') }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    this.shockMesh = new THREE.Mesh(geo, this.shockMat);
    this.shockMesh.visible = false;
    this.scene.add(this.shockMesh);
  }

  _initBallisticMissiles() {
    const segs = 22;
    this.missileSegs = segs;
    this.missileRoutes = [];

    const tmpA = new THREE.Vector3();
    const tmpB = new THREE.Vector3();
    const mid = new THREE.Vector3();

    // Generate 120 deterministic global great-circle parabolic trajectories
    for (let i = 0; i < MAX_MISSILES; i++) {
      const fromIdx = (i * 3) % GLOBAL_HUBS.length;
      let toIdx = (i * 7 + 5) % GLOBAL_HUBS.length;
      if (toIdx === fromIdx) toIdx = (toIdx + 1) % GLOBAL_HUBS.length;
      const from = GLOBAL_HUBS[fromIdx];
      const to = GLOBAL_HUBS[toIdx];

      latLngToVec(from[0], from[1], 1.012, tmpA);
      latLngToVec(to[0], to[1], 1.012, tmpB);
      const chord = tmpA.distanceTo(tmpB);
      mid.copy(tmpA).add(tmpB).multiplyScalar(0.5).normalize().multiplyScalar(1.07 + chord * 0.17);
      const curve = new THREE.QuadraticBezierCurve3(tmpA.clone(), mid.clone(), tmpB.clone());
      const endNorm = tmpB.clone().normalize();
      this.missileRoutes.push({
        curve,
        samples: curve.getPoints(segs),
        endPos: tmpB.clone(),
        endNorm,
        phase: (i / MAX_MISSILES),
        prevT: (i / MAX_MISSILES),
        speed: 0.20 + (i % 7) * 0.032,
        seed: i * 3.17
      });
    }

    // 1. Single-draw-call InstancedMesh for 3D rockets
    const rocketGeo = buildMissileGeometry();
    this.missileBodyMat = new THREE.MeshBasicMaterial({
      color: '#fff5e0',
      transparent: true,
      opacity: 0.96
    });
    this.missileMesh = new THREE.InstancedMesh(rocketGeo, this.missileBodyMat, MAX_MISSILES);
    this.missileMesh.count = this.activeMissileCount;
    this.missileMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.missileMesh.visible = false;
    this.earthGroup.add(this.missileMesh);

    // 2. Single-draw-call volumetric FBM contrail shader lines
    const totalVerts = MAX_MISSILES * segs * 2;
    const positions = new Float32Array(totalVerts * 3);
    const trailInfo = new Float32Array(totalVerts * 3);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    lineGeo.setAttribute('aTrailInfo', new THREE.BufferAttribute(trailInfo, 3));

    this.contrailMat = new THREE.ShaderMaterial({
      vertexShader: CONTRAIL_VERTEX,
      fragmentShader: CONTRAIL_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 }
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.missileLines = new THREE.LineSegments(lineGeo, this.contrailMat);
    this.missileLines.visible = false;
    this.earthGroup.add(this.missileLines);

    // 3. Single-draw-call exhaust plume + detonation flash sprites
    const headPositions = new Float32Array(MAX_MISSILES * 3);
    const hGeo = new THREE.BufferGeometry();
    hGeo.setAttribute('position', new THREE.BufferAttribute(headPositions, 3));
    this.missileHeadMat = new THREE.PointsMaterial({
      color: '#ffdf9a',
      size: 0.048,
      map: this.discTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.missileHeads = new THREE.Points(hGeo, this.missileHeadMat);
    this.missileHeads.visible = false;
    this.earthGroup.add(this.missileHeads);
  }

  _initSurfaceRings() {
    const geo = new THREE.PlaneGeometry(0.18, 0.18);
    this.ringLifeAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_RINGS).fill(1), 1);
    geo.setAttribute('aLife', this.ringLifeAttr);

    this.ringMat = new THREE.ShaderMaterial({
      vertexShader: SURFACE_RING_VERTEX,
      fragmentShader: SURFACE_RING_FRAGMENT,
      uniforms: { uOpacity: { value: 1.0 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    this.surfaceRings = new THREE.InstancedMesh(geo, this.ringMat, MAX_RINGS);
    this.surfaceRings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.surfaceRings.visible = false;
    this.earthGroup.add(this.surfaceRings);
  }

  _stampImpact(endPos, endNorm) {
    // 1. Stamp lasting scorch crater into Earth shader ring buffer
    const slot = this.impactCoords[this._scorchWriteIdx];
    slot.set(endNorm.x, endNorm.y, endNorm.z, 1.0);
    this._scorchWriteIdx = (this._scorchWriteIdx + 1) % MAX_SCORCH;

    // 2. Spawn tangent-curved supersonic plasma shockwave ring
    const ring = this.rings[this._ringWriteIdx];
    ring.life = 0.0;
    ring.normal.copy(endNorm);
    ring.pos.copy(endPos).addScaledVector(endNorm, 0.008);
    ring.quat.setFromUnitVectors(this._up, endNorm);
    // PlaneGeometry faces +Z; rotate X by -PI/2 so it lies tangent to sphere normal (+Y)
    this._scratchQuat.setFromAxisAngle(this._xAxis, -Math.PI / 2);
    ring.quat.multiply(this._scratchQuat);
    this._ringWriteIdx = (this._ringWriteIdx + 1) % MAX_RINGS;

    // 3. Queue subtle micro-shake impulse (scaled by altitude inside scene.js)
    this.pendingShake = Math.min(0.45, this.pendingShake + 0.14);
  }

  _initMarsLanders() {
    const count = 18;
    this.landerSeeds = [];
    const geo = new THREE.ConeGeometry(0.009, 0.026, 6);
    const mat = new THREE.MeshBasicMaterial({
      color: '#fff8e7',
      transparent: true,
      opacity: 0.95
    });
    this.landerMesh = new THREE.InstancedMesh(geo, mat, count);
    this.landerMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.landerMesh.visible = false;
    this.earthGroup.add(this.landerMesh);

    for (let i = 0; i < count; i++) {
      const lat = -42 + ((i * 37) % 84);
      const lng = -170 + ((i * 61) % 340);
      const target = new THREE.Vector3();
      latLngToVec(lat, lng, 1.012, target);
      const normal = target.clone().normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(this._up, normal);
      this.landerSeeds.push({ target, normal, quat, phase: i / count });
    }
  }

  _initMoonDebris() {
    const count = 900;
    this.moonDebrisCount = count;
    const positions = new Float32Array(count * 3);
    this.moonDebrisSeeds = [];
    for (let i = 0; i < count; i++) {
      this.moonDebrisSeeds.push({
        theta: Math.random() * Math.PI * 2,
        spread: (Math.random() - 0.5) * 0.22,
        radius: 3.15 + (Math.random() - 0.5) * 0.36,
        speed: 0.18 + Math.random() * 0.32
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#e2e8f0',
      size: 0.036,
      map: this.discTex,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.moonDebris = new THREE.Points(geo, mat);
    this.moonDebris.visible = false;
    this.moonDebris.rotation.z = 0.22;
    this.scene.add(this.moonDebris);
  }

  _initGravityEscape() {
    const count = 1400;
    this.escapeCount = count;
    const positions = new Float32Array(count * 3);
    this.escapeSeeds = [];
    for (let i = 0; i < count; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const dir = new THREE.Vector3(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta));
      const up = Math.abs(dir.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      const tangent = new THREE.Vector3().crossVectors(dir, up).normalize();
      this.escapeSeeds.push({
        dir,
        tangent,
        phase: Math.random(),
        speed: 0.26 + Math.random() * 0.48,
        curl: 0.5 + Math.random() * 0.8
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#dbeafe',
      size: 0.034,
      map: this.discTex,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.escapePoints = new THREE.Points(geo, mat);
    this.escapePoints.visible = false;
    this.scene.add(this.escapePoints);
  }

  _initAsteroidAndAsh() {
    const aPos = new Float32Array(6);
    const aGeo = new THREE.BufferGeometry();
    aGeo.setAttribute('position', new THREE.BufferAttribute(aPos, 3));
    const aMat = new THREE.LineBasicMaterial({
      color: '#ffd699',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.asteroidLine = new THREE.Line(aGeo, aMat);
    this.asteroidLine.visible = false;
    this.earthGroup.add(this.asteroidLine);

    const count = 420;
    this.ashCount = count;
    const positions = new Float32Array(count * 3);
    this.ashSeeds = [];
    for (let i = 0; i < count; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const dir = new THREE.Vector3(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta));
      this.ashSeeds.push({ dir, phase: Math.random(), speed: 0.14 + Math.random() * 0.18, swirl: (Math.random() - 0.5) * 0.22 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#6b6560',
      size: 0.08,
      map: this.discTex,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    this.ashPoints = new THREE.Points(geo, mat);
    this.ashPoints.visible = false;
    this.earthGroup.add(this.ashPoints);
  }

  triggerShockwave(pos = this._zero, hexColor = '#ffffff') {
    this.shockProgress = 0.0;
    this.shockMat.uniforms.uColor.value.set(hexColor);
    this.shockMesh.position.copy(pos);
    this.shockMesh.visible = true;
  }

  reset() {
    this.shockProgress = 1.0;
    this.pendingShake = 0;
    this.shockMesh.visible = false;
    this.missileLines.visible = false;
    this.missileHeads.visible = false;
    this.missileMesh.visible = false;
    this.surfaceRings.visible = false;
    this.landerMesh.visible = false;
    this.moonDebris.visible = false;
    this.escapePoints.visible = false;
    for (let i = 0; i < MAX_SCORCH; i++) this.impactCoords[i].w = 0;
    for (let i = 0; i < MAX_RINGS; i++) this.rings[i].life = 1;
  }

  update(snapshot, dt, camera) {
    const { smooth, simTime } = snapshot;

    // 1. Deletion Shockwave Ring
    if (this.shockProgress < 1.0) {
      this.shockProgress = Math.min(1.0, this.shockProgress + dt * 1.55);
      this.shockMesh.visible = true;
      this.shockMat.uniforms.uProgress.value = this.shockProgress;
      this.shockMesh.lookAt(camera.position);
      this.shockMesh.scale.setScalar(2.35 + this.shockProgress * 2.25);
    } else {
      this.shockMesh.visible = false;
    }

    // Smooth decay of micro-shake impulse & cooling of thermal craters
    this.pendingShake = Math.max(0, this.pendingShake - dt * 1.4);
    for (let i = 0; i < MAX_SCORCH; i++) {
      if (this.impactCoords[i].w > 0.28) {
        this.impactCoords[i].w = Math.max(0.28, this.impactCoords[i].w - dt * 0.16);
      }
    }

    // 2. AAA 3D Ballistic Missiles + Volumetric FBM Contrails + Impact Craters
    const showMissiles = smooth.missiles > 0.03;
    this.missileLines.visible = showMissiles;
    this.missileHeads.visible = showMissiles;
    this.missileMesh.visible = showMissiles;
    if (showMissiles) {
      const count = this.activeMissileCount;
      this.contrailMat.uniforms.uTime.value = simTime;
      this.contrailMat.uniforms.uOpacity.value = Math.min(0.95, smooth.missiles * 1.15);
      this.missileHeadMat.opacity = Math.min(1.0, smooth.missiles * 1.25);
      this.missileBodyMat.opacity = Math.min(1.0, smooth.missiles * 1.1);

      const posAttr = this.missileLines.geometry.attributes.position;
      const infoAttr = this.missileLines.geometry.attributes.aTrailInfo;
      const pArr = posAttr.array;
      const iArr = infoAttr.array;
      const hAttr = this.missileHeads.geometry.attributes.position;
      const hArr = hAttr.array;
      const segs = this.missileSegs;
      const dummy = this._dummy;

      let w = 0;
      for (let i = 0; i < count; i++) {
        const m = this.missileRoutes[i];
        const headT = (m.phase + simTime * m.speed) % 1.0;

        // Detect wrapped detonation -> trigger scorch mark & plasma shockwave ring!
        if (headT < m.prevT && smooth.missiles > 0.22) {
          this._stampImpact(m.endPos, m.endNorm);
        }
        m.prevT = headT;

        m.curve.getPoint(headT, this._scratchPt);
        m.curve.getPoint(Math.min(1.0, headT + 0.025), this._scratchNext);
        this._scratchTan.subVectors(this._scratchNext, this._scratchPt).normalize();

        // Update 3D InstancedMesh rocket orientation along velocity vector
        dummy.position.copy(this._scratchPt);
        dummy.quaternion.setFromUnitVectors(this._up, this._scratchTan);
        dummy.scale.setScalar(0.85 + smooth.missiles * 0.35);
        dummy.updateMatrix();
        this.missileMesh.setMatrixAt(i, dummy.matrix);

        hArr[i * 3] = this._scratchPt.x;
        hArr[i * 3 + 1] = this._scratchPt.y;
        hArr[i * 3 + 2] = this._scratchPt.z;

        for (let s = 0; s < segs; s++) {
          const t0 = s / segs;
          const t1 = (s + 1) / segs;
          const p0 = m.samples[s];
          const p1 = m.samples[s + 1];

          const a0 = t0 <= headT ? Math.max(0, 1.0 - (headT - t0) * 1.95) : 0;
          const h0 = t0 <= headT ? Math.max(0, 1.0 - (headT - t0) * 6.0) : 0;
          pArr[w * 3] = p0.x; pArr[w * 3 + 1] = p0.y; pArr[w * 3 + 2] = p0.z;
          iArr[w * 3] = h0; iArr[w * 3 + 1] = a0; iArr[w * 3 + 2] = m.seed;
          w++;

          const a1 = t1 <= headT ? Math.max(0, 1.0 - (headT - t1) * 1.95) : 0;
          const h1 = t1 <= headT ? Math.max(0, 1.0 - (headT - t1) * 6.0) : 0;
          pArr[w * 3] = p1.x; pArr[w * 3 + 1] = p1.y; pArr[w * 3 + 2] = p1.z;
          iArr[w * 3] = h1; iArr[w * 3 + 1] = a1; iArr[w * 3 + 2] = m.seed;
          w++;
        }
      }
      // Hide unused tail vertices beyond current quality budget
      const totalVerts = MAX_MISSILES * segs * 2;
      for (let k = w; k < totalVerts; k++) {
        iArr[k * 3 + 1] = 0;
      }
      for (let k = count; k < MAX_MISSILES; k++) {
        hArr[k * 3] = 0; hArr[k * 3 + 1] = -999; hArr[k * 3 + 2] = 0;
      }

      this.missileMesh.instanceMatrix.needsUpdate = true;
      posAttr.needsUpdate = true;
      infoAttr.needsUpdate = true;
      hAttr.needsUpdate = true;
    }

    // 3. Tangent-curved supersonic plasma shockwave rings
    let anyRing = false;
    const lifeArr = this.ringLifeAttr.array;
    for (let i = 0; i < MAX_RINGS; i++) {
      const r = this.rings[i];
      if (r.life < 1.0) {
        r.life = Math.min(1.0, r.life + dt * 1.15);
        lifeArr[i] = r.life;
        anyRing = true;
        this._dummy.position.copy(r.pos);
        this._dummy.quaternion.copy(r.quat);
        this._dummy.scale.setScalar(0.65 + r.life * 1.25);
        this._dummy.updateMatrix();
        this.surfaceRings.setMatrixAt(i, this._dummy.matrix);
      } else {
        lifeArr[i] = 1.0;
      }
    }
    this.surfaceRings.visible = anyRing;
    if (anyRing) {
      this.ringMat.uniforms.uOpacity.value = Math.max(0.25, smooth.missiles);
      this.surfaceRings.instanceMatrix.needsUpdate = true;
      this.ringLifeAttr.needsUpdate = true;
    }

    // 4. Mars Landing Spacecraft (4 YEARS LATER)
    const showLanders = smooth.marsLandings > 0.03;
    this.landerMesh.visible = showLanders;
    if (showLanders) {
      const dummy = this._dummy;
      for (let i = 0; i < this.landerSeeds.length; i++) {
        const l = this.landerSeeds[i];
        const descent = (l.phase + simTime * 0.16) % 1.0;
        const alt = (1.0 - descent) * 0.45 * (1.0 - smooth.marsCities * 0.65);
        dummy.position.copy(l.target).addScaledVector(l.normal, alt);
        dummy.quaternion.copy(l.quat);
        const s = Math.min(1.0, smooth.marsLandings * 1.2) * (descent > 0.95 ? 0.6 : 1.0);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        this.landerMesh.setMatrixAt(i, dummy.matrix);
      }
      this.landerMesh.instanceMatrix.needsUpdate = true;
    }

    // 5. Moon Fracture Dust Arcs
    const showDebris = smooth.moonMissing > 0.03 && snapshot.planet === 'earth';
    this.moonDebris.visible = showDebris;
    if (showDebris) {
      this.moonDebris.material.opacity = Math.min(0.85, smooth.moonMissing);
      const posAttr = this.moonDebris.geometry.attributes.position;
      const arr = posAttr.array;
      for (let i = 0; i < this.moonDebrisCount; i++) {
        const s = this.moonDebrisSeeds[i];
        const ang = s.theta + simTime * s.speed * 0.4;
        arr[i * 3] = Math.cos(ang) * s.radius;
        arr[i * 3 + 1] = s.spread;
        arr[i * 3 + 2] = Math.sin(ang) * s.radius;
      }
      posAttr.needsUpdate = true;
    }

    // 6. Gravity Escape Arcs
    const showEsc = smooth.gravityMissing > 0.03;
    this.escapePoints.visible = showEsc;
    if (showEsc) {
      this.escapePoints.material.opacity = Math.min(0.9, smooth.gravityMissing * 1.15);
      const posAttr = this.escapePoints.geometry.attributes.position;
      const arr = posAttr.array;
      for (let i = 0; i < this.escapeCount; i++) {
        const s = this.escapeSeeds[i];
        const life = (s.phase + simTime * s.speed * 0.5) % 1.0;
        const r = 1.01 + Math.pow(life, 1.15) * (1.7 * smooth.gravityMissing + 0.25);
        const curve = Math.pow(life, 1.5) * s.curl * 0.75;
        arr[i * 3] = s.dir.x * r + s.tangent.x * curve;
        arr[i * 3 + 1] = s.dir.y * r + s.tangent.y * curve;
        arr[i * 3 + 2] = s.dir.z * r + s.tangent.z * curve;
      }
      posAttr.needsUpdate = true;
    }

    // 7. Asteroid Hypersonic Entry Streak
    const showAst = (smooth.asteroid || 0) > 0.03;
    this.asteroidLine.visible = showAst;
    if (showAst) {
      const p = (simTime * 0.65) % 1.0;
      const headDist = 2.6 - p * 1.58;
      const tailDist = headDist + 0.42;
      const arr = this.asteroidLine.geometry.attributes.position.array;
      const hx = 0.76, hy = 0.35, hz = 0.54;
      const len = Math.hypot(hx, hy, hz) || 1;
      arr[0] = (hx / len) * tailDist + 0.22 * (1 - p);
      arr[1] = (hy / len) * tailDist + 0.38 * (1 - p);
      arr[2] = (hz / len) * tailDist;
      arr[3] = (hx / len) * headDist + 0.14 * (1 - p);
      arr[4] = (hy / len) * headDist + 0.24 * (1 - p);
      arr[5] = (hz / len) * headDist;
      this.asteroidLine.geometry.attributes.position.needsUpdate = true;
      this.asteroidLine.material.opacity = Math.min(0.95, smooth.asteroid * (1.0 - p * 0.35));
    }

    // 8. Supervolcano Ash Plume
    const showAsh = (smooth.supervolcano || 0) > 0.03;
    this.ashPoints.visible = showAsh;
    if (showAsh) {
      this.ashPoints.material.opacity = Math.min(0.55, smooth.supervolcano * 0.55);
      const posAttr = this.ashPoints.geometry.attributes.position;
      const arr = posAttr.array;
      for (let i = 0; i < this.ashCount; i++) {
        const s = this.ashSeeds[i];
        const life = (s.phase + simTime * s.speed) % 1.0;
        const r = 1.02 + life * 0.22;
        const drift = life * s.swirl;
        arr[i * 3] = s.dir.x * r + drift;
        arr[i * 3 + 1] = s.dir.y * r + life * 0.08;
        arr[i * 3 + 2] = s.dir.z * r - drift * 0.6;
      }
      posAttr.needsUpdate = true;
    }
  }

  dispose() {
    this.discTex.dispose();
    const groups = [
      this.shockMesh,
      this.missileMesh,
      this.missileLines,
      this.missileHeads,
      this.surfaceRings,
      this.landerMesh,
      this.moonDebris,
      this.escapePoints,
      this.asteroidLine,
      this.ashPoints
    ];
    groups.forEach((obj) => {
      obj?.geometry?.dispose();
      obj?.material?.dispose();
    });
  }
}
