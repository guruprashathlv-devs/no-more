/**
 * NO MORE v3 — Lazy-Loaded Real-World City & Street View Explorer.
 * Dynamically imports MapLibre GL JS + OpenFreeMap (3D extruded buildings, ZERO API key)
 * ONLY when opened so the initial bundle stays lightweight and mobile loads instantly.
 * Also supports optional user-supplied Google Maps Embed API key (stored in localStorage)
 * for 360° interactive Street View panoramas.
 */

import { EXPLORER_CITIES } from './sim.js';

const GMAPS_KEY_STORAGE = 'no-more:gmaps-embed-key';

let maplibreglPromise = null;
async function loadMapLibre() {
  if (!maplibreglPromise) {
    maplibreglPromise = Promise.all([
      import('maplibre-gl'),
      import('maplibre-gl/dist/maplibre-gl.css')
    ]).then(([mod]) => mod.default || mod);
  }
  return maplibreglPromise;
}

export class StreetViewExplorer {
  constructor(rootEl, { onClose, getStatus }) {
    this.rootEl = rootEl;
    this.onClose = onClose;
    this.getStatus = getStatus;
    this.map = null;
    this.mode = 'map3d'; // 'map3d' | 'streetview'
    this.currentCity = EXPLORER_CITIES[0];
    this.isOpen = false;
    this._statusTimer = null;

    this._buildDOM();
  }

  _getKey() {
    try {
      return localStorage.getItem(GMAPS_KEY_STORAGE) || '';
    } catch {
      return '';
    }
  }

  _setKey(val) {
    try {
      if (val) localStorage.setItem(GMAPS_KEY_STORAGE, val.trim());
      else localStorage.removeItem(GMAPS_KEY_STORAGE);
    } catch {
      // ignore
    }
  }

  _buildDOM() {
    this.rootEl.innerHTML = `
      <div class="explorer-shell">
        <div class="explorer-top">
          <div class="explorer-title-wrap">
            <span class="explorer-kicker">REAL-WORLD EXPLORER</span>
            <h2 class="explorer-city" id="exp-city-name">Tokyo</h2>
            <span class="explorer-status is-ok" id="exp-status-pill">Stability 100% — Nominal</span>
          </div>

          <div class="explorer-controls">
            <form id="exp-search-form" class="exp-search-form">
              <input id="exp-search-input" class="exp-search-input" type="text" placeholder="Search city or town..." aria-label="Search any city or town" />
            </form>
            <div class="exp-mode-switch">
              <button type="button" id="exp-mode-3d" class="exp-mode-btn is-active">3D CITY</button>
              <button type="button" id="exp-mode-sv" class="exp-mode-btn">STREET VIEW</button>
            </div>
            <button type="button" id="exp-key-btn" class="icon-btn" title="Google Street View API Key (Optional)" aria-label="Street View Settings">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
            </button>
            <button type="button" id="exp-close-btn" class="icon-btn" title="Close Explorer (Esc)" aria-label="Close Explorer">✕</button>
          </div>
        </div>

        <div class="explorer-cities" id="exp-city-pills"></div>

        <div class="explorer-key-bar is-hidden" id="exp-key-bar">
          <input id="exp-key-input" class="exp-key-input" type="password" placeholder="Optional Google Maps Embed API key (stored in localStorage)" autocomplete="off" />
          <button type="button" id="exp-key-save" class="custom-add-btn">SAVE</button>
          <button type="button" id="exp-key-clear" class="preset-chip">CLEAR</button>
        </div>

        <div class="explorer-viewport">
          <div id="exp-map-container" class="exp-map-container"></div>
          <iframe
            id="exp-sv-iframe"
            class="exp-sv-iframe is-hidden"
            loading="lazy"
            referrerpolicy="no-referrer-when-downgrade"
            allowfullscreen
            title="Google Street View Panorama"
          ></iframe>
          <div id="exp-sv-empty" class="exp-sv-empty is-hidden">
            <p class="exp-sv-empty-title">360° Street View Panorama</p>
            <p class="exp-sv-empty-sub">Add an optional free Google Maps Embed API key using the ⚙ button above, or switch to <strong>3D CITY</strong> for zero-key OpenFreeMap 3D buildings.</p>
          </div>
          <div id="exp-loading" class="exp-loading">Loading 3D city tiles…</div>
        </div>
      </div>
    `;

    this.cityNameEl = this.rootEl.querySelector('#exp-city-name');
    this.statusPill = this.rootEl.querySelector('#exp-status-pill');
    this.mapContainer = this.rootEl.querySelector('#exp-map-container');
    this.svIframe = this.rootEl.querySelector('#exp-sv-iframe');
    this.svEmpty = this.rootEl.querySelector('#exp-sv-empty');
    this.loadingEl = this.rootEl.querySelector('#exp-loading');
    this.btn3D = this.rootEl.querySelector('#exp-mode-3d');
    this.btnSV = this.rootEl.querySelector('#exp-mode-sv');
    this.keyBar = this.rootEl.querySelector('#exp-key-bar');
    this.keyInput = this.rootEl.querySelector('#exp-key-input');

    const pillsWrap = this.rootEl.querySelector('#exp-city-pills');
    this.pillMap = new Map();
    EXPLORER_CITIES.forEach((city) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-chip';
      btn.textContent = city.name;
      btn.addEventListener('click', () => this.goToCity(city));
      pillsWrap.appendChild(btn);
      this.pillMap.set(city.id, btn);
    });

    this.btn3D.addEventListener('click', () => this.setMode('map3d'));
    this.btnSV.addEventListener('click', () => this.setMode('streetview'));
    this.rootEl.querySelector('#exp-close-btn').addEventListener('click', () => this.close());
    this.rootEl.querySelector('#exp-key-btn').addEventListener('click', () => {
      this.keyInput.value = this._getKey();
      this.keyBar.classList.toggle('is-hidden');
    });
    this.rootEl.querySelector('#exp-key-save').addEventListener('click', () => {
      this._setKey(this.keyInput.value);
      this.keyBar.classList.add('is-hidden');
      if (this.mode === 'streetview') this._renderStreetView();
    });
    this.rootEl.querySelector('#exp-key-clear').addEventListener('click', () => {
      this._setKey('');
      this.keyInput.value = '';
      if (this.mode === 'streetview') this._renderStreetView();
    });

    this.rootEl.querySelector('#exp-search-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = this.rootEl.querySelector('#exp-search-input');
      const q = input.value.trim();
      if (!q) return;
      await this._searchLocation(q);
      input.value = '';
    });
  }

  async _searchLocation(query) {
    const local = EXPLORER_CITIES.find((c) => c.name.toLowerCase().includes(query.toLowerCase()));
    if (local) {
      this.goToCity(local);
      return;
    }
    this.loadingEl.textContent = `Locating "${query}"…`;
    this.loadingEl.classList.remove('is-hidden');
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`);
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        const hit = data[0];
        this.goToCity({
          id: 'custom-search',
          name: (hit.display_name || query).split(',')[0],
          lat: parseFloat(hit.lat),
          lng: parseFloat(hit.lon)
        });
      }
    } catch {
      // ignore offline error
    } finally {
      this.loadingEl.classList.add('is-hidden');
    }
  }

  async open(city = this.currentCity) {
    this.isOpen = true;
    this.rootEl.classList.remove('is-hidden');
    this.currentCity = city || EXPLORER_CITIES[0];
    this._syncStatus();
    clearInterval(this._statusTimer);
    this._statusTimer = setInterval(() => this._syncStatus(), 1000);

    const hasKey = Boolean(this._getKey());
    this.mode = hasKey ? 'streetview' : 'map3d';
    this._updateModeButtons();
    await this.goToCity(this.currentCity);
  }

  close() {
    this.isOpen = false;
    this.rootEl.classList.add('is-hidden');
    clearInterval(this._statusTimer);
    this.onClose?.();
  }

  _syncStatus() {
    if (!this.getStatus) return;
    const st = this.getStatus();
    this.statusPill.textContent = st.text;
    this.statusPill.className = `explorer-status is-${st.level}`;
  }

  _updateModeButtons() {
    this.btn3D.classList.toggle('is-active', this.mode === 'map3d');
    this.btnSV.classList.toggle('is-active', this.mode === 'streetview');
  }

  setMode(mode) {
    this.mode = mode;
    this._updateModeButtons();
    if (mode === 'streetview') {
      this.mapContainer.classList.add('is-hidden');
      this.loadingEl.classList.add('is-hidden');
      this._renderStreetView();
    } else {
      this.svIframe.classList.add('is-hidden');
      this.svEmpty.classList.add('is-hidden');
      this.mapContainer.classList.remove('is-hidden');
      this._renderMap3D();
    }
  }

  _renderStreetView() {
    const key = this._getKey();
    if (!key) {
      this.svIframe.classList.add('is-hidden');
      this.svEmpty.classList.remove('is-hidden');
      return;
    }
    this.svEmpty.classList.add('is-hidden');
    this.svIframe.classList.remove('is-hidden');
    const url = `https://www.google.com/maps/embed/v1/streetview?key=${encodeURIComponent(key)}&location=${this.currentCity.lat},${this.currentCity.lng}&heading=210&pitch=5&fov=90`;
    if (this.svIframe.src !== url) this.svIframe.src = url;
  }

  async _renderMap3D() {
    this.loadingEl.textContent = 'Loading 3D city tiles…';
    this.loadingEl.classList.remove('is-hidden');
    try {
      const maplibregl = await loadMapLibre();
      if (!this.map) {
        this.map = new maplibregl.Map({
          container: this.mapContainer,
          style: 'https://tiles.openfreemap.org/styles/liberty',
          center: [this.currentCity.lng, this.currentCity.lat],
          zoom: 15.2,
          pitch: 56,
          bearing: -18,
          antialias: true
        });
        this.map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'bottom-right');
        this.map.on('load', () => {
          this.loadingEl.classList.add('is-hidden');
        });
        this.map.on('error', () => {
          this.loadingEl.textContent = 'Offline or tiles unavailable — switch to Street View key.';
        });
      } else {
        this.map.resize();
        this.map.flyTo({
          center: [this.currentCity.lng, this.currentCity.lat],
          zoom: 15.2,
          pitch: 56,
          bearing: -18,
          duration: 1100
        });
        this.loadingEl.classList.add('is-hidden');
      }
    } catch {
      this.loadingEl.textContent = '3D map loader unavailable.';
    }
  }

  async goToCity(city) {
    this.currentCity = city;
    this.cityNameEl.textContent = city.name;
    this.pillMap.forEach((btn, id) => {
      btn.classList.toggle('is-active', id === city.id);
    });
    if (this.mode === 'streetview') this._renderStreetView();
    else await this._renderMap3D();
  }

  destroy() {
    clearInterval(this._statusTimer);
    if (this.map) {
      this.map.remove();
      this.map = null;
    }
  }
}
