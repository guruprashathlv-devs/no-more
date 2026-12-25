/**
 * Live Global Infrastructure Layer (draw-call & zero-GC optimized):
 * - All 12 great-circle flight arcs merged into ONE single LineSegments draw call.
 * - All 3 orbital ring tracks merged into ONE single LineSegments draw call.
 * - All 30 satellites batched into ONE single InstancedMesh draw call.
 * - Zero per-frame object allocations inside update().
 */

import * as THREE from 'three';
import { CITIES, FLIGHT_ROUTES, latLngToVector3 } from './cities.js';

export class GlobalInfrastructure {
  constructor(parentGroup) {
    this.group = new THREE.Group();
    parentGroup.add(this.group);

    this.cityById = new Map(CITIES.map((c) => [c.id, c]));
    this._dummy = new THREE.Object3D();
    this._scratchPt = new THREE.Vector3();

    this._initFlightArcs();
    this._initSatellites();
  }

  _initFlightArcs() {
    const segmentsPerArc = 32;
    const totalVertices = FLIGHT_ROUTES.length * segmentsPerArc * 2;
    const arcPositions = new Float32Array(totalVertices * 3);
    const arcColors = new Float32Array(totalVertices * 3);

    const pulsePositions = new Float32Array(FLIGHT_ROUTES.length * 3);
    const pulseColors = new Float32Array(FLIGHT_ROUTES.length * 3);
    this.arcPulses = [];

    const cBlue = new THREE.Color('#2563eb');
    const cCyan = new THREE.Color('#38bdf8');
    const cGold = new THREE.Color('#fbbf24');

    let writeIdx = 0;
    const tmpA = new THREE.Vector3();
    const tmpB = new THREE.Vector3();
    const mid = new THREE.Vector3();

    FLIGHT_ROUTES.forEach(([fromId, toId], idx) => {
      const a = this.cityById.get(fromId);
      const b = this.cityById.get(toId);
      if (!a || !b) return;

      const pa = latLngToVector3(a.lat, a.lng, 1.012);
      const pb = latLngToVector3(b.lat, b.lng, 1.012);
      tmpA.set(pa.x, pa.y, pa.z);
      tmpB.set(pb.x, pb.y, pb.z);
      const chord = tmpA.distanceTo(tmpB);
      mid.copy(tmpA).add(tmpB).multiplyScalar(0.5).normalize().multiplyScalar(1.035 + chord * 0.14);

      const curve = new THREE.QuadraticBezierCurve3(tmpA.clone(), mid.clone(), tmpB.clone());
      const pts = curve.getPoints(segmentsPerArc);
      const arcCol = idx % 3 === 0 ? cCyan : cBlue;

      for (let s = 0; s < segmentsPerArc; s++) {
        const p0 = pts[s];
        const p1 = pts[s + 1];
        arcPositions[writeIdx * 3] = p0.x;
        arcPositions[writeIdx * 3 + 1] = p0.y;
        arcPositions[writeIdx * 3 + 2] = p0.z;
        arcColors[writeIdx * 3] = arcCol.r;
        arcColors[writeIdx * 3 + 1] = arcCol.g;
        arcColors[writeIdx * 3 + 2] = arcCol.b;
        writeIdx++;

        arcPositions[writeIdx * 3] = p1.x;
        arcPositions[writeIdx * 3 + 1] = p1.y;
        arcPositions[writeIdx * 3 + 2] = p1.z;
        arcColors[writeIdx * 3] = arcCol.r;
        arcColors[writeIdx * 3 + 1] = arcCol.g;
        arcColors[writeIdx * 3 + 2] = arcCol.b;
        writeIdx++;
      }

      this.arcPulses.push({
        curve,
        phase: Math.random(),
        speed: 0.14 + Math.random() * 0.18,
        dir: idx % 2 === 0 ? 1 : -1
      });

      const pCol = idx % 2 === 0 ? cGold : cCyan;
      pulseColors[idx * 3] = pCol.r;
      pulseColors[idx * 3 + 1] = pCol.g;
      pulseColors[idx * 3 + 2] = pCol.b;
    });

    const arcGeo = new THREE.BufferGeometry();
    arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPositions, 3));
    arcGeo.setAttribute('color', new THREE.BufferAttribute(arcColors, 3));
    this.arcMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.arcSegments = new THREE.LineSegments(arcGeo, this.arcMat);
    this.group.add(this.arcSegments);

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

    // Merge all 3 orbital tracks into a SINGLE LineSegments draw call
    const inclinations = [0.42, -0.58, 1.15];
    const segs = 96;
    const ringPositions = new Float32Array(inclinations.length * segs * 2 * 3);
    let rIdx = 0;

    inclinations.forEach((inc, i) => {
      const r = 1.24 + i * 0.09;
      const yaw = i * 0.9;
      const cosI = Math.cos(inc);
      const sinI = Math.sin(inc);
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);

      const project = (a) => {
        const x0 = Math.cos(a) * r;
        const z0 = Math.sin(a) * r;
        const y1 = -z0 * sinI;
        const z1 = z0 * cosI;
        return [x0 * cosY - z1 * sinY, y1, x0 * sinY + z1 * cosY];
      };

      for (let s = 0; s < segs; s++) {
        const p0 = project((s / segs) * Math.PI * 2);
        const p1 = project(((s + 1) / segs) * Math.PI * 2);
        ringPositions[rIdx * 3] = p0[0];
        ringPositions[rIdx * 3 + 1] = p0[1];
        ringPositions[rIdx * 3 + 2] = p0[2];
        rIdx++;
        ringPositions[rIdx * 3] = p1[0];
        ringPositions[rIdx * 3 + 1] = p1[1];
        ringPositions[rIdx * 3 + 2] = p1[2];
        rIdx++;
      }
    });

    const ringGeo = new THREE.BufferGeometry();
    ringGeo.setAttribute('position', new THREE.BufferAttribute(ringPositions, 3));
    this.orbitRingMat = new THREE.LineBasicMaterial({
      color: '#60a5fa',
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.orbitRings = new THREE.LineSegments(ringGeo, this.orbitRingMat);
    this.group.add(this.orbitRings);

    for (let i = 0; i < count; i++) {
      const planeIdx = i % 3;
      const inc = inclinations[planeIdx];
      const yaw = planeIdx * 0.9;
      this.satSeeds.push({
        radius: 1.24 + planeIdx * 0.09 + (Math.random() - 0.5) * 0.025,
        angle: (i / count) * Math.PI * 2 + Math.random() * 0.4,
        speed: 0.22 + Math.random() * 0.16,
        cosI: Math.cos(inc),
        sinI: Math.sin(inc),
        cosY: Math.cos(yaw),
        sinY: Math.sin(yaw),
        escapeX: (Math.random() - 0.5) * 1.4,
        escapeY: (Math.random() - 0.5) * 1.4,
        escapeZ: (Math.random() - 0.5) * 1.4
      });
    }
  }

  update(snapshot) {
    const { effects, simTime, telemetry } = snapshot;

    const gridHealth = Math.max(0.0, 1.0 - effects.magnetosphere * 0.92 - effects.oceans * 0.35);
    const flicker = effects.magnetosphere > 0.1 ? (Math.sin(simTime * 28.0) > -0.25 ? 0.32 : 0.05) : 1.0;
    const habFade = Math.max(0.08, telemetry.habitabilityPct / 100);

    this.arcMat.opacity = 0.26 * gridHealth * flicker * habFade;
    this.pulseMat.opacity = Math.min(0.9, gridHealth * flicker * habFade * 0.95);

    const pAttr = this.pulsePoints.geometry.attributes.position;
    const pArr = pAttr.array;
    const pt = this._scratchPt;
    for (let i = 0; i < this.arcPulses.length; i++) {
      const pulse = this.arcPulses[i];
      const u = (pulse.phase + simTime * pulse.speed * pulse.dir + 10.0) % 1.0;
      pulse.curve.getPoint(u, pt);
      pArr[i * 3] = pt.x;
      pArr[i * 3 + 1] = pt.y;
      pArr[i * 3 + 2] = pt.z;
    }
    pAttr.needsUpdate = true;

    const scatter = Math.min(1.5, effects.gravity * 1.25 + effects.moon * 0.42);
    const dummy = this._dummy;
    for (let i = 0; i < this.satSeeds.length; i++) {
      const s = this.satSeeds[i];
      const a = s.angle + simTime * s.speed * (1.0 + effects.friction * 0.6);
      const x = Math.cos(a) * s.radius;
      const z = Math.sin(a) * s.radius;
      const y1 = -z * s.sinI;
      const z1 = z * s.cosI;
      const x2 = x * s.cosY - z1 * s.sinY;
      const z2 = x * s.sinY + z1 * s.cosY;

      dummy.position.set(
        x2 + s.escapeX * scatter * 0.65,
        y1 + s.escapeY * scatter * 0.65,
        z2 + s.escapeZ * scatter * 0.65
      );
      dummy.rotation.set(simTime * scatter * 4.0, a, simTime * scatter * 2.5);
      dummy.updateMatrix();
      this.satMesh.setMatrixAt(i, dummy.matrix);
    }
    this.satMesh.instanceMatrix.needsUpdate = true;
    this.orbitRingMat.opacity = Math.max(0.01, 0.1 * (1.0 - scatter * 0.7));
  }

  dispose() {
    this.group.traverse((child) => {
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    });
  }
}
