/**
 * NO MORE v7.1 — Seamless 3-Stage Zoom Pipeline (Default HYBRID Satellite + Labels)
 * Optimized for ultra-smooth, low-RAM, zero-DOM-thrash performance across devices.
 *
 * Stage 1 (Altitude > 1,500 km): Three.js Orbital Globe
 * Stage 2 (1,500 km -> 120 m):   Google Photorealistic 3D Tiles (Map3DElement, mode: HYBRID)
 *                                when VITE_GOOGLE_MAPS_API_KEY is set, otherwise fast
 *                                MapLibre GL JS + Esri World Imagery + Roads & Place Labels (HYBRID)
 *                                with instant toggle to OpenFreeMap Vector 3D style.
 * Stage 3 (< 120 m):             Inline Google StreetViewPanorama + lazy StreetViewVFXOverlay.
 */

import { EXPLORER_CITIES } from './sim.js';

const GOOGLE_KEY = (import.meta.env?.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const VECTOR_STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

// Fast, CORS-friendly Hybrid Satellite + Transportation Roads + Place Labels style for MapLibre
const HYBRID_STYLE = {
  version: 8,
  sources: {
    'esri-imagery': {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 19
    },
    'esri-roads': {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 19
    },
    'esri-labels': {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 19
    }
  },
  layers: [
    { id: 'sat-base', type: 'raster', source: 'esri-imagery' },
    { id: 'road-overlay', type: 'raster', source: 'esri-roads', paint: { 'raster-opacity': 0.78 } },
    { id: 'place-labels', type: 'raster', source: 'esri-labels', paint: { 'raster-opacity': 0.96 } }
  ]
};

let googleMapsPromise = null;
function loadGoogleMapsSDK(apiKey) {
  if (!apiKey) return Promise.reject(new Error('No Google Maps API key'));
  if (typeof window !== 'undefined' && window.google?.maps?.importLibrary) {
    return Promise.resolve(window.google.maps);
  }
  if (!googleMapsPromise) {
    googleMapsPromise = new Promise((resolve, reject) => {
      const cbName = '__noMoreGoogleReady__';
      window[cbName] = () => {
        delete window[cbName];
        resolve(window.google.maps);
      };
      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=beta&loading=async&callback=${cbName}`;
      script.async = true;
      script.defer = true;
      script.onerror = () => {
        delete window[cbName];
        reject(new Error('Google Maps SDK failed to load'));
      };
      document.head.appendChild(script);
    });
  }
  return googleMapsPromise;
}

let mapLibrePromise = null;
function loadMapLibre() {
  if (!mapLibrePromise) {
    mapLibrePromise = Promise.all([
      import('maplibre-gl'),
      import('maplibre-gl/dist/maplibre-gl.css')
    ]).then(([mod]) => mod.default || mod);
  }
  return mapLibrePromise;
}

let svOverlayPromise = null;
function loadStreetViewVFX() {
  if (!svOverlayPromise) {
    svOverlayPromise = import('./streetViewVFX.js').then((m) => m.StreetViewVFXOverlay);
  }
  return svOverlayPromise;
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function kmToMapZoom(km) {
  const z = 14.5 - Math.log2(Math.max(0.08, km));
  return clamp(z, 3.2, 18.2);
}

export class SeamlessZoomPipeline {
  constructor(stage2Root, stage3Root, tintOverlay, attributionEl, opts = {}) {
    this.stage2Root = stage2Root;
    this.stage3Root = stage3Root;
    this.tintOverlay = tintOverlay;
    this.attributionEl = attributionEl;
    this.onLocationChange = opts.onLocationChange || null;
    this.crackMap = opts.crackMap || null;
    this.quality = opts.quality || 'balanced';
    this.mapMode = 'hybrid'; // Default: 'hybrid' | 'vector'

    this.hasGoogleKey = Boolean(GOOGLE_KEY);
    this.stage = 1;
    this.engine2 = 'none'; // 'google3d' | 'maplibre' | 'none'
    this.loading2 = false;
    this.loadingSVOverlay = false;
    this.failedGoogle = false;
    this.failedStage2 = false;
    this.failedSVOverlay = false;

    this.mapLibre = null;
    this.googleMap3D = null;
    this.googleMapModes = null;
    this.streetView = null;
    this.svOverlay = null;
    this.geocoder = null;

    this.lat = EXPLORER_CITIES[0].lat;
    this.lng = EXPLORER_CITIES[0].lng;
    this.lastSyncLat = null;
    this.lastSyncLng = null;
    this.lastSyncZoom = null;
    this._syncAccum = 0;

    this.stage2Opacity = 0;
    this.stage3Opacity = 0;

    // Dirty-check caches to eliminate per-frame DOM style mutations
    this._lastS2Str = '';
    this._lastS3Str = '';
    this._lastS2PE = '';
    this._lastS3PE = '';
    this._lastAttrHidden = true;
    this._lastTintSig = '';
    this._lastFilter = '';
    this._lastVig = '';
    this._isMarsHidden = false;
  }

  setQuality(tier) {
    this.quality = tier;
    this.svOverlay?.setQuality(tier);
  }

  setMapMode(mode) {
    const next = mode === 'vector' ? 'vector' : 'hybrid';
    if (next === this.mapMode) return this.mapMode;
    this.mapMode = next;

    if (this.engine2 === 'maplibre' && this.mapLibre) {
      this.mapLibre.setStyle(next === 'hybrid' ? HYBRID_STYLE : VECTOR_STYLE_URL, { diff: false });
      this._updateAttribution();
    } else if (this.engine2 === 'google3d' && this.googleMap3D) {
      const m = this.googleMapModes;
      this.googleMap3D.mode = next === 'hybrid' ? (m?.HYBRID || 'HYBRID') : (m?.SATELLITE || 'SATELLITE');
      this._updateAttribution();
    }
    return this.mapMode;
  }

  toggleMapMode() {
    return this.setMapMode(this.mapMode === 'hybrid' ? 'vector' : 'hybrid');
  }

  _updateAttribution() {
    if (!this.attributionEl) return;
    if (this.engine2 === 'google3d') {
      this.attributionEl.textContent =
        this.mapMode === 'hybrid'
          ? 'Google Maps 3D · Hybrid'
          : 'Google Maps Photorealistic 3D Tiles';
    } else if (this.engine2 === 'maplibre') {
      this.attributionEl.textContent =
        this.mapMode === 'hybrid'
          ? 'Hybrid · Esri World Imagery · © OpenStreetMap'
          : 'OpenFreeMap · © OpenStreetMap contributors';
    }
  }

  _shouldLoadStage2(altKm) {
    // Pre-warm earlier (< 3,500 km) so Hybrid satellite tiles are ready before crossfade starts
    return altKm < 3500;
  }

  async _ensureSVOverlay() {
    if (this.svOverlay || this.loadingSVOverlay || this.failedSVOverlay) return;
    this.loadingSVOverlay = true;
    try {
      const OverlayCls = await loadStreetViewVFX();
      this.svOverlay = new OverlayCls(this.stage3Root, this.crackMap, this.quality);
      this.svOverlay.setLocation(this.lat, this.lng);
      if (this.streetView) {
        this.svOverlay.bindGooglePanorama(this.streetView);
      }
    } catch {
      this.svOverlay = null;
      this.failedSVOverlay = true;
    } finally {
      this.loadingSVOverlay = false;
    }
  }

  async _ensureStage2() {
    if (this.engine2 !== 'none' || this.loading2 || this.failedStage2) return;
    this.loading2 = true;

    try {
      if (this.hasGoogleKey && !this.failedGoogle) {
        try {
          if (!window.gm_authFailure) {
            window.gm_authFailure = () => {
              this.failedGoogle = true;
              this.engine2 = 'none';
              this.googleMap3D = null;
              this.streetView = null;
              this._ensureStage2();
            };
          }
          const maps = await loadGoogleMapsSDK(GOOGLE_KEY);
          if (maps.importLibrary) {
            const lib = await maps.importLibrary('maps3d');
            const Map3DElement = lib?.Map3DElement;
            this.googleMapModes = lib?.MapMode || null;
            if (Map3DElement) {
              const modeVal =
                this.mapMode === 'hybrid'
                  ? (lib.MapMode?.HYBRID || 'HYBRID')
                  : (lib.MapMode?.SATELLITE || 'SATELLITE');
              const el3d = new Map3DElement({
                center: { lat: this.lat, lng: this.lng, altitude: 650 },
                range: 1800,
                tilt: 58,
                heading: 18,
                mode: modeVal
              });
              el3d.style.width = '100%';
              el3d.style.height = '100%';
              this.stage2Root.innerHTML = '';
              this.stage2Root.appendChild(el3d);
              this.googleMap3D = el3d;
              this.engine2 = 'google3d';
              this._updateAttribution();
              this.loading2 = false;
              return;
            }
          }
        } catch {
          this.failedGoogle = true;
        }
      }

      const maplibregl = await loadMapLibre();
      this.stage2Root.innerHTML = '';
      this.mapLibre = new maplibregl.Map({
        container: this.stage2Root,
        style: this.mapMode === 'hybrid' ? HYBRID_STYLE : VECTOR_STYLE_URL,
        center: [this.lng, this.lat],
        zoom: kmToMapZoom(12),
        pitch: 56,
        bearing: -16,
        antialias: false, // Faster raster compositing on all GPUs
        fadeDuration: 100,
        maxTileCacheSize: 64,
        refreshExpiredTiles: false,
        renderWorldCopies: false,
        preserveDrawingBuffer: false,
        scrollZoom: false,
        attributionControl: false
      });
      this.mapLibre.on('load', () => this.mapLibre?.resize());
      this.mapLibre.on('dragend', () => {
        if (!this.mapLibre) return;
        const c = this.mapLibre.getCenter();
        this.lat = c.lat;
        this.lng = c.lng;
        this.lastSyncLat = c.lat;
        this.lastSyncLng = c.lng;
        this.onLocationChange?.(c.lat, c.lng);
      });
      this.mapLibre.on('error', () => {});
      this.engine2 = 'maplibre';
      this._updateAttribution();
    } catch {
      this.engine2 = 'none';
      this.failedStage2 = true;
    } finally {
      this.loading2 = false;
    }
  }

  async _ensureStage3() {
    this._ensureSVOverlay();

    if (this.streetView) {
      this.streetView.setPosition({ lat: this.lat, lng: this.lng });
      this.svOverlay?.setLocation(this.lat, this.lng);
      return;
    }

    if (this.hasGoogleKey && !this.failedGoogle) {
      try {
        const maps = await loadGoogleMapsSDK(GOOGLE_KEY);
        const { StreetViewPanorama } = maps.importLibrary
          ? await maps.importLibrary('streetView')
          : maps;
        const host = document.createElement('div');
        host.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:1;';
        this.stage3Root.prepend(host);
        this.streetView = new StreetViewPanorama(host, {
          position: { lat: this.lat, lng: this.lng },
          pov: { heading: 95, pitch: 2 },
          zoom: 1,
          addressControl: false,
          fullscreenControl: false,
          motionTracking: false,
          disableDefaultUI: false
        });
        this.svOverlay?.bindGooglePanorama(this.streetView);
        if (this.attributionEl) {
          this.attributionEl.textContent = 'Google Street View';
        }
        return;
      } catch {
        this.failedGoogle = true;
      }
    }

    if (!this.stage3Root.dataset.fallbackMounted) {
      this.stage3Root.dataset.fallbackMounted = '1';
      const notice = document.createElement('div');
      notice.className = 'sv-inline-note';
      notice.innerHTML = `
        <div class="sv-inline-kicker">STREET ALTITUDE · ${this.lat.toFixed(4)}°, ${this.lng.toFixed(4)}°</div>
        <p class="sv-inline-sub">Drag to look around the horizon · toggle <strong>OCEANS</strong> or <strong>LOVE</strong> to see live disaster shaders. Set <code>VITE_GOOGLE_MAPS_API_KEY</code> for live Google 360° Street View.</p>
      `;
      this.stage3Root.appendChild(notice);
    } else {
      const k = this.stage3Root.querySelector('.sv-inline-kicker');
      if (k) k.textContent = `STREET ALTITUDE · ${this.lat.toFixed(4)}°, ${this.lng.toFixed(4)}°`;
    }
  }

  _applyDisasterTint(smooth) {
    if (!this.tintOverlay) return;
    const sv = smooth.supervolcano || 0;
    const ox = smooth.oxygenCollapse || 0;
    const od = smooth.oceanDrain || 0;
    const ia = smooth.iceAge || 0;
    const sf = smooth.solarFlare || 0;
    const em = smooth.empBlackout || 0;

    // Zero-allocation fast-path when all tints are inactive
    if (sv <= 0.04 && ox <= 0.04 && od <= 0.04 && ia <= 0.04 && sf <= 0.04 && em <= 0.04) {
      if (this._lastFilter !== '') {
        this._lastFilter = '';
        this.stage2Root.style.filter = '';
        this.stage3Root.style.filter = '';
      }
      if (this._lastVig !== '0.00') {
        this._lastVig = '0.00';
        this.tintOverlay.style.opacity = '0';
      }
      this._lastTintSig = '';
      return;
    }

    const sig = `${Math.round(sv * 50)}|${Math.round(ox * 50)}|${Math.round(od * 50)}|${Math.round(ia * 50)}|${Math.round(sf * 50)}|${Math.round(em * 50)}`;
    if (sig === this._lastTintSig) return;
    this._lastTintSig = sig;

    let filterStr = '';
    let vig = 0;

    if (sv > 0.04) {
      filterStr += `grayscale(${(sv * 0.78).toFixed(2)}) brightness(${(1.0 - sv * 0.36).toFixed(2)}) contrast(1.1) `;
    }
    if (ox > 0.04) {
      filterStr += `sepia(${(ox * 0.7).toFixed(2)}) hue-rotate(-14deg) `;
    }
    if (od > 0.04) {
      filterStr += `sepia(${(od * 0.38).toFixed(2)}) contrast(${(1.0 + od * 0.14).toFixed(2)}) `;
    }
    if (ia > 0.04) {
      filterStr += `hue-rotate(175deg) saturate(${(1.0 - ia * 0.35).toFixed(2)}) `;
    }
    if (sf > 0.04) {
      filterStr += `brightness(${(1.0 + sf * 0.25).toFixed(2)}) `;
    }
    if (em > 0.04) {
      filterStr += `brightness(${(1.0 - em * 0.55).toFixed(2)})`;
      vig = em * 0.85;
    }

    if (this._lastFilter !== filterStr) {
      this._lastFilter = filterStr;
      this.stage2Root.style.filter = filterStr;
      this.stage3Root.style.filter = filterStr;
    }
    const vigStr = vig.toFixed(2);
    if (this._lastVig !== vigStr) {
      this._lastVig = vigStr;
      this.tintOverlay.style.opacity = vigStr;
    }
  }

  sync(altKm, lat, lng, planet, simSmooth, dt = 0.016) {
    if (planet !== 'earth') {
      if (this._isMarsHidden) return { stage: 1, pauseGlobe: false };
      this._isMarsHidden = true;
      this.stage = 1;
      this.stage2Opacity = 0;
      this.stage3Opacity = 0;
      this.stage2Root.style.opacity = '0';
      this.stage2Root.style.pointerEvents = 'none';
      this.stage3Root.style.opacity = '0';
      this.stage3Root.style.pointerEvents = 'none';
      this._lastS2Str = '0.000';
      this._lastS3Str = '0.000';
      this._lastS2PE = 'none';
      this._lastS3PE = 'none';
      if (this.attributionEl && !this._lastAttrHidden) {
        this._lastAttrHidden = true;
        this.attributionEl.classList.add('is-hidden');
      }
      return { stage: 1, pauseGlobe: false };
    }
    this._isMarsHidden = false;

    this.lat = lat;
    this.lng = lng;

    if (this._shouldLoadStage2(altKm)) {
      this._ensureStage2();
    }

    const rawS2 = clamp((1500 - altKm) / 850, 0, 1);
    const s2 = this.engine2 !== 'none' ? rawS2 : 0;
    const s3 = altKm <= 0.14 ? clamp((0.14 - altKm) / 0.09, 0, 1) : 0;

    this.stage2Opacity = s2;
    this.stage3Opacity = s3;
    this.stage = s3 > 0.35 ? 3 : rawS2 > 0.25 ? 2 : 1;

    // Dirty-checked DOM style updates (zero thrash in Stage 1 orbit!)
    const s2Str = s2 === 0 ? '0' : s2 === 1 ? '1' : s2.toFixed(3);
    if (s2Str !== this._lastS2Str) {
      this._lastS2Str = s2Str;
      this.stage2Root.style.opacity = s2Str;
    }
    const s2PE = s2 > 0.6 && s3 < 0.4 ? 'auto' : 'none';
    if (s2PE !== this._lastS2PE) {
      this._lastS2PE = s2PE;
      this.stage2Root.style.pointerEvents = s2PE;
    }
    const s3Str = s3 === 0 ? '0' : s3 === 1 ? '1' : s3.toFixed(3);
    if (s3Str !== this._lastS3Str) {
      this._lastS3Str = s3Str;
      this.stage3Root.style.opacity = s3Str;
    }
    const s3PE = s3 > 0.5 ? 'auto' : 'none';
    if (s3PE !== this._lastS3PE) {
      this._lastS3PE = s3PE;
      this.stage3Root.style.pointerEvents = s3PE;
    }

    // Throttle Stage 2 map camera sync (~30 Hz) to keep scrolling silky smooth
    if (s2 > 0.02 && this.engine2 !== 'none') {
      this._syncAccum += dt;
      if (this._syncAccum >= 0.032) {
        const targetZoom = kmToMapZoom(altKm);
        const moved =
          this.lastSyncLat === null ||
          Math.abs(this.lat - this.lastSyncLat) > 0.004 ||
          Math.abs(this.lng - this.lastSyncLng) > 0.004 ||
          Math.abs(targetZoom - this.lastSyncZoom) > 0.06;

        if (moved) {
          this._syncAccum = 0;
          this.lastSyncLat = this.lat;
          this.lastSyncLng = this.lng;
          this.lastSyncZoom = targetZoom;

          if (this.engine2 === 'maplibre' && this.mapLibre) {
            this.mapLibre.jumpTo({
              center: [this.lng, this.lat],
              zoom: targetZoom,
              pitch: clamp(32 + (1 - clamp(altKm / 120, 0, 1)) * 28, 32, 62)
            });
          } else if (this.engine2 === 'google3d' && this.googleMap3D) {
            this.googleMap3D.center = { lat: this.lat, lng: this.lng, altitude: Math.max(40, altKm * 1000 * 0.25) };
            this.googleMap3D.range = Math.max(120, altKm * 1000);
          }
        }
      }
    }

    if (s3 > 0.05) {
      this._ensureStage3();
      this.svOverlay?.setLocation(this.lat, this.lng);
      this.svOverlay?.update(dt, simSmooth, true);
    }

    const attrHidden = s2 < 0.15 && s3 < 0.15;
    if (this.attributionEl && attrHidden !== this._lastAttrHidden) {
      this._lastAttrHidden = attrHidden;
      this.attributionEl.classList.toggle('is-hidden', attrHidden);
    }

    // Only mutate tint DOM when Stage 2 or Stage 3 is actually visible
    if (s2 > 0.02 || s3 > 0.02) {
      this._applyDisasterTint(simSmooth);
    }

    const pauseGlobe = (this.engine2 !== 'none' && s2 >= 0.99) || s3 >= 0.99;
    return { stage: this.stage, pauseGlobe };
  }

  async searchPlace(query) {
    const q = (query || '').trim();
    if (!q) return null;

    const hit = EXPLORER_CITIES.find((c) => c.name.toLowerCase().includes(q.toLowerCase()));
    if (hit) return { name: hit.name, lat: hit.lat, lng: hit.lng };

    const coord = q.match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/);
    if (coord) {
      return {
        name: `${parseFloat(coord[1]).toFixed(2)}°, ${parseFloat(coord[2]).toFixed(2)}°`,
        lat: clamp(parseFloat(coord[1]), -85, 85),
        lng: ((parseFloat(coord[2]) + 540) % 360) - 180
      };
    }

    if (this.hasGoogleKey && !this.failedGoogle) {
      try {
        const maps = await loadGoogleMapsSDK(GOOGLE_KEY);
        if (!this.geocoder) this.geocoder = new maps.Geocoder();
        const res = await this.geocoder.geocode({ address: q });
        const first = res?.results?.[0];
        if (first?.geometry?.location) {
          return {
            name: first.formatted_address?.split(',')[0] || q,
            lat: first.geometry.location.lat(),
            lng: first.geometry.location.lng()
          };
        }
      } catch {}
    }

    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return {
          name: (data[0].display_name || q).split(',')[0],
          lat: parseFloat(data[0].lat),
          lng: parseFloat(data[0].lon)
        };
      }
    } catch {}
    return null;
  }

  dispose() {
    this.svOverlay?.dispose();
    this.svOverlay = null;
    this.mapLibre?.remove();
    this.mapLibre = null;
    this.googleMap3D = null;
    this.streetView = null;
  }
}
