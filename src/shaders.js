/**
 * Custom GLSL shaders for NO MORE's 6-layer procedural 3D Earth,
 * Moon, atmosphere, aurora ribbons, shockwave rings, nebula void,
 * and post-processing chromatic aberration / vignette pass.
 *
 * Compatible with WebGL 1/2 via Three.js ShaderMaterial (zero warnings).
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
  for (int i = 0; i < 5; i++) {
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

// Shared planetary elevation field used by crust, ocean coastline, and city lights.
// Sea level is at 0.0. Continents > 0.0, abyssal trenches < -0.35.
float sampleElevation(vec3 n) {
  vec3 warp = vec3(
    snoise(n * 1.45 + vec3(2.1, -1.3, 0.7)),
    snoise(n * 1.45 + vec3(-1.4, 3.2, -0.5)),
    snoise(n * 1.45 + vec3(0.8, 0.4, 2.7))
  ) * 0.28;
  float continent = fbm((n + warp) * 1.72);
  float mountains = ridged((n + warp * 0.4) * 3.85) * 0.38;
  float trench = ridged(n * 2.6 + vec3(5.2, -3.1, 1.4));
  float elev = continent * 0.88 + 0.06;
  if (elev > 0.02) {
    float landMask = smoothstep(0.02, 0.32, elev);
    elev += mountains * landMask * 0.92;
  } else {
    // Carve deep dramatic abyssal trenches below sea level
    float deepMask = smoothstep(-0.08, -0.45, elev);
    elev -= deepMask * pow(max(trench, 0.0), 1.6) * 0.42;
  }
  return elev;
}
`;

export const CRUST_VERTEX = /* glsl */ `
${NOISE_GLSL}

uniform float uOceans;
uniform float uCold;
uniform float uTime;

varying vec3 vObjPos;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying float vElevation;
varying vec3 vBasisX;
varying vec3 vBasisY;
varying vec3 vBasisZ;

void main() {
  vec3 n = normalize(position);
  float elev = sampleElevation(n);
  vElevation = elev;
  vObjPos = n;

  // True 3D relief: mountains rise, abyssal trenches sink deeply.
  // Slightly accentuate seabed depth when oceans are deleted.
  float trenchBoost = mix(1.0, 1.62, uOceans);
  float disp = elev > 0.0
    ? elev * 0.082
    : elev * 0.068 * trenchBoost;

  // Subtle thermal quake tremor on active extreme heat
  float tremor = sin(n.x * 24.0 + uTime * 9.0) * sin(n.y * 19.0 - uTime * 7.0) * 0.0018 * uCold;
  vec3 displaced = n * (1.0 + disp + tremor);

  mat3 m3 = mat3(modelMatrix);
  vBasisX = m3[0];
  vBasisY = m3[1];
  vBasisZ = m3[2];

  vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
  vWorldPos = worldPosition.xyz;
  vWorldNormal = normalize(m3 * n);

  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

export const CRUST_FRAGMENT = /* glsl */ `
${NOISE_GLSL}

uniform vec3 uSunDir;
uniform float uTime;
uniform float uOceans;
uniform float uCold;
uniform float uRotation;
uniform float uAtmosphere;
uniform float uFriction;
uniform float uMagnetosphere;
uniform float uThermalWave;
uniform float uHabitability;
uniform float uMeteorBurst;

varying vec3 vObjPos;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;
varying float vElevation;
varying vec3 vBasisX;
varying vec3 vBasisY;
varying vec3 vBasisZ;

void main() {
  vec3 n = normalize(vObjPos);

  // Compute smooth analytical finite-difference normal on the unit sphere (zero quad faceting)
  float eps = 0.012;
  vec3 refUp = abs(n.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 t1 = normalize(cross(refUp, n));
  vec3 t2 = normalize(cross(n, t1));
  float e0 = vElevation;
  float ex = sampleElevation(normalize(n + t1 * eps));
  float ey = sampleElevation(normalize(n + t2 * eps));
  float bumpStrength = mix(1.3, 2.35, uOceans);
  vec3 localNormal = normalize(n + (e0 - ex) * t1 * bumpStrength * 2.8 + (e0 - ey) * t2 * bumpStrength * 2.8);
  vec3 N = normalize(vBasisX * localNormal.x + vBasisY * localNormal.y + vBasisZ * localNormal.z);

  vec3 L = normalize(uSunDir);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float NdotL = dot(N, L);
  float macroDotL = dot(normalize(vWorldNormal), L);

  // Sharp terminator when atmosphere stripped or rotation locked
  float termSoft = mix(0.18, 0.045, max(uAtmosphere, uRotation * 0.85));
  float sunFactor = smoothstep(-termSoft, termSoft, NdotL);
  float macroSun = smoothstep(-0.14, 0.14, macroDotL);

  float lat = abs(n.y);
  float detail = fbm(n * 9.5);
  float moisture = fbm(n * 2.8 + vec3(4.3, -1.9, 2.4)) * 0.5 + 0.5;

  // --- Base Biome Palette ---
  vec3 trenchCol = vec3(0.03, 0.048, 0.075);
  vec3 seabedCol = vec3(0.08, 0.115, 0.155);
  vec3 shelfCol  = vec3(0.13, 0.19, 0.22);
  vec3 beachCol  = vec3(0.58, 0.52, 0.40);
  vec3 lushCol   = mix(vec3(0.09, 0.24, 0.12), vec3(0.19, 0.34, 0.14), moisture);
  vec3 desertCol = vec3(0.54, 0.42, 0.26);
  vec3 rockCol   = vec3(0.24, 0.25, 0.27);
  vec3 snowCol   = vec3(0.84, 0.90, 0.96);

  vec3 albedo;
  float seaCutoff = mix(0.0, 0.032, uCold * (1.0 - uOceans));
  if (vElevation < seaCutoff) {
    float deepT = smoothstep(seaCutoff, -0.46, vElevation);
    albedo = mix(shelfCol, mix(seabedCol, trenchCol, smoothstep(0.22, 0.92, deepT)), smoothstep(0.0, 0.38, deepT));
    // Add basaltic ridges & salt flats when exposed
    albedo += vec3(0.05, 0.045, 0.04) * ridged(n * 14.0) * uOceans;
  } else {
    float h = clamp((vElevation - seaCutoff) / 0.58, 0.0, 1.0);
    float arid = smoothstep(0.52, 0.22, moisture) * (1.0 - smoothstep(0.45, 0.78, lat));
    albedo = mix(lushCol, desertCol, arid * 0.85);
    albedo = mix(beachCol, albedo, smoothstep(0.0, 0.06, h));
    albedo = mix(albedo, rockCol, smoothstep(0.32, 0.62, h + detail * 0.16));
    albedo = mix(albedo, snowCol, smoothstep(0.64, 0.86, h + detail * 0.12));
  }

  // Polar ice caps (crack & flash-melt when uCold rises!)
  float iceNoise = ridged(n * 7.5 + vec3(uTime * 0.05, 0.0, 0.0));
  float capLimit = mix(0.76, 0.99, uCold * 1.15);
  float iceMask = smoothstep(capLimit - 0.14, capLimit + 0.04, lat + detail * 0.16);
  // Cracked melt fissures along ice boundary
  float crackLine = smoothstep(0.45, 0.78, iceNoise) * uCold * smoothstep(0.55, 0.88, lat);
  albedo = mix(albedo, snowCol, iceMask * (1.0 - uCold * 0.92));
  albedo = mix(albedo, vec3(0.16, 0.22, 0.30), crackLine * 0.65);

  // Subtle biome scorching as habitability drops
  float deadness = 1.0 - clamp(uHabitability / 100.0, 0.0, 1.0);
  albedo = mix(albedo, albedo * vec3(0.78, 0.64, 0.52), deadness * 0.45);

  // --- Lighting ---
  float ambient = mix(0.045, 0.012, uAtmosphere);
  vec3 sunLight = vec3(1.0, 0.97, 0.93) * 1.28;
  // Subtle cool fill on night side from starlight/earthshine
  vec3 nightTint = mix(vec3(0.03, 0.055, 0.11), vec3(0.008, 0.012, 0.02), uAtmosphere);
  vec3 lit = albedo * (nightTint + ambient + sunLight * sunFactor * max(0.0, NdotL));

  // Faint atmospheric dusk scatter along terminator
  float dusk = exp(-pow((NdotL + 0.02) / 0.14, 2.0)) * (1.0 - uAtmosphere);
  lit += vec3(0.24, 0.13, 0.06) * dusk * 0.38;

  // Emissive channel accumulator
  vec3 emissive = vec3(0.0);

  // --- Terminator City Lights (strictly on dark night hemisphere & dry land) ---
  if (vElevation > seaCutoff + 0.01 && lat < 0.72) {
    float nightMask = smoothstep(0.08, -0.18, macroDotL);
    float urbanMacro = smoothstep(0.44, 0.78, fbm(n * 5.6 + vec3(-2.0, 1.4, 3.1)) * 0.5 + 0.5);
    float coastalBonus = 1.0 - smoothstep(0.01, 0.24, vElevation - seaCutoff);
    float cluster = smoothstep(0.28, 0.76, urbanMacro * (0.65 + coastalBonus * 0.75));

    // Crisp multi-scale grid dot approximation via high-freq trigonometric lattice
    vec3 sp = n * 160.0;
    float gridA = abs(sin(sp.x) * sin(sp.y) * sin(sp.z));
    float gridB = abs(sin(sp.x * 1.9 + 1.2) * sin(sp.y * 2.1 - 0.7) * sin(sp.z * 1.7 + 0.4));
    float sparks = smoothstep(0.55, 0.92, gridA * 0.72 + gridB * 0.45);
    float flicker = 0.88 + 0.12 * sin(uTime * 3.0 + n.x * 40.0 + n.z * 32.0);
    float alive = smoothstep(0.04, 0.55, uHabitability / 100.0);

    vec3 cityCol = mix(vec3(1.0, 0.68, 0.24), vec3(1.0, 0.88, 0.62), sparks);
    emissive += cityCol * nightMask * cluster * sparks * flicker * alive * 1.55;
  }

  // --- Glowing Volcanic Vents in Exposed Seabed Trenches (THE OCEANS deleted) ---
  if (uOceans > 0.02 && vElevation < 0.0) {
    float ventDepth = smoothstep(-0.08, -0.44, vElevation);
    float fissures = smoothstep(0.68, 0.93, ridged(n * 9.0 + vec3(uTime * 0.02)));
    float pulse = 0.72 + 0.28 * sin(uTime * 2.8 + n.x * 18.0 + n.y * 14.0);
    vec3 lava = mix(vec3(0.95, 0.22, 0.05), vec3(1.0, 0.72, 0.18), fissures);
    emissive += lava * ventDepth * fissures * pulse * uOceans * 2.3;
  }

  // --- THE COLD deleted: Glowing Crimson Thermal Waves ---
  if (uCold > 0.01) {
    float wavePhase = fract(n.y * 1.6 - uTime * 0.48 + fbm(n * 3.5) * 0.18);
    float thermalBand = smoothstep(0.82, 0.96, wavePhase) * smoothstep(1.0, 0.96, wavePhase);
    float shock = uThermalWave * exp(-pow((abs(n.y) - (1.0 - uThermalWave) * 1.4) / 0.18, 2.0));
    float heatVein = smoothstep(0.64, 0.92, ridged(n * 6.5 - vec3(0.0, uTime * 0.08, 0.0)));
    vec3 crimson = vec3(1.0, 0.19, 0.14);
    emissive += crimson * (thermalBand * 0.9 + shock * 2.2 + heatVein * 0.38) * uCold;
    lit = mix(lit, lit * vec3(1.35, 0.82, 0.68), uCold * 0.42);
  }

  // --- ROTATION deleted: Frozen Crystalline Night vs Molten Magma Day ---
  if (uRotation > 0.01) {
    float darkSide = smoothstep(0.06, -0.06, macroDotL);
    float daySide = smoothstep(-0.06, 0.06, macroDotL);

    // Crystalline frost on locked night hemisphere
    float facet = ridged(n * 16.0);
    vec3 iceColor = mix(vec3(0.55, 0.78, 0.96), vec3(0.92, 0.97, 1.0), facet);
    float rim = pow(max(1.0 - max(dot(N, V), 0.0), 0.0), 3.0);
    lit = mix(lit, iceColor * (0.24 + rim * 0.65), darkSide * uRotation * 0.92);
    emissive += vec3(0.28, 0.56, 0.95) * facet * darkSide * uRotation * 0.32;

    // Incandescent molten cracks on locked sun hemisphere
    float magmaCrack = smoothstep(0.62, 0.9, ridged(n * 7.2 + vec3(uTime * 0.02)));
    float heatCore = smoothstep(0.05, 0.88, macroDotL);
    vec3 magmaCol = mix(vec3(0.95, 0.16, 0.04), vec3(1.0, 0.82, 0.28), magmaCrack);
    lit = mix(lit, vec3(0.14, 0.06, 0.05), daySide * heatCore * uRotation * 0.58);
    emissive += magmaCol * magmaCrack * (0.45 + heatCore * 1.45) * daySide * uRotation * 1.95;
  }

  // --- ATMOSPHERE deleted: Bare-crust meteor impact sparks ---
  if (uAtmosphere > 0.05) {
    float mNoise = snoise(n * 18.0 + vec3(floor(uTime * 5.0) * 3.1));
    float spark = smoothstep(0.84, 0.94, mNoise) * (0.35 + uMeteorBurst * 1.6);
    emissive += vec3(1.0, 0.64, 0.24) * spark * uAtmosphere * 2.2;
  }

  // Subtle Fresnel rim from sky scattering (vanishes when atmosphere deleted)
  float fresnel = pow(max(1.0 - max(dot(N, V), 0.0), 0.0), 3.8);
  vec3 airRimCol = mix(vec3(0.22, 0.56, 1.0), vec3(0.96, 0.36, 0.18), clamp(uCold * 0.7 + deadness * 0.45, 0.0, 1.0));
  vec3 airRim = airRimCol * fresnel * (0.25 + 0.75 * macroSun) * (1.0 - uAtmosphere) * 0.48;

  // Faint auroral green/blue sheen reflecting on ground when magnetosphere deleted
  float magSheen = (0.5 + 0.5 * sin(n.x * 12.0 + uTime * 2.5)) * uMagnetosphere * 0.22;
  emissive += mix(vec3(0.08, 0.92, 0.65), vec3(0.18, 0.48, 1.0), abs(n.z)) * magSheen * (1.0 - macroSun * 0.65);

  // Combine with mild wind-scour sheen when friction deleted
  float dustScour = uFriction * 0.14 * (0.5 + 0.5 * sin(n.y * 42.0 + uTime * 8.0));
  vec3 finalColor = lit + emissive + airRim + vec3(dustScour * 0.6);

  gl_FragColor = vec4(finalColor, 1.0);
}
`;

export const OCEAN_VERTEX = /* glsl */ `
uniform float uOceans;
uniform float uCold;
uniform float uGravity;
uniform float uTime;

varying vec3 vObjPos;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vec3 n = normalize(position);
  vObjPos = n;

  // Sea level surges upward when polar ice flash-melts (uCold),
  // recedes/shrinks downward into abyssal basins when uOceans increases.
  float surge = uCold * 0.0045;
  float shrink = uOceans * 0.056;
  float swell = sin(n.x * 22.0 + uTime * 1.9) * cos(n.z * 20.0 - uTime * 1.5) * 0.0012 * (1.0 - uOceans);
  float peel = uGravity * 0.009 * (0.5 + 0.5 * sin(n.y * 9.0 + uTime * 2.2));
  float radius = 1.0012 + surge - shrink + swell + peel;

  vec3 pos = n * radius;
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const OCEAN_FRAGMENT = /* glsl */ `
${NOISE_GLSL}

uniform vec3 uSunDir;
uniform float uTime;
uniform float uOceans;
uniform float uCold;
uniform float uRotation;
uniform float uAtmosphere;
uniform float uFriction;
uniform float uHabitability;

varying vec3 vObjPos;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vec3 n = normalize(vObjPos);
  float elev = sampleElevation(n);
  float seaCutoff = mix(0.0, 0.032, uCold * (1.0 - uOceans));

  // Only render water where terrain is below sea level
  if (elev > seaCutoff + 0.015) discard;

  // Evaporate water into jagged boiling steam rims as uOceans advances
  float evapNoise = fbm(n * 5.2 + vec3(uTime * 0.14, -uTime * 0.1, 0.0)) * 0.5 + 0.5;
  float depthFactor = clamp((seaCutoff - elev) / 0.45, 0.0, 1.0);
  float evapThreshold = uOceans * 1.28;
  float waterMask = depthFactor + evapNoise * 0.42 - evapThreshold;
  if (waterMask < -0.08) discard;

  // Animated wave normal perturbation
  float waveSpeed = 1.0 + uFriction * 5.5;
  vec3 wn1 = vec3(n.x * 26.0 + uTime * waveSpeed, n.y * 26.0, n.z * 26.0 - uTime * waveSpeed * 0.8);
  vec3 wn2 = vec3(n.x * 52.0 - uTime * waveSpeed * 1.2, n.y * 48.0 + uTime * waveSpeed * 0.6, n.z * 52.0);
  float w = (snoise(wn1) * 0.6 + snoise(wn2) * 0.4) * (0.045 + uFriction * 0.08);
  vec3 refUp = abs(vWorldNormal.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 tx = normalize(cross(refUp, vWorldNormal));
  vec3 ty = normalize(cross(vWorldNormal, tx));
  vec3 N = normalize(vWorldNormal + tx * w + ty * (w * 0.7));

  vec3 L = normalize(uSunDir);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 H = normalize(L + V);

  float NdotL = dot(N, L);
  float sunFactor = smoothstep(-0.14, 0.18, NdotL);
  float macroDotL = dot(normalize(vWorldNormal), L);

  // Bathymetric color gradient: electric coastal turquoise -> deep matte sapphire
  vec3 deepOcean = vec3(0.015, 0.085, 0.22);
  vec3 midOcean  = vec3(0.025, 0.21, 0.44);
  vec3 shallow   = vec3(0.08, 0.52, 0.62);
  vec3 waterCol  = mix(shallow, mix(midOcean, deepOcean, smoothstep(0.18, 0.85, depthFactor)), smoothstep(0.0, 0.28, depthFactor));

  // Heat-tinted emerald/amber seas when uCold is deleted
  waterCol = mix(waterCol, vec3(0.14, 0.34, 0.38), uCold * 0.42);

  // Fresnel rim reflections
  float fresnel = pow(max(1.0 - max(dot(N, V), 0.0), 0.0), 4.2);
  vec3 skyReflect = mix(vec3(0.18, 0.50, 0.95), vec3(0.95, 0.44, 0.20), uCold * 0.65);

  // Crisp solar glint (razor sharp + soft broad highlight)
  float specTight = pow(max(dot(N, H), 0.0), 190.0) * 2.1;
  float specBroad = pow(max(dot(N, H), 0.0), 28.0) * 0.28;
  vec3 glint = vec3(1.0, 0.96, 0.88) * (specTight + specBroad) * sunFactor;

  // Boiling white steam front along evaporating edge
  float steamEdge = smoothstep(0.16, -0.04, waterMask) * smoothstep(0.0, 0.25, uOceans);

  vec3 nightWater = vec3(0.008, 0.022, 0.055);
  vec3 col = waterCol * (nightWater + 0.04 + 1.15 * sunFactor * max(0.0, NdotL));
  col = mix(col, skyReflect * (0.28 + 0.72 * sunFactor), fresnel * 0.62 * (1.0 - uAtmosphere * 0.65));
  col += glint;
  col = mix(col, vec3(0.92, 0.95, 1.0) * (0.35 + 0.65 * sunFactor), steamEdge * 0.92);

  // Locked dark hemisphere ocean freezes into pale ice
  if (uRotation > 0.01) {
    float freeze = smoothstep(0.04, -0.08, macroDotL) * uRotation;
    col = mix(col, vec3(0.76, 0.88, 0.98) * (0.24 + fresnel * 0.5), freeze * 0.88);
  }

  float shoreAlpha = smoothstep(seaCutoff + 0.015, seaCutoff - 0.012, elev);
  float evapAlpha = smoothstep(-0.08, 0.14, waterMask);
  float alpha = shoreAlpha * evapAlpha * mix(0.92, 0.97, uOceans);

  gl_FragColor = vec4(col, alpha);
}
`;

export const CLOUD_VERTEX = /* glsl */ `
uniform float uFriction;
uniform float uGravity;
uniform float uTime;

varying vec3 vObjPos;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vec3 n = normalize(position);
  vObjPos = n;
  float r = 1.028 + uGravity * 0.045 + uFriction * 0.008 * sin(n.y * 18.0 + uTime * 3.0);
  vec3 pos = n * r;
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const CLOUD_FRAGMENT = /* glsl */ `
${NOISE_GLSL}

uniform vec3 uSunDir;
uniform float uTime;
uniform float uOceans;
uniform float uAtmosphere;
uniform float uFriction;
uniform float uCold;

varying vec3 vObjPos;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vec3 n = normalize(vObjPos);

  // When FRICTION is deleted, stretch clouds into high-velocity supersonic zonal bands!
  float swirlRate = uTime * (0.045 + uFriction * 0.85);
  float s = sin(swirlRate);
  float c = cos(swirlRate);
  vec3 spun = vec3(n.x * c - n.z * s, n.y, n.x * s + n.z * c);

  // Anisotropic zonal stretching for supersonic vortex bands
  vec3 bandCoord = vec3(spun.x * mix(2.2, 0.48, uFriction), spun.y * mix(2.4, 9.8, uFriction), spun.z * mix(2.2, 0.48, uFriction));
  float clouds = fbm(bandCoord + vec3(0.0, uTime * 0.02, 0.0));
  float fine = fbm(bandCoord * 2.6 - vec3(uTime * 0.06, 0.0, 0.0));
  float density = clouds * 0.72 + fine * 0.34;

  // Clouds thicken briefly with steam when oceans evaporate, strip away with atmosphere
  float coverage = mix(0.08, -0.18, uFriction * 0.75 + uOceans * 0.38);
  float alpha = smoothstep(coverage, coverage + 0.44, density);
  alpha *= (1.0 - smoothstep(0.0, 0.88, uAtmosphere));
  alpha *= mix(0.58, 0.88, max(uFriction, uOceans * 0.7));
  if (alpha < 0.01) discard;

  vec3 N = normalize(vWorldNormal);
  vec3 L = normalize(uSunDir);
  float NdotL = dot(N, L);
  float sunFactor = smoothstep(-0.18, 0.25, NdotL);
  float dusk = exp(-pow((NdotL + 0.03) / 0.16, 2.0));

  vec3 dayCol = mix(vec3(0.95, 0.97, 1.0), vec3(1.0, 0.82, 0.68), uCold * 0.48);
  dayCol = mix(dayCol, vec3(0.76, 0.89, 1.0), uFriction * 0.42);
  vec3 nightCol = vec3(0.04, 0.075, 0.14);

  vec3 col = mix(nightCol, dayCol, sunFactor);
  // Subtle golden/amber twilight rim on clouds
  col += vec3(0.95, 0.46, 0.18) * dusk * (0.28 + uCold * 0.35);

  gl_FragColor = vec4(col, alpha);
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
  // BackSide outer halo sphere
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);

  float viewDot = dot(-N, V);
  float rim = pow(max(0.68 - viewDot, 0.0), 3.1);
  float sunAlign = smoothstep(-0.35, 0.62, dot(N, L));

  float danger = clamp(uCold * 0.78 + uOceans * 0.35 + (1.0 - uHabitability / 100.0) * 0.45, 0.0, 1.0);
  vec3 rayleighBlue = vec3(0.22, 0.58, 1.0);
  vec3 horizonCyan  = vec3(0.68, 0.88, 1.0);
  vec3 amberCrimson = mix(vec3(0.96, 0.58, 0.12), vec3(0.94, 0.22, 0.18), smoothstep(0.35, 0.95, danger));

  vec3 baseCol = mix(rayleighBlue, horizonCyan, pow(max(rim, 0.0), 1.8));
  baseCol = mix(baseCol, amberCrimson, danger * 0.85);
  // Subtle emerald tinge when magnetosphere dies
  baseCol = mix(baseCol, vec3(0.14, 0.85, 0.72), uMagnetosphere * 0.24);

  // Instant strip-away when ATMOSPHERE is deleted
  float present = pow(max(1.0 - uAtmosphere, 0.0), 2.4);
  float intensity = rim * (0.22 + 0.95 * sunAlign) * present;

  gl_FragColor = vec4(baseCol * intensity * 1.45, intensity);
}
`;

export const AURORA_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uMagnetosphere;

varying vec2 vUv;
varying vec3 vWorldPos;

void main() {
  vUv = uv;
  vec3 pos = position;
  float wave = sin(uv.x * 25.1327 + uTime * 2.1) * 0.035 + cos(uv.x * 43.98 - uTime * 1.4) * 0.022;
  pos += normal * wave * (0.4 + uMagnetosphere * 1.6);
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const AURORA_FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uMagnetosphere;
uniform float uAuroraFlash;

varying vec2 vUv;
varying vec3 vWorldPos;

void main() {
  float curtain = sin(vUv.x * 37.699 + uTime * 1.8) * 0.5 + 0.5;
  float streaks = pow(max(sin(vUv.x * 110.0 - uTime * 3.4 + vUv.y * 2.2) * 0.5 + 0.5, 0.0), 3.0);
  float vFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.16, vUv.y);

  vec3 emerald = vec3(0.05, 0.92, 0.58);
  vec3 electricBlue = vec3(0.14, 0.48, 1.0);
  vec3 col = mix(emerald, electricBlue, smoothstep(0.15, 0.88, vUv.y) * 0.72 + curtain * 0.28);

  float intensity = vFade * (0.24 + streaks * 0.68) * (0.03 + uMagnetosphere * 0.58 + uAuroraFlash * 0.45);
  gl_FragColor = vec4(col * intensity, clamp(intensity, 0.0, 0.75));
}
`;

export const MOON_VERTEX = /* glsl */ `
varying vec3 vObjPos;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vObjPos = normalize(position);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

export const MOON_FRAGMENT = /* glsl */ `
${NOISE_GLSL}

uniform vec3 uSunDir;
uniform float uFracture;

varying vec3 vObjPos;
varying vec3 vWorldNormal;
varying vec3 vWorldPos;

void main() {
  vec3 n = normalize(vObjPos);
  float maria = fbm(n * 2.9);
  float craters = ridged(n * 9.8);
  vec3 base = mix(vec3(0.32, 0.34, 0.38), vec3(0.68, 0.69, 0.71), smoothstep(-0.2, 0.45, maria));
  base *= 0.78 + craters * 0.28;

  vec3 N = normalize(vWorldNormal);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float ndl = max(dot(N, L), 0.0);
  float rim = pow(max(1.0 - max(dot(N, V), 0.0), 0.0), 3.2);

  vec3 col = base * (0.04 + ndl * 1.25) + vec3(0.45, 0.62, 0.95) * rim * 0.28;

  // Fracture glow lines before disappearing into dust arcs
  float crack = smoothstep(0.65, 0.92, ridged(n * 5.2)) * uFracture;
  col += vec3(0.98, 0.68, 0.22) * crack * 2.8;

  gl_FragColor = vec4(col, 1.0 - smoothstep(0.45, 0.98, uFracture));
}
`;

export const NEBULA_VERTEX = /* glsl */ `
varying vec3 vDir;

void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const NEBULA_FRAGMENT = /* glsl */ `
${NOISE_GLSL}

uniform float uTime;

varying vec3 vDir;

void main() {
  vec3 d = normalize(vDir);
  // Deep matte navy/black void (#08111F -> subtle deep cosmic dust)
  vec3 voidBase = vec3(0.031, 0.066, 0.122);
  float band = exp(-pow(d.y * 2.6 + d.x * 0.55, 2.0));
  float dust = fbm(d * 3.2 + vec3(uTime * 0.002));
  vec3 nebulaA = vec3(0.055, 0.145, 0.30) * max(0.0, dust * 0.5 + 0.35) * band;
  vec3 nebulaB = vec3(0.11, 0.09, 0.18) * max(0.0, fbm(d * 5.1 - 1.7)) * band * 0.55;

  // Subtle horizon lift for clean depth
  vec3 col = voidBase * 0.55 + nebulaA * 0.42 + nebulaB * 0.22;
  gl_FragColor = vec4(col, 1.0);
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
      float offset = uChroma * 0.014 * (0.35 + r2 * 2.2);

      vec2 dir = centered * (offset);
      float r = texture2D(tDiffuse, vUv + dir).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - dir).b;
      vec3 col = vec3(r, g, b);

      // Subtle Apple/Stripe filmic vignette
      float vig = smoothstep(0.95, 0.28, length(centered) * 1.18);
      col *= mix(0.68, 1.0, vig);

      // Faint crimson edge warning glow when habitability is critical
      float edgeWarn = smoothstep(0.32, 0.78, length(centered)) * uDanger * 0.26;
      col += vec3(0.82, 0.10, 0.12) * edgeWarn;

      gl_FragColor = vec4(col, 1.0);
    }
  `
};
