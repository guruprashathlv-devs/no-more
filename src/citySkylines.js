/**
 * GPU-Instanced 3D City Skylines & Dual-Scale Street Reactions (zero-GC optimized):
 * - ALL 9 cities' skyscrapers batched in ONE single InstancedMesh draw call.
 * - ALL 9 city beacon pins batched in ONE single InstancedMesh draw call (saves 8 draw calls!).
 * - Zero per-frame object allocations inside update() or getCityWorldDirection().
 */

import * as THREE from 'three';
import { CITIES, latLngToVector3 } from './cities.js';

function pseudoRand(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export class CitySkylines {
  constructor(parentGroup) {
    this.group = new THREE.Group();
    parentGroup.add(this.group);

    this._dummy = new THREE.Object3D();
    this._up = new THREE.Vector3(0, 1, 0);
    this._scratchDir = new THREE.Vector3();
    this._scratchCol = new THREE.Color();
    this._colRed = new THREE.Color('#ef4444');
    this._colWhite = new THREE.Color('#ffffff');

    this.cityAnchors = new Map();
    this.pinMeta = [];
    this.towerMeta = [];
    this._lastZoomDetail = -1;

    this._initTowersAndPins();
    this._initActiveFXMeshes();
  }

  _initTowersAndPins() {
    let totalTowers = 0;
    CITIES.forEach((c) => {
      totalTowers += c.towerCount;
    });

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    boxGeo.translate(0, 0.5, 0);
    const towerMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      roughness: 0.42,
      metalness: 0.65,
      emissive: '#f59e0b',
      emissiveIntensity: 0.35
    });
    this.towerMesh = new THREE.InstancedMesh(boxGeo, towerMat, totalTowers);
    this.towerMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.towerMesh);

    // Single InstancedMesh for ALL city beacon pins (1 draw call instead of 9!)
    const pinGeo = new THREE.SphereGeometry(0.0085, 10, 10);
    const pinMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.92
    });
    this.pinMesh = new THREE.InstancedMesh(pinGeo, pinMat, CITIES.length);
    this.pinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.pinMesh);

    let idx = 0;
    CITIES.forEach((city, cIdx) => {
      const p = latLngToVector3(city.lat, city.lng, 1.015);
      const normal = new THREE.Vector3(p.x, p.y, p.z).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(this._up, normal);
      const tangent = new THREE.Vector3(1, 0, 0).applyQuaternion(quat).normalize();
      const bitangent = new THREE.Vector3(0, 0, 1).applyQuaternion(quat).normalize();
      const pinPos = normal.clone().multiplyScalar(1.02);

      this.cityAnchors.set(city.id, { city, pos: normal.clone().multiplyScalar(1.015), normal, quat, tangent, bitangent });
      this.pinMeta.push({
        id: city.id,
        pos: pinPos,
        accent: new THREE.Color(city.accent)
      });

      this._dummy.position.copy(pinPos);
      this._dummy.quaternion.identity();
      this._dummy.scale.setScalar(1.0);
      this._dummy.updateMatrix();
      this.pinMesh.setMatrixAt(cIdx, this._dummy.matrix);
      this.pinMesh.setColorAt(cIdx, this.pinMeta[cIdx].accent);

      for (let t = 0; t < city.towerCount; t++) {
        const s = cIdx * 997 + t * 37 + 11;
        const r = Math.pow(pseudoRand(s), 0.72) * 0.022;
        const ang = pseudoRand(s + 1) * Math.PI * 2;
        const distFalloff = 1.0 - r / 0.026;
        const height = (0.0032 + Math.pow(pseudoRand(s + 2), 1.8) * city.maxHeight) * Math.max(0.28, distFalloff);
        const width = 0.0014 + pseudoRand(s + 3) * 0.0022;
        const depth = 0.0014 + pseudoRand(s + 4) * 0.0022;

        const basePos = normal
          .clone()
          .multiplyScalar(1.013)
          .addScaledVector(tangent, Math.cos(ang) * r)
          .addScaledVector(bitangent, Math.sin(ang) * r);

        this.towerMeta.push({
          cityId: city.id,
          basePos,
          normal: basePos.clone().normalize(),
          quat,
          width,
          depth,
          height,
          liftSpeed: 0.25 + pseudoRand(s + 5) * 0.65,
          phase: pseudoRand(s + 6)
        });

        this._dummy.position.copy(basePos);
        this._dummy.quaternion.copy(quat);
        this._dummy.scale.set(width, height, depth);
        this._dummy.updateMatrix();
        this.towerMesh.setMatrixAt(idx, this._dummy.matrix);
        idx++;
      }
    });
    this.towerMesh.instanceMatrix.needsUpdate = true;
    this.pinMesh.instanceMatrix.needsUpdate = true;
    if (this.pinMesh.instanceColor) this.pinMesh.instanceColor.needsUpdate = true;
  }

  _initActiveFXMeshes() {
    const ringGeo = new THREE.RingGeometry(0.026, 0.032, 48);
    ringGeo.rotateX(-Math.PI / 2);
    this.regionalRingMat = new THREE.MeshBasicMaterial({
      color: '#ef4444',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.regionalRing = new THREE.Mesh(ringGeo, this.regionalRingMat);
    this.regionalRing.visible = false;
    this.group.add(this.regionalRing);

    const floodGeo = new THREE.CircleGeometry(0.032, 48);
    floodGeo.rotateX(-Math.PI / 2);
    this.floodMat = new THREE.MeshBasicMaterial({
      color: '#0284c7',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
      depthWrite: false
    });
    this.floodDisc = new THREE.Mesh(floodGeo, this.floodMat);
    this.floodDisc.visible = false;
    this.group.add(this.floodDisc);

    const streakCount = 48;
    const streakPos = new Float32Array(streakCount * 2 * 3);
    this.streakSeeds = [];
    for (let i = 0; i < streakCount; i++) {
      this.streakSeeds.push({
        y: 0.002 + Math.random() * 0.026,
        z: (Math.random() - 0.5) * 0.06,
        speed: 0.65 + Math.random() * 0.85,
        phase: Math.random()
      });
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
    this.windMat = new THREE.LineBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.windLines = new THREE.LineSegments(sGeo, this.windMat);
    this.windLines.visible = false;
    this.group.add(this.windLines);
  }

  /**
   * Zero-allocation world direction lookup (reuses scratch Vector3).
   */
  getCityWorldDirection(cityId, out = this._scratchDir) {
    const anchor = this.cityAnchors.get(cityId);
    if (!anchor) return null;
    out.copy(anchor.normal).transformDirection(this.group.matrixWorld);
    return out;
  }

  update(snapshot, simTime, cameraRadius) {
    const { effects, activeCity, regional, telemetry } = snapshot;

    const zoomDetail = THREE.MathUtils.clamp((2.6 - cameraRadius) / 1.3, 0.0, 1.0);
    const magFlicker = effects.magnetosphere > 0.1 ? (Math.sin(simTime * 22.0) > -0.2 ? 0.25 : 0.05) : 1.0;
    const alive = Math.max(0.0, telemetry.habitabilityPct / 100);
    this.towerMesh.material.emissiveIntensity = (0.28 + zoomDetail * 0.65 + effects.darkness * 0.4) * alive * magFlicker;
    this.towerMesh.material.color.setHex(effects.darkness > 0.5 ? 0xf8fafc : effects.rotation > 0.5 ? 0xe2e8f0 : 0xcbd5e1);

    // Update batched instanced city pins
    const dummy = this._dummy;
    for (let i = 0; i < this.pinMeta.length; i++) {
      const pm = this.pinMeta[i];
      const regMap = regional[pm.id];
      const hasReg = Boolean(regMap && (regMap.moon || regMap.oceans || regMap.gravity || regMap.atmosphere || regMap.cold || regMap.rotation || regMap.friction || regMap.magnetosphere || regMap.darkness || regMap.sound));
      const isSelected = activeCity?.id === pm.id;
      const pulse = 1.0 + (isSelected ? 0.35 + Math.sin(simTime * 4.5) * 0.18 : 0);

      dummy.position.copy(pm.pos);
      dummy.quaternion.identity();
      dummy.scale.setScalar(pulse * THREE.MathUtils.lerp(0.95, 0.42, zoomDetail));
      dummy.updateMatrix();
      this.pinMesh.setMatrixAt(i, dummy.matrix);
      this.pinMesh.setColorAt(i, hasReg ? this._colRed : isSelected ? this._colWhite : pm.accent);
    }
    this.pinMesh.instanceMatrix.needsUpdate = true;
    if (this.pinMesh.instanceColor) this.pinMesh.instanceColor.needsUpdate = true;

    // Update instanced towers only when zoomed near street view, zoom changed, or gravity lifts debris
    const activeRegMap = regional[activeCity?.id] || {};
    const anyGravity = effects.gravity > 0.02 || Boolean(activeRegMap.gravity);
    const zoomChanged = Math.abs(zoomDetail - this._lastZoomDetail) > 0.01;
    if (zoomDetail > 0.02 || anyGravity || zoomChanged) {
      this._lastZoomDetail = zoomDetail;
      const scaleFactor = 0.55 + zoomDetail * 0.72;
      for (let i = 0; i < this.towerMeta.length; i++) {
        const m = this.towerMeta[i];
        const reg = regional[m.cityId];
        const grav = Math.max(effects.gravity, reg?.gravity ? 0.85 : 0);
        const lift = grav > 0.02 ? Math.pow((simTime * m.liftSpeed + m.phase) % 1.0, 1.35) * grav * 0.085 : 0;

        dummy.position.copy(m.basePos).addScaledVector(m.normal, lift);
        dummy.quaternion.copy(m.quat);
        if (lift > 0.002) {
          dummy.rotateX(lift * 16.0);
          dummy.rotateZ(lift * 11.0);
        }
        dummy.scale.set(m.width * scaleFactor, m.height * scaleFactor, m.depth * scaleFactor);
        dummy.updateMatrix();
        this.towerMesh.setMatrixAt(i, dummy.matrix);
      }
      this.towerMesh.instanceMatrix.needsUpdate = true;
    }

    const anchor = this.cityAnchors.get(activeCity?.id);
    if (anchor) {
      const hasReg = Boolean(activeRegMap && Object.values(activeRegMap).some(Boolean));
      this.regionalRing.visible = hasReg;
      if (hasReg) {
        this.regionalRing.position.copy(anchor.normal).multiplyScalar(1.018);
        this.regionalRing.quaternion.copy(anchor.quat);
        const rp = (simTime * 0.9) % 1.0;
        this.regionalRing.scale.setScalar(1.0 + rp * 1.45);
        this.regionalRingMat.opacity = (1.0 - rp) * 0.85;
      }

      const localCold = Math.max(effects.cold, activeRegMap.cold ? 0.9 : 0);
      const localOceans = Math.max(effects.oceans, activeRegMap.oceans ? 0.9 : 0);
      const floodAmt = Math.max(0, localCold - localOceans * 0.95);
      this.floodDisc.visible = floodAmt > 0.01;
      if (this.floodDisc.visible) {
        this.floodDisc.position.copy(anchor.normal).multiplyScalar(1.014 + floodAmt * 0.006);
        this.floodDisc.quaternion.copy(anchor.quat);
        this.floodMat.opacity = floodAmt * (0.28 + zoomDetail * 0.35);
      }

      const localFric = Math.max(effects.friction, activeRegMap.friction ? 0.9 : 0);
      const showWind = localFric > 0.05 && zoomDetail > 0.08;
      this.windLines.visible = showWind;
      if (showWind) {
        this.windLines.position.copy(anchor.normal).multiplyScalar(1.015);
        this.windLines.quaternion.copy(anchor.quat);
        this.windMat.opacity = Math.min(0.85, localFric * (0.25 + zoomDetail * 0.65));
        const posAttr = this.windLines.geometry.attributes.position;
        const arr = posAttr.array;
        for (let i = 0; i < this.streakSeeds.length; i++) {
          const s = this.streakSeeds[i];
          const prog = ((s.phase + simTime * s.speed * (1 + localFric * 2.5)) % 1.0) - 0.5;
          const x = prog * 0.075;
          const len = 0.008 + localFric * 0.014;
          arr[i * 6 + 0] = x - len;
          arr[i * 6 + 1] = s.y;
          arr[i * 6 + 2] = s.z;
          arr[i * 6 + 3] = x + len;
          arr[i * 6 + 4] = s.y;
          arr[i * 6 + 5] = s.z;
        }
        posAttr.needsUpdate = true;
      }
    }
  }

  dispose() {
    this.group.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    });
  }
}
