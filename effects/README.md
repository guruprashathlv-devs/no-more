# Effekseer WebGL Effects Directory

Drop optional `EffekseerForWebGL` assets here to override or layer atop the built-in GPU particle VFX in `src/vfx.js`:

- `effekseer.wasm` — Effekseer WebGL runtime binary (served with `Content-Type: application/wasm` via `vercel.json`)
- `moon_shatter.efkefc`
- `ocean_evaporate.efkefc`
- `gravity_escape.efkefc`
- `atmosphere_strip.efkefc`
- `thermal_wave.efkefc`
- `terminator_lock.efkefc`
- `vortex_surge.efkefc`
- `aurora_bloom.efkefc`

When these files are not present, `src/vfx.js` automatically runs its zero-dependency custom GLSL & GPU particle fallback suite at 60 FPS.
