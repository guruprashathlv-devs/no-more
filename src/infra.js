/**
 * Live Global Infrastructure Layer:
 * - Animated great-circle flight arcs (QuadraticBezierCurve3) between major cities
 * - Single InstancedMesh constellation of orbiting satellites across inclined planes
 * - Reacts to GRAVITY, THE MOON (satellites scatter/tumble), and MAGNETIC FIELD (grid blackout)
 */

import * as THREE from 'three';
import { CITIES, FLIGHT_ROUTES, latLngToVector3 } from './cities.js';

export class GlobalInfrastructure {
  constructor(parentGroup) {
    this.group = new THREE.Group();
    parentGroup.add(this.group);

    this.cityById = new Map(CITIES.map((c) => [c.id, c]));
    this._dummy = new THREE.Object3D();

    this._initFlightArcs();
    this._initSatellites();
  }

  _initFlightArcs() {
    this.arcLines = [];
    this.arcPulses = [];
    const pulsePositions = new Float32Array(FLIGHT_ROUTES.length * 3);
    const pulseColors = new Float32Array(FLIGHT_ROUTES.length * 3);

    const cBlue = new THREE.Color('#60a5fa');
    const cGold = new THREE.Color('#fbbf24');

    FLIGHT_ROUTES.forEach(([fromId, toId], idx) => {
      const a = this.cityById.get(fromId);
      const b = this.cityById.get(toId);
      if (!a || !b) return;

      const pa = latLngToVector3(a.lat, a.lng, 1.012);
      const pb = latLngToVector3(b.lat, b.lng, 1.012);
      const vA = new THREE.Vector3(pa.x, pa.y, pa.z);
      const vB = new THREE.Vector3(pb.x, pb.y, pb.z);
      const chord = vA.distanceTo(vB);
      const mid = vA.clone().add(vB).multiplyScalar(0.5).normalize().multiplyScalar(1.035 + chord * 0.14);

      const curve = new THREE.QuadraticBezierCurve3(vA, mid, vB);
      const pts = curve.getPoints(36);
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: idx % 3 === 0 ? '#38bdf8' : '#2563eb',
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const line = new THREE.Line(geo, mat);
      this.group.add(line);
      this.arcLines.push(line);

      this.arcPulses.push({
        curve,
        phase: Math.random(),
        speed: 0.14 + Math.random() * 0.18,
        dir: idx % 2 === 0 ? 1 : -1
      });

      const col = idx % 2 === 0 ? cGold : cBlue;
      pulseColors[idx * 3] = col.r;
      pulseColors[idx * 3 + 1] = col.g;
      pulseColors[idx * 3 + 2] = col.b;
    });

    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pulsePositions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(pulseColors, 3));
    this.pulseMat = new THREE.PointsMaterial({
      size: 0.022,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.pulsePoints = new THREE.Points(pGeo, this.pulseMat);
    this.group.add(this.pulsePoints);
  }

  _initSatellites() {
    const count = 30;
    this.satCount = count;
    this.satSeeds = [];

    const satGeo = new THREE.BoxGeometry(0.011, 0.005, 0.022);
    const satMat = new THREE.MeshBasicMaterial({
      color: '#e2e8f0',
      transparent: true,
      opacity: 0.92
    });
    this.satMesh = new THREE.InstancedMesh(satGeo, satMat, count);
    this.satMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.satMesh);

    // Subtle orbital ring tracks
    this.orbitRings = [];
    const inclinations = [0.42, -0.58, 1.15];
    inclinations.forEach((inc, i) => {
      const r = 1.24 + i * 0.09;
      const ringGeo = new THREE.RingGeometry(r - 0.0014, r + 0.0014, 128);
      const ringMat = new THREE.MeshBasicMaterial({
        color: '#60a5fa',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.08,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2 + inc;
      ring.rotation.z = i * 0.9;
      this.group.add(ring);
      this.orbitRings.push(ring);
    });

    for (let i = 0; i < count; i++) {
      const planeIdx = i % 3;
      this.satSeeds.push({
        radius: 1.24 + planeIdx * 0.09 + (Math.random() - 0.5) * 0.025,
        angle: (i / count) * Math.PI * 2 + Math.random() * 0.4,
        speed: 0.22 + Math.random() * 0.16,
        inclination: inclinations[planeIdx],
        yaw: planeIdx * 0.9,
        escapeOffset: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize()
      });
    }
  }

  update(snapshot, dt) {
    const { effects, simTime, telemetry } = snapshot;

    // Flight arcs flicker & go dark during MAGNETIC FIELD collapse or low habitability
    const gridHealth = Math.max(0.0, 1.0 - effects.magnetosphere * 0.92 - effects.oceans * 0.35);
    const flicker = effects.magnetosphere > 0.1 ? (Math.sin(simTime * 28.0) > -0.25 ? 0.32 : 0.05) : 1.0;
    const habFade = Math.max(0.08, telemetry.habitabilityPct / 100);
    const arcAlpha = 0.26 * gridHealth * flicker * habFade;

    this.arcLines.forEach((line) => {
      line.material.opacity = arcAlpha;
    });
    this.pulseMat.opacity = Math.min(0.9, gridHealth * flicker * habFade * 0.95);

    const pArr = this.pulsePoints.geometry.attributes.position.array;
    const pt = new THREE.Vector3();
    this.arcPulses.forEach((pulse, i) => {
      const u = (pulse.phase + simTime * pulse.speed * (pulse.dir > 0 ? 1 : -1) + 10.0) % 1.0;
      pulse.curve.getPoint(u, pt);
      pArr[i * 3] = pt.x;
      pArr[i * 3 + 1] = pt.y;
      pArr[i * 3 + 2] = pt.z;
    });
    this.pulsePoints.geometry.attributes.position.needsUpdate = true;

    // Orbiting satellites spin out wildly when GRAVITY or MOON is deleted
    const scatter = Math.min(1.5, effects.gravity * 1.25 + effects.moon * 0.42);
    this.satSeeds.forEach((s, i) => {
      const a = s.angle + simTime * s.speed * (1.0 + effects.friction * 0.6);
      let x = Math.cos(a) * s.radius;
      let y = 0;
      let z = Math.sin(a) * s.radius;

      // Apply plane inclination
      const cosI = Math.cos(s.inclination);
      const sinI = Math.sin(s.inclination);
      const y1 = y * cosI - z * sinI;
      const z1 = y * sinI + z * cosI;
      y = y1;
      z = z1;

      const cosY = Math.cos(s.yaw);
      const sinY = Math.sin(s.yaw);
      const x2 = x * cosY - z * sinY;
      const z2 = x * sinY + z * cosY;

      this._dummy.position.set(
        x2 + s.escapeOffset.x * scatter * 0.9,
        y + s.escapeOffset.y * scatter * 0.9,
        z2 + s.escapeOffset.z * scatter * 0.9
      );
      this._dummy.rotation.set(simTime * scatter * 4.0, a, simTime * scatter * 2.5);
      this._dummy.updateMatrix();
      this.satMesh.setMatrixAt(i, this._dummy.matrix);
    });
    this.satMesh.instanceMatrix.needsUpdate = true;

    this.orbitRings.forEach((ring) => {
      ring.material.opacity = Math.max(0.01, 0.08 * (1.0 - scatter * 0.7));
    });
  }

  dispose() {
    this.group.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    });
  }
}
