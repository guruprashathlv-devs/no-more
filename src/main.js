/**
 * NO MORE v2 — Entry Point
 * Wires RealitySim (Photoshop Layers, fx opacity, Undo history, custom layers,
 * Earth/Mars time-lapse sequences), clean hero PlanetScene (ZERO satellites),
 * AudioEngine, and responsive desktop/tablet/mobile UI.
 */

import { LAYER_GROUPS, RealitySim } from './sim.js';
import { PlanetScene } from './scene.js';
import { AudioEngine } from './audio.js';

const el = (id) => document.getElementById(id);

const canvasRoot = el('canvas-root');
const btnEarth = el('btn-planet-earth');
const btnMars = el('btn-planet-mars');
const btnQuality = el('btn-quality');
const qualityLabel = el('quality-label');
const btnMute = el('btn-mute');
const iconSoundOn = el('icon-sound-on');
const iconSoundOff = el('icon-sound-off');
const btnRestore = el('btn-restore');
const btnToggleLayers = el('btn-toggle-layers');

const timeLabelEl = el('time-label');
const headlineEl = el('headline-text');
const timelineSlider = el('timeline-slider');

const layersPanel = el('layers-panel');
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

const sim = new RealitySim({
  onAction: (id, action) => {
    if (action === 'delete') {
      audio.playDelete(id);
      scene?.triggerShockwave(id === 'moon');
    } else if (action === 'restore') {
      audio.playRestore();
    } else if (action === 'planet') {
      audio.playEndingChime();
    }
  },
  onStateChange: () => {
    renderLayersPanel();
    syncHeaderAndFx();
  }
});

scene = new PlanetScene(canvasRoot);
qualityLabel.textContent = scene.quality.toUpperCase();

// Start tablet/mobile drawer cleanly open on mobile bottom half or toggleable on tablet
if (window.innerWidth >= 768 && window.innerWidth < 1024) {
  layersPanel.classList.add('is-collapsed');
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
    const pct = Math.round((sel.visible ? sel.opacity : 0) * 100);
    fxSlider.value = String(sel.visible ? sel.opacity : 0);
    fxVal.textContent = `${pct}%`;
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
      const row = document.createElement('div');
      row.className = `layer-row${layer.id === sim.selectedLayerId ? ' is-selected' : ''}${!layer.visible ? ' is-deleted' : ''}${group.id === 'people' ? ' is-nested' : ''}`;

      const eye = document.createElement('button');
      eye.type = 'button';
      eye.className = `eye-btn${!layer.visible ? ' is-off' : ''}`;
      eye.ariaLabel = `Toggle ${layer.label}`;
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
      pct.textContent = layer.visible ? `${Math.round(layer.opacity * 100)}%` : 'OFF';

      row.append(eye, thumb, name, pct);
      row.addEventListener('click', () => sim.selectLayer(layer.id));
      layersList.appendChild(row);
    });
  });
}

// Initial paint
renderLayersPanel();
syncHeaderAndFx();

// Planet toggles
btnEarth.addEventListener('click', () => {
  audio.unlock();
  sim.setPlanet('earth');
});
btnMars.addEventListener('click', () => {
  audio.unlock();
  sim.setPlanet('mars');
});

// Quality Tier cycle (LOW -> BALANCED -> ULTRA)
const TIERS = ['low', 'balanced', 'ultra'];
btnQuality.addEventListener('click', () => {
  const next = TIERS[(TIERS.indexOf(scene.quality) + 1) % TIERS.length];
  scene.applyQualityTier(next);
  qualityLabel.textContent = next.toUpperCase();
});

// Mute & Restore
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

// Drawer / Bottom Sheet collapse
btnToggleLayers.addEventListener('click', () => layersPanel.classList.toggle('is-collapsed'));
sheetHandle.addEventListener('click', () => layersPanel.classList.toggle('is-collapsed'));

// fx intensity slider
btnFx.addEventListener('click', () => {
  const hidden = fxBar.classList.toggle('is-hidden');
  btnFx.classList.toggle('is-active', !hidden);
});
fxSlider.addEventListener('input', (e) => {
  const val = parseFloat(e.target.value);
  sim.setLayerOpacity(sim.selectedLayerId, val);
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

// Trash selected layer
btnTrash.addEventListener('click', () => {
  audio.unlock();
  sim.deleteSelected();
});

// Timeline Scrubber
timelineSlider.addEventListener('input', (e) => {
  sim.setTimeNorm(parseFloat(e.target.value));
});

// Scenario Presets
document.querySelectorAll('.preset-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    audio.unlock();
    sim.applyPreset(chip.dataset.preset);
  });
});

// Creative Editor Toolbar Pill
document.querySelectorAll('.tool-btn[data-tool]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tool-btn[data-tool]').forEach((b) => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    const tool = btn.dataset.tool;
    scene.setTool(tool);
    if (tool === 'eraser') {
      audio.unlock();
      sim.deleteSelected();
    } else if (tool === 'brush') {
      audio.unlock();
      const l = sim.getLayer(sim.selectedLayerId);
      if (l && !l.visible) sim.toggleLayer(l.id);
    }
  });
});
btnUndo.addEventListener('click', () => {
  audio.unlock();
  sim.undo();
});
btnZoomIn.addEventListener('click', () => scene.zoomStep(-0.55));
btnZoomOut.addEventListener('click', () => scene.zoomStep(0.55));

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    sim.undo();
  } else if (e.key.toLowerCase() === 'r') {
    sim.restore();
    scene.reset();
  } else if (e.key.toLowerCase() === 'm') {
    btnMute.click();
  }
});

// Dirty-checked throttled HUD updates (~12 Hz)
const lastUI = { time: '', head: '', pop: '', slider: -1 };
function syncHUD(snap) {
  if (snap.timeLabel !== lastUI.time) {
    lastUI.time = snap.timeLabel;
    timeLabelEl.textContent = snap.timeLabel;
  }
  if (snap.headline !== lastUI.head) {
    lastUI.head = snap.headline;
    headlineEl.textContent = snap.headline;
  }
  const popStr = formatPop(snap.planet, snap.population);
  if (popStr !== lastUI.pop) {
    lastUI.pop = popStr;
    popCounter.textContent = popStr;
  }
  if (Math.abs(snap.timeNorm - lastUI.slider) > 0.004) {
    lastUI.slider = snap.timeNorm;
    timelineSlider.value = String(snap.timeNorm.toFixed(3));
  }
}

// Frame-rate independent animation loop w/ visibility pause
let lastTs = performance.now();
let hudAccum = 0;
let hidden = document.hidden;

function frame(ts) {
  if (hidden) return;
  const now = typeof ts === 'number' ? ts : performance.now();
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
  lastTs = now;

  const snap = sim.step(dt);
  scene.update(snap, dt);

  hudAccum += dt;
  if (hudAccum >= 0.082) {
    hudAccum = 0;
    syncHUD(snap);
  }
}

document.addEventListener('visibilitychange', () => {
  hidden = document.hidden;
  if (hidden) {
    scene.renderer.setAnimationLoop(null);
  } else {
    lastTs = performance.now();
    scene.renderer.setAnimationLoop(frame);
  }
});

if (!hidden) scene.renderer.setAnimationLoop(frame);

window.__NO_MORE__ = {
  sim,
  scene,
  getPerfReport: () => scene.getPerfReport()
};
