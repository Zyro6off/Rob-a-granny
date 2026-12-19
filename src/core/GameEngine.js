import * as THREE from 'three';
import { EventEmitter } from '../utils/helpers.js';
import { GAME_CONFIG } from '../utils/constants.js';

export class InputManager extends EventEmitter {
  constructor() {
    super();
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, deltaX: 0, deltaY: 0, locked: false };
    this.touch = { active: false, startX: 0, startY: 0, currentX: 0, currentY: 0 };
    this.gamepad = null;
    this.bindEvents();
  }
  bindEvents() {
    window.addEventListener('keydown', e => {
      this.keys.add(e.code);
      this.emit('keydown', e.code);
    });
    window.addEventListener('keyup', e => {
      this.keys.delete(e.code);
      this.emit('keyup', e.code);
    });
    window.addEventListener('mousemove', e => {
      if (this.mouse.locked) {
        this.mouse.deltaX = e.movementX;
        this.mouse.deltaY = e.movementY;
      }
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    });
    window.addEventListener('click', () => {
      if (!this.mouse.locked) this.lockPointer();
    });
    window.addEventListener('pointerlockchange', () => {
      this.mouse.locked = document.pointerLockElement === document.body;
      this.emit('pointerlock', this.mouse.locked);
    });
    window.addEventListener('touchstart', e => {
      if (e.touches.length === 1) {
        this.touch.active = true;
        this.touch.startX = e.touches[0].clientX;
        this.touch.startY = e.touches[0].clientY;
        this.touch.currentX = this.touch.startX;
        this.touch.currentY = this.touch.startY;
      }
    }, { passive: true });
    window.addEventListener('touchmove', e => {
      if (this.touch.active && e.touches.length === 1) {
        this.touch.currentX = e.touches[0].clientX;
        this.touch.currentY = e.touches[0].clientY;
      }
    }, { passive: true });
    window.addEventListener('touchend', () => {
      this.touch.active = false;
    });
    window.addEventListener('gamepadconnected', e => {
      this.gamepad = e.gamepad;
      this.emit('gamepadconnected', e.gamepad);
    });
    window.addEventListener('gamepaddisconnected', () => {
      this.gamepad = null;
      this.emit('gamepaddisconnected');
    });
  }
  lockPointer() {
    document.body.requestPointerLock().catch(() => {});
  }
  unlockPointer() {
    document.exitPointerLock();
  }
  isPressed(keyCode) {
    return this.keys.has(keyCode);
  }
  isActionPressed(action) {
    const keys = GAME_CONFIG.INPUT_KEYS[action];
    return keys ? keys.some(k => this.keys.has(k)) : false;
  }
  getMouseDelta() {
    const dx = this.mouse.deltaX;
    const dy = this.mouse.deltaY;
    this.mouse.deltaX = 0;
    this.mouse.deltaY = 0;
    return { x: dx, y: dy };
  }
  getTouchDelta() {
    if (!this.touch.active) return { x: 0, y: 0 };
    return {
      x: this.touch.currentX - this.touch.startX,
      y: this.touch.currentY - this.touch.startY
    };
  }
  getGamepadState() {
    if (!this.gamepad) return null;
    const gp = navigator.getGamepads()[this.gamepad.index];
    if (!gp) return null;
    return {
      axes: gp.axes,
      buttons: gp.buttons.map(b => ({ pressed: b.pressed, value: b.value })),
    };
  }
  update() {
    this.getMouseDelta();
  }
  destroy() {
    this.clear();
  }
}

export class GameEngine extends EventEmitter {
  constructor(canvas) {
    super();
    this.canvas = canvas;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.clock = new THREE.Clock();
    this.running = false;
    this.paused = false;
    this.deltaTime = 0;
    this.time = 0;
    this.frameCount = 0;
    this.fps = 60;
    this.lastFpsUpdate = 0;
    this.input = new InputManager();
    this.systems = new Map();
    this.initRenderer();
    this.initScene();
    this.initPostProcessing();
  }
  initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    window.addEventListener('resize', () => this.onResize());
  }
  initScene() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      75, window.innerWidth / window.innerHeight, 0.1, 200
    );
    this.camera.position.set(0, 1.65, 0);
    this.scene.add(this.camera);
  }
  initPostProcessing() {
    this.composer = null;
    this.renderTarget = new THREE.WebGLRenderTarget(
      window.innerWidth, window.innerHeight,
      { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat }
    );
  }
  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    if (this.renderTarget) {
      this.renderTarget.setSize(window.innerWidth, window.innerHeight);
    }
  }
  registerSystem(name, system) {
    this.systems.set(name, system);
    if (system.init) system.init(this);
  }
  getSystem(name) {
    return this.systems.get(name);
  }
  start() {
    if (this.running) return;
    this.running = true;
    this.clock.start();
    this.animate();
  }
  stop() {
    this.running = false;
  }
  pause() {
    this.paused = true;
    this.input.unlockPointer();
  }
  resume() {
    this.paused = false;
    this.clock.start();
  }
  animate() {
    if (!this.running) return;
    requestAnimationFrame(() => this.animate());
    this.deltaTime = Math.min(this.clock.getDelta(), 0.1);
    this.time += this.deltaTime;
    this.frameCount++;
    if (this.time - this.lastFpsUpdate > 1) {
      this.fps = Math.round(this.frameCount / (this.time - this.lastFpsUpdate));
      this.frameCount = 0;
      this.lastFpsUpdate = this.time;
    }
    if (!this.paused) {
      this.input.update();
      this.update(this.deltaTime);
    }
    this.render();
  }
  update(deltaTime) {
    this.emit('update', deltaTime);
    this.systems.forEach(system => {
      if (system.update) system.update(deltaTime);
    });
  }
  render() {
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
  setQuality(level) {
    const settings = {
      low: { shadows: false, ssao: false, bloom: false, pixelRatio: 1 },
      medium: { shadows: true, ssao: false, bloom: true, pixelRatio: 1.5 },
      high: { shadows: true, ssao: true, bloom: true, pixelRatio: 2 },
    };
    const s = settings[level] || settings.medium;
    this.renderer.shadowMap.enabled = s.shadows;
    this.renderer.setPixelRatio(Math.min(s.pixelRatio, window.devicePixelRatio));
    this.emit('qualityChanged', level);
  }
  dispose() {
    this.stop();
    this.input.destroy();
    this.systems.forEach(s => s.dispose && s.dispose());
    this.systems.clear();
    this.renderer.dispose();
    this.renderTarget?.dispose();
  }
}
