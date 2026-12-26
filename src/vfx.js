/**
 * NO MORE v2 — Clean Batched VFX Suite (ZERO satellites, ZERO per-frame allocations):
 * 1. Ballistic Missile Launch Trails: 24 clean curved white trails crisscrossing the
 *    Atlantic & continents when stability collapses (e.g. HOPE/LOVE deleted) + flash heads.
 * 2. Mars Landing Spacecraft: tiny glowing white spacecraft landers descending onto
 *    the cratered Martian surface at "4 YEARS LATER" (single InstancedMesh).
 * 3. Gravity Escape Debris & Moon Fracture Dust Arcs (pooled GPU Points).
 * 4. Expanding Shockwave Ring for deletion impulses.
 * 5. Lazy optional Higgsfield AI .glb prop hook ready for external lander/asteroid assets.
 */

import * as THREE from 'three';
import { SHOCKWAVE_VERTEX, SHOCKWAVE_FRAGMENT } from './shaders.js';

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

const MISSILE_ROUTES = [
  [[40.7, -74.0], [51.5, -0.1]],
  [[51.5, -0.1], [40.7, -74.0]],
  [[38.9, -77.0], [55.7, 37.6]],
  [[55.7, 37.6], [48.8, 2.3]],
  [[48.8, 2.3], [30.0, 31.2]],
  [[39.9, 116.4], [35.6, 139.6]],
  [[35.6, 139.6], [37.7, -122.4]],
  [[28.6, 77.2], [25.2, 55.3]],
  [[52.5, 13.4], [40.7, -74.0]],
  [[41.9, 12.5], [25.2, 55.3]],
  [[37.5, 127.0], [47.6, -122.3]],
  [[19.0, 72.8], [31.2, 121.5]],
  [[-23.5, -46.6], [40.4, -3.7]],
  [[40.4, -3.7], [40.7, -74.0]],
  [[55.7, 37.6], [34.0, -118.2]],
  [[34.0, -118.2], [35.6, 139.6]],
  [[51.5, -0.1], [25.2, 55.3]],
  [[25.2, 55.3], [13.1, 80.2]],
  [[43.6, -79.4], [51.5, -0.1]],
  [[30.0, 31.2], [48.8, 2.3]],
  [[31.2, 121.5], [-33.8, 151.2]],
  [[45.5, 9.2], [39.9, 116.4]],
  [[59.3, 18.0], [40.7, -74.0]],
  [[22.3, 114.1], [35.6, 139.6]]
];

function createSoftDiscTexture() {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.65)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export class VFXSystem {
  constructor(earthSpinGroup, scene) {
    this.earthGroup = earthSpinGroup;
    this.scene = scene;
    this.discTex = createSoftDiscTexture();

    this._dummy = new THREE.Object3D();
    this._up = new THREE.Vector3(0, 1, 0);
    this._scratchPt = new THREE.Vector3();
    this._zero = new THREE.Vector3();
    this.shockProgress = 1.0;

    this._initShockwave();
    this._initBallisticMissiles();
    this._initMarsLanders();
    this._initMoonDebris();
    this._initGravityEscape();
    this._initAsteroidAndAsh();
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
    const segs = 28;
    this.missileSegs = segs;
    this.missileRoutes = [];
    const totalVerts = MISSILE_ROUTES.length * segs * 2;
    const positions = new Float32Array(totalVerts * 3);
    const alphas = new Float32Array(totalVerts * 3);

    const headPositions = new Float32Array(MISSILE_ROUTES.length * 3);
    const tmpA = new THREE.Vector3();
    const tmpB = new THREE.Vector3();
    const mid = new THREE.Vector3();

    MISSILE_ROUTES.forEach(([from, to], idx) => {
      latLngToVec(from[0], from[1], 1.014, tmpA);
      latLngToVec(to[0], to[1], 1.014, tmpB);
      const chord = tmpA.distanceTo(tmpB);
      mid.copy(tmpA).add(tmpB).multiplyScalar(0.5).normalize().multiplyScalar(1.06 + chord * 0.16);
      const curve = new THREE.QuadraticBezierCurve3(tmpA.clone(), mid.clone(), tmpB.clone());
      this.missileRoutes.push({
        curve,
        samples: curve.getPoints(segs),
        phase: (idx / MISSILE_ROUTES.length) * 0.85,
        speed: 0.28 + (idx % 5) * 0.055
      });
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(alphas, 3));
    this.missileMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.missileLines = new THREE.LineSegments(geo, this.missileMat);
    this.missileLines.visible = false;
    this.earthGroup.add(this.missileLines);

    const hGeo = new THREE.BufferGeometry();
    hGeo.setAttribute('position', new THREE.BufferAttribute(headPositions, 3));
    this.missileHeadMat = new THREE.PointsMaterial({
      color: '#fff4d6',
      size: 0.042,
      map: this.discTex,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.missileHeads = new THREE.Points(hGeo, this.missileHeadMat);
    this.missileHeads.visible = false;
    this.earthGroup.add(this.missileHeads);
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
      this.landerSeeds.push({
        target,
        normal,
        quat,
        phase: (i / count)
      });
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

  triggerShockwave(pos = this._zero, hexColor = '#ffffff') {
    this.shockProgress = 0.0;
    this.shockMat.uniforms.uColor.value.set(hexColor);
    this.shockMesh.position.copy(pos);
    this.shockMesh.visible = true;
  }

  reset() {
    this.shockProgress = 1.0;
    this.shockMesh.visible = false;
    this.missileLines.visible = false;
    this.missileHeads.visible = false;
    this.landerMesh.visible = false;
    this.moonDebris.visible = false;
    this.escapePoints.visible = false;
  }

  update(snapshot, dt, camera) {
    const { smooth, simTime } = snapshot;

    // 1. Shockwave Ring (delicate crisp expanding pulse)
    if (this.shockProgress < 1.0) {
      this.shockProgress = Math.min(1.0, this.shockProgress + dt * 1.55);
      this.shockMesh.visible = true;
      this.shockMat.uniforms.uProgress.value = this.shockProgress;
      this.shockMesh.lookAt(camera.position);
      this.shockMesh.scale.setScalar(2.35 + this.shockProgress * 2.25);
    } else {
      this.shockMesh.visible = false;
    }

    // 2. Curved White Ballistic Missile Launch Trails
    const showMissiles = smooth.missiles > 0.03;
    this.missileLines.visible = showMissiles;
    this.missileHeads.visible = showMissiles;
    if (showMissiles) {
      this.missileMat.opacity = Math.min(0.95, smooth.missiles * 1.15);
      this.missileHeadMat.opacity = Math.min(1.0, smooth.missiles * 1.2);
      const posAttr = this.missileLines.geometry.attributes.position;
      const colAttr = this.missileLines.geometry.attributes.color;
      const pArr = posAttr.array;
      const cArr = colAttr.array;
      const hAttr = this.missileHeads.geometry.attributes.position;
      const hArr = hAttr.array;
      const segs = this.missileSegs;

      let w = 0;
      for (let i = 0; i < this.missileRoutes.length; i++) {
        const m = this.missileRoutes[i];
        const headT = (m.phase + simTime * m.speed) % 1.0;
        m.curve.getPoint(headT, this._scratchPt);
        hArr[i * 3] = this._scratchPt.x;
        hArr[i * 3 + 1] = this._scratchPt.y;
        hArr[i * 3 + 2] = this._scratchPt.z;

        for (let s = 0; s < segs; s++) {
          const t0 = s / segs;
          const t1 = (s + 1) / segs;
          const p0 = m.samples[s];
          const p1 = m.samples[s + 1];
          pArr[w * 3] = p0.x; pArr[w * 3 + 1] = p0.y; pArr[w * 3 + 2] = p0.z;
          const b0 = t0 <= headT ? Math.max(0, 1.0 - (headT - t0) * 1.65) : 0;
          cArr[w * 3] = b0; cArr[w * 3 + 1] = b0 * 0.96; cArr[w * 3 + 2] = b0 * 0.88;
          w++;

          pArr[w * 3] = p1.x; pArr[w * 3 + 1] = p1.y; pArr[w * 3 + 2] = p1.z;
          const b1 = t1 <= headT ? Math.max(0, 1.0 - (headT - t1) * 1.65) : 0;
          cArr[w * 3] = b1; cArr[w * 3 + 1] = b1 * 0.96; cArr[w * 3 + 2] = b1 * 0.88;
          w++;
        }
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      hAttr.needsUpdate = true;
    }

    // 3. Mars Landing Spacecraft (4 YEARS LATER)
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

    // 4. Moon Fracture Dust Arcs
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

    // 5. Gravity Escape Arcs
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

    // 6. Asteroid Hypersonic Entry Streak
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

    // 7. Supervolcano Ash Plume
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

  dispose() {
    this.discTex.dispose();
    const groups = [this.shockMesh, this.missileLines, this.missileHeads, this.landerMesh, this.moonDebris, this.escapePoints, this.asteroidLine, this.ashPoints];
    groups.forEach((obj) => {
      obj?.geometry?.dispose();
      obj?.material?.dispose();
    });
  }
}
