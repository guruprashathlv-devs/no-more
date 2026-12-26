/**
 * NO MORE v3 — Entry Point
 * - Auto-Rotate Play/Pause (button + Space shortcut; drag pauses cleanly)
 * - Closeable × Layers Panel (minimized bottom pill on mobile < 768px)
 * - Reordered Layers: PHYSICAL REALITY -> DISASTERS -> CONCEPTS -> PEOPLE
 * - Lazy-loaded Street View & MapLibre 3D City Explorer (pauses WebGL while open)
 * - Live Planetary Health Bar, Disaster Combo Chain Log & Snapshot PNG export
 * - Throttled ~10 Hz dirty-checked HUD updates
 */

import { EXPLORER_CITIES, LAYER_GROUPS, RealitySim } from './sim.js';
import { PlanetScene } from './scene.js';
import { AudioEngine } from './audio.js';

const el = (id) => document.getElementById(id);

const canvasRoot = el('canvas-root');
const btnEarth = el('btn-planet-earth');
const btnMars = el('btn-planet-mars');
const btnSpin = el('btn-spin-toggle');
const iconSpinPause = el('icon-spin-pause');
const iconSpinPlay = el('icon-spin-play');
const btnQuality = el('btn-quality');
const qualityLabel = el('quality-label');
const btnSnapshot = el('btn-snapshot');
const btnMute = el('btn-mute');
const iconSoundOn = el('icon-sound-on');
const iconSoundOff = el('icon-sound-off');
const btnRestore = el('btn-restore');

const timeLabelEl = el('time-label');
const headlineEl = el('headline-text');
const comboBadge = el('combo-badge');
const healthBar = el('health-bar');
const healthBarWrap = el('health-bar-wrap');
const timelineSlider = el('timeline-slider');
const btnOpenExplorer = el('btn-open-explorer');
const explorerModal = el('explorer-modal');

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
let explorerInstance = null;
let isExplorerOpen = false;
let isHidden = document.hidden;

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

function pauseRenderLoop() {
  scene?.renderer.setAnimationLoop(null);
}

function resumeRenderLoop() {
  if (isHidden || isExplorerOpen || !scene) return;
  lastTs = performance.now();
  scene.renderer.setAnimationLoop(frame);
}

async function openCityExplorer(city = EXPLORER_CITIES[0]) {
  isExplorerOpen = true;
  pauseRenderLoop(); // Free mobile GPU completely while Street View / MapLibre is open
  if (!explorerInstance) {
    const { StreetViewExplorer } = await import('./explorer.js');
    explorerInstance = new StreetViewExplorer(explorerModal, {
      onClose: () => {
        isExplorerOpen = false;
        resumeRenderLoop();
      },
      getStatus: () => sim.getActiveExplorerStatus()
    });
  }
  await explorerInstance.open(city);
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
  onCityDoubleClick: (city) => openCityExplorer(city)
});
qualityLabel.textContent = scene.quality.toUpperCase();
syncSpinButton(scene.autoRotate);

// On mobile (< 768px) and tablet (768–1023px), default Layers panel CLOSED so globe fills the screen
if (window.innerWidth < 1024) {
  setLayersOpen(false);
} else {
  setLayersOpen(true);
}

function formatPop(planet, num) {
  return `${planet.toUpperCase()} · ${Math.max(0, Math.round(num)).toLocaleString()}`;
}

function syncHeaderAndFx() {
  btnEarth.classList.toggle('is-active', sim.planet === 'earth');
  btnMars.classList.toggle('is-active', sim.planet === 'mars');
  const sel = sim.getLayer(sim.selectedLayerId);
  if (sel) {
    fxLayerName.textContent = `${sel.label} · INTENSITY`;
    const activeVal = sel.isDisaster ? (sel.visible ? sel.opacity : 0) : (sel.visible ? sel.opacity : 0);
    fxSlider.value = String(activeVal);
    fxVal.textContent = `${Math.round(activeVal * 100)}%`;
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
    if (group.collapsible) {
      head.addEventListener('click', () => sim.togglePeopleFolder());
    }
    layersList.appendChild(head);

    if (group.collapsible && !sim.peopleExpanded) return;

    items.forEach((layer) => {
      const isDisasterOn = layer.isDisaster && layer.visible;
      const isDeleted = !layer.isDisaster && !layer.visible;
      const row = document.createElement('div');
      row.className = `layer-row${layer.id === sim.selectedLayerId ? ' is-selected' : ''}${isDeleted ? ' is-deleted' : ''}${isDisasterOn ? ' is-disaster-active' : ''}${group.id === 'people' ? ' is-nested' : ''}`;

      const eye = document.createElement('button');
      eye.type = 'button';
      eye.className = `eye-btn${layer.isDisaster ? (layer.visible ? '' : ' is-off') : (!layer.visible ? ' is-off' : '')}`;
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
        if (layer.id === 'cities') {
          openCityExplorer(EXPLORER_CITIES[0]);
        } else {
          sim.selectLayer(layer.id);
        }
      });
      layersList.appendChild(row);
    });

    if (group.id === 'people') {
      const expBtn = document.createElement('button');
      expBtn.type = 'button';
      expBtn.className = 'explore-inline-btn';
      expBtn.textContent = 'EXPLORE STREET VIEW / 3D CITIES';
      expBtn.addEventListener('click', () => openCityExplorer(EXPLORER_CITIES[0]));
      layersList.appendChild(expBtn);
    }
  });
}

renderLayersPanel();
syncHeaderAndFx();

// Planet & Spin controls
btnEarth.addEventListener('click', () => { audio.unlock(); sim.setPlanet('earth'); });
btnMars.addEventListener('click', () => { audio.unlock(); sim.setPlanet('mars'); });
btnSpin.addEventListener('click', () => scene.toggleAutoRotate());

// Quality tier cycle
const TIERS = ['low', 'balanced', 'ultra'];
btnQuality.addEventListener('click', () => {
  const next = TIERS[(TIERS.indexOf(scene.quality) + 1) % TIERS.length];
  scene.applyQualityTier(next);
  qualityLabel.textContent = next.toUpperCase();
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
btnRestore.addEventListener('click', () => {
  audio.unlock();
  sim.restore();
  scene.reset();
});

// Closeable / collapsible Layers panel
btnCloseLayers.addEventListener('click', () => setLayersOpen(false));
btnReopenLayers.addEventListener('click', () => setLayersOpen(true));
sheetHandle.addEventListener('click', () => setLayersOpen(layersPanel.classList.contains('is-closed')));

// Street View Explorer button
btnOpenExplorer.addEventListener('click', () => openCityExplorer(EXPLORER_CITIES[0]));

// fx intensity slider
btnFx.addEventListener('click', () => {
  const hidden = fxBar.classList.toggle('is-hidden');
  btnFx.classList.toggle('is-active', !hidden);
});
fxSlider.addEventListener('input', (e) => {
  sim.setLayerOpacity(sim.selectedLayerId, parseFloat(e.target.value));
});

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

// Keyboard shortcuts (Space = spin/pause, Ctrl+Z = undo, R = restore, M = mute, Esc = close Explorer)
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && isExplorerOpen) {
    explorerInstance?.close();
    return;
  }
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'Space') {
    e.preventDefault();
    scene.toggleAutoRotate();
  } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    sim.undo();
  } else if (e.key.toLowerCase() === 'r') {
    sim.restore();
    scene.reset();
  } else if (e.key.toLowerCase() === 'm') {
    btnMute.click();
  }
});

// Dirty-checked throttled HUD updates (~10 Hz)
const lastUI = { time: '', head: '', pop: '', slider: -1, health: -1, combo: '' };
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
    healthBar.style.backgroundColor = hPct <= 28 ? '#ef4444' : hPct <= 65 ? '#f59e0b' : '#3b82f6';
    healthBarWrap.setAttribute('aria-valuenow', String(hPct));
  }
  const comboStr = snap.activeCombo ? `COMBO · ${snap.activeCombo.title.toUpperCase()}` : '';
  if (comboStr !== lastUI.combo) {
    lastUI.combo = comboStr;
    comboBadge.textContent = comboStr;
    comboBadge.classList.toggle('is-hidden', !comboStr);
  }
}

let lastTs = performance.now();
let hudAccum = 0;
function frame(ts) {
  if (isHidden || isExplorerOpen) return;
  const now = typeof ts === 'number' ? ts : performance.now();
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
  lastTs = now;

  const snap = sim.step(dt);
  scene.update(snap, dt);

  hudAccum += dt;
  if (hudAccum >= 0.1) { // ~10 Hz HUD throttle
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
  getPerfReport: () => scene.getPerfReport(),
  openExplorer: openCityExplorer
};
