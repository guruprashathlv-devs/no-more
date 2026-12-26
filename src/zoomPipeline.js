/**
 * NO MORE v5 — Unified Seamless 3-Stage Zoom Pipeline + Lazy StreetViewVFXOverlay.
 *
 * Stage 1 (Altitude > 1,500 km): Three.js Orbital Globe (handled by PlanetScene)
 * Stage 2 (1,500 km -> 120 m):   Google Photorealistic 3D Tiles (Map3DElement) if
 *                                VITE_GOOGLE_MAPS_API_KEY is configured, otherwise
 *                                seamless MapLibre GL JS + OpenFreeMap 3D buildings fallback.
 * Stage 3 (< 120 m):             Inline Google StreetViewPanorama pinned to exact (lat, lng)
 *                                + LAZY StreetViewVFXOverlay (GLSL cracked seabed, heat haze,
 *                                salt dust, black star sky, ash/smog, frost creep, skyline
 *                                missiles synced live to heading/pitch/zoom!).
 */

import { EXPLORER_CITIES } from './sim.js';

const GOOGLE_KEY = (import.meta.env?.VITE_GOOGLE_MAPS_API_KEY || '').trim();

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

    this.hasGoogleKey = Boolean(GOOGLE_KEY);
    this.stage = 1; // 1 = Orbit, 2 = 3D Tiles / City, 3 = Street View
    this.engine2 = 'none'; // 'google3d' | 'maplibre' | 'none'
    this.loading2 = false;
    this.loadingSVOverlay = false;
    this.failedGoogle = false;
    this.failedStage2 = false;
    this.failedSVOverlay = false;

    this.mapLibre = null;
    this.googleMap3D = null;
    this.streetView = null;
    this.svOverlay = null;
    this.geocoder = null;

    this.lat = EXPLORER_CITIES[0].lat;
    this.lng = EXPLORER_CITIES[0].lng;
    this.lastSyncLat = null;
    this.lastSyncLng = null;
    this.lastSyncZoom = null;

    this.stage2Opacity = 0;
    this.stage3Opacity = 0;
  }

  setQuality(tier) {
    this.quality = tier;
    this.svOverlay?.setQuality(tier);
  }

  _shouldLoadStage2(altKm) {
    return altKm < 2000;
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
            const { Map3DElement } = await maps.importLibrary('maps3d');
            if (Map3DElement) {
              const el3d = new Map3DElement({
                center: { lat: this.lat, lng: this.lng, altitude: 650 },
                range: 1800,
                tilt: 58,
                heading: 18
              });
              el3d.style.width = '100%';
              el3d.style.height = '100%';
              this.stage2Root.innerHTML = '';
              this.stage2Root.appendChild(el3d);
              this.googleMap3D = el3d;
              this.engine2 = 'google3d';
              if (this.attributionEl) {
                this.attributionEl.textContent = 'Google Maps Photorealistic 3D Tiles';
                this.attributionEl.classList.remove('is-hidden');
              }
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
        style: 'https://tiles.openfreemap.org/styles/liberty',
        center: [this.lng, this.lat],
        zoom: kmToMapZoom(12),
        pitch: 56,
        bearing: -16,
        antialias: true,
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
      if (this.attributionEl) {
        this.attributionEl.textContent = 'OpenFreeMap · © OpenStreetMap contributors';
        this.attributionEl.classList.remove('is-hidden');
      }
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
          this.attributionEl.classList.remove('is-hidden');
        }
        return;
      } catch {
        this.failedGoogle = true;
      }
    }

    // Zero-key interactive fallback behind the live GLSL StreetViewVFXOverlay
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
    const filters = [];
    let vig = 0;

    if ((smooth.supervolcano || 0) > 0.04) {
      filters.push(`grayscale(${(smooth.supervolcano * 0.78).toFixed(2)})`);
      filters.push(`brightness(${(1.0 - smooth.supervolcano * 0.36).toFixed(2)})`);
      filters.push('contrast(1.1)');
    }
    if ((smooth.oxygenCollapse || 0) > 0.04) {
      filters.push(`sepia(${(smooth.oxygenCollapse * 0.7).toFixed(2)})`);
      filters.push('hue-rotate(-14deg)');
    }
    if ((smooth.oceanDrain || 0) > 0.04) {
      filters.push(`sepia(${(smooth.oceanDrain * 0.38).toFixed(2)})`);
      filters.push(`contrast(${(1.0 + smooth.oceanDrain * 0.14).toFixed(2)})`);
    }
    if ((smooth.iceAge || 0) > 0.04) {
      filters.push('hue-rotate(175deg)');
      filters.push(`saturate(${(1.0 - smooth.iceAge * 0.35).toFixed(2)})`);
    }
    if ((smooth.solarFlare || 0) > 0.04) {
      filters.push(`brightness(${(1.0 + smooth.solarFlare * 0.25).toFixed(2)})`);
    }
    if ((smooth.empBlackout || 0) > 0.04) {
      filters.push(`brightness(${(1.0 - smooth.empBlackout * 0.55).toFixed(2)})`);
      vig = smooth.empBlackout * 0.85;
    }

    const filterStr = filters.join(' ');
    if (this.stage2Root.style.filter !== filterStr) this.stage2Root.style.filter = filterStr;
    if (this.stage3Root.style.filter !== filterStr) this.stage3Root.style.filter = filterStr;
    const vigStr = vig.toFixed(2);
    if (this.tintOverlay.style.opacity !== vigStr) this.tintOverlay.style.opacity = vigStr;
  }

  sync(altKm, lat, lng, planet, simSmooth, dt = 0.016) {
    if (planet !== 'earth') {
      this.stage = 1;
      this.stage2Opacity = 0;
      this.stage3Opacity = 0;
      this.stage2Root.style.opacity = '0';
      this.stage2Root.style.pointerEvents = 'none';
      this.stage3Root.style.opacity = '0';
      this.stage3Root.style.pointerEvents = 'none';
      if (this.attributionEl) this.attributionEl.classList.add('is-hidden');
      return { stage: 1, pauseGlobe: false };
    }

    this.lat = lat;
    this.lng = lng;

    if (this._shouldLoadStage2(altKm)) {
      this._ensureStage2();
    }

    // Crossfade opacities: Orbit -> 3D City (1,500 -> 650 km) -> Street View (< 140 m)
    const rawS2 = clamp((1500 - altKm) / 850, 0, 1);
    const s2 = this.engine2 !== 'none' ? rawS2 : 0;
    const s3 = altKm <= 0.14 ? clamp((0.14 - altKm) / 0.09, 0, 1) : 0;

    this.stage2Opacity = s2;
    this.stage3Opacity = s3;
    this.stage = s3 > 0.35 ? 3 : rawS2 > 0.25 ? 2 : 1;

    this.stage2Root.style.opacity = s2.toFixed(3);
    this.stage2Root.style.pointerEvents = s2 > 0.6 && s3 < 0.4 ? 'auto' : 'none';
    this.stage3Root.style.opacity = s3.toFixed(3);
    this.stage3Root.style.pointerEvents = s3 > 0.5 ? 'auto' : 'none';

    if (s2 > 0.02 && this.engine2 !== 'none') {
      const targetZoom = kmToMapZoom(altKm);
      const moved =
        this.lastSyncLat === null ||
        Math.abs(this.lat - this.lastSyncLat) > 0.004 ||
        Math.abs(this.lng - this.lastSyncLng) > 0.004 ||
        Math.abs(targetZoom - this.lastSyncZoom) > 0.06;

      if (moved) {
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

    if (s3 > 0.05) {
      this._ensureStage3();
      this.svOverlay?.setLocation(this.lat, this.lng);
      this.svOverlay?.update(dt, simSmooth, true);
    }

    if (this.attributionEl) {
      this.attributionEl.classList.toggle('is-hidden', s2 < 0.15 && s3 < 0.15);
    }

    this._applyDisasterTint(simSmooth);

    // Pause Three.js orbital GPU rendering whenever Stage 2 (mounted) or 3 fully covers viewport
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
