/**
 * NO MORE v2 — Decoupled Layered Reality & Multi-Planetary Simulation Engine.
 * Zero Three.js or DOM imports so physics, layers, undo history, and time-lapse
 * sequences stay crisp, deterministic, and easily testable.
 */

export const BASE_EARTH_POP = 8100000000;

export const LAYER_GROUPS = [
  { id: 'emotions', label: 'CONCEPTS & EMOTIONS', collapsible: false },
  { id: 'people', label: 'PEOPLE', collapsible: true },
  { id: 'physical', label: 'PHYSICAL REALITY', collapsible: false },
  { id: 'custom', label: 'CUSTOM LAYERS', collapsible: false }
];

export const DEFAULT_LAYERS = [
  // Emotions & Concepts
  { id: 'hatred', label: 'HATRED', group: 'emotions', type: 'concept', negative: true, icon: '✦', defaultOn: true, defaultOpacity: 0.35, deleteText: 'Hatred erased. Global hostility plunges toward calm.' },
  { id: 'hope', label: 'HOPE', group: 'emotions', type: 'concept', icon: '✧', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Hope deleted. Strategic restraint collapses.' },
  { id: 'jealousy', label: 'JEALOUSY', group: 'emotions', type: 'concept', negative: true, icon: '◇', defaultOn: true, defaultOpacity: 0.4, deleteText: 'Jealousy deleted. Rivalry dissipates across nations.' },
  { id: 'love', label: 'LOVE', group: 'emotions', type: 'concept', icon: '♡', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Love deleted. Escalation spirals in minutes.' },
  { id: 'shame', label: 'SHAME', group: 'emotions', type: 'concept', icon: '◌', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Shame deleted. Unchecked ambition accelerates.' },
  { id: 'fear', label: 'FEAR', group: 'emotions', type: 'concept', icon: '△', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Fear deleted. Deterrence fails across borders.' },
  { id: 'greed', label: 'GREED', group: 'emotions', type: 'concept', negative: true, icon: '◆', defaultOn: true, defaultOpacity: 0.45, deleteText: 'Greed deleted. Ecological recovery begins.' },

  // Civilization (> PEOPLE collapsible folder)
  { id: 'cities', label: 'CITIES', group: 'people', type: 'civ', icon: '▦', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Cities removed. Urban light corridors vanish.' },
  { id: 'money', label: 'MONEY', group: 'people', type: 'civ', icon: '◎', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Money deleted. Global trade stalls into quiet.' },
  { id: 'power', label: 'POWER GRIDS', group: 'people', type: 'civ', icon: '⚡', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Power grids offline. Night hemispheres go dark.' },
  { id: 'borders', label: 'BORDERS', group: 'people', type: 'civ', icon: '⊞', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Borders erased. Continental divisions dissolve.' },

  // Physical Reality
  { id: 'oceans', label: 'OCEANS', group: 'physical', type: 'phys', icon: '≈', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Oceans drained. Mid-Atlantic Ridge exposed.' },
  { id: 'clouds', label: 'CLOUDS', group: 'physical', type: 'phys', icon: '☁', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Cloud deck cleared. Bare continents exposed.' },
  { id: 'atmosphere', label: 'ATMOSPHERE', group: 'physical', type: 'phys', icon: '○', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Atmosphere stripped. Sky snaps pitch black.' },
  { id: 'gravity', label: 'GRAVITY', group: 'physical', type: 'phys', icon: '↓', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Gravity weakened. Debris peels into orbit.' },
  { id: 'moon', label: 'THE MOON', group: 'physical', type: 'phys', icon: '◐', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Moon fractured. Axial wobble initiated.' },
  { id: 'cold', label: 'THE COLD', group: 'physical', type: 'phys', icon: '❄', defaultOn: true, defaultOpacity: 1.0, deleteText: 'The Cold deleted. Polar caps flash-melt.' }
];

export const TIME_MILESTONES = [
  { t: 0.0, label: 'PRESENT DAY' },
  { t: 0.14, label: '3 MINUTES LATER' },
  { t: 0.29, label: '14 MINUTES LATER' },
  { t: 0.47, label: '4 YEARS LATER' },
  { t: 0.65, label: '27 YEARS LATER' },
  { t: 0.82, label: '103 YEARS LATER' },
  { t: 1.0, label: '984 YEARS LATER' }
];

export const PRESETS = [
  { id: 'delete-love', label: 'Delete Love' },
  { id: 'drain-oceans', label: 'Drain the Oceans' },
  { id: 'go-mars', label: 'Go Multi-Planetary' },
  { id: 'peace-mode', label: 'Peace Mode' }
];

function clamp(v, min, max) {
  if (!Number.isFinite(v)) return min;
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

function hashWord(word) {
  let h = 2166136261;
  for (let i = 0; i < word.length; i++) {
    h ^= word.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const CUSTOM_OUTCOMES = [
  (w) => `${w} erased. Global routines fracture into quiet confusion.`,
  (w) => `No more ${w}. Cities rewrite their rhythms overnight.`,
  (w) => `${w} deleted. Unexpected bloom spreads across coastal hubs.`,
  (w) => `Without ${w}, humanity accelerates off-world toward Mars.`,
  (w) => `${w} vanishes cleanly. An eerie golden hush settles in.`
];

export function getTimeLabel(norm) {
  const t = clamp(norm, 0, 1);
  if (t < 0.05) return 'PRESENT DAY';
  let best = TIME_MILESTONES[0];
  let bestDist = Infinity;
  for (const m of TIME_MILESTONES) {
    const d = Math.abs(t - m.t);
    if (d < bestDist) {
      bestDist = d;
      best = m;
    }
  }
  return best.label;
}

export class RealitySim {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.planet = 'earth'; // 'earth' | 'mars'
    this.layers = [];
    this.selectedLayerId = 'oceans';
    this.peopleExpanded = true;

    this.timeNorm = 0.0;
    this.timePlaying = false;
    this.timePlayTarget = 0.0;
    this.simTime = 0;

    this.headline = 'Toggle any layer to see what happens.';
    this.population = BASE_EARTH_POP;
    this.stability = 1.0;

    // Animated smooth channels for 60 FPS shaders (zero allocations per frame)
    this.smooth = {
      oceanDrain: 0,
      clouds: 1,
      atmosphere: 1,
      gravityMissing: 0,
      moonMissing: 0,
      coldMissing: 0,
      cityLights: 1,
      desert: 0,
      missiles: 0,
      peaceGlow: 0,
      marsLandings: 0,
      marsCities: 0,
      customTint: 0
    };

    this.pulses = {
      shake: 0,
      shockwave: 0,
      chroma: 0
    };

    this.history = [];
    this._resetLayers(false);
  }

  _resetLayers(pushUndo = false) {
    if (pushUndo) this.pushHistory();
    this.layers = DEFAULT_LAYERS.map((d) => ({
      id: d.id,
      label: d.label,
      group: d.group,
      type: d.type,
      negative: Boolean(d.negative),
      icon: d.icon,
      visible: d.defaultOn,
      opacity: d.defaultOpacity,
      deleteText: d.deleteText,
      isCustom: false
    }));
  }

  _snapshotState() {
    return {
      planet: this.planet,
      timeNorm: this.timeNorm,
      selectedLayerId: this.selectedLayerId,
      headline: this.headline,
      layers: this.layers.map((l) => ({ ...l }))
    };
  }

  pushHistory() {
    this.history.push(this._snapshotState());
    if (this.history.length > 40) this.history.shift();
  }

  undo() {
    if (!this.history.length) return false;
    const prev = this.history.pop();
    this.planet = prev.planet;
    this.timeNorm = prev.timeNorm;
    this.selectedLayerId = prev.selectedLayerId;
    this.headline = prev.headline;
    this.layers = prev.layers.map((l) => ({ ...l }));
    this.timePlaying = false;
    this.callbacks.onStateChange?.('undo');
    return true;
  }

  getLayer(id) {
    return this.layers.find((l) => l.id === id) || null;
  }

  getLayerValue(id) {
    const l = this.getLayer(id);
    if (!l) return 1.0;
    return l.visible ? clamp(l.opacity, 0, 1) : 0.0;
  }

  selectLayer(id) {
    if (!this.getLayer(id)) return;
    this.selectedLayerId = id;
    this.callbacks.onStateChange?.('select');
  }

  togglePeopleFolder() {
    this.peopleExpanded = !this.peopleExpanded;
    this.callbacks.onStateChange?.('folder');
  }

  toggleLayer(id) {
    const layer = this.getLayer(id);
    if (!layer) return false;
    this.pushHistory();
    layer.visible = !layer.visible;
    this.selectedLayerId = id;

    if (!layer.visible) {
      this.headline = layer.deleteText;
      this.pulses.shake = Math.min(1.2, this.pulses.shake + (id === 'moon' ? 0.9 : id === 'oceans' ? 0.55 : 0.45));
      this.pulses.chroma = Math.min(0.85, this.pulses.chroma + 0.5);
      if (id === 'love' || id === 'hope' || id === 'moon' || id === 'atmosphere') {
        this.pulses.shockwave = 1.0;
      }
      // Auto-advance time-lapse for signature viral moments
      if ((id === 'love' || id === 'hope') && this.timeNorm < 0.12) {
        this._startTimeLapse(0.29);
      } else if (id === 'oceans' && this.timeNorm < 0.2) {
        this._startTimeLapse(0.65);
      }
      this.callbacks.onAction?.(id, 'delete', layer);
    } else {
      this.headline = `${layer.label} restored.`;
      this.callbacks.onAction?.(id, 'restore', layer);
    }

    this.callbacks.onStateChange?.('toggle');
    return layer.visible;
  }

  setLayerOpacity(id, opacity) {
    const layer = this.getLayer(id);
    if (!layer) return;
    layer.opacity = clamp(opacity, 0, 1);
    if (layer.opacity > 0.01 && !layer.visible) layer.visible = true;
    this.callbacks.onStateChange?.('opacity');
  }

  addCustomLayer(rawWord) {
    const word = (rawWord || '').trim().toUpperCase().slice(0, 20);
    if (!word) return null;
    const h = hashWord(word);
    const id = `custom-${word.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${h % 999}`;
    if (this.getLayer(id)) return null;

    this.pushHistory();
    const outcome = CUSTOM_OUTCOMES[h % CUSTOM_OUTCOMES.length](word);
    const layer = {
      id,
      label: word,
      group: 'custom',
      type: 'custom',
      icon: '◈',
      visible: false, // Adding a word deletes it immediately for instant delight!
      opacity: 1.0,
      deleteText: outcome,
      isCustom: true,
      hash: h
    };
    this.layers.push(layer);
    this.selectedLayerId = id;
    this.headline = outcome;
    this.pulses.shockwave = 0.85;
    this.pulses.chroma = 0.4;
    this.callbacks.onAction?.(id, 'delete', layer);
    this.callbacks.onStateChange?.('custom');
    return layer;
  }

  removeCustomLayer(id) {
    const idx = this.layers.findIndex((l) => l.id === id && l.isCustom);
    if (idx === -1) return false;
    this.pushHistory();
    this.layers.splice(idx, 1);
    this.selectedLayerId = 'oceans';
    this.callbacks.onStateChange?.('custom');
    return true;
  }

  deleteSelected() {
    const layer = this.getLayer(this.selectedLayerId);
    if (!layer) return;
    if (layer.isCustom && !layer.visible) {
      this.removeCustomLayer(layer.id);
    } else if (layer.visible) {
      this.toggleLayer(layer.id);
    } else {
      this.toggleLayer(layer.id);
    }
  }

  setPlanet(planet) {
    const next = planet === 'mars' ? 'mars' : 'earth';
    if (next === this.planet) return;
    this.pushHistory();
    this.planet = next;
    this.pulses.chroma = 0.35;
    if (next === 'mars') {
      this.headline = 'Multi-planetary shift initiated. Mars target locked.';
      if (this.timeNorm < 0.42) this._startTimeLapse(0.82);
    } else {
      this.headline = 'Returned to Earth orbital frame.';
    }
    this.callbacks.onAction?.(next, 'planet');
    this.callbacks.onStateChange?.('planet');
  }

  setTimeNorm(norm) {
    this.timePlaying = false;
    this.timeNorm = clamp(norm, 0, 1);
  }

  _startTimeLapse(targetNorm) {
    this.timePlayTarget = clamp(targetNorm, 0, 1);
    this.timePlaying = true;
  }

  applyPreset(presetId) {
    this.pushHistory();
    if (presetId === 'delete-love') {
      this._resetLayers(false);
      this.planet = 'earth';
      this.getLayer('love').visible = false;
      this.getLayer('hope').visible = false;
      this.getLayer('hatred').opacity = 1.0;
      this.timeNorm = 0.04;
      this._startTimeLapse(0.29);
      this.headline = 'Love deleted. Ballistic escalation in progress.';
      this.pulses.shockwave = 1.0;
      this.pulses.shake = 0.9;
      this.callbacks.onAction?.('love', 'delete');
    } else if (presetId === 'drain-oceans') {
      this._resetLayers(false);
      this.planet = 'earth';
      this.getLayer('oceans').visible = false;
      this.timeNorm = 0.1;
      this._startTimeLapse(0.65);
      this.headline = 'Oceans drained. Mid-Atlantic Ridge & trenches exposed.';
      this.pulses.shake = 0.6;
      this.callbacks.onAction?.('oceans', 'delete');
    } else if (presetId === 'go-mars') {
      this.planet = 'mars';
      this.timeNorm = 0.35;
      this._startTimeLapse(0.84);
      this.headline = 'Humanity migrates. Mars glows with new cities.';
      this.pulses.chroma = 0.4;
      this.callbacks.onAction?.('mars', 'planet');
    } else if (presetId === 'peace-mode') {
      this._resetLayers(false);
      this.planet = 'earth';
      this.getLayer('hatred').visible = false;
      this.getLayer('jealousy').visible = false;
      this.getLayer('fear').visible = false;
      this.getLayer('greed').visible = false;
      this.getLayer('love').opacity = 1.0;
      this.getLayer('hope').opacity = 1.0;
      this.timeNorm = 0.65;
      this.headline = 'Peace Mode active. Earth stabilizes and flourishes.';
      this.callbacks.onAction?.('peace', 'restore');
    }
    this.callbacks.onStateChange?.('preset');
  }

  restore() {
    this.pushHistory();
    this._resetLayers(false);
    this.planet = 'earth';
    this.timeNorm = 0.0;
    this.timePlaying = false;
    this.population = BASE_EARTH_POP;
    this.headline = 'All layers restored. Earth nominal.';
    this.pulses.shake = 0.18;
    this.pulses.shockwave = 0;
    this.pulses.chroma = 0.2;
    this.callbacks.onAction?.('restore', 'restore');
    this.callbacks.onStateChange?.('restore');
  }

  step(rawDt) {
    const dt = clamp(rawDt, 0, 0.05);
    this.simTime += dt;

    if (this.timePlaying) {
      const diff = this.timePlayTarget - this.timeNorm;
      if (Math.abs(diff) < 0.004) {
        this.timeNorm = this.timePlayTarget;
        this.timePlaying = false;
      } else {
        this.timeNorm += diff * Math.min(1, dt * 1.15) + Math.sign(diff) * dt * 0.028;
        this.timeNorm = clamp(this.timeNorm, 0, 1);
      }
    }

    const vOceans = this.getLayerValue('oceans');
    const vClouds = this.getLayerValue('clouds');
    const vAtmo = this.getLayerValue('atmosphere');
    const vGrav = this.getLayerValue('gravity');
    const vMoon = this.getLayerValue('moon');
    const vCold = this.getLayerValue('cold');
    const vCities = this.getLayerValue('cities');
    const vPower = this.getLayerValue('power');
    const vMoney = this.getLayerValue('money');
    const vHope = this.getLayerValue('hope');
    const vLove = this.getLayerValue('love');
    const vFear = this.getLayerValue('fear');
    const vBorders = this.getLayerValue('borders');
    const vHatred = this.getLayerValue('hatred');
    const vJealousy = this.getLayerValue('jealousy');
    const vGreed = this.getLayerValue('greed');

    // Compute sequence targets
    const oceanDrainTarget = clamp(1.0 - vOceans, 0, 1);
    const desertTarget = oceanDrainTarget * clamp((this.timeNorm - 0.35) / 0.55, 0, 1);

    const instability =
      (1.0 - vHope) * 0.55 +
      (1.0 - vLove) * 0.6 +
      (1.0 - vFear) * (1.0 - vBorders) * 0.55 +
      vHatred * 0.45 * (1.0 - vLove * 0.4);
    const missileWindow = this.timeNorm < 0.52 ? 1.0 : clamp(1.0 - (this.timeNorm - 0.52) / 0.25, 0, 1);
    const missileTarget = this.planet === 'earth' ? clamp((instability - 0.42) * 1.85, 0, 1) * (0.35 + 0.65 * missileWindow) : 0;

    const peaceTarget =
      (1.0 - vHatred) * 0.35 +
      (1.0 - vJealousy) * 0.25 +
      (1.0 - vGreed) * 0.25 +
      vLove * 0.15;

    const marsActive = this.planet === 'mars' ? 1.0 : 0.0;
    const marsLandTarget = marsActive * clamp((this.timeNorm - 0.22) / 0.32, 0, 1);
    const marsCityTarget = marsActive * clamp((this.timeNorm - 0.54) / 0.38, 0, 1);

    const customDeleted = this.layers.filter((l) => l.isCustom && !l.visible).length;
    const customTarget = clamp(customDeleted * 0.35, 0, 1);

    const s = this.smooth;
    const k = 1 - Math.exp(-3.2 * dt);
    s.oceanDrain = lerp(s.oceanDrain, oceanDrainTarget, 1 - Math.exp(-1.9 * dt));
    s.clouds = lerp(s.clouds, vClouds, k);
    s.atmosphere = lerp(s.atmosphere, vAtmo, 1 - Math.exp(-5.0 * dt));
    s.gravityMissing = lerp(s.gravityMissing, 1.0 - vGrav, k);
    s.moonMissing = lerp(s.moonMissing, 1.0 - vMoon, k);
    s.coldMissing = lerp(s.coldMissing, 1.0 - vCold, k);
    s.cityLights = lerp(s.cityLights, vCities * vPower * (0.35 + 0.65 * vMoney), k);
    s.desert = lerp(s.desert, desertTarget, 1 - Math.exp(-2.2 * dt));
    s.missiles = lerp(s.missiles, missileTarget, 1 - Math.exp(-3.4 * dt));
    s.peaceGlow = lerp(s.peaceGlow, clamp(peaceTarget - instability, 0, 1), k);
    s.marsLandings = lerp(s.marsLandings, marsLandTarget, k);
    s.marsCities = lerp(s.marsCities, marsCityTarget, 1 - Math.exp(-2.5 * dt));
    s.customTint = lerp(s.customTint, customTarget, k);

    this.pulses.shake = Math.max(0, this.pulses.shake - dt * 2.1);
    this.pulses.shockwave = Math.max(0, this.pulses.shockwave - dt * 0.58);
    this.pulses.chroma = Math.max(0, this.pulses.chroma - dt * 1.9);

    // Live population readout
    if (this.planet === 'mars') {
      const targetPop =
        this.timeNorm < 0.35
          ? 0
          : this.timeNorm < 0.62
            ? Math.round(lerp(120, 4200, (this.timeNorm - 0.35) / 0.27))
            : this.timeNorm < 0.85
              ? Math.round(lerp(4200, 12400000, (this.timeNorm - 0.62) / 0.23))
              : Math.round(lerp(12400000, 680000000, (this.timeNorm - 0.85) / 0.15));
      this.population = Math.round(lerp(this.population, targetPop, 1 - Math.exp(-4.0 * dt)));
    } else {
      const loss =
        s.oceanDrain * (0.38 + s.desert * 0.48) +
        (1.0 - s.atmosphere) * 0.92 +
        s.gravityMissing * 0.85 +
        s.missiles * (0.28 + this.timeNorm * 0.45) +
        (1.0 - vCities) * 0.62 +
        (1.0 - vPower) * 0.24 +
        s.coldMissing * 0.42;
      const targetPop = Math.round(BASE_EARTH_POP * clamp(1.0 - loss, 0, 1.04));
      this.population = Math.round(lerp(this.population, targetPop, 1 - Math.exp(-2.8 * dt)));
    }

    this.stability = clamp(1.0 - instability * 0.65 - s.oceanDrain * 0.35 - (1.0 - s.atmosphere) * 0.55, 0, 1);

    return {
      planet: this.planet,
      timeNorm: this.timeNorm,
      timeLabel: getTimeLabel(this.timeNorm),
      headline: this.headline,
      population: this.population,
      stability: this.stability,
      simTime: this.simTime,
      smooth: s,
      pulses: this.pulses
    };
  }
}
