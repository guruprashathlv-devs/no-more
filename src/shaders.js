/**
 * ISS-grade photorealistic GLSL shaders for NO MORE.
 * Uses real NASA-derived 2K equirectangular maps (day, night, normal, specular,
 * clouds, moon, Milky Way) with seamless procedural FBM fallbacks so the globe
 * never renders blank even offline.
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
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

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
    freq *= 2.07;
    amp *= 0.49;
  }
  return value;
}

float ridged(vec3 p) {
  float value = 0.0;
  float amp = 0.5;
  float freq = 1.0;
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(snoise(p * freq));
    value += amp * n * n;
    freq *= 2.12;
    amp *= 0.48;
  }
  return value;
}

float sampleFallbackElev(vec3 n) {
  return fbm(n * 1.85) * 0.85 + 0.06;
}
`;

export const EARTH_VERTEX = /* glsl */ `
${NOISE_GLSL}

uniform sampler2D uSpecMap;
uniform float uHasSpecMap;
uniform float uOceans;
uniform float uCold;
uniform float uTime;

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

  // Tangent frame aligned with equirectangular UV orientation (u -> east, v -> north)
  vec3 refUp = vec3(0.0, 1.0, 0.0);
  vec3 rawTan = cross(refUp, n);
  vec3 tangent = length(rawTan) > 0.001 ? normalize(rawTan) : vec3(1.0, 0.0, 0.0);
  vec3 bitangent = normalize(cross(n, tangent));

  // Subtle 3D relief: real continents lift slightly, ocean basins recess sharply when oceans vanish
  float isWater = uHasSpecMap > 0.5
    ? texture2D(uSpecMap, uv).r
    : (sampleFallbackElev(n) < 0.0 ? 1.0 : 0.0);

  float landRelief = (1.0 - isWater) * (0.012 + max(0.0, ridged(n * 5.2) - 0.3) * 0.018);
  float trenchCarve = isWater * uOceans * (-0.028 - ridged(n * 4.5) * 0.024);
  float quake = sin(n.x * 26.0 + uTime * 9.0) * sin(n.y * 22.0 - uTime * 7.0) * 0.0016 * uCold;

  vec3 displaced = n * (1.0 + landRelief + trenchCarve + quake);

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

uniform float uHasDayMap;
uniform float uHasNightMap;
uniform float uHasNormalMap;
uniform float uHasSpecMap;

uniform vec3 uSunDir;
uniform float uTime;
uniform float uOceans;
uniform float uCold;
uniform float uRotation;
uniform float uAtmosphere;
uniform float uFriction;
uniform float uMagnetosphere;
uniform float uDarkness;
uniform float uSoundPulse;
uniform float uThermalWave;
uniform float uHabitability;
uniform float uMeteorBurst;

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

  // --- Base Texture Sampling (with seamless procedural fallback) ---
  vec3 dayCol;
  if (uHasDayMap > 0.5) {
    dayCol = texture2D(uDayMap, vUv).rgb;
  } else {
    float e = sampleFallbackElev(n);
    vec3 oc = mix(vec3(0.015, 0.06, 0.16), vec3(0.02, 0.18, 0.34), smoothstep(-0.3, 0.0, e));
    vec3 ld = mix(vec3(0.10, 0.22, 0.10), vec3(0.46, 0.38, 0.26), smoothstep(0.08, 0.42, e));
    dayCol = e < 0.0 ? oc : ld;
  }

  float waterMask;
  if (uHasSpecMap > 0.5) {
    waterMask = smoothstep(0.25, 0.72, texture2D(uSpecMap, vUv).r);
  } else {
    waterMask = sampleFallbackElev(n) < 0.0 ? 1.0 : 0.0;
  }

  // --- Tangent-Space Normal Relief (mountains, coastlines, ridges) ---
  vec3 N = macroN;
  if (uHasNormalMap > 0.5) {
    vec3 nm = texture2D(uNormalMap, vUv).xyz * 2.0 - 1.0;
    float strength = mix(1.55, 2.35, uOceans);
    nm.xy *= strength * (1.0 - waterMask * 0.72);
    N = normalize(vWorldTangent * nm.x + vWorldBitangent * nm.y + macroN * max(0.25, nm.z));
  }

  float macroDotL = dot(macroN, L);
  float NdotL = dot(N, L);

  // Sharp twilight terminator when atmosphere stripped or rotation locked
  float termWidth = mix(0.16, 0.035, max(uAtmosphere, uRotation * 0.85));
  float diffuse = smoothstep(-termWidth * 0.35, termWidth * 1.15, NdotL);
  float macroSun = smoothstep(-0.14, 0.16, macroDotL);
  float litAmt = diffuse * clamp(NdotL * 1.18 + 0.08, 0.0, 1.0);

  // --- Ocean Evaporation (THE OCEANS deleted) ---
  float evapNoise = fbm(n * 5.6 + vec3(uTime * 0.08, -uTime * 0.06, 0.0)) * 0.5 + 0.5;
  float trenchPattern = ridged(n * 7.8 + vec3(1.7, -2.3, 0.9));
  float recedeMask = clamp(waterMask * (1.0 - smoothstep(0.0, 1.0, uOceans * 1.28 - evapNoise * 0.38)), 0.0, 1.0);
  float exposedSeabed = waterMask * (1.0 - recedeMask);

  // Deep abyssal dark slate-basalt seabed where water vanishes
  vec3 seabedCol = mix(vec3(0.035, 0.045, 0.062), vec3(0.12, 0.11, 0.10), trenchPattern * 0.85);
  vec3 albedo = mix(dayCol, seabedCol, exposedSeabed);

  // Boiling white steam shore rim along active evaporation front
  float boilEdge = waterMask * smoothstep(0.0, 0.18, uOceans) * exp(-pow((recedeMask - 0.18) / 0.16, 2.0));
  albedo = mix(albedo, vec3(0.88, 0.92, 0.96), boilEdge * 0.72);

  // Subtle biome drying as habitability drops
  float deadness = 1.0 - clamp(uHabitability / 100.0, 0.0, 1.0);
  albedo = mix(albedo, albedo * vec3(0.82, 0.72, 0.62), deadness * 0.38 * (1.0 - waterMask));

  // --- Polar Ice Cap Flash-Melt (THE COLD deleted) ---
  float lat = abs(n.y);
  float lumDay = dot(dayCol, vec3(0.299, 0.587, 0.114));
  float polarIce = smoothstep(0.66, 0.88, lat) * smoothstep(0.32, 0.68, lumDay);
  vec3 meltedPole = mix(vec3(0.08, 0.14, 0.22), vec3(0.24, 0.16, 0.12), uCold);
  albedo = mix(albedo, meltedPole, polarIce * uCold * 0.92);

  // --- Base Lighting: TRUE BLACK NIGHT SIDE (zero washed-out ambient fill) ---
  vec3 sunColor = vec3(1.0, 0.975, 0.935) * 1.48;
  vec3 lit = albedo * (0.004 + sunColor * litAmt);

  // Subtle warm twilight scattering kiss strictly along the sunset terminator
  float twilightBand = exp(-pow((macroDotL + 0.01) / 0.075, 2.0)) * (1.0 - uAtmosphere);
  lit += albedo * vec3(0.85, 0.38, 0.12) * twilightBand * 0.28 + vec3(0.55, 0.24, 0.06) * twilightBand * 0.06;

  // --- Masked Ocean Specular Glint (strictly water pixels) ---
  if (recedeMask > 0.01 && macroDotL > -0.05) {
    // Subtle wave micro-ripple on water surface
    float wSpeed = 0.6 + uFriction * 4.5;
    float waveN = snoise(n * 38.0 + vec3(uTime * wSpeed, 0.0, -uTime * wSpeed * 0.7)) * 0.028;
    vec3 waterN = normalize(macroN + vWorldTangent * waveN + vWorldBitangent * waveN * 0.65);
    float specBroad = pow(max(dot(waterN, H), 0.0), 26.0) * 0.24;
    float specTight = pow(max(dot(waterN, H), 0.0), 240.0) * 1.55;
    float glintMask = recedeMask * smoothstep(-0.04, 0.22, macroDotL);
    lit += vec3(1.0, 0.96, 0.88) * (specBroad + specTight) * glintMask;

    // Subtle ocean Fresnel sky sheen on lit side
    float waterFres = pow(max(1.0 - max(dot(macroN, V), 0.0), 0.0), 4.0);
    lit += vec3(0.14, 0.42, 0.88) * waterFres * recedeMask * smoothstep(-0.1, 0.35, macroDotL) * (1.0 - uAtmosphere * 0.8) * 0.28;
  }

  // Subtle blue atmospheric ground scatter near lit limb (ISS horizon haze)
  float limb = pow(max(1.0 - max(dot(macroN, V), 0.0), 0.0), 3.6);
  vec3 limbCol = mix(vec3(0.16, 0.46, 1.0), vec3(0.85, 0.34, 0.12), clamp(uCold * 0.75 + deadness * 0.35, 0.0, 1.0));
  lit += limbCol * limb * smoothstep(-0.22, 0.42, macroDotL) * (1.0 - uAtmosphere) * 0.38;

  // --- Emissive Channels ---
  vec3 emissive = vec3(0.0);

  // 1. Real NASA City Lights strictly on true-black night hemisphere
  float nightMask = smoothstep(0.04, -0.18, macroDotL);
  float cityAlive = smoothstep(0.05, 0.55, uHabitability / 100.0);
  if (nightMask > 0.01 && cityAlive > 0.01) {
    vec3 rawNight;
    if (uHasNightMap > 0.5) {
      rawNight = texture2D(uNightMap, vUv).rgb;
      float nl = dot(rawNight, vec3(0.299, 0.587, 0.114));
      // Remove dark-blue JPEG base floor so ONLY genuine urban lights glow on pitch black
      float cityMask = smoothstep(0.05, 0.38, nl);
      vec3 golden = mix(vec3(1.0, 0.62, 0.20), vec3(1.0, 0.90, 0.64), cityMask);
      emissive += golden * cityMask * pow(max(nl, 0.0), 0.68) * 2.65 * nightMask * cityAlive * (1.0 - waterMask * 0.45);
    } else {
      float urban = smoothstep(0.45, 0.78, fbm(n * 6.0) * 0.5 + 0.5);
      emissive += vec3(1.0, 0.72, 0.28) * urban * nightMask * cityAlive * (1.0 - waterMask) * 0.9;
    }
  }

  // 2. Glowing Volcanic Vents inside exposed ocean trenches (THE OCEANS deleted)
  if (exposedSeabed > 0.05) {
    float fissures = smoothstep(0.66, 0.92, ridged(n * 9.5 + vec3(uTime * 0.02)));
    float pulse = 0.72 + 0.28 * sin(uTime * 2.6 + n.x * 16.0 + n.z * 14.0);
    vec3 lava = mix(vec3(0.95, 0.22, 0.04), vec3(1.0, 0.72, 0.18), fissures);
    emissive += lava * fissures * pulse * exposedSeabed * 2.15;
  }

  // 3. Crimson Thermal Waves (THE COLD deleted)
  if (uCold > 0.01) {
    float phase = fract(n.y * 1.55 - uTime * 0.45 + fbm(n * 3.4) * 0.14);
    float band = smoothstep(0.84, 0.96, phase) * smoothstep(1.0, 0.96, phase);
    float shock = uThermalWave * exp(-pow((abs(n.y) - (1.0 - uThermalWave) * 1.35) / 0.16, 2.0));
    float vein = smoothstep(0.66, 0.92, ridged(n * 6.8 - vec3(0.0, uTime * 0.06, 0.0)));
    emissive += vec3(1.0, 0.18, 0.12) * (band * 0.85 + shock * 2.2 + vein * 0.36) * uCold;
  }

  // 4. Hard Terminator Freeze / Molten Split (ROTATION deleted)
  if (uRotation > 0.01) {
    float darkSide = smoothstep(0.05, -0.05, macroDotL);
    float daySide = smoothstep(-0.05, 0.05, macroDotL);

    float facet = ridged(n * 15.0);
    vec3 crystalIce = mix(vec3(0.45, 0.72, 0.96), vec3(0.90, 0.96, 1.0), facet);
    lit = mix(lit, crystalIce * (0.18 + limb * 0.72), darkSide * uRotation * 0.88);
    emissive += vec3(0.24, 0.56, 0.98) * facet * darkSide * uRotation * 0.24;

    float magmaCrack = smoothstep(0.60, 0.89, ridged(n * 7.4 + vec3(uTime * 0.02)));
    float heatCore = smoothstep(0.04, 0.88, macroDotL);
    vec3 magmaCol = mix(vec3(0.95, 0.15, 0.04), vec3(1.0, 0.82, 0.26), magmaCrack);
    lit = mix(lit, vec3(0.10, 0.04, 0.04), daySide * heatCore * uRotation * 0.58);
    emissive += magmaCol * magmaCrack * (0.42 + heatCore * 1.45) * daySide * uRotation * 1.85;
  }

  // 5. Bare-Crust Meteor Sparks (ATMOSPHERE deleted)
  if (uAtmosphere > 0.05) {
    float mNoise = snoise(n * 20.0 + vec3(floor(uTime * 5.0) * 3.1));
    float spark = smoothstep(0.85, 0.95, mNoise) * (0.35 + uMeteorBurst * 1.5);
    emissive += vec3(1.0, 0.66, 0.24) * spark * uAtmosphere * 2.1;
  }

  // 6. Faint auroral reflection sheen on dark side when magnetosphere deleted
  float magSheen = (0.5 + 0.5 * sin(n.x * 11.0 + uTime * 2.2)) * uMagnetosphere * 0.14;
  emissive += mix(vec3(0.06, 0.90, 0.60), vec3(0.16, 0.46, 1.0), abs(n.z)) * magSheen * nightMask;

  // 7. Subtle supersonic dust streak when friction deleted
  lit += vec3(0.10, 0.12, 0.16) * uFriction * smoothstep(0.3, 0.9, abs(sin(n.y * 44.0 + uTime * 7.5)));

  // 8. DARKNESS deleted: night hemisphere snaps into blinding shadowless white glare
  if (uDarkness > 0.01) {
    vec3 glare = albedo * 1.45 + vec3(0.95, 0.98, 1.0) * 0.42;
    float nightSideOnly = smoothstep(0.25, -0.35, macroDotL);
    lit = mix(lit, mix(lit * 1.38 + vec3(0.22), glare, nightSideOnly), uDarkness * 0.88);
  }

  // 9. SOUND deleted: subtle pressurized silence concentric ripple rings
  if (uSoundPulse > 0.01) {
    float ripple = sin(length(n.xz) * 28.0 - (1.0 - uSoundPulse) * 18.0);
    float ring = smoothstep(0.88, 0.98, ripple) * uSoundPulse;
    emissive += vec3(0.75, 0.90, 1.0) * ring * 0.65;
  }

  gl_FragColor = vec4(lit + emissive, 1.0);
}
`;

export const CLOUD_VERTEX = /* glsl */ `
uniform float uGravity;
uniform float uFriction;
uniform float uTime;

varying vec2 vUv;
varying vec3 vObjPos;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vUv = uv;
  vec3 n = normalize(position);
  vObjPos = n;
  float r = 1.022 + uGravity * 0.048 + uFriction * 0.006 * sin(n.y * 20.0 + uTime * 3.2);
  vec4 wp = modelMatrix * vec4(n * r, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const CLOUD_FRAGMENT = /* glsl */ `
${NOISE_GLSL}

uniform sampler2D uCloudMap;
uniform float uHasCloudMap;
uniform vec3 uSunDir;
uniform float uTime;
uniform float uOceans;
uniform float uAtmosphere;
uniform float uFriction;
uniform float uCold;
uniform float uDarkness;

varying vec2 vUv;
varying vec3 vObjPos;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vec3 n = normalize(vObjPos);
  vec3 N = normalize(vWorldNormal);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(cameraPosition - vWorldPos);

  float rawAlpha;
  if (uHasCloudMap > 0.5) {
    // Scroll cloud longitude faster into supersonic vortex bands when FRICTION is deleted
    float drift = uTime * (0.004 + uFriction * 0.18);
    vec2 uvA = vec2(fract(vUv.x + drift), vUv.y);
    float baseC = texture2D(uCloudMap, uvA).r;

    // Layer supersonic sheared vortex streaks on top when FRICTION is deleted
    if (uFriction > 0.05) {
      vec2 uvB = vec2(fract(vUv.x * 0.65 + drift * 2.2), clamp(vUv.y + sin(vUv.x * 12.566 + uTime * 2.0) * 0.02, 0.0, 1.0));
      float streak = texture2D(uCloudMap, uvB).r;
      baseC = mix(baseC, max(baseC, streak * 1.15), uFriction * 0.72);
    }
    rawAlpha = baseC;
  } else {
    rawAlpha = clamp(fbm(n * 2.5 + vec3(uTime * 0.03)) * 0.65 + 0.35, 0.0, 1.0);
  }

  // Sharp cyclonic weather system contrast: pow(alpha, 1.35)
  float shaped = pow(max(rawAlpha, 0.0), 1.35);
  float alpha = shaped * mix(0.86, 1.0, uOceans * 0.45);
  alpha *= (1.0 - smoothstep(0.0, 0.85, uAtmosphere));
  if (alpha < 0.015) discard;

  float NdotL = dot(N, L);
  float sunLight = max(smoothstep(-0.18, 0.24, NdotL), uDarkness * 0.92);
  float dusk = exp(-pow((NdotL + 0.02) / 0.13, 2.0)) * (1.0 - uDarkness);

  // Subtle silver-lining forward scattering when backlit by the Sun
  float backScatter = pow(max(dot(-V, L), 0.0), 4.0) * pow(max(1.0 - max(dot(N, V), 0.0), 0.0), 2.0);

  vec3 dayCol = mix(vec3(0.95, 0.97, 1.0), vec3(1.0, 0.86, 0.74), uCold * 0.45);
  vec3 nightCol = vec3(0.008, 0.012, 0.024);

  vec3 col = mix(nightCol, dayCol, sunLight);
  col += vec3(0.85, 0.40, 0.12) * dusk * (0.32 + uCold * 0.25);
  col += vec3(0.95, 0.97, 1.0) * backScatter * 0.9;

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
uniform float uCold;
uniform float uOceans;
uniform float uHabitability;
uniform float uMagnetosphere;

varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);

  // BackSide view dot is 0.0 at outer edge of halo sphere and increases inward toward Earth's limb.
  // Fade strictly to 0.0 at the outer edge so there is NEVER a detached bubble ring!
  float viewDot = max(dot(-N, V), 0.0);
  float glow = pow(clamp(viewDot * 1.45 - 0.08, 0.0, 1.0), 4.2);
  float sunDot = dot(N, L);

  // 3-State Rayleigh Atmospheric Limb Halo:
  // Day limb -> crisp sky blue, Dusk/dawn terminator -> warm amber-orange, Night limb -> deep indigo
  vec3 dayCol   = vec3(0.16, 0.46, 1.00);
  vec3 duskCol  = vec3(0.70, 0.35, 0.10);
  vec3 nightCol = vec3(0.02, 0.04, 0.12);

  float dayMix = smoothstep(-0.18, 0.36, sunDot);
  float duskMix = exp(-pow((sunDot + 0.02) / 0.22, 2.0));
  vec3 limbCol = mix(nightCol, dayCol, dayMix);
  limbCol = mix(limbCol, duskCol, duskMix * 0.85);

  // Shift toward crimson/amber under planetary crisis
  float crisis = clamp(uCold * 0.78 + uOceans * 0.25 + (1.0 - uHabitability / 100.0) * 0.38, 0.0, 1.0);
  limbCol = mix(limbCol, mix(vec3(0.95, 0.45, 0.12), vec3(0.94, 0.18, 0.14), crisis), crisis * 0.72 * dayMix);
  limbCol = mix(limbCol, vec3(0.08, 0.82, 0.65), uMagnetosphere * 0.18);

  // Instant strip-away when ATMOSPHERE is deleted
  float present = pow(max(1.0 - uAtmosphere, 0.0), 2.5);
  float intensity = glow * (0.28 + 1.05 * max(dayMix, duskMix * 0.65)) * present;

  gl_FragColor = vec4(limbCol * intensity * 1.65, clamp(intensity, 0.0, 1.0));
}
`;

export const AURORA_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uMagnetosphere;

varying vec2 vUv;

void main() {
  vUv = uv;
  vec3 pos = position;
  float wave = sin(uv.x * 25.1327 + uTime * 2.0) * 0.032 + cos(uv.x * 43.98 - uTime * 1.35) * 0.018;
  pos += normal * wave * (0.35 + uMagnetosphere * 1.4);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

export const AURORA_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uMagnetosphere;
uniform float uAuroraFlash;

varying vec2 vUv;

void main() {
  float curtain = sin(vUv.x * 37.699 + uTime * 1.8) * 0.5 + 0.5;
  float streaks = pow(max(sin(vUv.x * 118.0 - uTime * 3.2 + vUv.y * 2.1) * 0.5 + 0.5, 0.0), 3.4);
  float vFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.16, vUv.y);

  vec3 emerald = vec3(0.05, 0.94, 0.58);
  vec3 electricBlue = vec3(0.14, 0.48, 1.0);
  vec3 col = mix(emerald, electricBlue, smoothstep(0.18, 0.86, vUv.y) * 0.72 + curtain * 0.28);

  float intensity = vFade * (0.20 + streaks * 0.72) * (0.025 + uMagnetosphere * 0.62 + uAuroraFlash * 0.42);
  gl_FragColor = vec4(col * intensity, clamp(intensity, 0.0, 0.78));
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
  vec3 macroN = normalize(vWorldNormal);

  vec3 albedo;
  if (uHasMoonMap > 0.5) {
    albedo = texture2D(uMoonMap, vUv).rgb;
  } else {
    float maria = fbm(n * 2.9);
    albedo = mix(vec3(0.28, 0.30, 0.34), vec3(0.66, 0.67, 0.70), smoothstep(-0.2, 0.45, maria));
  }

  vec3 N = macroN;
  if (uHasMoonBump > 0.5) {
    float hC = texture2D(uMoonBump, vUv).r;
    float hX = texture2D(uMoonBump, vUv + vec2(0.0012, 0.0)).r;
    float hY = texture2D(uMoonBump, vUv + vec2(0.0, 0.0024)).r;
    float bump = 4.2;
    N = normalize(macroN + vWorldTangent * (hC - hX) * bump + vWorldBitangent * (hC - hY) * bump);
  }

  vec3 L = normalize(uSunDir);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float ndl = max(dot(N, L), 0.0);
  float macroSun = smoothstep(-0.08, 0.14, dot(macroN, L));
  float rim = pow(max(1.0 - max(dot(macroN, V), 0.0), 0.0), 3.6);

  // Pitch-black shadow side + delicate rim-lit earthshine
  vec3 col = albedo * (0.012 + ndl * macroSun * 1.28) + vec3(0.28, 0.48, 0.88) * rim * 0.16;

  // Fracture glow before breaking into drifting dust arcs
  float crack = smoothstep(0.65, 0.92, ridged(n * 5.2)) * uFracture;
  col += vec3(0.98, 0.68, 0.22) * crack * 2.8;

  gl_FragColor = vec4(col, 1.0 - smoothstep(0.42, 0.98, uFracture));
}
`;

export const SPACE_VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vDir;

void main() {
  vUv = uv;
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const SPACE_FRAGMENT = /* glsl */ `
${NOISE_GLSL}

uniform sampler2D uStarMap;
uniform float uHasStarMap;

varying vec2 vUv;
varying vec3 vDir;

void main() {
  // Deep pitch-black void (#020408)
  vec3 voidCol = vec3(0.008, 0.014, 0.028);
  vec3 col = voidCol;
  if (uHasStarMap > 0.5) {
    vec3 mw = texture2D(uStarMap, vUv).rgb;
    col += mw * 0.34;
  } else {
    vec3 d = normalize(vDir);
    float band = exp(-pow(d.y * 2.8 + d.x * 0.55, 2.0));
    float dust = max(0.0, fbm(d * 3.4) * 0.5 + 0.35);
    col += vec3(0.045, 0.085, 0.16) * dust * band * 0.45;
  }
  gl_FragColor = vec4(col, 1.0);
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
  vTwinkle = 0.72 + 0.28 * sin(uTime * 1.45 + aPhase);
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uPixelRatio * (180.0 / max(-mvPosition.z, 1.0));
  gl_Position = projectionMatrix * mvPosition;
}
`;

export const STARFIELD_FRAGMENT = /* glsl */ `
varying vec3 vColor;
varying float vTwinkle;

void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  float core = exp(-pow(d / 0.16, 2.0));
  float halo = exp(-pow(d / 0.36, 2.0)) * 0.35;
  float alpha = (core + halo) * vTwinkle;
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
  float ringPos = 0.15 + uProgress * 0.82;
  float ring = exp(-pow((dist - ringPos) / 0.055, 2.0));
  float fade = pow(max(1.0 - uProgress, 0.0), 1.45);
  float alpha = ring * fade;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(uColor * (1.2 + ring * 0.9), alpha);
}
`;

export const CINEMA_PASS_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uChroma: { value: 0.0 },
    uDanger: { value: 0.0 },
    uResolution: { value: [1280, 720] }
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
    uniform float uDanger;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - 0.5;
      float r2 = dot(centered, centered);
      float offset = uChroma * 0.012 * (0.35 + r2 * 2.2);

      vec2 dir = centered * offset;
      float r = texture2D(tDiffuse, vUv + dir).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - dir).b;
      vec3 col = vec3(r, g, b);

      // Subtle filmic vignette preserving deep space edges
      float vig = smoothstep(0.98, 0.30, length(centered) * 1.15);
      col *= mix(0.76, 1.0, vig);

      // Subtle crimson edge warning when habitability is critical
      float edgeWarn = smoothstep(0.35, 0.80, length(centered)) * uDanger * 0.24;
      col += vec3(0.84, 0.10, 0.12) * edgeWarn;

      gl_FragColor = vec4(col, 1.0);
    }
  `
};
