import * as THREE from 'three';
import { EventEmitter } from '../utils/helpers.js';
import { GAME_CONFIG } from '../utils/constants.js';

export class AudioManager extends EventEmitter {
  constructor(listener) {
    super();
    this.listener = listener;
    this.masterVolume = 1.0;
    this.musicVolume = 0.7;
    this.sfxVolume = 1.0;
    this.muted = false;
    this.sounds = new Map();
    this.pools = new Map();
    this.currentMusic = null;
    this.musicCrossfade = 0;
    this.reverb = null;
    this.initReverb();
    this.loadSettings();
  }
  initReverb() {
    this.reverb = new THREE.AudioListener();
    this.reverbGain = this.listener.context.createGain();
    this.reverbGain.gain.value = 0.3;
    this.convolver = this.listener.context.createConvolver();
    this.convolver.connect(this.reverbGain);
    this.reverbGain.connect(this.listener.context.destination);
    this.generateImpulseResponse();
  }
  generateImpulseResponse() {
    const sampleRate = this.listener.context.sampleRate;
    const length = sampleRate * 2;
    const impulse = this.listener.context.createBuffer(2, length, sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2);
      }
    }
    this.convolver.buffer = impulse;
  }
  loadSettings() {
    const saved = localStorage.getItem('audioSettings');
    if (saved) {
      const s = JSON.parse(saved);
      this.masterVolume = s.master ?? 1;
      this.musicVolume = s.music ?? 0.7;
      this.sfxVolume = s.sfx ?? 1;
      this.muted = s.muted ?? false;
    }
  }
  saveSettings() {
    localStorage.setItem('audioSettings', JSON.stringify({
      master: this.masterVolume,
      music: this.musicVolume,
      sfx: this.sfxVolume,
      muted: this.muted,
    }));
  }
  setMasterVolume(v) {
    this.masterVolume = Math.max(0, Math.min(1, v));
    this.updateAllVolumes();
    this.saveSettings();
  }
  setMusicVolume(v) {
    this.musicVolume = Math.max(0, Math.min(1, v));
    if (this.currentMusic) this.currentMusic.setVolume(this.musicVolume * this.masterVolume);
    this.saveSettings();
  }
  setSfxVolume(v) {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    this.saveSettings();
  }
  toggleMute() {
    this.muted = !this.muted;
    this.listener.context.suspend().catch(() => {});
    if (!this.muted) this.listener.context.resume().catch(() => {});
    this.updateAllVolumes();
    this.saveSettings();
  }
  updateAllVolumes() {
    const mult = this.muted ? 0 : this.masterVolume;
    this.sounds.forEach(sound => {
      if (sound.isMusic) {
        sound.setVolume(sound.baseVolume * this.musicVolume * mult);
      } else {
        sound.setVolume(sound.baseVolume * this.sfxVolume * mult);
      }
    });
  }
  createSound(buffer, options = {}) {
    const sound = new THREE.PositionalAudio(this.listener);
    sound.setBuffer(buffer);
    sound.setLoop(options.loop || false);
    sound.setVolume((options.volume || 1) * this.masterVolume * (options.isMusic ? this.musicVolume : this.sfxVolume));
    sound.setRefDistance(options.refDistance || 5);
    sound.setRolloffFactor(options.rolloff || 1);
    sound.setDistanceModel(options.distanceModel || 'inverse');
    sound.baseVolume = options.volume || 1;
    sound.isMusic = options.isMusic || false;
    sound.userData = options.userData || {};
    return sound;
  }
  getPooledSound(buffer, options = {}) {
    const key = buffer.uuid || buffer;
    if (!this.pools.has(key)) this.pools.set(key, []);
    const pool = this.pools.get(key);
    let sound = pool.find(s => !s.isPlaying);
    if (!sound) {
      sound = this.createSound(buffer, options);
      pool.push(sound);
    }
    return sound;
  }
  playSound(buffer, position, options = {}) {
    const sound = this.getPooledSound(buffer, options);
    if (position) sound.position.copy(position);
    sound.play();
    return sound;
  }
  playSoundAtEntity(buffer, entity, options = {}) {
    const sound = this.getPooledSound(buffer, options);
    sound.position.copy(entity.position);
    if (entity.getWorldPosition) entity.getWorldPosition(sound.position);
    sound.play();
    return sound;
  }
  playMusic(buffer, options = {}) {
    if (this.currentMusic) {
      this.crossfadeTo(buffer, options);
      return;
    }
    const sound = this.createSound(buffer, { ...options, loop: true, isMusic: true });
    this.currentMusic = sound;
    sound.play();
    this.emit('musicStart', sound);
  }
  crossfadeTo(buffer, options = {}) {
    const newMusic = this.createSound(buffer, { ...options, loop: true, isMusic: true, volume: 0 });
    const oldMusic = this.currentMusic;
    newMusic.play();
    let t = 0;
    const duration = options.fadeDuration || 2;
    const animate = () => {
      t += 1/60;
      const progress = Math.min(t / duration, 1);
      if (oldMusic) oldMusic.setVolume(oldMusic.baseVolume * this.musicVolume * this.masterVolume * (1 - progress));
      newMusic.setVolume(newMusic.baseVolume * this.musicVolume * this.masterVolume * progress);
      if (progress < 1) requestAnimationFrame(animate);
      else {
        if (oldMusic) oldMusic.stop();
        this.currentMusic = newMusic;
      }
    };
    animate();
  }
  stopMusic(fadeTime = 1) {
    if (!this.currentMusic) return;
    const startVol = this.currentMusic.getVolume();
    let t = 0;
    const animate = () => {
      t += 1/60;
      const progress = Math.min(t / fadeTime, 1);
      this.currentMusic.setVolume(startVol * (1 - progress));
      if (progress < 1) requestAnimationFrame(animate);
      else {
        this.currentMusic.stop();
        this.currentMusic = null;
      }
    };
    animate();
  }
  setReverbAmount(amount) {
    this.reverbGain.gain.value = Math.max(0, Math.min(1, amount));
  }
  applyReverb(sound) {
    if (sound && sound.filter) {
      sound.disconnect();
      sound.connect(this.convolver);
      sound.connect(this.listener.context.destination);
    }
  }
  generateProceduralSound(type) {
    const ctx = this.listener.context;
    const duration = type === 'footstep' ? 0.15 : type === 'door' ? 0.5 : type === 'creak' ? 0.8 : 0.3;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * duration, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    if (type === 'footstep') {
      for (let i = 0; i < data.length; i++) {
        const t = i / data.length;
        data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 20) * 0.3;
      }
    } else if (type === 'door') {
      for (let i = 0; i < data.length; i++) {
        const t = i / data.length;
        data[i] = Math.sin(t * Math.PI * 40) * Math.exp(-t * 5) * 0.2;
      }
    } else if (type === 'creak') {
      for (let i = 0; i < data.length; i++) {
        const t = i / data.length;
        data[i] = Math.sin(t * Math.PI * 200 + Math.sin(t * Math.PI * 10) * 5) * Math.exp(-t * 3) * 0.15;
      }
    } else if (type === 'heartbeat') {
      for (let i = 0; i < data.length; i++) {
        const t = i / data.length;
        data[i] = Math.sin(t * Math.PI * 60) * Math.exp(-(t % 0.5) * 10) * 0.2;
      }
    }
    return buffer;
  }
  playProceduralSound(type, position, options = {}) {
    const buffer = this.generateProceduralSound(type);
    return this.playSound(buffer, position, { ...options, volume: options.volume || 0.5 });
  }
  update(deltaTime) {
  }
  dispose() {
    this.stopMusic(0);
    this.sounds.forEach(s => s.stop());
    this.sounds.clear();
    this.pools.forEach(pool => pool.forEach(s => s.disconnect()));
    this.pools.clear();
  }
}
