/**
 * Procedural Cross-Plane 90° V8 Sound Synthesizer (Web Audio API).
 * Muted by default; no external audio files or background music.
 * Fundamental firing frequency = 4 * RPM / 60 Hz (four firing pulses per crank revolution).
 */
export class V8AudioSynth {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.masterGain = null;
    this.oscPrimary = null;
    this.oscSub = null;
    this.oscBurble = null;
    this.oscIntake = null;
    this.filter = null;
    this.noiseGain = null;
  }

  _init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = 0.0;
    this.masterGain.connect(ctx.destination);

    // Warm resonant low-pass exhaust/induction filter
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 240;
    this.filter.Q.value = 2.4;
    this.filter.connect(this.masterGain);

    // Subtle soft-clip waveshaper for realistic exhaust harmonic richness
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 256 - 1;
      curve[i] = Math.tanh(x * 2.2);
    }
    shaper.curve = curve;
    shaper.connect(this.filter);

    // 1. Primary V8 firing order sawtooth (4 * RPM / 60)
    this.oscPrimary = ctx.createOscillator();
    this.oscPrimary.type = 'sawtooth';
    const gPrimary = ctx.createGain();
    gPrimary.gain.value = 0.28;
    this.oscPrimary.connect(gPrimary);
    gPrimary.connect(shaper);

    // 2. Cross-plane uneven bank sub-harmonic (0.5x firing = 2 * RPM / 60, signature V8 rumble!)
    this.oscSub = ctx.createOscillator();
    this.oscSub.type = 'triangle';
    const gSub = ctx.createGain();
    gSub.gain.value = 0.42;
    this.oscSub.connect(gSub);
    gSub.connect(shaper);

    // 3. Cross-plane 1.5x overtone burble (6 * RPM / 60)
    this.oscBurble = ctx.createOscillator();
    this.oscBurble.type = 'sawtooth';
    const gBurble = ctx.createGain();
    gBurble.gain.value = 0.14;
    this.oscBurble.connect(gBurble);
    gBurble.connect(shaper);

    // 4. DOHC 32-valve induction whine / ACIS top-end harmonic (2x firing)
    this.oscIntake = ctx.createOscillator();
    this.oscIntake.type = 'sine';
    this.intakeGain = ctx.createGain();
    this.intakeGain.gain.value = 0.05;
    this.oscIntake.connect(this.intakeGain);
    this.intakeGain.connect(this.filter);

    // 5. Filtered airflow hiss (throttle intake air noise)
    const bufLen = ctx.sampleRate * 2;
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    noise.loop = true;

    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 850;
    band.Q.value = 1.2;

    this.noiseGain = ctx.createGain();
    this.noiseGain.gain.value = 0.02;
    noise.connect(band);
    band.connect(this.noiseGain);
    this.noiseGain.connect(this.masterGain);

    this.oscPrimary.start();
    this.oscSub.start();
    this.oscBurble.start();
    this.oscIntake.start();
    noise.start();
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.enabled) {
      this._init();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.enabled ? 0.16 : 0.0, this.ctx.currentTime, 0.08);
    }
    return this.enabled;
  }

  update(rpm, playing) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const effRpm = playing ? Math.max(0, rpm) : 0;

    if (effRpm < 120) {
      this.masterGain.gain.setTargetAtTime(0.0, now, 0.1);
      return;
    }

    const load = Math.min(1, (effRpm - 500) / 6000);
    const acisBoost = effRpm >= 4500 ? 1.25 : 1.0;

    // Exact cross-plane V8 firing fundamental = 4 * RPM / 60 Hz
    const fFire = (4 * effRpm) / 60;
    this.oscPrimary.frequency.setTargetAtTime(fFire, now, 0.04);
    this.oscSub.frequency.setTargetAtTime(fFire * 0.5, now, 0.04);
    this.oscBurble.frequency.setTargetAtTime(fFire * 1.5, now, 0.04);
    this.oscIntake.frequency.setTargetAtTime(fFire * 2.0, now, 0.04);

    // Filter opens dramatically with throttle & ACIS short-runner transition
    const cutoff = (170 + load * 980) * acisBoost;
    this.filter.frequency.setTargetAtTime(cutoff, now, 0.06);
    this.intakeGain.gain.setTargetAtTime(0.04 + load * 0.12 * acisBoost, now, 0.06);
    this.noiseGain.gain.setTargetAtTime(0.01 + load * 0.05, now, 0.06);
    this.masterGain.gain.setTargetAtTime(0.13 + load * 0.08, now, 0.08);
  }
}
