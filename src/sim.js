/**
 * NO MORE v3 — Decoupled Layered Reality, Disasters & Combo Engine.
 * Zero Three.js or DOM imports.
 */

export const BASE_EARTH_POP = 8100000000;

export const EXPLORER_CITIES = [
  { id: 'tokyo', name: 'Tokyo', lat: 35.6762, lng: 139.6503 },
  { id: 'new-york', name: 'New York', lat: 40.7128, lng: -74.006 },
  { id: 'london', name: 'London', lat: 51.5072, lng: -0.1276 },
  { id: 'paris', name: 'Paris', lat: 48.8566, lng: 2.3522 },
  { id: 'dubai', name: 'Dubai', lat: 25.2048, lng: 55.2708 },
  { id: 'mumbai', name: 'Mumbai', lat: 19.076, lng: 72.8777 },
  { id: 'chennai', name: 'Chennai', lat: 13.05, lng: 80.2824 },
  { id: 'trichy', name: 'Tiruchirappalli', lat: 10.7905, lng: 78.7047 },
  { id: 'sydney', name: 'Sydney', lat: -33.8688, lng: 151.2093 },
  { id: 'cairo', name: 'Cairo', lat: 30.0444, lng: 31.2357 }
];

// Reordered: PHYSICAL REALITY at the VERY TOP
export const LAYER_GROUPS = [
  { id: 'physical', label: 'PHYSICAL REALITY', collapsible: false },
  { id: 'disasters', label: 'DISASTERS & CATACLYSMS', collapsible: false },
  { id: 'emotions', label: 'CONCEPTS & EMOTIONS', collapsible: false },
  { id: 'people', label: 'PEOPLE', collapsible: true },
  { id: 'custom', label: 'CUSTOM LAYERS', collapsible: false }
];

export const DEFAULT_LAYERS = [
  // 1. PHYSICAL REALITY (top)
  { id: 'oceans', label: 'OCEANS', group: 'physical', icon: '≈', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Oceans drained. Mid-Atlantic Ridge exposed.' },
  { id: 'clouds', label: 'CLOUDS', group: 'physical', icon: '☁', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Cloud deck cleared. Bare continents exposed.' },
  { id: 'atmosphere', label: 'ATMOSPHERE', group: 'physical', icon: '○', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Atmosphere stripped. Sky snaps pitch black.' },
  { id: 'gravity', label: 'GRAVITY', group: 'physical', icon: '↓', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Gravity weakened. Debris peels into orbit.' },
  { id: 'moon', label: 'THE MOON', group: 'physical', icon: '◐', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Moon fractured. Axial wobble initiated.' },
  { id: 'cold', label: 'THE COLD', group: 'physical', icon: '❄', defaultOn: true, defaultOpacity: 1.0, deleteText: 'The Cold deleted. Polar caps flash-melt.' },
  { id: 'rotation', label: 'ROTATION', group: 'physical', icon: '⟳', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Rotation locked. Day burns, night freezes.' },
  { id: 'magnetosphere', label: 'MAGNETIC FIELD', group: 'physical', icon: '⌘', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Magnetic field collapsed. Auroras engulf the sky.' },

  // 2. DISASTERS & CATACLYSMS (trigger ON to unleash)
  { id: 'asteroid', label: 'ASTEROID IMPACT', group: 'disasters', isDisaster: true, icon: '☄', defaultOn: false, defaultOpacity: 1.0, triggerText: 'Asteroid impact detected. Ejecta & shockwave expanding.' },
  { id: 'solar-flare', label: 'SOLAR FLARE / CME', group: 'disasters', isDisaster: true, icon: '✷', defaultOn: false, defaultOpacity: 1.0, triggerText: 'Solar flare hitting magnetosphere. Auroras blinding.' },
  { id: 'supervolcano', label: 'SUPERVOLCANO', group: 'disasters', isDisaster: true, icon: '▲', defaultOn: false, defaultOpacity: 1.0, triggerText: 'Supervolcano erupted. Global ash plume spreading.' },
  { id: 'megatsunami', label: 'MEGATSUNAMI', group: 'disasters', isDisaster: true, icon: '〰', defaultOn: false, defaultOpacity: 1.0, triggerText: 'Megatsunami ripple radiating across the oceans.' },
  { id: 'ice-age', label: 'ICE AGE', group: 'disasters', isDisaster: true, icon: '✧', defaultOn: false, defaultOpacity: 1.0, triggerText: 'Runaway Ice Age. Polar sheets surging toward equator.' },
  { id: 'mag-reversal', label: 'MAGNETIC REVERSAL', group: 'disasters', isDisaster: true, icon: '⇄', defaultOn: false, defaultOpacity: 1.0, triggerText: 'Poles flipping. Compass & auroral fields chaotic.' },
  { id: 'emp-blackout', label: 'EMP BLACKOUT', group: 'disasters', isDisaster: true, icon: '⊘', defaultOn: false, defaultOpacity: 1.0, triggerText: 'EMP wave swept the globe. Night cities dark.' },
  { id: 'oxygen-collapse', label: 'OXYGEN COLLAPSE', group: 'disasters', isDisaster: true, icon: '◌', defaultOn: false, defaultOpacity: 1.0, triggerText: 'Oxygen plummeting. Amber haze envelops the biosphere.' },

  // 3. CONCEPTS & EMOTIONS
  { id: 'hatred', label: 'HATRED', group: 'emotions', negative: true, icon: '✦', defaultOn: true, defaultOpacity: 0.35, deleteText: 'Hatred erased. Global hostility plunges toward calm.' },
  { id: 'hope', label: 'HOPE', group: 'emotions', icon: '✧', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Hope deleted. Strategic restraint collapses.' },
  { id: 'jealousy', label: 'JEALOUSY', group: 'emotions', negative: true, icon: '◇', defaultOn: true, defaultOpacity: 0.4, deleteText: 'Jealousy deleted. Rivalry dissipates across nations.' },
  { id: 'love', label: 'LOVE', group: 'emotions', icon: '♡', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Love deleted. Escalation spirals in minutes.' },
  { id: 'shame', label: 'SHAME', group: 'emotions', icon: '◌', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Shame deleted. Unchecked ambition accelerates.' },
  { id: 'fear', label: 'FEAR', group: 'emotions', icon: '△', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Fear deleted. Deterrence fails across borders.' },
  { id: 'greed', label: 'GREED', group: 'emotions', negative: true, icon: '◆', defaultOn: true, defaultOpacity: 0.45, deleteText: 'Greed deleted. Ecological recovery begins.' },

  // 4. PEOPLE (collapsible folder)
  { id: 'cities', label: 'CITIES', group: 'people', icon: '▦', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Cities removed. Urban light corridors vanish.' },
  { id: 'money', label: 'MONEY', group: 'people', icon: '◎', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Money deleted. Global trade stalls into quiet.' },
  { id: 'power', label: 'POWER GRIDS', group: 'people', icon: '⚡', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Power grids offline. Night hemispheres go dark.' },
  { id: 'borders', label: 'BORDERS', group: 'people', icon: '⊞', defaultOn: true, defaultOpacity: 1.0, deleteText: 'Borders erased. Continental divisions dissolve.' }
];

export const COMBO_CHAINS = [
  { id: 'tsunami-extinction', title: 'Mega-Tsunami Extinction', test: (s) => s.isDisasterOn('asteroid') && s.isLayerOn('oceans') },
  { id: 'dark-age-reset', title: 'Dark Age Reset', test: (s) => s.isDisasterOn('emp-blackout') && s.getLayerValue('hatred') > 0.6 },
  { id: 'scorched-horizon', title: 'Scorched Horizon', test: (s) => s.isDisasterOn('solar-flare') && !s.isLayerOn('atmosphere') },
  { id: 'snowball-ash', title: 'Snowball Ash Winter', test: (s) => s.isDisasterOn('supervolcano') && s.isDisasterOn('ice-age') },
  { id: 'blind-planet', title: 'Blind Planet', test: (s) => s.isDisasterOn('mag-reversal') && s.isDisasterOn('emp-blackout') },
  { id: 'silent-suffocation', title: 'Silent Suffocation', test: (s) => s.isDisasterOn('oxygen-collapse') && !s.isLayerOn('clouds') },
  { id: 'tidal-lock-hell', title: 'Tidal Lock Cataclysm', test: (s) => !s.isLayerOn('moon') && !s.isLayerOn('rotation') },
  { id: 'desert-void', title: 'Arid Void', test: (s) => !s.isLayerOn('oceans') && !s.isLayerOn('atmosphere') }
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

export const LAYER_INFO = {
  oceans: 'Earth loses 97% of its water and heat buffer. Exposed abyssal trenches and the Mid-Atlantic Ridge turn into arid salt flats within decades, triggering global dust storms and extreme daytime temperature swings.',
  clouds: 'Without reflective cloud cover, Earth absorbs dramatically more solar radiation while rainfall halts completely. Continents bake under relentless clear skies until rivers and crops dry out.',
  atmosphere: 'Surface air pressure drops to vacuum in seconds. The blue sky snaps pitch black, oceans boil into space, and unfiltered solar radiation scorches the bare crust.',
  gravity: 'Binding force weakens, letting oceans, loose soil, and urban debris peel away along curved escape arcs. Earth sheds its protective air shell into a drifting planetary ring.',
  moon: 'Tidal cycles collapse and Earth’s axial tilt begins oscillating chaotically over geological time. Coastal ecosystems unravel and seasons swing wildly between hemispheres.',
  cold: 'Polar ice caps flash-melt and high-latitude permafrost releases trapped heat. Sea levels surge while crimson thermal anomalies ripple across equatorial continents.',
  rotation: 'The day/night terminator locks permanently in place. One hemisphere bakes into fractured magma deserts while the opposite side freezes beneath crystalline ice sheets.',
  magnetosphere: 'Solar wind strikes the upper atmosphere directly without shielding. Blinding emerald and electric-blue auroras engulf non-polar latitudes as satellites and radio grids fail.',
  asteroid: 'A hypervelocity impactor tears through the atmosphere in seconds, carving a glowing thermal crater. Global ejecta plumes dim sunlight for years across every continent.',
  'solar-flare': 'A massive coronal mass ejection slams into Earth’s magnetic field. Violet-emerald auroras sweep toward the equator while high-voltage transformers overload.',
  supervolcano: 'Continental magma chambers erupt simultaneously, blanketing skies in dense volcanic ash. Global sunlight dims sharply, triggering a severe multi-year volcanic winter.',
  megatsunami: 'Multiple concentric wave crests race outward across ocean basins at jetliner speeds. Low-lying megacities and coastal plains are flooded in minutes.',
  'ice-age': 'Runaway ice-albedo feedback accelerates polar glaciation toward the equator. Reflecting more sunlight cools oceans further until continents sit beneath towering glaciers.',
  'mag-reversal': 'Earth’s dipole field weakens and fragments as magnetic poles swap hemispheres. Auroral bands migrate erratically across mid-latitudes and navigation systems scramble.',
  'emp-blackout': 'An electromagnetic shockwave cascades across urban corridors sector by sector. Night-side city lights, telecoms, and power grids drop dark simultaneously.',
  'oxygen-collapse': 'Atmospheric oxygen plummets below breathable levels while amber dust haze envelops the biosphere. Combustion halts and complex surface life rapidly collapses.',
  hatred: 'Deleting hatred removes the primary driver of conflict escalation. Global hostility subsides into cooperative calm, stabilizing trade routes and urban corridors.',
  hope: 'Without collective optimism, long-term restraint and diplomacy fracture. Nations shift toward short-term survival postures, triggering rapid geopolitical destabilization.',
  jealousy: 'Removing rivalry dissolves zero-sum competition across nations and markets. Resources redistribute more smoothly and global tension fades.',
  love: 'Erasing empathy and attachment collapses deterrence and social trust within minutes. Escalation spirals globally into ballistic launches and fractured cities.',
  shame: 'Without moral or social accountability, unchecked ambition accelerates recklessly. Guardrails break down across borders, sparking unpredictable flare-ups.',
  fear: 'Deleting fear removes caution and strategic deterrence alike. High-energy conflict and risky border breakdowns cascade simultaneously.',
  greed: 'Erasing excess extraction relieves pressure on ecosystems and cities. Energy consumption balances and planetary stability climbs steadily.',
  cities: 'Urban infrastructure vanishes instantly across continents. Night-side golden light corridors go dark as humanity returns to dispersed rural settlements.',
  money: 'Global markets and currency networks freeze overnight. Industrial supply chains pause and city lights dim sharply to essential services.',
  power: 'Continental electrical grids drop offline together. The dark hemisphere turns pitch black within seconds until backup generation recovers.',
  borders: 'Artificial geopolitical lines dissolve into unified continental regions. Trade and migration flow freely without territorial friction.'
};

export function getLayerInfo(layer) {
  if (!layer) return 'Select any layer to see what happens physically or socially when it is removed or triggered.';
  if (LAYER_INFO[layer.id]) return LAYER_INFO[layer.id];
  return `Removing ${layer.label} disrupts the hidden balance holding modern civilization together. Expect cascading behavioral shifts and unexpected adaptation across cities worldwide.`;
}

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
    this.planet = 'earth';
    this.layers = [];
    this.selectedLayerId = 'oceans';
    this.peopleExpanded = true;

    this.timeNorm = 0.0;
    this.timePlaying = false;
    this.timePlayTarget = 0.0;
    this.simTime = 0;

    this.headline = 'Toggle any layer or trigger a disaster.';
    this.population = BASE_EARTH_POP;
    this.stability = 1.0;
    this.activeCombo = null;
    this.seenCombos = new Set();

    this.smooth = {
      oceanDrain: 0,
      clouds: 1,
      atmosphere: 1,
      gravityMissing: 0,
      moonMissing: 0,
      coldMissing: 0,
      rotationLocked: 0,
      magnetoMissing: 0,
      cityLights: 1,
      desert: 0,
      missiles: 0,
      peaceGlow: 0,
      marsLandings: 0,
      marsCities: 0,
      // New disasters
      asteroid: 0,
      solarFlare: 0,
      supervolcano: 0,
      megatsunami: 0,
      iceAge: 0,
      magReversal: 0,
      empBlackout: 0,
      oxygenCollapse: 0,
      chaosLevel: 0,
      empWave: 0
    };

    this.pulses = {
      shake: 0,
      shockwave: 0,
      chroma: 0,
      impactFlash: 0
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
      isDisaster: Boolean(d.isDisaster),
      negative: Boolean(d.negative),
      icon: d.icon,
      visible: d.defaultOn,
      opacity: d.defaultOpacity,
      deleteText: d.deleteText || '',
      triggerText: d.triggerText || '',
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
    this._checkCombos();
    this.callbacks.onStateChange?.('undo');
    return true;
  }

  getLayer(id) {
    return this.layers.find((l) => l.id === id) || null;
  }

  isLayerOn(id) {
    return Boolean(this.getLayer(id)?.visible);
  }

  isDisasterOn(id) {
    const l = this.getLayer(id);
    return Boolean(l && l.isDisaster && l.visible);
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

    if (layer.isDisaster) {
      if (layer.visible) {
        this.headline = layer.triggerText;
        this.pulses.shake = Math.min(1.4, this.pulses.shake + (id === 'asteroid' ? 1.25 : 0.6));
        this.pulses.chroma = Math.min(0.9, this.pulses.chroma + (id === 'solar-flare' || id === 'emp-blackout' ? 0.75 : 0.45));
        this.pulses.shockwave = id === 'asteroid' || id === 'megatsunami' || id === 'emp-blackout' ? 1.0 : 0.7;
        if (id === 'asteroid') this.pulses.impactFlash = 1.0;
        if (id === 'ice-age' && this.timeNorm < 0.25) this._startTimeLapse(0.65);
        this.callbacks.onAction?.(id, 'disaster', layer);
      } else {
        this.headline = `${layer.label} halted.`;
        this.callbacks.onAction?.(id, 'restore', layer);
      }
    } else if (!layer.visible) {
      this.headline = layer.deleteText;
      this.pulses.shake = Math.min(1.2, this.pulses.shake + (id === 'moon' ? 0.9 : id === 'oceans' ? 0.5 : 0.4));
      this.pulses.chroma = Math.min(0.85, this.pulses.chroma + 0.45);
      if (id === 'love' || id === 'hope' || id === 'moon' || id === 'atmosphere') this.pulses.shockwave = 1.0;
      if ((id === 'love' || id === 'hope') && this.timeNorm < 0.12) this._startTimeLapse(0.29);
      else if (id === 'oceans' && this.timeNorm < 0.2) this._startTimeLapse(0.65);
      this.callbacks.onAction?.(id, 'delete', layer);
    } else {
      this.headline = `${layer.label} restored.`;
      this.callbacks.onAction?.(id, 'restore', layer);
    }

    this._checkCombos();
    this.callbacks.onStateChange?.('toggle');
    return layer.visible;
  }

  _checkCombos() {
    let matched = null;
    for (const c of COMBO_CHAINS) {
      if (c.test(this)) {
        matched = c;
        break;
      }
    }
    this.activeCombo = matched;
    if (matched && !this.seenCombos.has(matched.id)) {
      this.seenCombos.add(matched.id);
      this.headline = `COMBO · ${matched.title.toUpperCase()}`;
      this.callbacks.onCombo?.(matched);
    }
  }

  getActiveExplorerStatus() {
    if (this.activeCombo) return { text: this.activeCombo.title, level: 'crit' };
    if (this.isDisasterOn('emp-blackout')) return { text: 'EMP Blackout Active', level: 'crit' };
    if (this.isDisasterOn('asteroid')) return { text: 'Asteroid Impact Warning', level: 'crit' };
    if (this.isDisasterOn('megatsunami')) return { text: 'Megatsunami Surge', level: 'crit' };
    if (this.isDisasterOn('ice-age')) return { text: 'Ice Age Advancing', level: 'warn' };
    if (this.isDisasterOn('supervolcano')) return { text: 'Supervolcano Ash Fall', level: 'warn' };
    if (this.isDisasterOn('oxygen-collapse')) return { text: 'Oxygen Collapse Alert', level: 'crit' };
    if (!this.isLayerOn('oceans')) return { text: 'Oceans Drained', level: 'warn' };
    if (!this.isLayerOn('gravity')) return { text: 'Gravity Disabled', level: 'crit' };
    const grav = this.getLayer('gravity');
    if (grav && grav.visible && grav.opacity < 0.99) {
      return { text: `Gravity: ${Math.round(grav.opacity * 100)}% — Low-G Alert`, level: 'warn' };
    }
    if (!this.isLayerOn('atmosphere')) return { text: 'Atmosphere Stripped', level: 'crit' };
    return { text: `Stability ${Math.round(this.stability * 100)}% — Nominal`, level: 'ok' };
  }

  setLayerOpacity(id, opacity) {
    const layer = this.getLayer(id);
    if (!layer) return;
    layer.opacity = clamp(opacity, 0, 1);
    if (layer.opacity > 0.01 && !layer.visible && !layer.isDisaster) layer.visible = true;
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
      isDisaster: false,
      icon: '◈',
      visible: false,
      opacity: 1.0,
      deleteText: outcome,
      isCustom: true
    };
    this.layers.push(layer);
    this.selectedLayerId = id;
    this.headline = outcome;
    this.pulses.shockwave = 0.85;
    this.pulses.chroma = 0.35;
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
    if (layer.isCustom && !layer.visible) this.removeCustomLayer(layer.id);
    else this.toggleLayer(layer.id);
  }

  setPlanet(planet) {
    const next = planet === 'mars' ? 'mars' : 'earth';
    if (next === this.planet) return;
    this.pushHistory();
    this.planet = next;
    this.pulses.chroma = 0.3;
    if (next === 'mars') {
      this.headline = 'Multi-planetary shift initiated. Mars locked.';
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
      this.pulses.shake = 0.85;
      this.callbacks.onAction?.('love', 'delete');
    } else if (presetId === 'drain-oceans') {
      this._resetLayers(false);
      this.planet = 'earth';
      this.getLayer('oceans').visible = false;
      this.timeNorm = 0.1;
      this._startTimeLapse(0.65);
      this.headline = 'Oceans drained. Mid-Atlantic Ridge & trenches exposed.';
      this.pulses.shake = 0.5;
      this.callbacks.onAction?.('oceans', 'delete');
    } else if (presetId === 'go-mars') {
      this.planet = 'mars';
      this.timeNorm = 0.35;
      this._startTimeLapse(0.84);
      this.headline = 'Humanity migrates. Mars glows with new cities.';
      this.pulses.chroma = 0.35;
      this.callbacks.onAction?.('mars', 'planet');
    } else if (presetId === 'peace-mode') {
      this._resetLayers(false);
      this.planet = 'earth';
      ['hatred', 'jealousy', 'fear', 'greed'].forEach((id) => {
        const l = this.getLayer(id);
        if (l) l.visible = false;
      });
      this.timeNorm = 0.65;
      this.headline = 'Peace Mode active. Earth thrives cleanly.';
      this.callbacks.onAction?.('peace', 'restore');
    }
    this._checkCombos();
    this.callbacks.onStateChange?.('preset');
  }

  restore() {
    this.pushHistory();
    this._resetLayers(false);
    this.planet = 'earth';
    this.timeNorm = 0.0;
    this.timePlaying = false;
    this.population = BASE_EARTH_POP;
    this.stability = 1.0;
    this.activeCombo = null;
    this.seenCombos.clear();
    this.headline = 'All layers restored. Earth nominal.';
    this.pulses.shake = 0.16;
    this.pulses.shockwave = 0;
    this.pulses.chroma = 0.18;
    this.pulses.impactFlash = 0;
    Object.keys(this.smooth).forEach((k) => {
      this.smooth[k] = k === 'clouds' || k === 'atmosphere' || k === 'cityLights' ? 1 : 0;
    });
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
        this.timeNorm = clamp(this.timeNorm + diff * Math.min(1, dt * 1.15) + Math.sign(diff) * dt * 0.028, 0, 1);
      }
    }

    const vOceans = this.getLayerValue('oceans');
    const vClouds = this.getLayerValue('clouds');
    const vAtmo = this.getLayerValue('atmosphere');
    const vGrav = this.getLayerValue('gravity');
    const vMoon = this.getLayerValue('moon');
    const vCold = this.getLayerValue('cold');
    const vRot = this.getLayerValue('rotation');
    const vMag = this.getLayerValue('magnetosphere');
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

    // Disasters (default OFF -> visible = ON)
    const dAsteroid = this.getLayerValue('asteroid');
    const dFlare = this.getLayerValue('solar-flare');
    const dVolcano = this.getLayerValue('supervolcano');
    const dTsunami = this.getLayerValue('megatsunami');
    const dIce = this.getLayerValue('ice-age');
    const dReversal = this.getLayerValue('mag-reversal');
    const dEmp = this.getLayerValue('emp-blackout');
    const dOxygen = this.getLayerValue('oxygen-collapse');

    const oceanDrainTarget = clamp(1.0 - vOceans, 0, 1);
    const desertTarget = oceanDrainTarget * clamp((this.timeNorm - 0.35) / 0.55, 0, 1);

    const instability =
      (1.0 - vHope) * 0.55 +
      (1.0 - vLove) * 0.6 +
      (1.0 - vFear) * (1.0 - vBorders) * 0.55 +
      vHatred * 0.45 * (1.0 - vLove * 0.4);
    const missileWindow = this.timeNorm < 0.52 ? 1.0 : clamp(1.0 - (this.timeNorm - 0.52) / 0.25, 0, 1);
    const missileTarget = this.planet === 'earth' ? clamp((instability - 0.42) * 1.85, 0, 1) * (0.35 + 0.65 * missileWindow) : 0;

    const peaceTarget = (1.0 - vHatred) * 0.35 + (1.0 - vJealousy) * 0.25 + (1.0 - vGreed) * 0.25 + vLove * 0.15;
    const marsActive = this.planet === 'mars' ? 1.0 : 0.0;

    const s = this.smooth;
    const k = 1 - Math.exp(-3.2 * dt);
    s.oceanDrain = lerp(s.oceanDrain, oceanDrainTarget, 1 - Math.exp(-1.9 * dt));
    s.clouds = lerp(s.clouds, vClouds * (1.0 - dOxygen * 0.25), k);
    s.atmosphere = lerp(s.atmosphere, clamp(vAtmo * (1.0 - dFlare * 0.32), 0, 1), 1 - Math.exp(-4.8 * dt));
    s.gravityMissing = lerp(s.gravityMissing, 1.0 - vGrav, k);
    s.moonMissing = lerp(s.moonMissing, 1.0 - vMoon, k);
    s.coldMissing = lerp(s.coldMissing, 1.0 - vCold, k);
    s.rotationLocked = lerp(s.rotationLocked, 1.0 - vRot, k);
    s.magnetoMissing = lerp(s.magnetoMissing, clamp((1.0 - vMag) + dFlare * 0.85 + dReversal * 0.85, 0, 1), k);
    s.cityLights = lerp(s.cityLights, vCities * vPower * (0.35 + 0.65 * vMoney) * (1.0 - dEmp * 0.98), 1 - Math.exp(-4.2 * dt));
    s.desert = lerp(s.desert, desertTarget, 1 - Math.exp(-2.2 * dt));
    s.missiles = lerp(s.missiles, missileTarget, 1 - Math.exp(-3.4 * dt));
    s.peaceGlow = lerp(s.peaceGlow, clamp(peaceTarget - instability, 0, 1), k);
    s.marsLandings = lerp(s.marsLandings, marsActive * clamp((this.timeNorm - 0.22) / 0.32, 0, 1), k);
    s.marsCities = lerp(s.marsCities, marsActive * clamp((this.timeNorm - 0.54) / 0.38, 0, 1), 1 - Math.exp(-2.5 * dt));

    s.asteroid = lerp(s.asteroid, dAsteroid, k);
    s.solarFlare = lerp(s.solarFlare, dFlare, k);
    s.supervolcano = lerp(s.supervolcano, dVolcano, 1 - Math.exp(-2.0 * dt));
    s.megatsunami = lerp(s.megatsunami, dTsunami, k);
    s.iceAge = lerp(s.iceAge, dIce, 1 - Math.exp(-1.6 * dt));
    s.magReversal = lerp(s.magReversal, dReversal, k);
    s.empBlackout = lerp(s.empBlackout, dEmp, 1 - Math.exp(-4.5 * dt));
    s.oxygenCollapse = lerp(s.oxygenCollapse, dOxygen, 1 - Math.exp(-2.2 * dt));
    const vShame = this.getLayerValue('shame');
    const chaosTarget = clamp((1.0 - vFear) * 0.6 + (1.0 - vShame) * 0.48, 0, 1);
    s.chaosLevel = lerp(s.chaosLevel, chaosTarget, k);
    s.empWave = dEmp > 0.05 ? Math.min(2.4, s.empWave + dt * 1.15) : 0;

    this.pulses.shake = Math.max(0, this.pulses.shake - dt * 2.1);
    this.pulses.shockwave = Math.max(0, this.pulses.shockwave - dt * 0.8);
    this.pulses.chroma = Math.max(0, this.pulses.chroma - dt * 1.9);
    this.pulses.impactFlash = Math.max(0, this.pulses.impactFlash - dt * 1.4);

    // Live population & stability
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
      this.stability = clamp(0.65 + s.marsCities * 0.35, 0, 1);
    } else {
      const loss =
        s.oceanDrain * (0.38 + s.desert * 0.48) +
        (1.0 - vAtmo) * 0.92 +
        s.gravityMissing * 0.85 +
        s.rotationLocked * 0.52 +
        s.missiles * (0.28 + this.timeNorm * 0.45) +
        s.asteroid * 0.72 +
        s.solarFlare * 0.42 +
        s.supervolcano * 0.55 +
        s.megatsunami * 0.35 +
        s.iceAge * 0.44 +
        s.empBlackout * 0.28 +
        s.oxygenCollapse * 0.88 +
        (1.0 - vCities) * 0.62 +
        (1.0 - vPower) * 0.24 +
        s.coldMissing * 0.42;
      const targetPop = Math.round(BASE_EARTH_POP * clamp(1.0 - loss, 0, 1.04));
      this.population = Math.round(lerp(this.population, targetPop, 1 - Math.exp(-2.8 * dt)));
      this.stability = clamp(1.0 - loss * 0.92, 0, 1);
    }

    return {
      planet: this.planet,
      timeNorm: this.timeNorm,
      timeLabel: getTimeLabel(this.timeNorm),
      headline: this.headline,
      population: this.population,
      stability: this.stability,
      activeCombo: this.activeCombo,
      simTime: this.simTime,
      smooth: s,
      pulses: this.pulses
    };
  }
}
