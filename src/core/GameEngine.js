import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EventEmitter } from '../utils/helpers.js';
import { GAME_CONFIG } from '../utils/constants.js';

export const isSoftwareGl = (() => {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
})();

export class InputManager extends EventEmitter {
  constructor() {
    super();
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, deltaX: 0, deltaY: 0, locked: false };
    this.touchMove = { x: 0, y: 0 };
    this.gamepad = null;
    this.bindEvents();
  }

  bindEvents() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        this.emit('keydown', e.code);
      }
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      this.emit('keyup', e.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
    window.addEventListener('mousemove', (e) => {
      if (this.mouse.locked) {
        this.mouse.deltaX += e.movementX;
        this.mouse.deltaY += e.movementY;
      }
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    });
    window.addEventListener('pointerlockchange', () => {
      this.mouse.locked = !!document.pointerLockElement;
      this.emit('pointerlock', this.mouse.locked);
    });
    window.addEventListener('gamepadconnected', (e) => {
      this.gamepad = e.gamepad;
    });
    window.addEventListener('gamepaddisconnected', () => {
      this.gamepad = null;
    });
  }

  lockPointer(target = document.body) {
    try {
      const p = target?.requestPointerLock?.();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {}
  }

  unlockPointer() {
    try {
      if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
      }
    } catch {}
  }

  isPressed(code) {
    return this.keys.has(code);
  }

  isActionPressed(action) {
    const keys = GAME_CONFIG.INPUT_KEYS[action];
    return keys ? keys.some((k) => this.keys.has(k)) : false;
  }

  getMouseDelta() {
    const dx = this.mouse.deltaX;
    const dy = this.mouse.deltaY;
    this.mouse.deltaX = 0;
    this.mouse.deltaY = 0;
    return { x: dx, y: dy };
  }

  setTouchMove(x, y) {
    this.touchMove.x = x;
    this.touchMove.y = y;
  }

  getTouchMove() {
    return this.touchMove;
  }

  getGamepadState() {
    if (!this.gamepad) return null;
    const gp = navigator.getGamepads?.()[this.gamepad.index];
    if (!gp) return null;
    return {
      axes: gp.axes,
      buttons: gp.buttons.map((b) => ({ pressed: b.pressed, value: b.value })),
    };
  }

  destroy() {
    this.clear();
  }
}

export class GameEngine extends EventEmitter {
  constructor(canvas) {
    super();
    this.canvas = canvas;
    this.clock = new THREE.Clock();
    this.running = false;
    this.paused = false;
    this.deltaTime = 0;
    this.time = 0;
    this.fps = 60;
    this.frameCount = 0;
    this.lastFpsUpdate = 0;
    this.frameId = 0;
    this.isSoftwareGl = isSoftwareGl;
    this.input = new InputManager();
    this.systems = new Map();
    this.contextLost = false;

    this.initRenderer();
    this.initScene();
    this.initEnvironment();
  }

  initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !this.isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    window.addEventListener('resize', () => this.onResize());
    this.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      this.emit('contextlost');
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.emit('contextrestored');
    });
  }

  initScene() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 180);
    this.camera.rotation.order = 'YXZ';
    this.camera.position.set(0, 1.65, 10);
    this.scene.add(this.camera);
  }

  initEnvironment() {
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      this.scene.environment = this.envRT.texture;
      pmrem.dispose();
    } catch (e) {
      console.warn('RoomEnvironment unavailable:', e);
    }
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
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
    if (!this.isSoftwareGl) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {}
    }
    this.tick();
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
  }

  pause() {
    this.paused = true;
    this.input.unlockPointer();
  }

  resume() {
    this.paused = false;
    this.clock.getDelta();
  }

  afterDraw(cb) {
    try {
      const gl = this.renderer.getContext();
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (!this.running) {
            gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 5);
          } else {
            gl.deleteSync(sync);
            this.frameId = window.setTimeout(cb, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
        return;
      }
    } catch {}
    this.frameId = window.setTimeout(cb, 80);
  }

  tick() {
    if (!this.running) return;
    this.deltaTime = Math.min(this.clock.getDelta(), 0.08);
    this.time += this.deltaTime;
    this.frameCount++;
    if (this.time - this.lastFpsUpdate >= 1) {
      this.fps = Math.round(this.frameCount / (this.time - this.lastFpsUpdate));
      this.frameCount = 0;
      this.lastFpsUpdate = this.time;
    }

    this.emit('update', this.deltaTime);
    if (!this.contextLost) {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  setQuality(level) {
    if (this.isSoftwareGl) {
      this.renderer.shadowMap.enabled = false;
      this.renderer.setPixelRatio(1);
      return;
    }
    const settings = {
      low: { shadows: false, pixelRatio: 1 },
      medium: { shadows: true, pixelRatio: 1.5 },
      high: { shadows: true, pixelRatio: 2 },
    };
    const s = settings[level] || settings.medium;
    this.renderer.shadowMap.enabled = s.shadows;
    this.renderer.setPixelRatio(Math.min(s.pixelRatio, window.devicePixelRatio));
    this.emit('qualityChanged', level);
  }

  dispose() {
    this.stop();
    this.input.destroy();
    this.envRT?.dispose();
    this.renderer.dispose();
  }
}
