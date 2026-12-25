/**
 * Global city catalog with exact lat/lng coordinates, timezone offsets,
 * estimated populations, elevations, and iconic skyline profiles.
 * Shared cleanly between sim.js (regional deletion state), infra.js (flight arcs),
 * and citySkylines.js (instanced 3D street-level skylines).
 */

export const CITIES = [
  {
    id: 'tokyo',
    name: 'Tokyo',
    country: 'JP',
    lat: 35.6762,
    lng: 139.6503,
    tzOffset: 9,
    population: '37.1M',
    elevationM: 40,
    coastal: true,
    towerCount: 92,
    maxHeight: 0.019,
    accent: '#38bdf8'
  },
  {
    id: 'new-york',
    name: 'New York',
    country: 'US',
    lat: 40.7128,
    lng: -74.006,
    tzOffset: -5,
    population: '19.6M',
    elevationM: 10,
    coastal: true,
    towerCount: 96,
    maxHeight: 0.022,
    accent: '#60a5fa'
  },
  {
    id: 'london',
    name: 'London',
    country: 'GB',
    lat: 51.5072,
    lng: -0.1276,
    tzOffset: 0,
    population: '9.6M',
    elevationM: 11,
    coastal: true,
    towerCount: 74,
    maxHeight: 0.016,
    accent: '#93c5fd'
  },
  {
    id: 'paris',
    name: 'Paris',
    country: 'FR',
    lat: 48.8566,
    lng: 2.3522,
    tzOffset: 1,
    population: '11.2M',
    elevationM: 35,
    coastal: false,
    towerCount: 68,
    maxHeight: 0.015,
    accent: '#fbbf24'
  },
  {
    id: 'dubai',
    name: 'Dubai',
    country: 'AE',
    lat: 25.2048,
    lng: 55.2708,
    tzOffset: 4,
    population: '3.6M',
    elevationM: 5,
    coastal: true,
    towerCount: 84,
    maxHeight: 0.028,
    accent: '#f59e0b'
  },
  {
    id: 'mumbai',
    name: 'Mumbai',
    country: 'IN',
    lat: 19.076,
    lng: 72.8777,
    tzOffset: 5.5,
    population: '21.3M',
    elevationM: 14,
    coastal: true,
    towerCount: 78,
    maxHeight: 0.016,
    accent: '#34d399'
  },
  {
    id: 'chennai',
    name: 'Chennai',
    country: 'IN',
    lat: 13.0827,
    lng: 80.2707,
    tzOffset: 5.5,
    population: '11.9M',
    elevationM: 6,
    coastal: true,
    towerCount: 64,
    maxHeight: 0.013,
    accent: '#2dd4bf'
  },
  {
    id: 'sydney',
    name: 'Sydney',
    country: 'AU',
    lat: -33.8688,
    lng: 151.2093,
    tzOffset: 11,
    population: '5.4M',
    elevationM: 19,
    coastal: true,
    towerCount: 66,
    maxHeight: 0.017,
    accent: '#38bdf8'
  },
  {
    id: 'cairo',
    name: 'Cairo',
    country: 'EG',
    lat: 30.0444,
    lng: 31.2357,
    tzOffset: 2,
    population: '22.2M',
    elevationM: 23,
    coastal: false,
    towerCount: 60,
    maxHeight: 0.014,
    accent: '#f59e0b'
  }
];

/**
 * Flight route pairs connecting global infrastructure across continents.
 */
export const FLIGHT_ROUTES = [
  ['new-york', 'london'],
  ['london', 'paris'],
  ['paris', 'cairo'],
  ['london', 'dubai'],
  ['dubai', 'mumbai'],
  ['mumbai', 'chennai'],
  ['chennai', 'tokyo'],
  ['tokyo', 'sydney'],
  ['tokyo', 'new-york'],
  ['dubai', 'sydney'],
  ['cairo', 'mumbai'],
  ['new-york', 'dubai']
];

/**
 * Convert geographic latitude/longitude (degrees) to Three.js SphereGeometry
 * unit-sphere Cartesian coordinates (matches equirectangular UV seam).
 */
export function latLngToVector3(latDeg, lngDeg, radius = 1.0) {
  const phi = (90 - latDeg) * (Math.PI / 180);
  const theta = (lngDeg + 180) * (Math.PI / 180);
  const x = -radius * Math.sin(phi) * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return { x, y, z };
}

export function formatCityLocalTime(tzOffsetHours) {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const local = new Date(utcMs + tzOffsetHours * 3600000);
  const hh = String(local.getHours()).padStart(2, '0');
  const mm = String(local.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function parseCoordQuery(query) {
  const trimmed = (query || '').trim();
  if (!trimmed) return null;
  const byName = CITIES.find(
    (c) => c.name.toLowerCase().includes(trimmed.toLowerCase()) || c.country.toLowerCase() === trimmed.toLowerCase()
  );
  if (byName) return { type: 'city', city: byName };

  const m = trimmed.match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/);
  if (m) {
    const lat = Math.max(-85, Math.min(85, parseFloat(m[1])));
    const lng = ((parseFloat(m[2]) + 540) % 360) - 180;
    return {
      type: 'custom',
      city: {
        id: 'custom',
        name: `${lat.toFixed(1)}°, ${lng.toFixed(1)}°`,
        country: 'PIN',
        lat,
        lng,
        tzOffset: Math.round(lng / 15),
        population: 'Custom',
        elevationM: 42,
        coastal: false,
        towerCount: 36,
        maxHeight: 0.012,
        accent: '#60a5fa'
      }
    };
  }
  return null;
}
