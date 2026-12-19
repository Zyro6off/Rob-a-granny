import { EventEmitter } from '../utils/helpers.js';

export class AudioManager extends EventEmitter {
  constructor(listener) {
    super();
    this.listener = listener;
    this.ctx = listener?.context || null;
    this.masterVolume = 0.7;
    this.musicVolume = 0.45;
    this.sfxVolume = 0.85;
    this.muted = false;
    this.ambientNodes = null;
    this.heartbeatTimer = 0;
    this.loadSettings();
  }

  _ensureContext() {
    if (!this.ctx) {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  loadSettings() {
    try {
      const s = JSON.parse(localStorage.getItem('rob-a-granny-audio') || 'null');
      if (s) {
        this.masterVolume = s.master ?? 0.7;
        this.musicVolume = s.music ?? 0.45;
        this.sfxVolume = s.sfx ?? 0.85;
        this.muted = s.muted ?? false;
      }
    } catch {}
  }

  saveSettings() {
    try {
      localStorage.setItem('rob-a-granny-audio', JSON.stringify({
        master: this.masterVolume,
        music: this.musicVolume,
        sfx: this.sfxVolume,
        muted: this.muted,
      }));
    } catch {}
  }

  setMasterVolume(v) {
    this.masterVolume = Math.max(0, Math.min(1, v));
    if (this.ambientNodes) {
      this.ambientNodes.gain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume * this.musicVolume * 0.08, this.ctx.currentTime, 0.1);
    }
    this.saveSettings();
  }

  setMusicVolume(v) {
    this.musicVolume = Math.max(0, Math.min(1, v));
    if (this.ambientNodes) {
      this.ambientNodes.gain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume * this.musicVolume * 0.08, this.ctx.currentTime, 0.1);
    }
    this.saveSettings();
  }

  setSfxVolume(v) {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    this.saveSettings();
  }

  setSFXVolume(v) { this.setSfxVolume(v); }
  setVoiceVolume() {}

  toggleMute() {
    this.muted = !this.muted;
    if (this.ambientNodes && this.ctx) {
      this.ambientNodes.gain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume * this.musicVolume * 0.08, this.ctx.currentTime, 0.1);
    }
    this.saveSettings();
  }

  startAmbient() {
    const ctx = this._ensureContext();
    if (!ctx || this.ambientNodes) return;
    try {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc1.type = 'triangle';
      osc1.frequency.value = 55;
      osc2.type = 'sine';
      osc2.frequency.value = 82.41;
      filter.type = 'lowpass';
      filter.frequency.value = 210;
      gain.gain.value = this.muted ? 0 : this.masterVolume * this.musicVolume * 0.08;
      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc1.start();
      osc2.start();
      this.ambientNodes = { osc1, osc2, gain };
    } catch {}
  }

  stopAmbient() {
    if (!this.ambientNodes) return;
    try {
      this.ambientNodes.osc1.stop();
      this.ambientNodes.osc2.stop();
    } catch {}
    this.ambientNodes = null;
  }

  _vol(scale = 1) {
    return this.muted ? 0 : this.masterVolume * this.sfxVolume * scale;
  }

  playTone(freq, duration = 0.18, type = 'sine', scale = 0.25, endFreq = null) {
    const v = this._vol(scale);
    if (v <= 0.001) return;
    const ctx = this._ensureContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), ctx.currentTime + duration);
      }
      gain.gain.setValueAtTime(v, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration + 0.02);
    } catch {}
  }

  playProceduralSound(type, _pos = null, options = {}) {
    const v = options.volume ?? 0.5;
    switch (type) {
      case 'footstep': {
        const pitch = options.running ? 115 : options.crouching ? 65 : 88;
        this.playTone(pitch + Math.random() * 18, 0.075, 'triangle', 0.18 * v, 38);
        break;
      }
      case 'door':
        this.playTone(150, 0.28, 'sawtooth', 0.16 * v, 82);
        break;
      case 'creak':
        this.playTone(340, 0.52, 'sawtooth', 0.12 * v, 175);
        break;
      case 'shatter':
        this.playTone(1450, 0.14, 'square', 0.22 * v, 420);
        setTimeout(() => this.playTone(980, 0.18, 'triangle', 0.18 * v, 210), 40);
        setTimeout(() => this.playTone(620, 0.24, 'sawtooth', 0.12 * v, 140), 90);
        break;
      case 'heartbeat':
        this.playTone(64, 0.12, 'sine', 0.34 * v, 36);
        setTimeout(() => this.playTone(54, 0.11, 'sine', 0.22 * v, 32), 140);
        break;
      case 'alert':
        this.playTone(520, 0.12, 'sawtooth', 0.24 * v, 760);
        setTimeout(() => this.playTone(760, 0.24, 'triangle', 0.22 * v, 640), 110);
        break;
      case 'pickup': {
        const order = options.rarityOrder ?? 0;
        const notes = [523, 659, 784, 1046];
        const base = notes[Math.min(3, order)];
        this.playTone(base, 0.14, 'triangle', 0.24 * v);
        setTimeout(() => this.playTone(base * 1.25, 0.22, 'sine', 0.22 * v), 75);
        if (order >= 2) {
          setTimeout(() => this.playTone(base * 1.5, 0.28, 'sine', 0.24 * v), 150);
        }
        break;
      }
      case 'sell':
        this.playTone(660, 0.1, 'triangle', 0.2 * v);
        setTimeout(() => this.playTone(880, 0.18, 'triangle', 0.22 * v), 80);
        break;
      case 'victory':
        [523, 659, 784, 1046].forEach((n, i) => {
          setTimeout(() => this.playTone(n, 0.26, 'triangle', 0.26 * v), i * 110);
        });
        break;
      case 'caught':
        [290, 260, 220, 155].forEach((n, i) => {
          setTimeout(() => this.playTone(n, 0.28, 'sawtooth', 0.2 * v, n * 0.85), i * 140);
        });
        break;
      default:
        this.playTone(440, 0.12, 'sine', 0.15 * v);
    }
  }

  updateHeartbeat(deltaTime, grannyDistance, isChasing) {
    if (grannyDistance > 11 && !isChasing) {
      this.heartbeatTimer = 0;
      return;
    }
    const interval = isChasing ? 0.55 : Math.max(0.65, grannyDistance / 11);
    this.heartbeatTimer += deltaTime;
    if (this.heartbeatTimer >= interval) {
      this.heartbeatTimer = 0;
      const vol = isChasing ? 0.9 : Math.max(0.2, 1 - grannyDistance / 11);
      this.playProceduralSound('heartbeat', null, { volume: vol });
    }
  }

  dispose() {
    this.stopAmbient();
    this.clear();
  }
}
