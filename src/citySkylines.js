/**
 * GPU-Instanced 3D City Skylines & Dual-Scale Street Reactions:
 * - Single InstancedMesh rendering towers across all 9 global cities anchored
 *   to exact (lat, lng) tangent frames on Earth's surface.
 * - Glowing city beacon pins visible from orbit + pulsing REGIONAL deletion ring.
 * - Street-level dual-scale deletion FX: rising floodwater (THE COLD),
 *   lifted debris towers (GRAVITY), horizontal wind streaks (FRICTION),
 *   drained coastal mudflats (THE OCEANS), and power-grid blackout flicker.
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
    this.cityAnchors = new Map();
    this.towerMeta = [];

    this._initTowersAndPins();
    this._initActiveFXMeshes();
  }

  _initTowersAndPins() {
    let totalTowers = 0;
    CITIES.forEach((c) => {
      totalTowers += c.towerCount;
    });

    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    // Shift pivot to base of building so scaling grows radially outward from the crust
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

    const pinGeo = new THREE.SphereGeometry(0.0085, 12, 12);
    this.pinMeshes = new Map();

    let idx = 0;
    CITIES.forEach((city, cIdx) => {
      const p = latLngToVector3(city.lat, city.lng, 1.015);
      const normal = new THREE.Vector3(p.x, p.y, p.z).normalize();
      const quat = new THREE.Quaternion().setFromUnitVectors(this._up, normal);

      // Build tangent basis around city center
      const tangent = new THREE.Vector3(1, 0, 0).applyQuaternion(quat).normalize();
      const bitangent = new THREE.Vector3(0, 0, 1).applyQuaternion(quat).normalize();

      this.cityAnchors.set(city.id, { city, pos: normal.clone().multiplyScalar(1.015), normal, quat, tangent, bitangent });

      // Crisp orbital beacon pin
      const pinMat = new THREE.MeshBasicMaterial({
        color: city.accent,
        transparent: true,
        opacity: 0.88
      });
      const pin = new THREE.Mesh(pinGeo, pinMat);
      pin.position.copy(normal).multiplyScalar(1.02);
      this.group.add(pin);
      this.pinMeshes.set(city.id, pin);

      // Populate instanced towers in a realistic skyline cluster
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
  }

  _initActiveFXMeshes() {
    // 1. Pulsing regional anomaly halo ring around active city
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
    this.group.add(this.regionalRing);

    // 2. Reflective city-level floodwater disc (rises when THE COLD is deleted)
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
    this.group.add(this.floodDisc);

    // 3. Horizontal street-level supersonic wind streaks (FRICTION deleted)
    const streakCount = 48;
    const streakPos = new Float32Array(streakCount * 2 * 3);
    this.streakSeeds = [];
    for (let i = 0; i < streakCount; i++) {
      this.streakSeeds.push({
        x: (Math.random() - 0.5) * 0.06,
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
    this.group.add(this.windLines);
  }

  getCityWorldDirection(cityId) {
    const anchor = this.cityAnchors.get(cityId);
    if (!anchor) return null;
    const wp = new THREE.Vector3();
    const pin = this.pinMeshes.get(cityId);
    if (pin) {
      pin.getWorldPosition(wp);
      return wp.normalize();
    }
    return anchor.normal.clone();
  }

  update(snapshot, simTime, cameraRadius) {
    const { effects, activeCity, regional, telemetry } = snapshot;

    // Fade tower visibility smoothly so orbital view stays ultra clean while diving reveals full skyline
    const zoomDetail = THREE.MathUtils.clamp((2.6 - cameraRadius) / 1.3, 0.0, 1.0);
    const magFlicker = effects.magnetosphere > 0.1 ? (Math.sin(simTime * 22.0) > -0.2 ? 0.25 : 0.05) : 1.0;
    const alive = Math.max(0.0, telemetry.habitabilityPct / 100);
    this.towerMesh.material.emissiveIntensity = (0.28 + zoomDetail * 0.65 + effects.darkness * 0.4) * alive * magFlicker;
    this.towerMesh.material.color.setHex(effects.darkness > 0.5 ? 0xf8fafc : effects.rotation > 0.5 ? 0xe2e8f0 : 0xcbd5e1);

    // Update pins
    this.pinMeshes.forEach((pin, id) => {
      const hasReg = Boolean(regional[id] && Object.values(regional[id]).some(Boolean));
      const isSelected = activeCity?.id === id;
      const pulse = 1.0 + (isSelected ? 0.35 + Math.sin(simTime * 4.5) * 0.18 : 0);
      pin.scale.setScalar(pulse * THREE.MathUtils.lerp(0.95, 0.42, zoomDetail));
      pin.material.color.set(hasReg ? '#ef4444' : isSelected ? '#ffffff' : this.cityAnchors.get(id).city.accent);
      pin.material.opacity = isSelected ? 0.98 : 0.65;
    });

    // Update towers only when near street view or when GRAVITY is actively lifting debris
    const activeRegMap = regional[activeCity?.id] || {};
    const anyGravity = effects.gravity > 0.02 || Boolean(activeRegMap.gravity);
    if (zoomDetail > 0.02 || anyGravity) {
      this.towerMeta.forEach((m, i) => {
        const reg = regional[m.cityId] || {};
        const grav = Math.max(effects.gravity, reg.gravity ? 0.85 : 0);
        const lift = grav > 0.02 ? Math.pow((simTime * m.liftSpeed + m.phase) % 1.0, 1.35) * grav * 0.085 : 0;

        this._dummy.position.copy(m.basePos).addScaledVector(m.normal, lift);
        this._dummy.quaternion.copy(m.quat);
        if (lift > 0.002) {
          this._dummy.rotateX(lift * 16.0);
          this._dummy.rotateZ(lift * 11.0);
        }
        const scaleFactor = 0.55 + zoomDetail * 0.72;
        this._dummy.scale.set(m.width * scaleFactor, m.height * scaleFactor, m.depth * scaleFactor);
        this._dummy.updateMatrix();
        this.towerMesh.setMatrixAt(i, this._dummy.matrix);
      });
      this.towerMesh.instanceMatrix.needsUpdate = true;
    }

    // Active city overlays (regional pulse ring, rising floodwater, wind streaks)
    const anchor = this.cityAnchors.get(activeCity?.id);
    if (anchor) {
      const hasReg = Object.values(activeRegMap).some(Boolean);
      this.regionalRing.position.copy(anchor.normal).multiplyScalar(1.018);
      this.regionalRing.quaternion.copy(anchor.quat);
      const rp = (simTime * 0.9) % 1.0;
      this.regionalRing.scale.setScalar(1.0 + rp * 1.45);
      this.regionalRingMat.opacity = hasReg ? (1.0 - rp) * 0.85 : 0.0;

      // Floodwater rises over coastal cities when THE COLD is deleted
      const localCold = Math.max(effects.cold, activeRegMap.cold ? 0.9 : 0);
      const localOceans = Math.max(effects.oceans, activeRegMap.oceans ? 0.9 : 0);
      const floodAmt = Math.max(0, localCold - localOceans * 0.95);
      this.floodDisc.position.copy(anchor.normal).multiplyScalar(1.014 + floodAmt * 0.006);
      this.floodDisc.quaternion.copy(anchor.quat);
      this.floodMat.opacity = floodAmt * (0.28 + zoomDetail * 0.35);

      // Horizontal wind streaks at street level when FRICTION deleted
      const localFric = Math.max(effects.friction, activeRegMap.friction ? 0.9 : 0);
      if (localFric > 0.05 && zoomDetail > 0.08) {
        this.windLines.position.copy(anchor.normal).multiplyScalar(1.015);
        this.windLines.quaternion.copy(anchor.quat);
        this.windMat.opacity = Math.min(0.85, localFric * (0.25 + zoomDetail * 0.65));
        const arr = this.windLines.geometry.attributes.position.array;
        this.streakSeeds.forEach((s, i) => {
          const prog = ((s.phase + simTime * s.speed * (1 + localFric * 2.5)) % 1.0) - 0.5;
          const x = prog * 0.075;
          const len = 0.008 + localFric * 0.014;
          arr[i * 6 + 0] = x - len;
          arr[i * 6 + 1] = s.y;
          arr[i * 6 + 2] = s.z;
          arr[i * 6 + 3] = x + len;
          arr[i * 6 + 4] = s.y;
          arr[i * 6 + 5] = s.z;
        });
        this.windLines.geometry.attributes.position.needsUpdate = true;
      } else {
        this.windMat.opacity = 0.0;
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
