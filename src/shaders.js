/**
 * NO MORE v2 — Crisp, Viral-Trailer GLSL Shaders.
 * - Real 2K NASA Earth (day, night city lights, normal, specular, real ETOPO bathymetry)
 * - Bathymetric Ocean Drain -> Mid-Atlantic Ridge sandy/rocky seabed -> Desert Earth
 * - Real 2K Mars with dusty amber atmospheric limb + golden night-side Martian cities
 * - Zero heavy nebula haze: calm pitch-black #020408 space with crisp spectral stars
 */

const NOISE_GLSL = /* glsl */ `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
             i.z + vec4(0.0, i1.z, i2.z, 1.0))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float fbm(vec3 p) {
  float value = 0.0;
  float amp = 0.5;
  float freq = 1.0;
  for (int i = 0; i < 4; i++) {
    value += amp * snoise(p * freq);
    freq *= 2.05;
    amp *= 0.5;
  }
  return value;
}

float ridged(vec3 p) {
  float value = 0.0;
  float amp = 0.5;
  float freq = 1.0;
  for (int i = 0; i < 3; i++) {
    float n = 1.0 - abs(snoise(p * freq));
    value += amp * n * n;
    freq *= 2.1;
    amp *= 0.48;
  }
  return value;
}
`;

export const EARTH_VERTEX = /* glsl */ `
uniform sampler2D uSpecMap;
uniform sampler2D uBathyMap;
uniform float uHasSpecMap;
uniform float uHasBathyMap;
uniform float uOceanDrain;

varying vec2 vUv;
varying vec3 vObjPos;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vWorldTangent;
varying vec3 vWorldBitangent;

void main() {
  vUv = uv;
  vec3 n = normalize(position);
  vObjPos = n;

  vec3 rawTan = cross(vec3(0.0, 1.0, 0.0), n);
  vec3 tangent = length(rawTan) > 0.001 ? normalize(rawTan) : vec3(1.0, 0.0, 0.0);
  vec3 bitangent = normalize(cross(n, tangent));

  float water = uHasSpecMap > 0.5 ? texture2D(uSpecMap, uv).r : 0.0;
  float bathy = uHasBathyMap > 0.5 ? texture2D(uBathyMap, uv).r : 0.5;
  float landLift = (1.0 - water) * bathy * 0.018;
  float seabedDrop = water * uOceanDrain * (-(1.0 - bathy) * 0.038 - 0.008);

  vec3 displaced = n * (1.0 + landLift + seabedDrop);

  mat3 m3 = mat3(modelMatrix);
  vec4 wp = modelMatrix * vec4(displaced, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(m3 * n);
  vWorldTangent = normalize(m3 * tangent);
  vWorldBitangent = normalize(m3 * bitangent);

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const EARTH_FRAGMENT = /* glsl */ `
${NOISE_GLSL}

uniform sampler2D uDayMap;
uniform sampler2D uNightMap;
uniform sampler2D uNormalMap;
uniform sampler2D uSpecMap;
uniform sampler2D uBathyMap;
uniform sampler2D uCrackMap;
uniform sampler2D uMicroNormal;
uniform sampler2D uCloudMap;

uniform float uHasDayMap;
uniform float uHasNightMap;
uniform float uHasNormalMap;
uniform float uHasSpecMap;
uniform float uHasBathyMap;
uniform float uHasCloudMap;

uniform vec3 uSunDir;
uniform float uTime;
uniform float uOceanDrain;
uniform float uDesert;
uniform float uAtmosphere;
uniform float uColdMissing;
uniform float uRotationLocked;
uniform float uMagnetoMissing;
uniform float uCityLights;
uniform float uMissiles;
uniform float uPeaceGlow;
uniform float uAsteroid;
uniform float uSupervolcano;
uniform float uMegatsunami;
uniform float uIceAge;
uniform float uOxygenCollapse;
uniform float uImpactFlash;
uniform float uCloudAlpha;
uniform float uCloudOffset;
uniform float uCloseZoom;
uniform float uDayBoost;
uniform float uNightBoost;
uniform float uEmpWave;
uniform float uEmpBlackout;
uniform float uSolarFlare;
uniform float uMagReversal;
uniform float uChaosLevel;
uniform vec4 uImpactCoords[12];

varying vec2 vUv;
varying vec3 vObjPos;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vWorldTangent;
varying vec3 vWorldBitangent;

void main() {
  vec3 n = normalize(vObjPos);
  vec3 macroN = normalize(vWorldNormal);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 H = normalize(L + V);

  vec3 dayCol = uHasDayMap > 0.5 ? texture2D(uDayMap, vUv).rgb : vec3(0.08, 0.24, 0.14);
  float waterMask = uHasSpecMap > 0.5 ? smoothstep(0.24, 0.72, texture2D(uSpecMap, vUv).r) : 0.0;
  float bathy = uHasBathyMap > 0.5 ? texture2D(uBathyMap, vUv).r : 0.5;

  // Tangent-space relief + close-zoom (< 800 km) procedural micro-detail normal relief
  vec3 N = macroN;
  if (uHasNormalMap > 0.5) {
    vec3 nm = texture2D(uNormalMap, vUv).xyz * 2.0 - 1.0;
    nm.xy *= mix(1.35, 2.0, uOceanDrain) * (1.0 - waterMask * 0.68);
    if (uCloseZoom > 0.02) {
      vec3 micro = texture2D(uMicroNormal, vUv * vec2(32.0, 16.0)).xyz * 2.0 - 1.0;
      nm.xy += micro.xy * 0.55 * uCloseZoom * (1.0 - waterMask * (1.0 - uOceanDrain));
    }
    N = normalize(vWorldTangent * nm.x + vWorldBitangent * nm.y + macroN * max(0.3, nm.z));
  }

  float macroDotL = dot(macroN, L);
  float NdotL = dot(N, L);
  float termSoft = mix(0.15, 0.035, 1.0 - uAtmosphere);
  float diffuse = smoothstep(-termSoft * 0.35, termSoft * 1.1, NdotL);
  float litAmt = diffuse * clamp(NdotL * 1.15 + 0.07, 0.0, 1.0);

  // --- Bathymetric Ocean Drain + Voronoi Cracked Clay / Salt-Flat Relief ---
  float seaHeight = fbm(n * 3.1 + vec3(1.4, -0.8, 2.2)) * 0.5 + 0.5;
  float seaRidge = ridged(n * 6.8 + vec3(-1.2, 0.7, 1.9));
  float seaDetail = ridged(n * 14.5 + vec3(0.4, 2.1, -1.6));
  float basin = clamp(bathy * 0.38 + seaHeight * 0.42 + seaRidge * 0.28, 0.0, 1.0);

  vec4 crackTex = texture2D(uCrackMap, vUv * vec2(26.0, 13.0));
  if (uOceanDrain > 0.02 && waterMask > 0.1) {
    float rX = ridged((n + vec3(0.015, 0.0, 0.0)) * 6.8 + vec3(-1.2, 0.7, 1.9));
    float rY = ridged((n + vec3(0.0, 0.015, 0.0)) * 6.8 + vec3(-1.2, 0.7, 1.9));
    float bump = 1.65 * uOceanDrain * waterMask;
    N = normalize(N + vWorldTangent * ((seaRidge - rX) * bump + (crackTex.r - 0.5) * 0.35 * uOceanDrain) + vWorldBitangent * (seaRidge - rY) * bump);
    NdotL = dot(N, L);
    diffuse = smoothstep(-termSoft * 0.35, termSoft * 1.1, NdotL);
    litAmt = diffuse * clamp(NdotL * 1.15 + 0.07, 0.0, 1.0);
  }

  float drainMask = clamp(waterMask * (1.0 - smoothstep(0.0, 1.0, uOceanDrain * 1.18 - basin * 0.18)), 0.0, 1.0);
  float exposedBed = waterMask * (1.0 - drainMask);

  // Linear-space bathymetric palette + cracked salt-flat fissures when drained
  vec3 deepTrench = vec3(0.024, 0.019, 0.016);
  vec3 abyssPlain = vec3(0.092, 0.066, 0.043);
  vec3 ridgeRock  = vec3(0.215, 0.148, 0.088);
  vec3 shelfSand  = vec3(0.37, 0.275, 0.155);
  vec3 seabedCol = mix(deepTrench, mix(abyssPlain, ridgeRock, smoothstep(0.26, 0.66, basin)), smoothstep(0.10, 0.44, basin));
  seabedCol = mix(seabedCol, shelfSand, smoothstep(0.56, 0.88, seaRidge * 0.55 + basin * 0.45));
  seabedCol *= 0.72 + seaDetail * 0.48;
  seabedCol = mix(seabedCol, seabedCol * 0.34, crackTex.r * 0.68);

  vec3 albedo = mix(dayCol, seabedCol, exposedBed);

  // Delicate turquoise/white surf ONLY along active receding coastline (vanishes completely when dry!)
  float activeShore = waterMask * smoothstep(0.02, 0.14, drainMask) * smoothstep(0.42, 0.18, drainMask) * smoothstep(0.02, 0.15, uOceanDrain);
  albedo = mix(albedo, vec3(0.78, 0.88, 0.94), activeShore * 0.45);

  // --- Desert Earth Progression (27 YEARS LATER -> 984 YEARS LATER) ---
  float lat = abs(n.y);
  if (uDesert > 0.01) {
    float crack = ridged(n * 11.0);
    vec3 arid = mix(vec3(0.58, 0.44, 0.29), vec3(0.74, 0.62, 0.44), crack * 0.65);
    float land = 1.0 - drainMask;
    albedo = mix(albedo, arid, uDesert * land * 0.82);
    float iceCreep = smoothstep(mix(0.84, 0.66, uDesert), 0.92, lat + fbm(n * 4.0) * 0.08);
    albedo = mix(albedo, vec3(0.88, 0.92, 0.96), iceCreep * uDesert * 0.78);
  }

  // Polar melt when THE COLD is deleted
  if (uColdMissing > 0.01) {
    float lumDay = dot(dayCol, vec3(0.299, 0.587, 0.114));
    float poleIce = smoothstep(0.66, 0.88, lat) * smoothstep(0.32, 0.68, lumDay);
    albedo = mix(albedo, vec3(0.18, 0.16, 0.15), poleIce * uColdMissing * 0.88);
  }

  // ICE AGE: rapid polar ice sheets surging toward equator
  if (uIceAge > 0.01) {
    float iceFront = mix(0.85, 0.08, uIceAge);
    float sheet = smoothstep(iceFront - 0.14, iceFront + 0.10, lat + fbm(n * 4.5) * 0.12);
    albedo = mix(albedo, vec3(0.62, 0.72, 0.82), sheet * uIceAge * 0.92);
  }

  // SUPERVOLCANO: dark continental ash veil + cooling dim
  if (uSupervolcano > 0.01) {
    float ash = smoothstep(0.22, 0.78, fbm(n * 4.2 + vec3(uTime * 0.04, 0.0, 0.0)) * 0.5 + 0.5);
    albedo = mix(albedo, vec3(0.09, 0.085, 0.08), ash * uSupervolcano * 0.78);
  }

  // Peace Mode subtle vibrant recovery
  if (uPeaceGlow > 0.05) {
    albedo = mix(albedo, albedo * vec3(0.95, 1.12, 0.98), uPeaceGlow * (1.0 - waterMask) * 0.45);
  }

  // Soft cloud shadows cast onto continents & ocean basins below
  float cloudShadow = 1.0;
  if (uHasCloudMap > 0.5 && uCloudAlpha > 0.04 && uAtmosphere > 0.04) {
    vec2 shUv = vec2(fract(vUv.x - uCloudOffset + 0.0045), clamp(vUv.y - 0.003, 0.0, 1.0));
    float cDens = texture2D(uCloudMap, shUv).r;
    cloudShadow = 1.0 - smoothstep(0.28, 0.85, cDens) * 0.28 * uCloudAlpha * uAtmosphere;
  }

  // Crisp directional sunlight + smooth LIVE / DAY / NIGHT toggle modes
  float dimVolcano = mix(1.0, 0.56, uSupervolcano);
  vec3 sunColor = vec3(1.0, 0.975, 0.935) * 1.46 * dimVolcano;
  float effectiveLit = mix(litAmt, clamp(0.76 + max(0.0, NdotL) * 0.34, 0.0, 1.0), uDayBoost);
  effectiveLit *= (1.0 - uNightBoost * 0.96);
  float baseAmb = mix(mix(0.004, 0.14, uDayBoost), 0.034, uNightBoost);
  vec3 lit = albedo * (baseAmb + sunColor * effectiveLit * cloudShadow);

  // Delicate amber dusk kiss along terminator (fades in pure DAY/NIGHT modes)
  float liveWeight = clamp(1.0 - max(uDayBoost, uNightBoost), 0.0, 1.0);
  float twilight = exp(-pow((macroDotL + 0.01) / 0.052, 2.0)) * uAtmosphere * liveWeight;
  lit += albedo * vec3(0.85, 0.38, 0.12) * twilight * 0.14;

  // Masked Ocean Specular Glint (zero plastic sheen on continents)
  if (drainMask > 0.01 && (macroDotL > -0.04 || uDayBoost > 0.1) && uNightBoost < 0.85) {
    float specBroad = pow(max(dot(macroN, H), 0.0), 28.0) * 0.22;
    float specTight = pow(max(dot(macroN, H), 0.0), 220.0) * 1.45;
    float specSunVis = max(smoothstep(-0.04, 0.22, macroDotL), uDayBoost * 0.65) * (1.0 - uNightBoost);
    lit += vec3(1.0, 0.96, 0.90) * (specBroad + specTight) * drainMask * specSunVis;
  }

  // MEGATSUNAMI: multi-ring concentric ocean wave crests propagating outward
  if (uMegatsunami > 0.02 && drainMask > 0.05) {
    float d = length(n - normalize(vec3(0.82, 0.28, 0.5)));
    float rings = 0.0;
    for (int r = 0; r < 3; r++) {
      float wavePos = fract(uTime * 0.24 - float(r) * 0.28) * 2.5;
      rings += exp(-pow((d - wavePos) / 0.042, 2.0)) * (1.0 - wavePos / 2.6) * (1.0 - float(r) * 0.22);
    }
    lit += vec3(0.32, 0.78, 1.0) * rings * drainMask * uMegatsunami * 1.55;
  }

  // Subtle blue Rayleigh limb scatter across sunlit edge (shifts hazy amber on Oxygen Collapse)
  float limb = pow(max(1.0 - max(dot(macroN, V), 0.0), 0.0), 3.6);
  vec3 scatterCol = mix(vec3(0.18, 0.48, 1.0), vec3(0.92, 0.42, 0.18), clamp(uDesert * 0.65 + uOxygenCollapse * 0.85, 0.0, 1.0));
  float limbSun = max(smoothstep(-0.2, 0.42, macroDotL), max(uDayBoost * 0.75, uNightBoost * 0.52));
  lit += scatterCol * limb * limbSun * uAtmosphere * 0.36;

  // ROTATION LOCKED: frozen crystalline night vs glowing molten magma day
  vec3 emissive = vec3(0.0);
  if (uRotationLocked > 0.02) {
    float darkSide = smoothstep(0.06, -0.06, macroDotL);
    float daySide = smoothstep(-0.06, 0.06, macroDotL);
    float facet = ridged(n * 14.0);
    lit = mix(lit, mix(vec3(0.28, 0.52, 0.78), vec3(0.72, 0.84, 0.94), facet) * (0.16 + limb * 0.65), darkSide * uRotationLocked * 0.85);
    float crack = smoothstep(0.62, 0.9, ridged(n * 7.2));
    emissive += mix(vec3(0.95, 0.16, 0.04), vec3(1.0, 0.78, 0.24), crack) * crack * daySide * uRotationLocked * 1.65;
  }

  // Real golden NASA city lights with twinkling flicker + EMP sector-by-sector blackout wave + NIGHT mode
  float nightMask = mix(smoothstep(0.04, -0.18, macroDotL), 1.0, uNightBoost);
  nightMask *= (1.0 - uDayBoost * 0.96);
  float empDist = length(n - normalize(vec3(0.25, 0.65, 0.72)));
  float empAlive = uEmpBlackout > 0.02 ? smoothstep(uEmpWave - 0.12, uEmpWave + 0.08, empDist) : 1.0;
  if (uEmpBlackout > 0.02 && uEmpWave > 0.01 && uEmpWave < 2.2) {
    float empRing = exp(-pow((empDist - uEmpWave) / 0.048, 2.0)) * uEmpBlackout;
    emissive += vec3(0.28, 0.72, 1.0) * empRing * 2.8;
  }
  if (nightMask > 0.01 && uCityLights > 0.01 && uHasNightMap > 0.5) {
    vec3 rawNight = texture2D(uNightMap, vUv).rgb;
    float nl = dot(rawNight, vec3(0.299, 0.587, 0.114));
    float cityLo = mix(0.05, 0.022, uNightBoost);
    float cityMask = smoothstep(cityLo, 0.34, nl);
    float twinkle = 0.88 + 0.12 * sin(uTime * 3.8 + n.x * 165.0 + n.z * 145.0);
    vec3 golden = mix(vec3(1.0, 0.62, 0.20), vec3(1.0, 0.90, 0.64), cityMask);
    float nightGain = mix(2.55, 4.45, uNightBoost);
    emissive += golden * cityMask * pow(max(nl, 0.0), 0.62) * nightGain * twinkle * nightMask * max(uCityLights, empAlive * uEmpBlackout) * empAlive * (1.0 - waterMask * 0.4);
  }

  // Calming golden-emerald harmony pulse when HATRED / JEALOUSY / GREED deleted
  if (uPeaceGlow > 0.06) {
    float pulse = 0.5 + 0.5 * sin(uTime * 1.4 - length(n) * 3.0);
    float veil = smoothstep(0.45, 0.9, fbm(n * 5.0 + vec3(uTime * 0.08)));
    emissive += vec3(0.32, 0.88, 0.62) * veil * uPeaceGlow * (0.16 + 0.12 * pulse);
  }

  // High-energy chaotic ember flickers when FEAR / SHAME deleted
  if (uChaosLevel > 0.06) {
    float flicker = smoothstep(0.68, 0.92, snoise(n * 14.0 + vec3(uTime * 1.6, -uTime * 1.2, 0.0)));
    emissive += vec3(1.0, 0.36, 0.14) * flicker * uChaosLevel * 1.15 * (1.0 - waterMask * 0.65);
  }

  // ASTEROID IMPACT crater flash & glowing ejecta scar
  if (uAsteroid > 0.02 || uImpactFlash > 0.01) {
    vec3 hitPt = normalize(vec3(0.76, 0.35, 0.54));
    float hd = length(n - hitPt);
    float crater = exp(-pow(hd / 0.12, 2.0));
    float ring = exp(-pow((hd - 0.18) / 0.04, 2.0));
    emissive += vec3(1.0, 0.56, 0.16) * (crater * (1.8 + uImpactFlash * 3.2) + ring * 0.85) * max(uAsteroid, uImpactFlash);
  }

  // Live Missile Detonation Thermal Craters & Lasting Scorch Marks (cleared on RESTORE)
  if (uMissiles > 0.01) {
    for (int i = 0; i < 12; i++) {
      vec4 ic = uImpactCoords[i];
      if (ic.w > 0.01) {
        float dist = length(n - ic.xyz);
        if (dist < 0.14) {
          float scorch = smoothstep(0.11, 0.015, dist) * ic.w;
          float emberRim = exp(-pow((dist - 0.022) / 0.016, 2.0)) * ic.w;
          float hotFlash = exp(-pow(dist / 0.032, 2.0)) * max(0.0, ic.w - 0.55) * 2.2;
          float fissure = smoothstep(0.28, 0.82, crackTex.r) * scorch;
          lit = mix(lit, vec3(0.018, 0.014, 0.012), scorch * 0.78);
          emissive += vec3(1.0, 0.48, 0.10) * (emberRim * 1.45 + fissure * 1.9 + hotFlash * 3.1);
        }
      }
    }
  }

  // SOLAR FLARE violet-emerald coronal wave + MAGNETIC REVERSAL shifting non-polar auroras
  if (uSolarFlare > 0.03) {
    float sweep = sin(n.y * 8.0 - uTime * 3.4 + n.x * 5.0);
    float band = smoothstep(0.35, 0.92, abs(sweep));
    vec3 cmeCol = mix(vec3(0.56, 0.24, 1.0), vec3(0.08, 0.95, 0.66), 0.5 + 0.5 * sin(n.z * 7.0 + uTime * 2.1));
    emissive += cmeCol * band * uSolarFlare * (0.48 + nightMask * 0.62);
  }
  if (uMagReversal > 0.03) {
    float midLat = exp(-pow((abs(lat) - 0.35) / 0.28, 2.0));
    float dance = smoothstep(0.22, 0.88, abs(sin(n.x * 16.0 + sin(uTime * 2.4 + n.y * 6.0) * 2.5)));
    emissive += mix(vec3(0.16, 0.92, 0.68), vec3(0.45, 0.36, 1.0), dance) * midLat * dance * uMagReversal * 0.95;
  } else if (uMagnetoMissing > 0.04) {
    float ribbon = sin(n.x * 14.0 + uTime * 2.8) * cos(n.z * 11.0 - uTime * 1.9);
    float aurMask = smoothstep(0.2, 0.85, abs(ribbon)) * smoothstep(-0.2, 0.6, lat + uMagnetoMissing * 0.35);
    vec3 aurCol = mix(vec3(0.06, 0.92, 0.58), vec3(0.18, 0.50, 1.0), 0.5 + 0.5 * sin(n.y * 8.0 + uTime * 2.2));
    emissive += aurCol * aurMask * uMagnetoMissing * (0.28 + nightMask * 0.45);
  }

  // Subtle warm nuclear/ballistic impact embers during Missile Launch sequence
  if (uMissiles > 0.05) {
    float nImpact = smoothstep(0.72, 0.92, snoise(n * 9.5 + vec3(floor(uTime * 2.0) * 0.7)));
    float zone = smoothstep(0.05, 0.55, lat) * smoothstep(0.85, 0.45, lat);
    emissive += vec3(1.0, 0.54, 0.18) * nImpact * zone * uMissiles * 1.45;
  }

  // Faint crimson heat veins when THE COLD is deleted
  if (uColdMissing > 0.02) {
    float v = smoothstep(0.72, 0.94, ridged(n * 6.5 - vec3(0.0, uTime * 0.05, 0.0)));
    emissive += vec3(0.95, 0.20, 0.12) * v * uColdMissing * 0.85;
  }

  // OXYGEN COLLAPSE subtle hazy amber atmosphere tint
  if (uOxygenCollapse > 0.02) {
    lit = mix(lit, lit * vec3(1.18, 0.86, 0.58) + vec3(0.08, 0.04, 0.01), uOxygenCollapse * 0.55);
  }

  gl_FragColor = vec4(lit + emissive, 1.0);
}
`;

export const MARS_VERTEX = /* glsl */ `
uniform sampler2D uMarsBump;
uniform float uHasMarsBump;

varying vec2 vUv;
varying vec3 vObjPos;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vWorldTangent;
varying vec3 vWorldBitangent;

void main() {
  vUv = uv;
  vec3 n = normalize(position);
  vObjPos = n;

  vec3 rawTan = cross(vec3(0.0, 1.0, 0.0), n);
  vec3 tangent = length(rawTan) > 0.001 ? normalize(rawTan) : vec3(1.0, 0.0, 0.0);
  vec3 bitangent = normalize(cross(n, tangent));

  float h = uHasMarsBump > 0.5 ? texture2D(uMarsBump, uv).r : 0.5;
  vec3 displaced = n * (1.0 + (h - 0.5) * 0.018);

  mat3 m3 = mat3(modelMatrix);
  vec4 wp = modelMatrix * vec4(displaced, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(m3 * n);
  vWorldTangent = normalize(m3 * tangent);
  vWorldBitangent = normalize(m3 * bitangent);

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const MARS_FRAGMENT = /* glsl */ `
${NOISE_GLSL}

uniform sampler2D uMarsMap;
uniform sampler2D uMarsBump;
uniform float uHasMarsMap;
uniform float uHasMarsBump;
uniform vec3 uSunDir;
uniform float uMarsCities;

varying vec2 vUv;
varying vec3 vObjPos;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vWorldTangent;
varying vec3 vWorldBitangent;

void main() {
  vec3 n = normalize(vObjPos);
  vec3 macroN = normalize(vWorldNormal);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(cameraPosition - vWorldPos);

  vec3 albedo = uHasMarsMap > 0.5 ? texture2D(uMarsMap, vUv).rgb : vec3(0.68, 0.34, 0.20);

  vec3 N = macroN;
  if (uHasMarsBump > 0.5) {
    float hC = texture2D(uMarsBump, vUv).r;
    float hX = texture2D(uMarsBump, vUv + vec2(0.0012, 0.0)).r;
    float hY = texture2D(uMarsBump, vUv + vec2(0.0, 0.0024)).r;
    N = normalize(macroN + vWorldTangent * (hC - hX) * 4.2 + vWorldBitangent * (hC - hY) * 4.2);
  }

  float macroDotL = dot(macroN, L);
  float NdotL = dot(N, L);
  float litAmt = smoothstep(-0.08, 0.16, NdotL) * max(0.0, NdotL) * 1.38;

  // Warm dusty amber rim on sunlit limb
  float limb = pow(max(1.0 - max(dot(macroN, V), 0.0), 0.0), 3.6);
  vec3 lit = albedo * (0.004 + vec3(1.0, 0.94, 0.88) * litAmt);
  lit += vec3(0.88, 0.44, 0.20) * limb * smoothstep(-0.2, 0.42, macroDotL) * 0.34;

  // Sprawling golden Martian city networks blooming on dark night hemisphere (103 YEARS LATER)
  vec3 emissive = vec3(0.0);
  float nightMask = smoothstep(0.05, -0.2, macroDotL);
  if (nightMask > 0.01 && uMarsCities > 0.01) {
    float hubs = smoothstep(0.38, 0.78, fbm(n * 4.8 + vec3(1.2, -0.7, 2.1)) * 0.5 + 0.5);
    float veins = smoothstep(0.74, 0.94, ridged(n * 11.5));
    float dots = smoothstep(0.62, 0.92, abs(sin(n.x * 135.0) * sin(n.y * 120.0) * sin(n.z * 135.0)));
    float network = (hubs * dots * 1.2 + veins * hubs * 0.65) * smoothstep(0.82, 0.2, abs(n.y));
    vec3 gold = mix(vec3(1.0, 0.58, 0.16), vec3(1.0, 0.88, 0.56), network);
    emissive += gold * network * nightMask * uMarsCities * 2.4;
  }

  gl_FragColor = vec4(lit + emissive, 1.0);
}
`;

export const CLOUD_VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vUv = uv;
  vec3 n = normalize(position);
  vec4 wp = modelMatrix * vec4(n * 1.022, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const CLOUD_FRAGMENT = /* glsl */ `
uniform sampler2D uCloudMap;
uniform float uHasCloudMap;
uniform vec3 uSunDir;
uniform float uCloudAlpha;
uniform float uAtmosphere;
uniform float uTime;
uniform float uDayBoost;
uniform float uNightBoost;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  if (uCloudAlpha < 0.01 || uAtmosphere < 0.01) discard;
  float raw1 = uHasCloudMap > 0.5 ? texture2D(uCloudMap, vUv).r : 0.0;
  vec2 driftUv = vec2(fract(vUv.x + uTime * 0.0042), clamp(vUv.y + sin(vUv.x * 12.56 + uTime * 0.18) * 0.008, 0.0, 1.0));
  float raw2 = uHasCloudMap > 0.5 ? texture2D(uCloudMap, driftUv).r : 0.0;
  float blended = mix(raw1, raw2, 0.34);
  float alpha = pow(max(blended, 0.0), 1.32) * uCloudAlpha * uAtmosphere * mix(0.90, 0.42, uNightBoost);
  if (alpha < 0.015) discard;

  vec3 N = normalize(vWorldNormal);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float NdotL = dot(N, L);
  float sunLight = mix(smoothstep(-0.16, 0.24, NdotL), 0.96, uDayBoost) * (1.0 - uNightBoost * 0.95);
  float silverLine = pow(max(dot(-V, L), 0.0), 5.0) * pow(max(1.0 - max(dot(N, V), 0.0), 0.0), 1.8) * (1.0 - uNightBoost);

  vec3 col = mix(vec3(0.008, 0.012, 0.022), vec3(0.95, 0.97, 1.0), sunLight);
  col += vec3(1.0, 0.96, 0.90) * silverLine * 1.15;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
}
`;

export const ATMO_VERTEX = /* glsl */ `
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const ATMO_FRAGMENT = /* glsl */ `
uniform vec3 uSunDir;
uniform float uAtmosphere;
uniform float uIsMars;
uniform float uDesert;
uniform float uOxygenCollapse;
uniform float uMagnetoMissing;
uniform float uDayBoost;
uniform float uNightBoost;

varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);

  // Razor-thin Rayleigh + Mie electric-cyan/blue limb glow (zero muddy outer ring)
  float viewDot = max(dot(-N, V), 0.0);
  float glow = pow(clamp(viewDot * 1.5 - 0.12, 0.0, 1.0), 5.0);
  float sunDot = dot(N, L);
  float dayMix = max(smoothstep(-0.18, 0.36, sunDot), uDayBoost * 0.92) * (1.0 - uNightBoost * 0.52);
  float duskMix = exp(-pow((sunDot + 0.02) / 0.22, 2.0)) * clamp(1.0 - max(uDayBoost, uNightBoost), 0.0, 1.0);

  vec3 earthCol = mix(vec3(0.02, 0.06, 0.18), vec3(0.16, 0.58, 1.00), dayMix);
  earthCol = mix(earthCol, vec3(0.72, 0.36, 0.12), duskMix * 0.78);
  earthCol = mix(earthCol, vec3(0.86, 0.56, 0.32), clamp(uDesert * 0.48 + uOxygenCollapse * 0.75, 0.0, 1.0) * dayMix);
  earthCol = mix(earthCol, vec3(0.08, 0.88, 0.62), clamp(uMagnetoMissing, 0.0, 1.0) * 0.42);

  vec3 marsCol = mix(vec3(0.04, 0.02, 0.015), vec3(0.86, 0.44, 0.20), dayMix);
  marsCol = mix(marsCol, vec3(0.95, 0.58, 0.32), duskMix * 0.6);

  vec3 col = mix(earthCol, marsCol, uIsMars);
  float strength = mix(uAtmosphere, 0.72, uIsMars);
  float intensity = glow * (0.24 + 0.98 * max(dayMix, duskMix * 0.6)) * strength;

  gl_FragColor = vec4(col * intensity * 1.55, clamp(intensity, 0.0, 1.0));
}
`;

export const MOON_VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vObjPos;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vWorldTangent;
varying vec3 vWorldBitangent;

void main() {
  vUv = uv;
  vec3 n = normalize(position);
  vObjPos = n;
  vec3 rawTan = cross(vec3(0.0, 1.0, 0.0), n);
  vec3 tangent = length(rawTan) > 0.001 ? normalize(rawTan) : vec3(1.0, 0.0, 0.0);
  vec3 bitangent = normalize(cross(n, tangent));
  mat3 m3 = mat3(modelMatrix);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(m3 * n);
  vWorldTangent = normalize(m3 * tangent);
  vWorldBitangent = normalize(m3 * bitangent);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const MOON_FRAGMENT = /* glsl */ `
${NOISE_GLSL}

uniform sampler2D uMoonMap;
uniform sampler2D uMoonBump;
uniform float uHasMoonMap;
uniform float uHasMoonBump;
uniform vec3 uSunDir;
uniform float uFracture;

varying vec2 vUv;
varying vec3 vObjPos;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vWorldTangent;
varying vec3 vWorldBitangent;

void main() {
  vec3 n = normalize(vObjPos);
  vec3 N = normalize(vWorldNormal);
  if (uHasMoonBump > 0.5) {
    float hC = texture2D(uMoonBump, vUv).r;
    float hX = texture2D(uMoonBump, vUv + vec2(0.0016, 0.0)).r;
    float hY = texture2D(uMoonBump, vUv + vec2(0.0, 0.0032)).r;
    N = normalize(N + vWorldTangent * (hC - hX) * 6.5 + vWorldBitangent * (hC - hY) * 6.5);
  }
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 albedo = uHasMoonMap > 0.5 ? texture2D(uMoonMap, vUv).rgb : vec3(0.55);
  float ndl = max(dot(N, L), 0.0);
  float rim = pow(max(1.0 - max(dot(normalize(vWorldNormal), V), 0.0), 0.0), 4.0);
  vec3 col = albedo * (0.015 + ndl * 1.42) + vec3(0.28, 0.48, 0.88) * rim * 0.12;
  float crack = smoothstep(0.65, 0.92, ridged(n * 5.2)) * uFracture;
  col += vec3(0.98, 0.68, 0.22) * crack * 2.6;
  gl_FragColor = vec4(col, 1.0 - smoothstep(0.45, 0.98, uFracture));
}
`;

export const STARFIELD_VERTEX = /* glsl */ `
attribute float aSize;
attribute float aPhase;
attribute vec3 aColor;

uniform float uTime;
uniform float uPixelRatio;

varying vec3 vColor;
varying float vTwinkle;

void main() {
  vColor = aColor;
  vTwinkle = 0.78 + 0.22 * sin(uTime * 1.15 + aPhase);
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uPixelRatio * (165.0 / max(-mvPosition.z, 1.0));
  gl_Position = projectionMatrix * mvPosition;
}
`;

export const STARFIELD_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vTwinkle;

void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  float core = exp(-pow(d / 0.18, 2.0));
  float alpha = core * vTwinkle;
  gl_FragColor = vec4(vColor * alpha, alpha);
}
`;

export const SHOCKWAVE_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const SHOCKWAVE_FRAGMENT = /* glsl */ `
uniform float uProgress;
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  float dist = length(vUv - 0.5) * 2.0;
  float ringPos = 0.20 + uProgress * 0.78;
  float ring = exp(-pow((dist - ringPos) / 0.012, 2.0));
  float fade = pow(max(1.0 - uProgress, 0.0), 1.85);
  float alpha = ring * fade * 0.42;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(uColor * (1.0 + ring * 0.5), alpha);
}
`;

// Volumetric vertex-turbulent smoke/plasma ribbon for 3D ballistic missiles
export const CONTRAIL_VERTEX = /* glsl */ `
attribute vec3 aTrailInfo; // x = heat (0 smoke .. 1 incandescent plume), y = alpha, z = seed
uniform float uTime;
varying float vHeat;
varying float vAlpha;

void main() {
  vHeat = aTrailInfo.x;
  vAlpha = aTrailInfo.y;
  vec3 pos = position;
  // Subtle billowing smoke drift behind missile tip
  float billow = (1.0 - vHeat) * 0.0085 * vAlpha;
  pos.x += sin(uTime * 4.2 + aTrailInfo.z + pos.y * 18.0) * billow;
  pos.y += cos(uTime * 3.7 + aTrailInfo.z * 1.4 + pos.z * 18.0) * billow;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

export const CONTRAIL_FRAGMENT = /* glsl */ `
uniform float uOpacity;
varying float vHeat;
varying float vAlpha;

void main() {
  float a = vAlpha * uOpacity;
  if (a < 0.01) discard;
  vec3 smoke = vec3(0.76, 0.78, 0.82);
  vec3 flame = vec3(1.0, 0.68, 0.28);
  vec3 tip = vec3(1.0, 0.96, 0.86);
  vec3 col = mix(smoke, mix(flame, tip, smoothstep(0.68, 1.0, vHeat)), smoothstep(0.25, 0.85, vHeat));
  gl_FragColor = vec4(col * (1.0 + vHeat * 1.1), a);
}
`;

// Tangent-curved supersonic plasma shockwave rings for missile impacts
export const SURFACE_RING_VERTEX = /* glsl */ `
attribute float aLife;
varying vec2 vUv;
varying float vLife;
void main() {
  vUv = uv;
  vLife = aLife;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}
`;

export const SURFACE_RING_FRAGMENT = /* glsl */ `
uniform float uOpacity;
varying vec2 vUv;
varying float vLife;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float ring = exp(-pow((d - (0.18 + vLife * 0.78)) / 0.065, 2.0));
  float fade = pow(max(1.0 - vLife, 0.0), 1.4);
  float alpha = ring * fade * uOpacity * 0.88;
  if (alpha < 0.01) discard;
  vec3 col = mix(vec3(1.0, 0.42, 0.12), vec3(1.0, 0.90, 0.66), 1.0 - vLife);
  gl_FragColor = vec4(col * 1.5, alpha);
}
`;

export const CINEMA_PASS_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uChroma: { value: 0.0 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uChroma;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float offset = uChroma * 0.011 * (0.35 + dot(centered, centered) * 2.0);
      vec2 dir = centered * offset;
      float r = texture2D(tDiffuse, vUv + dir).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - dir).b;
      vec3 col = vec3(r, g, b);
      float vig = smoothstep(0.98, 0.34, length(centered) * 1.12);
      col *= mix(0.82, 1.0, vig);
      gl_FragColor = vec4(col, 1.0);
    }
  `
};
