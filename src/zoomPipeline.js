/**
 * NO MORE v4 — Unified Seamless 3-Stage Zoom Pipeline (Zero Separate Popup Modal).
 *
 * Stage 1 (Altitude > 1,500 km): Three.js Orbital Globe (handled by PlanetScene)
 * Stage 2 (1,500 km -> 120 m):   Google Photorealistic 3D Tiles (Map3DElement) if
 *                                VITE_GOOGLE_MAPS_API_KEY is configured, otherwise
 *                                seamless MapLibre GL JS + OpenFreeMap 3D buildings fallback.
 * Stage 3 (< 120 m):             Inline Google StreetViewPanorama pinned to exact (lat, lng)
 *                                (or crisp zero-key notice with "Back to Sky" pill).
 *
 * Heavy libraries (maplibre-gl, Google Maps JS SDK) load LAZILY only below 2,000 km.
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

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function kmToMapZoom(km) {
  // Smooth mapping: 1,500 km -> z4, 150 km -> z8, 10 km -> z12, 0.5 km -> z15.5, 0.12 km -> z17.5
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

    this.hasGoogleKey = Boolean(GOOGLE_KEY);
    this.stage = 1; // 1 = Orbit, 2 = 3D Tiles / City, 3 = Street View
    this.engine2 = 'none'; // 'google3d' | 'maplibre' | 'none'
    this.loading2 = false;
    this.failedGoogle = false;

    this.mapLibre = null;
    this.googleMap3D = null;
    this.streetView = null;
    this.geocoder = null;

    this.lat = EXPLORER_CITIES[0].lat;
    this.lng = EXPLORER_CITIES[0].lng;
    this.lastSyncLat = null;
    this.lastSyncLng = null;
    this.lastSyncZoom = null;

    this.stage2Opacity = 0;
    this.stage3Opacity = 0;
  }

  _shouldLoadStage2(altKm) {
    return altKm < 2000;
  }

  async _ensureStage2() {
    if (this.engine2 !== 'none' || this.loading2) return;
    this.loading2 = true;

    try {
      if (this.hasGoogleKey && !this.failedGoogle) {
        try {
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

      // Listen for Google auth failure (invalid/restricted key) to seamlessly fall back
      if (this.hasGoogleKey && !this.failedGoogle && !window.gm_authFailure) {
        window.gm_authFailure = () => {
          this.failedGoogle = true;
          this.engine2 = 'none';
          this.googleMap3D = null;
          this.streetView = null;
          this._ensureStage2();
        };
      }

      // Seamless zero-key fallback: MapLibre GL JS + OpenFreeMap 3D extruded buildings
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
        scrollZoom: false, // Unified altitude controller owns wheel/pinch seamlessly!
        attributionControl: false
      });
      this.mapLibre.on('load', () => {
        this.mapLibre?.resize();
      });
      this.mapLibre.on('dragend', () => {
        if (!this.mapLibre) return;
        const c = this.mapLibre.getCenter();
        this.lat = c.lat;
        this.lng = c.lng;
        this.lastSyncLat = c.lat;
        this.lastSyncLng = c.lng;
        this.onLocationChange?.(c.lat, c.lng);
      });
      this.mapLibre.on('error', () => {
        // Silently absorb external tile errors when offline/restricted
      });
      this.engine2 = 'maplibre';
      if (this.attributionEl) {
        this.attributionEl.textContent = 'OpenFreeMap · © OpenStreetMap contributors';
        this.attributionEl.classList.remove('is-hidden');
      }
    } catch {
      this.engine2 = 'none';
    } finally {
      this.loading2 = false;
    }
  }

  async _ensureStage3() {
    if (this.streetView) {
      this.streetView.setPosition({ lat: this.lat, lng: this.lng });
      return;
    }

    if (this.hasGoogleKey && !this.failedGoogle) {
      try {
        const maps = await loadGoogleMapsSDK(GOOGLE_KEY);
        const { StreetViewPanorama } = maps.importLibrary
          ? await maps.importLibrary('streetView')
          : maps;
        this.stage3Root.innerHTML = '';
        this.streetView = new StreetViewPanorama(this.stage3Root, {
          position: { lat: this.lat, lng: this.lng },
          pov: { heading: 185, pitch: 4 },
          zoom: 1,
          addressControl: false,
          fullscreenControl: false,
          motionTracking: false,
          disableDefaultUI: false
        });
        if (this.attributionEl) {
          this.attributionEl.textContent = 'Google Street View';
          this.attributionEl.classList.remove('is-hidden');
        }
        return;
      } catch {
        this.failedGoogle = true;
      }
    }

    // Zero-key clean inline fallback (never hard-crashes)
    if (!this.stage3Root.dataset.fallbackMounted) {
      this.stage3Root.dataset.fallbackMounted = '1';
      this.stage3Root.innerHTML = `
        <div class="sv-inline-fallback">
          <div class="sv-inline-kicker">STREET ALTITUDE · ${this.lat.toFixed(4)}°, ${this.lng.toFixed(4)}°</div>
          <p class="sv-inline-title">Live 360° Street View</p>
          <p class="sv-inline-sub">Set <code>VITE_GOOGLE_MAPS_API_KEY</code> in your environment to unlock live Google Street View &amp; Photorealistic 3D Tiles inside this viewport. Scroll out or tap <strong>↑ Back to Sky</strong> to return to 3D buildings and orbit.</p>
        </div>
      `;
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

  sync(altKm, lat, lng, planet, simSmooth) {
    // Only engage Stage 2/3 while viewing Earth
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

    // Lazy trigger below 2,000 km
    if (this._shouldLoadStage2(altKm)) {
      this._ensureStage2();
    }

    // Compute smooth crossfade opacities
    // Stage 2 fades in cleanly from 1,500 km -> 650 km
    const s2 = clamp((1500 - altKm) / 850, 0, 1);
    // Stage 3 fades in cleanly below 120 m (0.12 km) -> 0.05 km
    const s3 = altKm <= 0.14 ? clamp((0.14 - altKm) / 0.09, 0, 1) : 0;

    this.stage2Opacity = s2;
    this.stage3Opacity = s3;
    this.stage = s3 > 0.35 ? 3 : s2 > 0.25 ? 2 : 1;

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
    }

    if (this.attributionEl) {
      this.attributionEl.classList.toggle('is-hidden', s2 < 0.15 && s3 < 0.15);
    }

    this._applyDisasterTint(simSmooth);

    // Pause Three.js orbital loop whenever Stage 2 or 3 fully covers the viewport
    const pauseGlobe = s2 >= 0.99 || s3 >= 0.99;
    return { stage: this.stage, pauseGlobe };
  }

  async searchPlace(query) {
    const q = (query || '').trim();
    if (!q) return null;

    // 1. Check built-in cities instantly
    const hit = EXPLORER_CITIES.find((c) => c.name.toLowerCase().includes(q.toLowerCase()));
    if (hit) return { name: hit.name, lat: hit.lat, lng: hit.lng };

    // 2. Coordinate input ("10.79, 78.70")
    const coord = q.match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/);
    if (coord) {
      return {
        name: `${parseFloat(coord[1]).toFixed(2)}°, ${parseFloat(coord[2]).toFixed(2)}°`,
        lat: clamp(parseFloat(coord[1]), -85, 85),
        lng: ((parseFloat(coord[2]) + 540) % 360) - 180
      };
    }

    // 3. Google Geocoder when key active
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
      } catch {
        // Fall through to Nominatim
      }
    }

    // 4. OpenStreetMap Nominatim free fallback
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
    } catch {
      // ignore offline
    }
    return null;
  }

  dispose() {
    this.mapLibre?.remove();
    this.mapLibre = null;
    this.googleMap3D = null;
    this.streetView = null;
  }
}
