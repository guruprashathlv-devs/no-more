/**
 * NO MORE v7 — Entry Point
 * - Unified Seamless 3-Stage Zoom (Orbit -> 3D Tiles/MapLibre -> Inline Street View)
 * - Auto-Rotate Play/Pause (button + Space; drag pauses cleanly)
 * - LIVE / DAY / NIGHT real-time UTC lighting toggle
 * - Collapsible PRESENT DAY text (Slider-Only mode) + Glowing Rocket Info Capsule
 * - Performance Popover: AUTO / LOW / BALANCED / ULTRA + 30 / 60 / MAX FPS cap + Live FPS badge
 * - Closeable × Layers Panel (defaults closed < 1024px)
 * - Throttled ~10 Hz dirty-checked HUD updates & pause on hidden tab / opaque Stage 2–3
 */

import { EXPLORER_CITIES, LAYER_GROUPS, RealitySim, getLayerInfo } from './sim.js';
import { PlanetScene, detectQualityTier } from './scene.js';
import { AudioEngine } from './audio.js';
import { SeamlessZoomPipeline } from './zoomPipeline.js';

const el = (id) => document.getElementById(id);

const canvasRoot = el('canvas-root');
const stage2Root = el('stage2-root');
const stage3Root = el('stage3-root');
const disasterTint = el('disaster-tint');
const mapAttribution = el('map-attribution');

const btnEarth = el('btn-planet-earth');
const btnMars = el('btn-planet-mars');
const btnSpin = el('btn-spin-toggle');
const iconSpinPause = el('icon-spin-pause');
const iconSpinPlay = el('icon-spin-play');
const altBadge = el('alt-badge');
const btnMapMode = el('btn-map-mode');
const btnBackToSky = el('btn-back-to-sky');
const searchForm = el('place-search-form');
const searchInput = el('place-search-input');

const btnQuality = el('btn-quality');
const qualityLabel = el('quality-label');
const perfPopover = el('perf-popover');
const chkFpsCounter = el('chk-fps-counter');
const fpsBadge = el('fps-badge');

const btnSnapshot = el('btn-snapshot');
const btnMute = el('btn-mute');
const iconSoundOn = el('icon-sound-on');
const iconSoundOff = el('icon-sound-off');
const btnRestore = el('btn-restore');

const heroReadout = el('hero-readout');
const btnCollapseHero = el('btn-collapse-hero');
const btnExpandHero = el('btn-expand-hero');
const infoPopover = el('info-popover');
const infoPopoverTitle = el('info-popover-title');
const infoPopoverBody = el('info-popover-body');
const btnLayerInfo = el('btn-layer-info');

const timeLabelEl = el('time-label');
const headlineEl = el('headline-text');
const comboBadge = el('combo-badge');
const healthBar = el('health-bar');
const healthBarWrap = el('health-bar-wrap');
const timelineSlider = el('timeline-slider');
const btnDiveCity = el('btn-dive-city');

const layersPanel = el('layers-panel');
const btnCloseLayers = el('btn-close-layers');
const btnReopenLayers = el('btn-reopen-layers');
const sheetHandle = el('sheet-handle');
const popCounter = el('pop-counter');
const fxBar = el('fx-bar');
const fxLayerName = el('fx-layer-name');
const fxVal = el('fx-val');
const fxSlider = el('fx-slider');
const layersList = el('layers-list');
const customForm = el('custom-layer-form');
const customInput = el('custom-layer-input');
const btnFx = el('btn-fx');
const btnAddLayer = el('btn-add-layer');
const btnTrash = el('btn-trash');

const btnUndo = el('btn-undo');
const btnZoomIn = el('btn-zoom-in');
const btnZoomOut = el('btn-zoom-out');

const EYE_ON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

const audio = new AudioEngine();
let scene = null;
let isHidden = document.hidden;
let stageState = { stage: 1, pauseGlobe: false };
let qualityPref = 'auto';
let fpsCap = 60; // 0 = MAX unlocked, 30, or 60
let showFps = false;

function syncSpinButton(spinning) {
  btnSpin.setAttribute('aria-pressed', String(spinning));
  btnSpin.setAttribute('aria-label', spinning ? 'Pause auto-rotation' : 'Resume auto-rotation');
  iconSpinPause.classList.toggle('is-hidden', !spinning);
  iconSpinPlay.classList.toggle('is-hidden', spinning);
}

function setLayersOpen(open) {
  layersPanel.classList.toggle('is-closed', !open);
  btnReopenLayers.classList.toggle('is-hidden', open);
  document.body.classList.toggle('layers-are-closed', !open);
}

function formatAltitude(km) {
  if (km >= 1000) return `${Math.round(km).toLocaleString()} km`;
  if (km >= 10) return `${km.toFixed(1)} km`;
  if (km >= 1) return `${km.toFixed(2)} km`;
  return `${Math.max(1, Math.round(km * 1000))} m`;
}

function diveToCity(city = EXPLORER_CITIES[0], targetAltKm = 12) {
  if (sim.planet !== 'earth') sim.setPlanet('earth');
  scene.flyToLatLng(city.lat, city.lng, targetAltKm);
  headlineEl.textContent = `Diving to ${city.name}. Scroll in for street altitude.`;
}

function pauseRenderLoop() {
  scene?.renderer.setAnimationLoop(null);
}

function resumeRenderLoop() {
  if (isHidden || !scene) return;
  lastTs = performance.now();
  scene.renderer.setAnimationLoop(frame);
}

function closeInfoPopover() {
  infoPopover.classList.add('is-hidden');
  btnLayerInfo.setAttribute('aria-expanded', 'false');
}

function closePerfPopover() {
  perfPopover.classList.add('is-hidden');
  btnQuality.setAttribute('aria-expanded', 'false');
}

const sim = new RealitySim({
  onAction: (id, action) => {
    if (action === 'delete' || action === 'disaster') {
      audio.playDelete(id);
      scene?.triggerShockwave(id === 'moon');
    } else if (action === 'restore') {
      audio.playRestore();
    } else if (action === 'planet') {
      audio.playEndingChime();
    }
  },
  onCombo: () => {
    audio.playEndingChime();
  },
  onStateChange: () => {
    renderLayersPanel();
    syncHeaderAndFx();
  }
});

scene = new PlanetScene(canvasRoot, {
  onAutoRotateChange: (spinning) => syncSpinButton(spinning),
  onCityDoubleClick: (city) => diveToCity(city, 12)
});

const zoomPipeline = new SeamlessZoomPipeline(
  stage2Root,
  stage3Root,
  disasterTint,
  mapAttribution,
  {
    crackMap: scene.procedural.crackMap,
    quality: scene.quality,
    onLocationChange: (lat, lng) => {
      scene.reticle.lat = lat;
      scene.reticle.lng = lng;
    }
  }
);

qualityLabel.textContent = scene.quality.toUpperCase();
syncSpinButton(scene.autoRotate);
setLayersOpen(window.innerWidth >= 1024);

// Forward wheel / two-finger pinch inside Stage 2 & Stage 3 so zooming never gets trapped
function handleStageWheel(e) {
  e.preventDefault();
  scene.adjustAltitudeByFactor(Math.exp(e.deltaY * 0.0022));
}
stage2Root.addEventListener('wheel', handleStageWheel, { passive: false });
stage3Root.addEventListener(
  'wheel',
  (e) => {
    if (e.deltaY > 0 || e.ctrlKey || !zoomPipeline.streetView) {
      e.preventDefault();
      scene.adjustAltitudeByFactor(Math.exp(e.deltaY * 0.0026));
    }
  },
  { passive: false }
);

const stagePointers = new Map();
let stagePinchDist = 0;
stage2Root.addEventListener('pointerdown', (e) => {
  stagePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (stagePointers.size === 2) {
    const pts = Array.from(stagePointers.values());
    stagePinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }
});
stage2Root.addEventListener('pointermove', (e) => {
  if (!stagePointers.has(e.pointerId)) return;
  stagePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (stagePointers.size === 2) {
    const pts = Array.from(stagePointers.values());
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (stagePinchDist > 0) {
      const ratio = stagePinchDist / Math.max(dist, 1);
      scene.adjustAltitudeByFactor(Math.pow(ratio, 2.2));
    }
    stagePinchDist = dist;
  }
});
const clearStagePtr = (e) => {
  stagePointers.delete(e.pointerId);
  if (stagePointers.size < 2) stagePinchDist = 0;
};
stage2Root.addEventListener('pointerup', clearStagePtr);
stage2Root.addEventListener('pointercancel', clearStagePtr);

function formatPop(planet, num) {
  return `${planet.toUpperCase()} · ${Math.max(0, Math.round(num)).toLocaleString()}`;
}

function syncHeaderAndFx() {
  btnEarth.classList.toggle('is-active', sim.planet === 'earth');
  btnMars.classList.toggle('is-active', sim.planet === 'mars');
  const sel = sim.getLayer(sim.selectedLayerId);
  if (sel) {
    fxLayerName.textContent = `${sel.label} · INTENSITY`;
    const activeVal = sel.visible ? sel.opacity : 0;
    fxSlider.value = String(activeVal);
    fxVal.textContent = `${Math.round(activeVal * 100)}%`;
    infoPopoverTitle.textContent = sel.isDisaster
      ? `${sel.label} · ${sel.visible ? 'ACTIVE' : 'OFF'}`
      : `${sel.label} · ${sel.visible ? 'PRESENT' : 'DELETED'}`;
    infoPopoverBody.textContent = getLayerInfo(sel);
  }
}

function renderLayersPanel() {
  layersList.innerHTML = '';

  LAYER_GROUPS.forEach((group) => {
    const items = sim.layers.filter((l) => l.group === group.id);
    if (group.id === 'custom' && items.length === 0) return;

    const head = document.createElement('button');
    head.type = 'button';
    head.className = `layer-group-head${group.collapsible ? ' is-collapsible' : ''}`;
    head.textContent = group.collapsible
      ? `${sim.peopleExpanded ? '▾' : '▸'}  ${group.label}`
      : group.label;
    if (group.collapsible) head.addEventListener('click', () => sim.togglePeopleFolder());
    layersList.appendChild(head);

    if (group.collapsible && !sim.peopleExpanded) return;

    items.forEach((layer) => {
      const isDisasterOn = layer.isDisaster && layer.visible;
      const isDeleted = !layer.isDisaster && !layer.visible;
      const row = document.createElement('div');
      row.className = `layer-row${layer.id === sim.selectedLayerId ? ' is-selected' : ''}${isDeleted ? ' is-deleted' : ''}${isDisasterOn ? ' is-disaster-active' : ''}${group.id === 'people' ? ' is-nested' : ''}`;

      const eye = document.createElement('button');
      eye.type = 'button';
      eye.className = `eye-btn${!layer.visible ? ' is-off' : ''}`;
      eye.setAttribute('aria-label', `Toggle ${layer.label}`);
      eye.innerHTML = layer.visible ? EYE_ON : EYE_OFF;
      eye.addEventListener('click', (e) => {
        e.stopPropagation();
        audio.unlock();
        sim.toggleLayer(layer.id);
      });

      const thumb = document.createElement('span');
      thumb.className = 'layer-thumb';
      thumb.textContent = layer.icon;

      const name = document.createElement('span');
      name.className = 'layer-name';
      name.textContent = layer.label;

      const pct = document.createElement('span');
      pct.className = 'layer-pct';
      pct.textContent = layer.isDisaster
        ? (layer.visible ? 'ACTIVE' : 'OFF')
        : (layer.visible ? `${Math.round(layer.opacity * 100)}%` : 'OFF');

      row.append(eye, thumb, name, pct);
      row.addEventListener('click', () => {
        if (layer.id === 'cities') diveToCity(EXPLORER_CITIES[0], 12);
        else sim.selectLayer(layer.id);
      });
      layersList.appendChild(row);
    });

    if (group.id === 'people') {
      const diveBtn = document.createElement('button');
      diveBtn.type = 'button';
      diveBtn.className = 'explore-inline-btn';
      diveBtn.textContent = 'DIVE INTO 3D CITIES / STREET VIEW';
      diveBtn.addEventListener('click', () => diveToCity(EXPLORER_CITIES[0], 12));
      layersList.appendChild(diveBtn);
    }
  });
}

renderLayersPanel();
syncHeaderAndFx();

// Planet & Spin controls
btnEarth.addEventListener('click', () => { audio.unlock(); sim.setPlanet('earth'); });
btnMars.addEventListener('click', () => { audio.unlock(); scene.returnToOrbit(); sim.setPlanet('mars'); });
btnSpin.addEventListener('click', () => scene.toggleAutoRotate());

// Back to Sky & Quick Place Search
btnBackToSky.addEventListener('click', () => scene.returnToOrbit());
btnMapMode.addEventListener('click', () => {
  const mode = zoomPipeline.toggleMapMode();
  btnMapMode.textContent = mode === 'hybrid' ? 'HYBRID' : 'MAP';
  btnMapMode.classList.toggle('is-vector', mode === 'vector');
});
btnDiveCity.addEventListener('click', () => diveToCity(EXPLORER_CITIES[0], 12));

searchInput.addEventListener('change', () => {
  const q = searchInput.value.trim().toLowerCase();
  if (!q) return;
  const hit = EXPLORER_CITIES.find((c) => c.name.toLowerCase() === q);
  if (hit) {
    audio.unlock();
    searchInput.blur();
    diveToCity(hit, 12);
  }
});

searchForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = searchInput.value.trim();
  if (!q) return;
  audio.unlock();
  const prevPlaceholder = searchInput.placeholder;
  searchInput.placeholder = 'Searching...';
  const hit = await zoomPipeline.searchPlace(q);
  searchInput.placeholder = prevPlaceholder;
  if (hit) {
    searchInput.blur();
    diveToCity(hit, 12);
  } else {
    headlineEl.textContent = `Could not find "${q}". Try Tokyo, Chennai, or lat, lng.`;
  }
});

// V7: Performance Settings Popover (AUTO / LOW / BALANCED / ULTRA + 30 / 60 / MAX FPS + Live FPS badge)
function applyQualityPreference(pref) {
  qualityPref = pref;
  const resolved = pref === 'auto' ? detectQualityTier(scene.renderer.getContext()) : pref;
  scene.applyQualityTier(resolved);
  zoomPipeline.setQuality(resolved);
  qualityLabel.textContent = pref === 'auto' ? `AUTO · ${resolved.toUpperCase()}` : resolved.toUpperCase();
  document.querySelectorAll('.perf-btn[data-tier]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.tier === pref);
  });
}

btnQuality.addEventListener('click', (e) => {
  e.stopPropagation();
  closeInfoPopover();
  const willOpen = perfPopover.classList.contains('is-hidden');
  perfPopover.classList.toggle('is-hidden', !willOpen);
  btnQuality.setAttribute('aria-expanded', String(willOpen));
});
perfPopover.addEventListener('click', (e) => e.stopPropagation());

document.querySelectorAll('.perf-btn[data-tier]').forEach((btn) => {
  btn.addEventListener('click', () => applyQualityPreference(btn.dataset.tier));
});
document.querySelectorAll('.perf-btn[data-fps]').forEach((btn) => {
  btn.addEventListener('click', () => {
    fpsCap = parseInt(btn.dataset.fps, 10) || 0;
    document.querySelectorAll('.perf-btn[data-fps]').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
    });
  });
});
chkFpsCounter.addEventListener('change', (e) => {
  showFps = e.target.checked;
  fpsBadge.classList.toggle('is-hidden', !showFps);
});

// Snapshot PNG export
btnSnapshot.addEventListener('click', () => {
  const url = scene.capturePNG();
  const a = document.createElement('a');
  a.href = url;
  a.download = `no-more-${sim.planet}-${Date.now()}.png`;
  a.click();
});

// Audio mute & Restore
btnMute.addEventListener('click', () => {
  const muted = audio.toggleMute();
  btnMute.setAttribute('aria-pressed', String(muted));
  iconSoundOn.classList.toggle('is-hidden', muted);
  iconSoundOff.classList.toggle('is-hidden', !muted);
});
btnRestore.addEventListener('click', () => { audio.unlock(); sim.restore(); scene.reset(); });

// Closeable / collapsible Layers panel
btnCloseLayers.addEventListener('click', () => setLayersOpen(false));
btnReopenLayers.addEventListener('click', () => setLayersOpen(true));
sheetHandle.addEventListener('click', () => setLayersOpen(layersPanel.classList.contains('is-closed')));

// fx intensity slider
btnFx.addEventListener('click', () => {
  const hidden = fxBar.classList.toggle('is-hidden');
  btnFx.classList.toggle('is-active', !hidden);
});
fxSlider.addEventListener('input', (e) => sim.setLayerOpacity(sim.selectedLayerId, parseFloat(e.target.value)));

// Custom layer creator (+)
btnAddLayer.addEventListener('click', () => {
  const hidden = customForm.classList.toggle('is-hidden');
  if (!hidden) customInput.focus();
});
customForm.addEventListener('submit', (e) => {
  e.preventDefault();
  audio.unlock();
  const created = sim.addCustomLayer(customInput.value);
  if (created) {
    customInput.value = '';
    customForm.classList.add('is-hidden');
  }
});
btnTrash.addEventListener('click', () => { audio.unlock(); sim.deleteSelected(); });
timelineSlider.addEventListener('input', (e) => sim.setTimeNorm(parseFloat(e.target.value)));

// Presets
document.querySelectorAll('.preset-chip[data-preset]').forEach((chip) => {
  chip.addEventListener('click', () => {
    audio.unlock();
    if (chip.dataset.preset === 'go-mars') scene.returnToOrbit();
    sim.applyPreset(chip.dataset.preset);
  });
});

// Editor toolbar pill
document.querySelectorAll('.tool-btn[data-tool]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tool-btn[data-tool]').forEach((b) => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    const tool = btn.dataset.tool;
    scene.setTool(tool);
    if (tool === 'eraser') { audio.unlock(); sim.deleteSelected(); }
    else if (tool === 'brush') {
      audio.unlock();
      const l = sim.getLayer(sim.selectedLayerId);
      if (l && !l.visible) sim.toggleLayer(l.id);
    }
  });
});
btnUndo.addEventListener('click', () => { audio.unlock(); sim.undo(); });
btnZoomIn.addEventListener('click', () => scene.zoomStep(-0.55));
btnZoomOut.addEventListener('click', () => scene.zoomStep(0.55));

// LIVE / DAY / NIGHT real-time UTC lighting toggle
document.querySelectorAll('.light-btn[data-light]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.light-btn[data-light]').forEach((b) => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    scene.setLightingMode(btn.dataset.light);
  });
});

// Collapsible PRESENT DAY text (Slider-Only Mode)
btnCollapseHero.addEventListener('click', () => {
  closeInfoPopover();
  heroReadout.classList.add('is-collapsed');
  btnExpandHero.classList.remove('is-hidden');
});
btnExpandHero.addEventListener('click', () => {
  heroReadout.classList.remove('is-collapsed');
  btnExpandHero.classList.add('is-hidden');
});

// Rocket Info Capsule
btnLayerInfo.addEventListener('click', (e) => {
  e.stopPropagation();
  closePerfPopover();
  const willOpen = infoPopover.classList.contains('is-hidden');
  infoPopover.classList.toggle('is-hidden', !willOpen);
  btnLayerInfo.setAttribute('aria-expanded', String(willOpen));
});
infoPopover.addEventListener('click', (e) => e.stopPropagation());

document.addEventListener('click', () => {
  if (!infoPopover.classList.contains('is-hidden')) closeInfoPopover();
  if (!perfPopover.classList.contains('is-hidden')) closePerfPopover();
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (!infoPopover.classList.contains('is-hidden')) { closeInfoPopover(); return; }
    if (!perfPopover.classList.contains('is-hidden')) { closePerfPopover(); return; }
    if (stageState.stage >= 2) { scene.returnToOrbit(); return; }
  }
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'Space') { e.preventDefault(); scene.toggleAutoRotate(); }
  else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); sim.undo(); }
  else if (e.key.toLowerCase() === 'r') { sim.restore(); scene.reset(); }
  else if (e.key.toLowerCase() === 'm') btnMute.click();
});

// Dirty-checked throttled HUD updates (~10 Hz)
const lastUI = { time: '', head: '', pop: '', slider: -1, health: -1, combo: '', alt: '', stage: -1, zoomingMid: false, fpsText: '' };
function syncHUD(snap) {
  if (snap.timeLabel !== lastUI.time) { lastUI.time = snap.timeLabel; timeLabelEl.textContent = snap.timeLabel; }
  if (snap.headline !== lastUI.head) { lastUI.head = snap.headline; headlineEl.textContent = snap.headline; }
  const popStr = formatPop(snap.planet, snap.population);
  if (popStr !== lastUI.pop) { lastUI.pop = popStr; popCounter.textContent = popStr; }
  if (Math.abs(snap.timeNorm - lastUI.slider) > 0.004) {
    lastUI.slider = snap.timeNorm;
    timelineSlider.value = String(snap.timeNorm.toFixed(3));
  }
  const hPct = Math.round(snap.stability * 100);
  if (hPct !== lastUI.health) {
    lastUI.health = hPct;
    healthBar.style.width = `${hPct}%`;
    healthBar.style.backgroundColor = hPct <= 28 ? '#ef4444' : hPct <= 65 ? '#f59e0b' : '#2563eb';
    healthBarWrap.setAttribute('aria-valuenow', String(hPct));
  }
  const comboStr = snap.activeCombo ? `COMBO · ${snap.activeCombo.title.toUpperCase()}` : '';
  if (comboStr !== lastUI.combo) {
    lastUI.combo = comboStr;
    comboBadge.textContent = comboStr;
    comboBadge.classList.toggle('is-hidden', !comboStr);
  }
  const altStr = formatAltitude(scene.altitudeKm);
  if (altStr !== lastUI.alt) { lastUI.alt = altStr; altBadge.textContent = altStr; }
  if (stageState.stage !== lastUI.stage) {
    lastUI.stage = stageState.stage;
    const onSurface = stageState.stage >= 2;
    btnBackToSky.classList.toggle('is-hidden', !onSurface);
    btnMapMode.classList.toggle('is-hidden', stageState.stage !== 2);
    document.body.classList.toggle('is-stage-surface', onSurface);
  }
  const zoomingMid = scene.altitudeKm < 4200 && scene.altitudeKm > 700 && snap.planet === 'earth';
  if (zoomingMid !== lastUI.zoomingMid) {
    lastUI.zoomingMid = zoomingMid;
    document.body.classList.toggle('is-zooming-mid', zoomingMid);
  }
}

let lastTs = performance.now();
let hudAccum = 0;
let fpsFrames = 0;
let fpsAccum = 0;
function frame(ts) {
  if (isHidden) return;
  const now = typeof ts === 'number' ? ts : performance.now();
  const elapsedMs = now - lastTs;

  // Frame-rate cap pacing (30 / 60 / MAX) with 60Hz jitter tolerance
  if (fpsCap > 0) {
    const minMs = fpsCap === 30 ? 31.8 : 14.5;
    if (elapsedMs < minMs) return;
  }

  const dt = Math.min(0.05, Math.max(0.001, elapsedMs / 1000));
  lastTs = now;

  fpsFrames++;
  fpsAccum += dt;
  if (showFps && fpsAccum >= 0.4) {
    const fps = Math.round(fpsFrames / fpsAccum);
    const fpsStr = `${fps} FPS · ${scene.quality.toUpperCase()}`;
    if (fpsStr !== lastUI.fpsText) {
      lastUI.fpsText = fpsStr;
      fpsBadge.textContent = fpsStr;
    }
    fpsFrames = 0;
    fpsAccum = 0;
  } else if (!showFps && fpsAccum >= 1.0) {
    fpsFrames = 0;
    fpsAccum = 0;
  }

  const snap = sim.step(dt);
  if (stageState.pauseGlobe && snap.planet === 'earth') scene.stepAltitudeOnly(dt);
  else scene.update(snap, dt);

  stageState = zoomPipeline.sync(
    scene.altitudeKm,
    scene.reticle.lat,
    scene.reticle.lng,
    snap.planet,
    snap.smooth,
    dt
  );

  hudAccum += dt;
  if (hudAccum >= 0.1) {
    hudAccum = 0;
    syncHUD(snap);
  }
}

document.addEventListener('visibilitychange', () => {
  isHidden = document.hidden;
  if (isHidden) pauseRenderLoop();
  else resumeRenderLoop();
});

resumeRenderLoop();

window.__NO_MORE__ = {
  sim,
  scene,
  zoomPipeline,
  diveToCity,
  getPerfReport: () => ({ ...scene.getPerfReport(), qualityPref, fpsCap })
};
