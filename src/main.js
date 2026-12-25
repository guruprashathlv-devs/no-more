/**
 * NO MORE — Entry Point
 * Wires PlanetarySim, PlanetScene, AudioEngine, HUD telemetry,
 * Delete Dock, Time-Jump Scrubber, Endings Archive, and PNG Share Card export.
 */

import { DELETIONS, ENDINGS, PlanetarySim } from './sim.js';
import { PlanetScene } from './scene.js';
import { AudioEngine } from './audio.js';

const el = (id) => document.getElementById(id);

const canvasRoot = el('canvas-root');
const titleScreen = el('title-screen');
const btnEnter = el('btn-enter');
const hud = el('hud');
const deleteDock = el('delete-dock');
const timeSlider = el('time-slider');
const timeReadout = el('time-readout');
const tickerText = el('ticker-text');
const endingsCounter = el('endings-counter');
const btnEndings = el('btn-endings');
const btnCloseEndings = el('btn-close-endings');
const endingsModal = el('endings-modal');
const endingsModalTitle = el('endings-modal-title');
const endingsGrid = el('endings-grid');
const btnMute = el('btn-mute');
const iconSoundOn = el('icon-sound-on');
const iconSoundOff = el('icon-sound-off');
const btnRestore = el('btn-restore');
const unlockToast = el('unlock-toast');
const toastTitle = el('toast-title');

const statTemp = el('stat-temp');
const statSea = el('stat-sea');
const statO2 = el('stat-o2');
const statTilt = el('stat-tilt');
const statHab = el('stat-hab');
const habBar = el('hab-bar');
const habBarWrap = el('hab-bar-wrap');

const extinctionModal = el('extinction-modal');
const extSeverity = el('ext-severity');
const extTitle = el('ext-title');
const extSummary = el('ext-summary');
const extDeletions = el('ext-deletions');
const extTemp = el('ext-temp');
const extSea = el('ext-sea');
const extO2 = el('ext-o2');
const extTime = el('ext-time');
const btnDownloadCard = el('btn-download-card');
const btnCopySummary = el('btn-copy-summary');
const btnKeepExploring = el('btn-keep-exploring');
const btnExtRestore = el('btn-ext-restore');

const audio = new AudioEngine();
let scene = null;
let toastTimer = null;
let activeExtinctionEnding = null;
const dockButtons = new Map();

function formatTemp(c) {
  return `${c.toFixed(1)}°C`;
}

function formatSea(m) {
  const rounded = Math.round(m);
  return `${rounded > 0 ? '+' : ''}${rounded} m`;
}

function showToast(title) {
  toastTitle.textContent = title;
  unlockToast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    unlockToast.classList.remove('is-visible');
  }, 4200);
}

function updateEndingsCounter(count, total) {
  const label = `FOUND ${count} / ${total} ENDINGS`;
  endingsCounter.textContent = label;
  endingsModalTitle.textContent = label;
}

function renderEndingsGallery(discoveredIds) {
  const foundSet = new Set(discoveredIds);
  endingsGrid.innerHTML = '';

  ENDINGS.forEach((ending, index) => {
    const isFound = foundSet.has(ending.id);
    const card = document.createElement('div');
    card.className = `ending-card${isFound ? ' is-found' : ''}`;

    const idx = document.createElement('span');
    idx.className = 'ending-card-idx';
    idx.textContent = isFound ? `${String(index + 1).padStart(2, '0')} · ${ending.severity}` : `${String(index + 1).padStart(2, '0')} · LOCKED`;

    const name = document.createElement('div');
    name.className = 'ending-card-name';
    name.textContent = isFound ? ending.title : '???';

    const hint = document.createElement('div');
    hint.className = 'ending-card-hint';
    if (isFound) {
      const reqNames = ending.requires
        .map((id) => DELETIONS.find((d) => d.id === id)?.short || id)
        .join(' + ');
      hint.textContent = reqNames;
    } else {
      hint.textContent = `${ending.requires.length}-deletion combo`;
    }

    card.append(idx, name, hint);
    endingsGrid.appendChild(card);
  });
}

function openExtinctionCard(ending, snapshot) {
  activeExtinctionEnding = ending;
  scene?.setFrozen(true);

  extSeverity.textContent = `CAUSE OF EXTINCTION · ${ending.severity}`;
  extTitle.textContent = ending.title;
  extSummary.textContent = ending.summary;

  extDeletions.innerHTML = '';
  sim.getActiveLabels().forEach((label) => {
    const pill = document.createElement('span');
    pill.className = 'ext-pill';
    pill.textContent = label;
    extDeletions.appendChild(pill);
  });

  extTemp.textContent = formatTemp(snapshot.telemetry.tempC);
  extSea.textContent = formatSea(snapshot.telemetry.seaLevelM);
  extO2.textContent = `${snapshot.telemetry.oxygenPct.toFixed(1)}%`;
  extTime.textContent = snapshot.timeInfo.label;

  extinctionModal.classList.remove('is-hidden');
}

function closeExtinctionCard(resume = true) {
  extinctionModal.classList.add('is-hidden');
  if (resume) scene?.setFrozen(false);
}

function buildShareCardPNG(ending, snapshot) {
  const width = 1200;
  const height = 675;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#08111F';
  ctx.fillRect(0, 0, width, height);

  // Draw live WebGL planet capture on right side / full-bleed backdrop
  if (scene) {
    const img = scene.renderer.domElement;
    const scale = Math.max(width / img.width, height / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
  }

  // Dark editorial scrim on left for crisp readability
  const scrim = ctx.createLinearGradient(0, 0, width, 0);
  scrim.addColorStop(0, 'rgba(8, 17, 31, 0.92)');
  scrim.addColorStop(0.55, 'rgba(8, 17, 31, 0.62)');
  scrim.addColorStop(1, 'rgba(8, 17, 31, 0.18)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, width, height);

  // Border frame
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  // Brand top right
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '600 18px Montserrat, Inter, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('N O   M O R E', width - 56, 68);

  // Severity label
  ctx.textAlign = 'left';
  ctx.fillStyle = '#EF4444';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillText(`CAUSE OF EXTINCTION · ${ending.severity}`, 64, 150);

  // Title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 58px Montserrat, Inter, sans-serif';
  ctx.fillText(ending.title.toUpperCase(), 64, 224);

  // Summary wrap
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = '400 22px Inter, sans-serif';
  const words = ending.summary.split(' ');
  let line = '';
  let y = 282;
  for (const word of words) {
    const test = `${line}${word} `;
    if (ctx.measureText(test).width > 540 && line) {
      ctx.fillText(line.trim(), 64, y);
      line = `${word} `;
      y += 32;
    } else {
      line = test;
    }
  }
  if (line.trim()) ctx.fillText(line.trim(), 64, y);

  // Active deletions line
  ctx.fillStyle = '#F59E0B';
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.fillText('DELETED: ' + sim.getActiveLabels().join('  ·  '), 64, 420);

  // Telemetry stats bar
  const stats = [
    ['TEMP', formatTemp(snapshot.telemetry.tempC)],
    ['SEA LEVEL', formatSea(snapshot.telemetry.seaLevelM)],
    ['OXYGEN', `${snapshot.telemetry.oxygenPct.toFixed(1)}%`],
    ['TIME-JUMP', snapshot.timeInfo.label]
  ];
  stats.forEach(([k, v], i) => {
    const sx = 64 + i * 165;
    ctx.fillStyle = 'rgba(255,255,255,0.48)';
    ctx.font = '500 13px "JetBrains Mono", monospace';
    ctx.fillText(k, sx, 495);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '600 24px "JetBrains Mono", monospace';
    ctx.fillText(v, sx, 528);
  });

  // Footer
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = '500 14px "JetBrains Mono", monospace';
  ctx.fillText(`FOUND ${snapshot.discoveredCount} / ${snapshot.totalEndings} ENDINGS  —  Delete reality. Watch what breaks.`, 64, height - 56);

  return canvas.toDataURL('image/png');
}

const sim = new PlanetarySim({
  onLog: (entry) => {
    tickerText.textContent = `${entry.stamp} — ${entry.message}`;
    tickerText.className = `ticker-text${entry.level === 'critical' ? ' is-critical' : entry.level === 'gold' ? ' is-gold' : entry.level === 'restore' ? ' is-restore' : ''}`;
  },
  onDelete: (id, isActive) => {
    const btn = dockButtons.get(id);
    if (btn) btn.classList.toggle('is-active', isActive);
    const stateEl = btn?.querySelector('.dock-state');
    if (stateEl) stateEl.textContent = isActive ? 'DELETED' : 'INTACT';

    if (isActive) {
      audio.playDelete(id);
      scene?.triggerVFX(id);
    } else {
      audio.playRestore();
    }
  },
  onEndingUnlocked: (ending, count, total) => {
    updateEndingsCounter(count, total);
    showToast(ending.title);
    audio.playEndingChime();
  },
  onExtinction: (ending, snapshot) => {
    audio.playEndingChime();
    openExtinctionCard(ending, snapshot);
  },
  onRestore: () => {
    timeSlider.value = '0';
    timeReadout.textContent = '0s';
    dockButtons.forEach((btn) => {
      btn.classList.remove('is-active');
      const stateEl = btn.querySelector('.dock-state');
      if (stateEl) stateEl.textContent = 'INTACT';
    });
    closeExtinctionCard(true);
    scene?.reset();
    audio.playRestore();
  }
});

// Build the 8 interactive Delete Dock buttons
DELETIONS.forEach((d, idx) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = `del-${d.id}`;
  btn.className = 'dock-btn';
  btn.title = `Toggle ${d.label} (${idx + 1})`;

  const top = document.createElement('div');
  top.className = 'dock-top';
  top.innerHTML = `<span>${d.code}</span><span class="dock-icon" aria-hidden="true">${d.icon}</span>`;

  const label = document.createElement('span');
  label.className = 'dock-label';
  label.textContent = d.label;

  const state = document.createElement('span');
  state.className = 'dock-state';
  state.textContent = 'INTACT';

  btn.append(top, label, state);
  btn.addEventListener('click', () => {
    audio.unlock();
    sim.toggleDeletion(d.id);
  });

  dockButtons.set(d.id, btn);
  deleteDock.appendChild(btn);
});

// Initialize 3D Scene
scene = new PlanetScene(canvasRoot);
updateEndingsCounter(sim.discovered.size, ENDINGS.length);

// Title Screen -> Live Simulation
btnEnter.addEventListener('click', () => {
  audio.unlock();
  titleScreen.classList.add('is-leaving');
  hud.classList.remove('is-hidden');
  hud.setAttribute('aria-hidden', 'false');
  scene.setEntered(true);
  audio.playRestore();
});

// Time-Jump Scrubber
timeSlider.addEventListener('input', (e) => {
  audio.unlock();
  const val = parseFloat(e.target.value);
  sim.setTimeSlider(val);
  timeReadout.textContent = sim.timeInfo.label;
});

// Mute toggle
btnMute.setAttribute('aria-pressed', 'false');
btnMute.addEventListener('click', () => {
  const muted = audio.toggleMute();
  btnMute.setAttribute('aria-pressed', String(muted));
  iconSoundOn.classList.toggle('is-hidden', muted);
  iconSoundOff.classList.toggle('is-hidden', !muted);
});

// Restore
btnRestore.addEventListener('click', () => sim.restore());
btnExtRestore.addEventListener('click', () => sim.restore());
btnKeepExploring.addEventListener('click', () => closeExtinctionCard(true));

// Endings archive modal
btnEndings.addEventListener('click', () => {
  renderEndingsGallery(Array.from(sim.discovered));
  endingsModal.classList.remove('is-hidden');
});
btnCloseEndings.addEventListener('click', () => endingsModal.classList.add('is-hidden'));
endingsModal.addEventListener('click', (e) => {
  if (e.target === endingsModal) endingsModal.classList.add('is-hidden');
});

// Download PNG Share Card
btnDownloadCard.addEventListener('click', () => {
  const snap = sim.getSnapshot();
  const ending = activeExtinctionEnding || sim.getDisplayEnding();
  const dataUrl = buildShareCardPNG(ending, snap);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `no-more-${ending.id}.png`;
  a.click();
});

// Copy summary text
btnCopySummary.addEventListener('click', async () => {
  const snap = sim.getSnapshot();
  const ending = activeExtinctionEnding || sim.getDisplayEnding();
  const text = `NO MORE — ${ending.title.toUpperCase()}\nDeleted: ${sim.getActiveLabels().join(', ')}\nTemp: ${formatTemp(snap.telemetry.tempC)} | Sea: ${formatSea(snap.telemetry.seaLevelM)} | O2: ${snap.telemetry.oxygenPct.toFixed(1)}% | Time: ${snap.timeInfo.label}\nFound ${snap.discoveredCount}/${snap.totalEndings} Endings.`;
  try {
    await navigator.clipboard.writeText(text);
    btnCopySummary.textContent = 'COPIED';
    setTimeout(() => {
      btnCopySummary.textContent = 'COPY';
    }, 1600);
  } catch {
    btnCopySummary.textContent = 'COPY';
  }
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    endingsModal.classList.add('is-hidden');
    closeExtinctionCard(true);
    return;
  }
  if (e.target.tagName === 'INPUT') return;
  if (titleScreen && !titleScreen.classList.contains('is-leaving')) {
    if (e.key === 'Enter' || e.key === ' ') btnEnter.click();
    return;
  }
  const lower = e.key.toLowerCase();
  if (lower === 'r') sim.restore();
  else if (lower === 'm') btnMute.click();
  else {
    const idx = parseInt(e.key, 10) - 1;
    if (idx >= 0 && idx < DELETIONS.length) {
      audio.unlock();
      sim.toggleDeletion(DELETIONS[idx].id);
    }
  }
});

// Update diagnostics DOM cleanly
function updateTelemetryUI(snapshot) {
  const { tempC, seaLevelM, oxygenPct, axisTiltDeg, habitabilityPct } = snapshot.telemetry;

  statTemp.textContent = formatTemp(tempC);
  statTemp.className = `diag-value${tempC > 75 || tempC < -40 ? ' is-crit' : tempC > 35 || tempC < -10 ? ' is-warn' : ''}`;

  statSea.textContent = formatSea(seaLevelM);
  statSea.className = `diag-value${seaLevelM < -500 || seaLevelM > 90 ? ' is-crit' : Math.abs(seaLevelM) > 15 ? ' is-warn' : ''}`;

  statO2.textContent = `${oxygenPct.toFixed(1)}%`;
  statO2.className = `diag-value${oxygenPct < 8 ? ' is-crit' : oxygenPct < 16 ? ' is-warn' : ''}`;

  statTilt.textContent = `${axisTiltDeg.toFixed(1)}°`;
  statTilt.className = `diag-value${Math.abs(axisTiltDeg - 23.4) > 22 ? ' is-crit' : Math.abs(axisTiltDeg - 23.4) > 8 ? ' is-warn' : ''}`;

  const habRound = Math.round(habitabilityPct);
  statHab.textContent = `${habRound}%`;
  statHab.className = `diag-value diag-value--hab${habRound <= 25 ? ' is-crit' : habRound <= 65 ? ' is-warn' : ''}`;
  habBar.style.width = `${habitabilityPct}%`;
  habBar.style.backgroundColor = habRound <= 25 ? '#EF4444' : habRound <= 65 ? '#F59E0B' : '#2563EB';
  habBarWrap.setAttribute('aria-valuenow', String(habRound));
}

// 60 FPS animation loop
let lastTs = performance.now();
function loop(ts) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
  lastTs = ts;

  const snapshot = sim.step(dt);
  scene.update(snapshot, dt);
  audio.update(snapshot, dt);
  updateTelemetryUI(snapshot);
}
requestAnimationFrame(loop);

// Clean debug handle for quick inspection without cluttering global scope
window.__NO_MORE__ = { sim, scene };
