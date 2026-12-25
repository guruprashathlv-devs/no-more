/**
 * Zero-dependency procedural Web Audio API sound engine.
 * Auto-unlocks on first user gesture, supports instant mute toggle.
 */

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.windGain = null;
    this.windFilter = null;
    this.windSource = null;
    this.muted = false;
    this.initialized = false;
    this.geigerTimer = 0;
    this.ambientHumGain = null;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.72;
      this.master.connect(this.ctx.destination);

      this._setupAmbientAndWind();
      this.initialized = true;
    } catch {
      this.initialized = false;
    }
  }

  _setupAmbientAndWind() {
    const ctx = this.ctx;

    // Subtle deep-space bed hum
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 41.2; // Low E1
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 110;
    this.ambientHumGain = ctx.createGain();
    this.ambientHumGain.gain.value = 0.035;
    osc.connect(humFilter).connect(this.ambientHumGain).connect(this.master);
    osc.start();

    // Continuous howling filtered noise buffer (scales with FRICTION & ATMOSPHERE)
    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      // Pink-ish noise for smoother wind texture
      lastOut = (lastOut + 0.04 * white) / 1.04;
      data[i] = lastOut * 2.4;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 260;
    filter.Q.value = 2.6;

    const gain = ctx.createGain();
    gain.gain.value = 0.0;

    src.connect(filter).connect(gain).connect(this.master);
    src.start();

    this.windSource = src;
    this.windFilter = filter;
    this.windGain = gain;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.master && this.ctx) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, now, 0.04);
    }
    return this.muted;
  }

  toggleMute() {
    this.unlock();
    return this.setMuted(!this.muted);
  }

  playDelete(id = 'moon') {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 1. Deep sub-bass drop
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    const startFreq = id === 'moon' ? 128 : id === 'gravity' ? 96 : id === 'atmosphere' ? 180 : 140;
    sub.frequency.setValueAtTime(startFreq, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.95);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.42, now + 0.025);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.15);

    sub.connect(subGain).connect(this.master);
    sub.start(now);
    sub.stop(now + 1.2);

    // 2. Resonant filter sweep burst
    const noiseLen = Math.floor(ctx.sampleRate * 0.85);
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (noiseLen * 0.42));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;

    const sweep = ctx.createBiquadFilter();
    sweep.type = 'bandpass';
    sweep.Q.value = id === 'magnetosphere' ? 8.0 : 4.2;
    sweep.frequency.setValueAtTime(id === 'atmosphere' ? 2800 : 1400, now);
    sweep.frequency.exponentialRampToValueAtTime(110, now + 0.78);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.28, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

    noise.connect(sweep).connect(nGain).connect(this.master);
    noise.start(now);
    noise.stop(now + 0.88);
  }

  playRestore() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freqs = [261.63, 329.63, 392.0, 523.25];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * 0.96, now + idx * 0.055);
      osc.frequency.exponentialRampToValueAtTime(f, now + idx * 0.055 + 0.2);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.055);
      gain.gain.linearRampToValueAtTime(0.09, now + idx * 0.055 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 1.1);

      osc.connect(gain).connect(this.master);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 1.15);
    });
  }

  playEndingChime() {
    this.unlock();
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Crisp metallic glass chime chord (Dmaj9 shimmer)
    const partials = [587.33, 880.0, 1108.73, 1479.98, 2217.46];
    partials.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.045);

      gain.gain.setValueAtTime(0.0001, now + i * 0.045);
      gain.gain.linearRampToValueAtTime(0.095 / (1 + i * 0.3), now + i * 0.045 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.045 + 2.4);

      osc.connect(gain).connect(this.master);
      osc.start(now + i * 0.045);
      osc.stop(now + i * 0.045 + 2.5);
    });
  }

  _playGeigerTick(urgency) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(980 + urgency * 420, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.025);

    gain.gain.setValueAtTime(0.028 + urgency * 0.032, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 600;

    osc.connect(hp).connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  update(snapshot, dt) {
    if (!this.initialized || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const { effects, telemetry, timeSlider } = snapshot;

    // SOUND deletion muffles the entire Web Audio master bus into eerie pressurized silence
    const soundLevel = Math.max(0.0, 1.0 - (effects.sound || 0) * 1.15);
    this.master?.gain.setTargetAtTime(this.muted ? 0 : 0.72 * soundLevel, now, 0.08);
    if (soundLevel < 0.02) return;

    // Wind scales up dramatically when FRICTION is deleted, drops eerily when ATMOSPHERE is deleted
    const airFactor = 1.0 - effects.atmosphere * 0.94;
    const rawWind = (effects.friction * 0.32 + effects.oceans * 0.08 + effects.cold * 0.06 + (effects.darkness || 0) * 0.04 + timeSlider * 0.05) * airFactor;
    const targetFreq = 220 + effects.friction * 780 + Math.sin(now * 0.8) * (40 + effects.friction * 160);
    this.windGain?.gain.setTargetAtTime(Math.min(0.28, rawWind), now, 0.12);
    this.windFilter?.frequency.setTargetAtTime(targetFreq, now, 0.15);

    // Subtle deep tension hum as habitability falls
    const stress = 1 - telemetry.habitabilityPct / 100;
    this.ambientHumGain?.gain.setTargetAtTime((0.028 + stress * 0.075) * (0.25 + 0.75 * airFactor), now, 0.25);

    // Subtle Geiger / sonar warning tick below 25% habitability
    if (telemetry.habitabilityPct < 25 && telemetry.habitabilityPct > 0) {
      const urgency = 1 - telemetry.habitabilityPct / 25;
      this.geigerTimer -= dt;
      if (this.geigerTimer <= 0) {
        this._playGeigerTick(urgency);
        this.geigerTimer = 0.22 + (1 - urgency) * 0.65 + Math.random() * 0.18;
      }
    } else {
      this.geigerTimer = 0.3;
    }
  }
}
