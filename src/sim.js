/**
 * Decoupled planetary simulation state, telemetry math,
 * Time-Jump scrubber logic, and 16-ending combo matrix.
 * Zero Three.js or DOM imports so physics stays cleanly testable.
 */

export const STORAGE_KEY = 'no-more:endings:v1';

export const DELETIONS = [
  {
    id: 'moon',
    label: 'THE MOON',
    short: 'MOON',
    code: 'D-01',
    icon: '◐',
    logOn: 'Moon deleted. Axial wobble initiated.',
    logOff: 'Lunar anchor restored. Axis stabilizing.'
  },
  {
    id: 'oceans',
    label: 'THE OCEANS',
    short: 'OCEANS',
    code: 'D-02',
    icon: '≈',
    logOn: 'Oceans vaporizing. Abyssal trenches exposed.',
    logOff: 'Hydrosphere condensing back into basins.'
  },
  {
    id: 'gravity',
    label: 'GRAVITY',
    short: 'GRAVITY',
    code: 'D-03',
    icon: '◌',
    logOn: 'Gravity nullified. Crustal debris escaping orbit.',
    logOff: 'Gravitational well re-engaged. Debris recaptured.'
  },
  {
    id: 'atmosphere',
    label: 'ATMOSPHERE',
    short: 'ATMOS',
    code: 'D-04',
    icon: '◎',
    logOn: 'Atmosphere stripped. Horizon pitch black. Meteors incoming.',
    logOff: 'Rayleigh scattering envelope rebuilt.'
  },
  {
    id: 'cold',
    label: 'THE COLD',
    short: 'COLD',
    code: 'D-05',
    icon: '△',
    logOn: 'Thermal sink deleted. Polar caps flash-melting.',
    logOff: 'Radiative cooling restored. Poles refreezing.'
  },
  {
    id: 'rotation',
    label: 'ROTATION',
    short: 'SPIN',
    code: 'D-06',
    icon: '⟳',
    logOn: 'Rotation halted. Terminator locked. Hemispheres splitting.',
    logOff: 'Angular momentum restored. Day cycle resuming.'
  },
  {
    id: 'friction',
    label: 'FRICTION',
    short: 'FRICTION',
    code: 'D-07',
    icon: '≡',
    logOn: 'Friction deleted. Supersonic vortex bands forming.',
    logOff: 'Viscous damping restored. Jet streams calming.'
  },
  {
    id: 'magnetosphere',
    label: 'MAGNETIC FIELD',
    short: 'MAGNET',
    code: 'D-08',
    icon: '⌘',
    logOn: 'Magnetosphere collapsed. Global aurora storm active.',
    logOff: 'Geodynamo shield restored. Solar wind deflected.'
  }
];

export const ENDINGS = [
  // 3-deletion combos (checked first for priority)
  {
    id: 'quiet-extinction',
    title: 'Quiet Extinction',
    requires: ['moon', 'oceans', 'atmosphere'],
    severity: 'TERMINAL',
    summary: 'No tides, no seas, no sound — only fractured stone tumbling beneath a silent sky.'
  },
  {
    id: 'unbound-ember',
    title: 'Unbound Ember',
    requires: ['gravity', 'rotation', 'cold'],
    severity: 'TERMINAL',
    summary: 'A molten hemisphere peeling away into space while its twin freezes solid.'
  },
  {
    id: 'electric-maelstrom',
    title: 'Electric Maelstrom',
    requires: ['atmosphere', 'friction', 'magnetosphere'],
    severity: 'TERMINAL',
    summary: 'Supersonic charged debris and unshielded solar fire scour every latitude bare.'
  },
  {
    id: 'zero-protocol',
    title: 'Zero Protocol',
    requires: ['gravity', 'oceans', 'magnetosphere'],
    severity: 'TERMINAL',
    summary: 'Oceans boil into auroral ice rings as the planet forgets how to hold itself.'
  },

  // 2-deletion combos
  {
    id: 'tidal-abyss',
    title: 'Tidal Abyss',
    requires: ['moon', 'rotation'],
    severity: 'EXTINCTION',
    summary: 'Without lunar torque or spin, the planet locks into wild wobble and dead water.'
  },
  {
    id: 'steam-furnace',
    title: 'Steam Furnace',
    requires: ['oceans', 'cold'],
    severity: 'EXTINCTION',
    summary: 'Vaporized seas trap runaway heat above scorching volcanic seabeds.'
  },
  {
    id: 'hollow-drift',
    title: 'Hollow Drift',
    requires: ['gravity', 'atmosphere'],
    severity: 'EXTINCTION',
    summary: 'Stripped of air and weight, Earth unravels silently into the void.'
  },
  {
    id: 'glass-infernum',
    title: 'Glass Infernum',
    requires: ['rotation', 'cold'],
    severity: 'EXTINCTION',
    summary: 'The locked sun-side vitrifies into glowing molten glass with no night relief.'
  },
  {
    id: 'solar-scourge',
    title: 'Solar Scourge',
    requires: ['atmosphere', 'magnetosphere'],
    severity: 'EXTINCTION',
    summary: 'Unfiltered solar plasma strips the exposed crust under blinding auroras.'
  },
  {
    id: 'magma-vortex',
    title: 'Magma Vortex',
    requires: ['oceans', 'friction'],
    severity: 'EXTINCTION',
    summary: 'Frictionless super-winds whip volcanic ash above exposed abyssal trenches.'
  },
  {
    id: 'lunar-ejecta',
    title: 'Lunar Ejecta',
    requires: ['moon', 'gravity'],
    severity: 'EXTINCTION',
    summary: 'Both shattered moon and planet dissolve into a gleaming orbital debris arc.'
  },
  {
    id: 'aurora-storm',
    title: 'Aurora Storm',
    requires: ['magnetosphere', 'friction'],
    severity: 'EXTINCTION',
    summary: 'Ionized jet streams ignite permanent supersonic ribbons across the sky.'
  },
  {
    id: 'boiling-trench',
    title: 'Boiling Trench',
    requires: ['oceans', 'rotation'],
    severity: 'EXTINCTION',
    summary: 'A frozen night floor faces a sun-baked abyss of glowing hydrothermal scars.'
  },
  {
    id: 'frozen-drift',
    title: 'Frozen Drift',
    requires: ['moon', 'cold'],
    severity: 'EXTINCTION',
    summary: 'Extreme axial swings plunge poles directly into relentless solar fire.'
  },
  {
    id: 'hyper-hurricane',
    title: 'Hyper-Hurricane',
    requires: ['cold', 'friction'],
    severity: 'EXTINCTION',
    summary: 'Thermal energy with zero drag accelerates the sky into a single global vortex.'
  },
  {
    id: 'shattered-crown',
    title: 'Shattered Crown',
    requires: ['moon', 'atmosphere'],
    severity: 'EXTINCTION',
    summary: 'Unshielded crust endures relentless meteor showers beside a broken lunar ring.'
  }
];

function clamp(v, min, max) {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

/**
 * Logarithmic mapping from slider [0, 1] to years [0, 1000]
 * 0.00 -> 0s
 * 0.33 -> 1 Hour
 * 0.66 -> 1 Year
 * 1.00 -> 1,000 Years
 */
export function sliderToTimeInfo(norm) {
  const t = clamp(norm, 0, 1);
  if (t <= 0.005) {
    return { years: 0, label: '0s', multiplier: 1 };
  }
  if (t < 0.333) {
    const frac = t / 0.333;
    const hours = Math.pow(frac, 2.2);
    const label =
      hours < 0.02
        ? `${Math.max(1, Math.round(hours * 3600))}s`
        : hours < 0.99
          ? `${Math.max(1, Math.round(hours * 60))}m`
          : '1 Hour';
    return { years: hours / 8760, label, multiplier: 1 + frac * 12 };
  }
  if (t < 0.666) {
    const frac = (t - 0.333) / 0.333;
    const days = 1 / 24 + Math.pow(frac, 1.8) * (365 - 1 / 24);
    const label =
      days < 2
        ? `${Math.round(days * 24)}h`
        : days < 360
          ? `${Math.round(days)}d`
          : '1 Year';
    return { years: days / 365, label, multiplier: 13 + frac * 80 };
  }
  const frac = (t - 0.666) / 0.334;
  const years = 1 + Math.pow(frac, 2.6) * 999;
  const label = years >= 995 ? '1,000 Years' : `${Math.round(years)} Years`;
  return { years, label, multiplier: 93 + frac * 650 };
}

export class PlanetarySim {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.active = {};
    this.effects = {};
    this.pulses = {
      shake: 0,
      chroma: 0,
      moonShock: 0,
      thermalWave: 0,
      steamBurst: 0,
      meteorBurst: 0,
      auroraFlash: 0
    };

    for (const d of DELETIONS) {
      this.active[d.id] = false;
      this.effects[d.id] = 0;
    }

    this.discovered = this._loadDiscovered();
    this.currentEnding = null;
    this.lastUnlockedEnding = null;
    this.extinct = false;
    this.extinctionShown = false;

    this.elapsedSec = 0;
    this.simTime = 0;
    this.timeSlider = 0;
    this.timeInfo = sliderToTimeInfo(0);
    this.decayAccumulator = 0;

    this.logs = [];
    this.telemetry = {
      tempC: 15.0,
      seaLevelM: 0,
      oxygenPct: 21.0,
      axisTiltDeg: 23.4,
      habitabilityPct: 100.0
    };

    this._log('Orbital console online. Earth nominal at 100%.');
  }

  _loadDiscovered() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return new Set();
      const validIds = new Set(ENDINGS.map((e) => e.id));
      return new Set(parsed.filter((id) => validIds.has(id)));
    } catch {
      return new Set();
    }
  }

  _saveDiscovered() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(this.discovered)));
    } catch {
      // Ignore private-mode storage errors
    }
  }

  _formatStamp() {
    const s = Math.max(0, Math.floor(this.elapsedSec));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  _log(message, level = 'info') {
    const entry = {
      stamp: this._formatStamp(),
      message,
      level,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    };
    this.logs.unshift(entry);
    if (this.logs.length > 24) this.logs.length = 24;
    this.callbacks.onLog?.(entry);
  }

  getActiveIds() {
    return DELETIONS.filter((d) => this.active[d.id]).map((d) => d.id);
  }

  getActiveLabels() {
    return DELETIONS.filter((d) => this.active[d.id]).map((d) => d.label);
  }

  setTimeSlider(norm) {
    const clamped = clamp(norm, 0, 1);
    const prevLabel = this.timeInfo.label;
    this.timeSlider = clamped;
    this.timeInfo = sliderToTimeInfo(clamped);
    if (this.timeInfo.label !== prevLabel && this.getActiveIds().length > 0 && clamped > 0.3) {
      if (this.timeInfo.label === '1,000 Years') {
        this._log('Time-jump reached +1,000 years. Planetary decay accelerated.', 'warn');
      }
    }
  }

  toggleDeletion(id) {
    if (!(id in this.active)) return false;
    const next = !this.active[id];
    this.active[id] = next;
    const meta = DELETIONS.find((d) => d.id === id);

    if (next) {
      this._triggerDeleteImpulse(id);
      this._log(meta.logOn, 'critical');
      this.callbacks.onDelete?.(id, true);
    } else {
      this.pulses.chroma = Math.max(this.pulses.chroma, 0.25);
      this._log(meta.logOff, 'info');
      this.callbacks.onDelete?.(id, false);
      if (this.telemetry.habitabilityPct > 0.5) {
        this.extinct = false;
        this.extinctionShown = false;
      }
    }

    this._evaluateCombos();
    return next;
  }

  _triggerDeleteImpulse(id) {
    this.pulses.shake = Math.min(1.8, this.pulses.shake + (id === 'moon' ? 1.35 : id === 'gravity' ? 1.15 : 0.85));
    this.pulses.chroma = Math.min(1.0, this.pulses.chroma + 0.9);

    if (id === 'moon') {
      this.pulses.moonShock = 1.0;
    } else if (id === 'oceans') {
      this.pulses.steamBurst = 1.0;
    } else if (id === 'cold') {
      this.pulses.thermalWave = 1.0;
    } else if (id === 'atmosphere') {
      this.pulses.meteorBurst = 1.0;
    } else if (id === 'magnetosphere') {
      this.pulses.auroraFlash = 1.0;
    }
  }

  _evaluateCombos() {
    let matched = null;
    for (const ending of ENDINGS) {
      if (ending.requires.every((req) => this.active[req])) {
        matched = ending;
        break;
      }
    }

    this.currentEnding = matched;
    if (matched) {
      const isNew = !this.discovered.has(matched.id);
      if (isNew) {
        this.discovered.add(matched.id);
        this._saveDiscovered();
        this.lastUnlockedEnding = matched;
        this._log(`Ending unlocked: ${matched.title.toUpperCase()} (${this.discovered.size}/${ENDINGS.length}).`, 'gold');
        this.callbacks.onEndingUnlocked?.(matched, this.discovered.size, ENDINGS.length);
      }
    }
  }

  getDisplayEnding() {
    if (this.currentEnding) return this.currentEnding;
    const active = this.getActiveIds();
    if (active.length === 1) {
      const meta = DELETIONS.find((d) => d.id === active[0]);
      return {
        id: 'single-collapse',
        title: `${meta.label.replace('THE ', '')} COLLAPSE`,
        severity: 'EXTINCTION',
        summary: `A single missing constant unraveled the biosphere over ${this.timeInfo.label === '0s' ? 'compressed epochs' : this.timeInfo.label}.`
      };
    }
    return {
      id: 'total-collapse',
      title: 'Biosphere Collapse',
      severity: 'TERMINAL',
      summary: 'Compounding planetary failures pushed Earth past every survivable boundary.'
    };
  }

  restore() {
    for (const d of DELETIONS) {
      this.active[d.id] = false;
      this.effects[d.id] = 0;
    }
    this.currentEnding = null;
    this.extinct = false;
    this.extinctionShown = false;
    this.timeSlider = 0;
    this.timeInfo = sliderToTimeInfo(0);
    this.decayAccumulator = 0;
    this.pulses.shake = 0.25;
    this.pulses.chroma = 0.2;
    this.pulses.moonShock = 0;
    this.pulses.thermalWave = 0;
    this.pulses.steamBurst = 0;
    this.pulses.meteorBurst = 0;
    this.pulses.auroraFlash = 0;
    this.telemetry = {
      tempC: 15.0,
      seaLevelM: 0,
      oxygenPct: 21.0,
      axisTiltDeg: 23.4,
      habitabilityPct: 100.0
    };
    this._log('Planetary constants restored. Biosphere at 100%.', 'restore');
    this.callbacks.onRestore?.();
  }

  step(rawDt) {
    const dt = clamp(rawDt, 0, 0.05);
    this.elapsedSec += dt;

    // Smooth visual/effect channels toward active booleans
    for (const d of DELETIONS) {
      const target = this.active[d.id] ? 1 : 0;
      const speed = d.id === 'atmosphere' && target === 1 ? 8.0 : d.id === 'cold' ? 1.8 : 2.1;
      const restoreSpeed = 3.2;
      const rate = target > this.effects[d.id] ? speed : restoreSpeed;
      this.effects[d.id] = lerp(this.effects[d.id], target, 1 - Math.exp(-rate * dt));
    }

    // Decay one-shot pulses
    this.pulses.shake = Math.max(0, this.pulses.shake - dt * 2.2);
    this.pulses.chroma = Math.max(0, this.pulses.chroma - dt * 1.9);
    this.pulses.moonShock = Math.max(0, this.pulses.moonShock - dt * 0.55);
    this.pulses.thermalWave = Math.max(0, this.pulses.thermalWave - dt * 0.45);
    this.pulses.steamBurst = Math.max(0, this.pulses.steamBurst - dt * 0.35);
    this.pulses.meteorBurst = Math.max(0, this.pulses.meteorBurst - dt * 0.3);
    this.pulses.auroraFlash = Math.max(0, this.pulses.auroraFlash - dt * 0.5);

    const activeCount = this.getActiveIds().length;
    const tFactor = clamp(this.timeSlider, 0, 1);
    const epochBias = Math.pow(tFactor, 0.72); // 0..1 acceleration from scrubber
    this.simTime += dt * (1 + epochBias * 6.5);

    if (activeCount > 0) {
      this.decayAccumulator = clamp(this.decayAccumulator + dt * (0.045 + activeCount * 0.045 + epochBias * 0.45), 0, 1.5);
    } else {
      this.decayAccumulator = Math.max(0, this.decayAccumulator - dt * 0.85);
    }

    // Telemetry targets driven by continuous effects + Time-Jump scrubber
    const eMoon = this.effects.moon;
    const eOceans = this.effects.oceans;
    const eGravity = this.effects.gravity;
    const eAtmos = this.effects.atmosphere;
    const eCold = this.effects.cold;
    const eRot = this.effects.rotation;
    const eFric = this.effects.friction;
    const eMag = this.effects.magnetosphere;

    // Temperature (°C)
    let targetTemp = 15.0;
    targetTemp += eCold * (145 + epochBias * 340);
    targetTemp += eOceans * (62 + epochBias * 140);
    targetTemp += eRot * (48 + epochBias * 95);
    targetTemp += eFric * (34 + epochBias * 85);
    targetTemp += eMag * (18 + epochBias * 55);
    targetTemp -= eAtmos * (88 - eCold * 120 + epochBias * 70);
    targetTemp -= eGravity * (42 + epochBias * 65);
    targetTemp += Math.sin(this.simTime * 0.65) * eMoon * 16;

    // Sea Level (m)
    let targetSea = 0;
    if (eOceans > 0.01) {
      targetSea = lerp(eCold * 68, -3680, Math.min(1, eOceans * 1.15));
    } else {
      targetSea = eCold * (68 + epochBias * 54) + eGravity * (28 + epochBias * 180) + eMoon * Math.sin(this.simTime * 0.9) * 19;
    }

    // Oxygen (%)
    let o2Loss =
      eAtmos * 21.0 +
      eOceans * (10.5 + epochBias * 7.5) +
      eGravity * (14.0 + epochBias * 6.5) +
      eCold * (7.2 + epochBias * 9.5) +
      eRot * (6.0 + epochBias * 7.8) +
      eMag * (4.8 + epochBias * 9.2) +
      eFric * (5.2 + epochBias * 8.0) +
      eMoon * (2.5 + epochBias * 5.0);
    const targetO2 = clamp(21.0 - o2Loss, 0, 21.0);

    // Axis Tilt (°)
    const wobble =
      Math.sin(this.simTime * 2.15) * 29.0 +
      Math.cos(this.simTime * 0.87) * 18.0 * (0.4 + epochBias * 0.6);
    const targetTilt = clamp(23.4 + eMoon * wobble + eRot * 8.5 + eGravity * Math.sin(this.simTime * 1.3) * 14, 0.5, 89.2);

    // Habitability (%)
    let damage =
      eMoon * (18 + epochBias * 26) +
      eOceans * (46 + epochBias * 38) +
      eGravity * (58 + epochBias * 42) +
      eAtmos * (68 + epochBias * 32) +
      eCold * (42 + epochBias * 45) +
      eRot * (44 + epochBias * 40) +
      eFric * (32 + epochBias * 44) +
      eMag * (30 + epochBias * 42);

    // Synergy penalty for compounding crises
    if (activeCount >= 2) damage += (activeCount - 1) * 14;
    if (this.currentEnding) damage = Math.max(damage, 78 + epochBias * 28);
    if (activeCount > 0 && epochBias > 0.72) damage += (epochBias - 0.72) * 145;

    const targetHab = clamp(100.0 - damage, 0, 100.0);

    // Integrate smoothly
    const smooth = 1 - Math.exp(-3.2 * dt);
    this.telemetry.tempC = clamp(lerp(this.telemetry.tempC, targetTemp, smooth), -273, 1800);
    this.telemetry.seaLevelM = clamp(lerp(this.telemetry.seaLevelM, targetSea, smooth), -3800, 420);
    this.telemetry.oxygenPct = clamp(lerp(this.telemetry.oxygenPct, targetO2, smooth), 0, 21);
    this.telemetry.axisTiltDeg = clamp(lerp(this.telemetry.axisTiltDeg, targetTilt, 1 - Math.exp(-4.5 * dt)), 0.5, 89.5);
    this.telemetry.habitabilityPct = clamp(lerp(this.telemetry.habitabilityPct, targetHab, 1 - Math.exp(-2.4 * dt)), 0, 100);

    // Snap tiny values cleanly to 0 for crisp Extinction reveal
    if (this.telemetry.habitabilityPct < 0.35 && activeCount >= 2) {
      this.telemetry.habitabilityPct = 0;
    }

    if (this.telemetry.habitabilityPct <= 0 && !this.extinct && activeCount > 0) {
      this.extinct = true;
      this.extinctionShown = true;
      const ending = this.getDisplayEnding();
      this._log(`HABITABILITY 0% — ${ending.title.toUpperCase()}.`, 'critical');
      this.callbacks.onExtinction?.(ending, this.getSnapshot());
    }

    return this.getSnapshot();
  }

  getSnapshot() {
    return {
      active: { ...this.active },
      effects: { ...this.effects },
      pulses: { ...this.pulses },
      telemetry: { ...this.telemetry },
      timeSlider: this.timeSlider,
      timeInfo: { ...this.timeInfo },
      simTime: this.simTime,
      elapsedSec: this.elapsedSec,
      extinct: this.extinct,
      currentEnding: this.currentEnding,
      discoveredCount: this.discovered.size,
      totalEndings: ENDINGS.length,
      discoveredIds: Array.from(this.discovered)
    };
  }
}
