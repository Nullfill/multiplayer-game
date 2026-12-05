import * as THREE from 'three';
import { SurfaceMaterial, WeaponId } from '../../shared/types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private outdoorFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private ambientStarted = false;

  private masterVol = 0.75;
  private sfxVol = 0.85;
  private ambientVol = 0.35;
  private indoor = false;

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 12;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.002;
      compressor.release.value = 0.14;
      compressor.connect(this.ctx.destination);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVol;
      this.masterGain.connect(compressor);

      this.outdoorFilter = this.ctx.createBiquadFilter();
      this.outdoorFilter.type = 'lowpass';
      this.outdoorFilter.frequency.value = 18000;
      this.outdoorFilter.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVol;
      this.sfxGain.connect(this.outdoorFilter);

      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = this.ambientVol * 0.25;
      this.ambientGain.connect(this.masterGain);

      this.noiseBuffer = this.createNoiseBuffer(1.5);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    if (!this.ambientStarted) {
      this.startAmbientBed();
      this.ambientStarted = true;
    }
  }

  setVolumes(master: number, sfx: number, ambient: number) {
    this.masterVol = master;
    this.sfxVol = sfx;
    this.ambientVol = ambient;
    if (this.masterGain) this.masterGain.gain.value = master;
    if (this.sfxGain) this.sfxGain.gain.value = sfx;
    if (this.ambientGain) this.ambientGain.gain.value = ambient * 0.25;
  }

  setListenerTransform(pos: THREE.Vector3, forward: THREE.Vector3, up: THREE.Vector3, isIndoor: boolean) {
    if (!this.ctx) return;
    const l = this.ctx.listener;
    if (l.positionX) {
      l.positionX.value = pos.x;
      l.positionY.value = pos.y;
      l.positionZ.value = pos.z;
      l.forwardX.value = forward.x;
      l.forwardY.value = forward.y;
      l.forwardZ.value = forward.z;
      l.upX.value = up.x;
      l.upY.value = up.y;
      l.upZ.value = up.z;
    }
    if (isIndoor !== this.indoor && this.outdoorFilter) {
      this.indoor = isIndoor;
      // Subtle indoor acoustic warmth & tighter reflection resonance
      this.outdoorFilter.frequency.setTargetAtTime(isIndoor ? 7800 : 18000, this.ctx.currentTime, 0.12);
    }
  }

  private createNoiseBuffer(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  private startAmbientBed() {
    if (!this.ctx || !this.noiseBuffer || !this.ambientGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 260;
    filter.Q.value = 0.7;

    src.connect(filter);
    filter.connect(this.ambientGain);
    src.start();
  }

  private createSpatialOut(pos?: [number, number, number]): AudioNode | null {
    if (!this.ctx || !this.sfxGain) return null;
    if (!pos) return this.sfxGain;
    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'exponential';
    panner.refDistance = 3;
    panner.maxDistance = 85;
    panner.rolloffFactor = 1.25;
    panner.positionX.value = pos[0];
    panner.positionY.value = pos[1];
    panner.positionZ.value = pos[2];
    panner.connect(this.sfxGain);
    return panner;
  }

  playShot(weapon: WeaponId, pos?: [number, number, number]) {
    if (!this.ctx || !this.noiseBuffer) return;
    const out = this.createSpatialOut(pos);
    if (!out) return;
    const now = this.ctx.currentTime;

    if (weapon === 'arc_knife') {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1600, now);
      bp.frequency.exponentialRampToValueAtTime(550, now + 0.12);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.35, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      src.connect(bp);
      bp.connect(g);
      g.connect(out);
      src.start(now);
      src.stop(now + 0.15);
      return;
    }

    const isSniper = weapon === 'helios_sr';
    const isRifle = weapon === 'aegis47';
    const isSmg = weapon === 'viper45';
    const dur = isSniper ? 0.45 : isRifle ? 0.24 : isSmg ? 0.14 : 0.18;
    const pitchVar = 0.94 + Math.random() * 0.12;

    // 1. Sub-bass chest punch (sine transient)
    const subOsc = this.ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime((isSniper ? 115 : isRifle ? 140 : 165) * pitchVar, now);
    subOsc.frequency.exponentialRampToValueAtTime(28, now + 0.075);
    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(isSniper ? 0.92 : 0.68, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    subOsc.connect(subGain);
    subGain.connect(out);
    subOsc.start(now);
    subOsc.stop(now + 0.095);

    // 2. Crisp mechanical chamber / supersonic crack (bandpass impulse)
    const crackSrc = this.ctx.createBufferSource();
    crackSrc.buffer = this.noiseBuffer;
    const crackHp = this.ctx.createBiquadFilter();
    crackHp.type = 'bandpass';
    crackHp.frequency.setValueAtTime((isSniper ? 2600 : isRifle ? 2200 : 2800) * pitchVar, now);
    crackHp.Q.value = 0.8;
    const crackGain = this.ctx.createGain();
    crackGain.gain.setValueAtTime(0.9, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    crackSrc.connect(crackHp);
    crackHp.connect(crackGain);
    crackGain.connect(out);
    crackSrc.start(now);
    crackSrc.stop(now + 0.05);

    // 3. Ballistic propellant body & atmospheric tail echo
    const tailSrc = this.ctx.createBufferSource();
    tailSrc.buffer = this.noiseBuffer;
    const tailFilter = this.ctx.createBiquadFilter();
    tailFilter.type = 'lowpass';
    tailFilter.frequency.setValueAtTime((isSniper ? 1600 : 1400) * pitchVar, now);
    tailFilter.frequency.exponentialRampToValueAtTime(280, now + dur);
    const tailGain = this.ctx.createGain();
    tailGain.gain.setValueAtTime(isSniper ? 0.8 : 0.55, now);
    tailGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    tailSrc.connect(tailFilter);
    tailFilter.connect(tailGain);
    tailGain.connect(out);
    tailSrc.start(now);
    tailSrc.stop(now + dur + 0.02);
  }

  playFootstep(surface: SurfaceMaterial, crouching: boolean, pos?: [number, number, number]) {
    if (!this.ctx || !this.noiseBuffer) return;
    const out = this.createSpatialOut(pos);
    if (!out) return;
    const now = this.ctx.currentTime;

    const freqMap: Record<SurfaceMaterial, number> = {
      concrete: 520,
      asphalt: 420,
      sandstone: 610,
      metal: 1250,
      wood: 340,
      dirt: 290,
    };

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = surface === 'metal' ? 'bandpass' : 'lowpass';
    bp.frequency.value = freqMap[surface] + (Math.random() - 0.5) * 90;
    bp.Q.value = surface === 'metal' ? 4.0 : 1.0;

    const g = this.ctx.createGain();
    const vol = crouching ? 0.07 : 0.17;
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    src.connect(bp);
    bp.connect(g);
    g.connect(out);
    src.start(now);
    src.stop(now + 0.09);
  }

  playHitConfirm(headshot: boolean) {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = headshot ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(headshot ? 1480 : 880, now);
    osc.frequency.exponentialRampToValueAtTime(headshot ? 2100 : 620, now + 0.07);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(headshot ? 0.35 : 0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.095);
  }

  playDamaged(heavy: boolean) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const thump = this.ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(heavy ? 120 : 150, now);
    thump.frequency.exponentialRampToValueAtTime(34, now + 0.11);
    const thumpGain = this.ctx.createGain();
    thumpGain.gain.setValueAtTime(heavy ? 0.65 : 0.48, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    thump.connect(thumpGain);
    thumpGain.connect(this.sfxGain);
    thump.start(now);
    thump.stop(now + 0.13);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1100, now);
    bp.Q.value = 1.2;
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.42, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    src.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.08);
  }

  playReload() {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    for (const [offset, freq] of [
      [0, 1400],
      [0.36, 1950],
      [1.05, 2400],
    ]) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(freq, now + offset);
      bp.Q.value = 3.5;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.24, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.045);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.sfxGain);
      src.start(now + offset);
      src.stop(now + offset + 0.055);
    }
  }

  playExplosion(pos: [number, number, number], large: boolean) {
    if (!this.ctx || !this.noiseBuffer) return;
    const out = this.createSpatialOut(pos);
    if (!out) return;
    const now = this.ctx.currentTime;
    const dur = large ? 1.4 : 0.75;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(large ? 480 : 720, now);
    lp.frequency.exponentialRampToValueAtTime(65, now + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(large ? 1.0 : 0.75, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(lp);
    lp.connect(g);
    g.connect(out);
    src.start(now);
    src.stop(now + dur + 0.05);
  }

  playBombBeep(pos: [number, number, number]) {
    if (!this.ctx) return;
    const out = this.createSpatialOut(pos);
    if (!out) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2400, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playUIClick() {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  playRoundChime(victory: boolean) {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = victory ? [523.25, 659.25, 783.99] : [392.0, 349.23, 293.66];
    notes.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      const g = this.ctx!.createGain();
      g.gain.setValueAtTime(0.14, now + i * 0.11);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.25);
      osc.connect(g);
      g.connect(this.sfxGain!);
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.28);
    });
  }

  playBulletWhiz(pos: [number, number, number]) {
    if (!this.ctx || !this.noiseBuffer) return;
    const out = this.createSpatialOut(pos);
    if (!out) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(4200, now);
    bp.frequency.exponentialRampToValueAtTime(1100, now + 0.08);
    bp.Q.value = 3.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.42, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    src.connect(bp);
    bp.connect(g);
    g.connect(out);
    src.start(now);
    src.stop(now + 0.095);
  }

  playSurfaceImpact(surface: SurfaceMaterial | 'player', pos: [number, number, number]) {
    if (!this.ctx || !this.noiseBuffer || surface === 'player') return;
    const out = this.createSpatialOut(pos);
    if (!out) return;
    const now = this.ctx.currentTime;

    if (surface === 'metal') {
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1850 + Math.random() * 650, now);
      osc.frequency.exponentialRampToValueAtTime(720, now + 0.11);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.13);
      return;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(surface === 'wood' ? 760 : 1350, now);
    bp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    src.connect(bp);
    bp.connect(g);
    g.connect(out);
    src.start(now);
    src.stop(now + 0.075);
  }

  playEquip() {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1850, now);
    bp.Q.value = 2.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.06);
  }
}
