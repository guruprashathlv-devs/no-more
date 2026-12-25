/**
 * NO MORE — Entry Point
 * Wires PlanetarySim (10 deletions / 20 endings / Global+Regional),
 * PlanetScene (Orbit-to-City log dive, Infrastructure, Instanced Skylines),
 * AudioEngine, ~15 Hz throttled HUD DOM updates, REC MediaRecorder, and Share Card PNG.
 */

import { CITIES, formatCityLocalTime, parseCoordQuery } from './cities.js';
import { DELETIONS, ENDINGS, PlanetarySim } from './sim.js';
import { PlanetScene } from './scene.js';
import { AudioEngine } from './audio.js';

const el = (id) => document.getElementById(id);
const KEYS_STORAGE = 'no-more:engine-keys:v1';

const canvasRoot = el('canvas-root');
const titleScreen = el('title-screen');
const btnEnter = el('btn-enter');
const btnExitPhoto = el('btn-exit-photo');
const hud = el('hud');
const altBadge = el('alt-badge');

const btnScopeGlobal = el('btn-scope-global');
const btnScopeRegional = el('btn-scope-regional');
const btnCamOrbit = el('btn-cam-orbit');
const btnCamDrone = el('btn-cam-drone');
const btnCamPhoto = el('btn-cam-photo');
const btnRec = el('btn-rec');
const recLabel = el('rec-label');
const btnSettings = el('btn-settings');
const settingsModal = el('settings-modal');
const btnCloseSettings = el('btn-close-settings');
const inputCesium = el('input-cesium-token');
const inputGoogle = el('input-google-key');
const btnSaveSettings = el('btn-save-settings');
const btnClearSettings = el('btn-clear-settings');

const cityPinsWrap = el('city-pins');
const citySearchForm = el('city-search-form');
const citySearchInput = el('city-search-input');
const btnRandomCity = el('btn-random-city');
const cityNameEl = el('city-name');
const cityStatusEl = el('city-status');
const cityTimeEl = el('city-time');
const cityPopEl = el('city-pop');
const cityElevEl = el('city-elev');
const citySurvEl = el('city-surv');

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
let mediaRecorder = null;
let recChunks = [];
let recStopTimer = null;
let recCountdownInterval = null;

const dockButtons = new Map();
const cityPinButtons = new Map();

function formatTemp(c) {
  return `${c.toFixed(1)}°C`;
}

function formatSea(m) {
  const rounded = Math.round(m);
  return `${rounded > 0 ? '+' : ''}${rounded} m`;
}

function formatAltitude(km) {
  if (km >= 1000) return `ALT ${(Math.round(km / 100) * 100).toLocaleString()} km`;
  if (km >= 10) return `ALT ${Math.round(km)} km`;
  return `ALT ${km.toFixed(1)} km`;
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

function refreshDockStates() {
  const cityId = sim.activeCity?.id;
  DELETIONS.forEach((d) => {
    const btn = dockButtons.get(d.id);
    if (!btn) return;
    const isGlobal = Boolean(sim.active[d.id]);
    const isRegional = !isGlobal && Boolean(sim.regional[cityId]?.[d.id]);
    btn.classList.toggle('is-active', isGlobal);
    btn.classList.toggle('is-regional', isRegional);
    const stateEl = btn.querySelector('.dock-state');
    if (stateEl) {
      stateEl.textContent = isGlobal ? 'DELETED' : isRegional ? 'LOCAL' : 'INTACT';
    }
  });
}

function setCameraModeUI(mode) {
  btnCamOrbit.classList.toggle('is-active', mode === 'orbit');
  btnCamDrone.classList.toggle('is-active', mode === 'drone');
  btnCamPhoto.classList.toggle('is-active', mode === 'photo');

  if (mode === 'photo') {
    hud.classList.add('is-hidden');
    btnExitPhoto.classList.remove('is-hidden');
  } else {
    hud.classList.remove('is-hidden');
    btnExitPhoto.classList.add('is-hidden');
    scene?.setCameraMode(mode);
  }
}

function jumpToCity(city, dive = true) {
  sim.setActiveCity(city);
  cityPinButtons.forEach((btn, id) => {
    btn.classList.toggle('is-active', id === city.id);
  });
  if (dive && scene) {
    scene.focusCity(city.id, 1.42);
  }
  refreshDockStates();
  updateCityCard(sim.getSnapshot());
}

function updateCityCard(snapshot) {
  const city = snapshot.activeCity;
  if (!city) return;
  const status = sim.getCityStatus(city);
  cityNameEl.textContent = city.name.toUpperCase();
  cityStatusEl.textContent = status.label;
  cityStatusEl.className = `city-status is-${status.level}`;
  cityTimeEl.textContent = formatCityLocalTime(city.tzOffset);
  cityPopEl.textContent = city.population;
  cityElevEl.textContent = `${city.elevationM} m`;
  citySurvEl.textContent = `${status.survivalPct}%`;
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
      const reqNames = ending.requires.map((id) => DELETIONS.find((d) => d.id === id)?.short || id).join(' + ');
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

  ctx.fillStyle = '#020408';
  ctx.fillRect(0, 0, width, height);

  if (scene) {
    const img = scene.renderer.domElement;
    const scale = Math.max(width / img.width, height / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, (width - dw) / 2, (height - dh) / 2, dw, dh);
  }

  const scrim = ctx.createLinearGradient(0, 0, width, 0);
  scrim.addColorStop(0, 'rgba(2, 4, 8, 0.92)');
  scrim.addColorStop(0.55, 'rgba(2, 4, 8, 0.6)');
  scrim.addColorStop(1, 'rgba(2, 4, 8, 0.16)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, width - 48, height - 48);

  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '600 18px Montserrat, Inter, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('N O   M O R E', width - 56, 68);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#EF4444';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillText(`CAUSE OF EXTINCTION · ${ending.severity}`, 64, 150);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 56px Montserrat, Inter, sans-serif';
  ctx.fillText(ending.title.toUpperCase(), 64, 224);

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

  ctx.fillStyle = '#F59E0B';
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.fillText('DELETED: ' + sim.getActiveLabels().join('  ·  '), 64, 420);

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

  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = '500 14px "JetBrains Mono", monospace';
  ctx.fillText(`FOUND ${snapshot.discoveredCount} / ${snapshot.totalEndings} ENDINGS  —  Delete reality. Watch what breaks.`, 64, height - 56);

  return canvas.toDataURL('image/png');
}

function stopRecording() {
  clearTimeout(recStopTimer);
  clearInterval(recCountdownInterval);
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
  btnRec.classList.remove('is-recording');
  recLabel.textContent = 'REC';
}

function toggleRecording() {
  if (mediaRecorder && mediaRecorder.state === 'recording') {
    stopRecording();
    return;
  }
  const stream = scene?.getCaptureStream(60);
  if (!stream || typeof MediaRecorder === 'undefined') {
    showToast('Recorder Unsupported');
    return;
  }

  recChunks = [];
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';
  try {
    mediaRecorder = new MediaRecorder(stream, { mimeType: mime });
  } catch {
    showToast('Recorder Unavailable');
    return;
  }

  mediaRecorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) recChunks.push(e.data);
  };
  mediaRecorder.onstop = () => {
    if (!recChunks.length) return;
    const blob = new Blob(recChunks, { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `no-more-${Date.now()}.webm`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    recChunks = [];
  };

  mediaRecorder.start();
  let remaining = 12;
  btnRec.classList.add('is-recording');
  recLabel.textContent = `${remaining}s`;
  recCountdownInterval = setInterval(() => {
    remaining -= 1;
    if (remaining > 0) recLabel.textContent = `${remaining}s`;
  }, 1000);
  recStopTimer = setTimeout(stopRecording, 12000);
}

const sim = new PlanetarySim({
  onLog: (entry) => {
    tickerText.textContent = `${entry.stamp} — ${entry.message}`;
    tickerText.className = `ticker-text${entry.level === 'critical' ? ' is-critical' : entry.level === 'gold' ? ' is-gold' : entry.level === 'restore' ? ' is-restore' : ''}`;
  },
  onDelete: (id, isActive, scope) => {
    refreshDockStates();
    if (isActive) {
      if (id !== 'sound') audio.playDelete(id);
      if (scope === 'global') scene?.triggerVFX(id);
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
    refreshDockStates();
    setCameraModeUI('orbit');
    closeExtinctionCard(true);
    scene?.reset();
    audio.playRestore();
  }
});

// Build 10 Delete Dock buttons
DELETIONS.forEach((d, idx) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = `del-${d.id}`;
  btn.className = 'dock-btn';
  btn.title = `Toggle ${d.label}${idx < 9 ? ` (${idx + 1})` : ' (0)'}`;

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

// Build City Quick-Jump pills
CITIES.forEach((city, idx) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = `city-${city.id}`;
  btn.className = `city-pill${idx === 0 ? ' is-active' : ''}`;
  btn.textContent = city.name;
  btn.addEventListener('click', () => {
    audio.unlock();
    jumpToCity(city, true);
  });
  cityPinButtons.set(city.id, btn);
  cityPinsWrap.appendChild(btn);
});

// Initialize 3D Scene
scene = new PlanetScene(canvasRoot);
updateEndingsCounter(sim.discovered.size, ENDINGS.length);
updateCityCard(sim.getSnapshot());

// Load saved optional 3D Tiles API keys
try {
  const savedKeys = JSON.parse(localStorage.getItem(KEYS_STORAGE) || '{}');
  if (savedKeys.cesiumToken) inputCesium.value = savedKeys.cesiumToken;
  if (savedKeys.googleKey) inputGoogle.value = savedKeys.googleKey;
} catch {
  // ignore
}

// Title Screen -> Live Simulation
btnEnter.addEventListener('click', () => {
  audio.unlock();
  titleScreen.classList.add('is-leaving');
  hud.classList.remove('is-hidden');
  hud.setAttribute('aria-hidden', 'false');
  scene.setEntered(true);
  audio.playRestore();
});

// Scope toggles
btnScopeGlobal.addEventListener('click', () => {
  sim.setScope('global');
  btnScopeGlobal.classList.add('is-active');
  btnScopeRegional.classList.remove('is-active');
});
btnScopeRegional.addEventListener('click', () => {
  sim.setScope('regional');
  btnScopeRegional.classList.add('is-active');
  btnScopeGlobal.classList.remove('is-active');
});

// Camera modes
btnCamOrbit.addEventListener('click', () => {
  setCameraModeUI('orbit');
  scene?.returnToOrbit();
});
btnCamDrone.addEventListener('click', () => setCameraModeUI('drone'));
btnCamPhoto.addEventListener('click', () => setCameraModeUI('photo'));
btnExitPhoto.addEventListener('click', () => setCameraModeUI('orbit'));

// REC clip recorder
btnRec.addEventListener('click', toggleRecording);

// City search & random
citySearchForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const res = parseCoordQuery(citySearchInput.value);
  if (res) {
    jumpToCity(res.city, res.type === 'city');
    citySearchInput.value = '';
    citySearchInput.blur();
  }
});
btnRandomCity.addEventListener('click', () => {
  audio.unlock();
  const pick = CITIES[Math.floor(Math.random() * CITIES.length)];
  jumpToCity(pick, true);
});

// Settings modal
btnSettings.addEventListener('click', () => settingsModal.classList.remove('is-hidden'));
btnCloseSettings.addEventListener('click', () => settingsModal.classList.add('is-hidden'));
settingsModal.addEventListener('click', (e) => {
  if (e.target === settingsModal) settingsModal.classList.add('is-hidden');
});
btnSaveSettings.addEventListener('click', () => {
  try {
    localStorage.setItem(
      KEYS_STORAGE,
      JSON.stringify({
        cesiumToken: inputCesium.value.trim(),
        googleKey: inputGoogle.value.trim()
      })
    );
  } catch {
    // ignore
  }
  showToast('Engine Keys Saved');
  settingsModal.classList.add('is-hidden');
});
btnClearSettings.addEventListener('click', () => {
  inputCesium.value = '';
  inputGoogle.value = '';
  try {
    localStorage.removeItem(KEYS_STORAGE);
  } catch {
    // ignore
  }
  showToast('Default Engine Active');
});

// Time-Jump Scrubber
timeSlider.addEventListener('input', (e) => {
  audio.unlock();
  const val = parseFloat(e.target.value);
  sim.setTimeSlider(val);
  timeReadout.textContent = sim.timeInfo.label;
});

// Mute toggle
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

// Share card PNG + Copy
btnDownloadCard.addEventListener('click', () => {
  const snap = sim.getSnapshot();
  const ending = activeExtinctionEnding || sim.getDisplayEnding();
  const dataUrl = buildShareCardPNG(ending, snap);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `no-more-${ending.id}.png`;
  a.click();
});
btnCopySummary.addEventListener('click', async () => {
  const snap = sim.getSnapshot();
  const ending = activeExtinctionEnding || sim.getDisplayEnding();
  const text = `NO MORE — ${ending.title.toUpperCase()}\nDeleted: ${sim.getActiveLabels().join(', ')}\nTemp: ${formatTemp(snap.telemetry.tempC)} | Sea: ${formatSea(snap.telemetry.seaLevelM)} | O2: ${snap.telemetry.oxygenPct.toFixed(1)}% | Time: ${snap.timeInfo.label}\nFound ${snap.discoveredCount}/${snap.totalEndings} Endings.`;
  try {
    await navigator.clipboard.writeText(text);
    btnCopySummary.textContent = 'COPIED';
    setTimeout(() => (btnCopySummary.textContent = 'COPY'), 1600);
  } catch {
    btnCopySummary.textContent = 'COPY';
  }
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    endingsModal.classList.add('is-hidden');
    settingsModal.classList.add('is-hidden');
    closeExtinctionCard(true);
    setCameraModeUI('orbit');
    return;
  }
  if (e.target.tagName === 'INPUT') return;
  if (!titleScreen.classList.contains('is-leaving')) {
    if (e.key === 'Enter' || e.key === ' ') btnEnter.click();
    return;
  }
  const lower = e.key.toLowerCase();
  if (lower === 'r') sim.restore();
  else if (lower === 'm') btnMute.click();
  else if (lower === 'o') {
    setCameraModeUI('orbit');
    scene?.returnToOrbit();
  } else if (e.key === '0') {
    audio.unlock();
    sim.toggleDeletion(DELETIONS[9].id);
  } else {
    const idx = parseInt(e.key, 10) - 1;
    if (idx >= 0 && idx < 9) {
      audio.unlock();
      sim.toggleDeletion(DELETIONS[idx].id);
    }
  }
});

// Dirty-checked HUD DOM updates throttled to ~12 Hz (never blocks GPU frame loop)
const lastHud = {
  alt: '',
  temp: '',
  tempCls: '',
  sea: '',
  seaCls: '',
  o2: '',
  o2Cls: '',
  tilt: '',
  tiltCls: '',
  hab: '',
  habCls: '',
  habW: '',
  habBg: ''
};

function updateTelemetryUI(snapshot) {
  const { tempC, seaLevelM, oxygenPct, axisTiltDeg, habitabilityPct } = snapshot.telemetry;

  const altStr = formatAltitude(scene.getAltitudeKm());
  if (altStr !== lastHud.alt) {
    lastHud.alt = altStr;
    altBadge.textContent = altStr;
  }

  const tempStr = formatTemp(tempC);
  const tempCls = `diag-value${tempC > 75 || tempC < -40 ? ' is-crit' : tempC > 35 || tempC < -10 ? ' is-warn' : ''}`;
  if (tempStr !== lastHud.temp) { lastHud.temp = tempStr; statTemp.textContent = tempStr; }
  if (tempCls !== lastHud.tempCls) { lastHud.tempCls = tempCls; statTemp.className = tempCls; }

  const seaStr = formatSea(seaLevelM);
  const seaCls = `diag-value${seaLevelM < -500 || seaLevelM > 90 ? ' is-crit' : Math.abs(seaLevelM) > 15 ? ' is-warn' : ''}`;
  if (seaStr !== lastHud.sea) { lastHud.sea = seaStr; statSea.textContent = seaStr; }
  if (seaCls !== lastHud.seaCls) { lastHud.seaCls = seaCls; statSea.className = seaCls; }

  const o2Str = `${oxygenPct.toFixed(1)}%`;
  const o2Cls = `diag-value${oxygenPct < 8 ? ' is-crit' : oxygenPct < 16 ? ' is-warn' : ''}`;
  if (o2Str !== lastHud.o2) { lastHud.o2 = o2Str; statO2.textContent = o2Str; }
  if (o2Cls !== lastHud.o2Cls) { lastHud.o2Cls = o2Cls; statO2.className = o2Cls; }

  const tiltStr = `${axisTiltDeg.toFixed(1)}°`;
  const tiltCls = `diag-value${Math.abs(axisTiltDeg - 23.4) > 22 ? ' is-crit' : Math.abs(axisTiltDeg - 23.4) > 8 ? ' is-warn' : ''}`;
  if (tiltStr !== lastHud.tilt) { lastHud.tilt = tiltStr; statTilt.textContent = tiltStr; }
  if (tiltCls !== lastHud.tiltCls) { lastHud.tiltCls = tiltCls; statTilt.className = tiltCls; }

  const habRound = Math.round(habitabilityPct);
  const habStr = `${habRound}%`;
  const habCls = `diag-value diag-value--hab${habRound <= 25 ? ' is-crit' : habRound <= 65 ? ' is-warn' : ''}`;
  const habBg = habRound <= 25 ? '#EF4444' : habRound <= 65 ? '#F59E0B' : '#2563EB';
  if (habStr !== lastHud.hab) {
    lastHud.hab = habStr;
    statHab.textContent = habStr;
    habBarWrap.setAttribute('aria-valuenow', String(habRound));
  }
  if (habCls !== lastHud.habCls) { lastHud.habCls = habCls; statHab.className = habCls; }
  if (habStr !== lastHud.habW) { lastHud.habW = habStr; habBar.style.width = `${habitabilityPct.toFixed(1)}%`; }
  if (habBg !== lastHud.habBg) { lastHud.habBg = habBg; habBar.style.backgroundColor = habBg; }

  updateCityCard(snapshot);
}

// Frame-rate independent animation loop via renderer.setAnimationLoop()
let lastTs = performance.now();
let hudAccum = 0;
let isTabHidden = document.hidden;

function renderFrame(ts) {
  if (isTabHidden) return;
  const now = typeof ts === 'number' ? ts : performance.now();
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
  lastTs = now;

  const snapshot = sim.step(dt);
  scene.update(snapshot, dt);
  audio.update(snapshot, dt);

  hudAccum += dt;
  if (hudAccum >= 0.082) {
    hudAccum = 0;
    updateTelemetryUI(snapshot);
  }
}

document.addEventListener('visibilitychange', () => {
  isTabHidden = document.hidden;
  if (isTabHidden) {
    scene.renderer.setAnimationLoop(null);
  } else {
    lastTs = performance.now();
    scene.renderer.setAnimationLoop(renderFrame);
  }
});

if (!isTabHidden) {
  scene.renderer.setAnimationLoop(renderFrame);
}

window.__NO_MORE__ = {
  sim,
  scene,
  getPerfReport: () => scene.getPerfReport()
};
