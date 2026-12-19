export class MathUtils {
  static clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }
  static lerp(start, end, t) {
    return start + (end - start) * t;
  }
  static smoothstep(edge0, edge1, x) {
    const t = MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }
  static randomRange(min, max) {
    return min + Math.random() * (max - min);
  }
  static randomInt(min, max) {
    return Math.floor(MathUtils.randomRange(min, max + 1));
  }
  static degToRad(deg) {
    return deg * (Math.PI / 180);
  }
  static radToDeg(rad) {
    return rad * (180 / Math.PI);
  }
  static distance2D(a, b) {
    const dx = a.x - b.x;
    const dz = a.z - b.z;
    return Math.sqrt(dx * dx + dz * dz);
  }
  static angleBetween(v1, v2) {
    return Math.atan2(v2.z - v1.z, v2.x - v1.x);
  }
  static normalizeAngle(angle) {
    while (angle > Math.PI) angle -= 2 * Math.PI;
    while (angle < -Math.PI) angle += 2 * Math.PI;
    return angle;
  }
}

export class Timer {
  constructor() {
    this.startTime = 0;
    this.pausedTime = 0;
    this.running = false;
  }
  start() {
    this.startTime = performance.now();
    this.running = true;
  }
  pause() {
    if (this.running) {
      this.pausedTime += performance.now() - this.startTime;
      this.running = false;
    }
  }
  resume() {
    if (!this.running) {
      this.startTime = performance.now();
      this.running = true;
    }
  }
  getElapsed() {
    if (this.running) {
      return this.pausedTime + (performance.now() - this.startTime);
    }
    return this.pausedTime;
  }
  reset() {
    this.startTime = 0;
    this.pausedTime = 0;
    this.running = false;
  }
  formatTime(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }
}

export class EventEmitter {
  constructor() {
    this.events = new Map();
  }
  on(event, callback) {
    if (!this.events.has(event)) this.events.set(event, []);
    this.events.get(event).push(callback);
    return () => this.off(event, callback);
  }
  off(event, callback) {
    if (!this.events.has(event)) return;
    const callbacks = this.events.get(event);
    const index = callbacks.indexOf(callback);
    if (index > -1) callbacks.splice(index, 1);
  }
  emit(event, ...args) {
    if (!this.events.has(event)) return;
    this.events.get(event).forEach(cb => cb(...args));
  }
  once(event, callback) {
    const wrapper = (...args) => {
      callback(...args);
      this.off(event, wrapper);
    };
    this.on(event, wrapper);
  }
  clear() {
    this.events.clear();
  }
}

export function createNoise2D() {
  const perm = new Array(512);
  const gradients = new Array(256);
  for (let i = 0; i < 256; i++) {
    const angle = Math.random() * Math.PI * 2;
    gradients[i] = [Math.cos(angle), Math.sin(angle)];
    perm[i] = i;
  }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];

  function fade(t) {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }
  function lerp(a, b, t) {
    return a + t * (b - a);
  }
  function grad(hash, x, y) {
    const g = gradients[hash & 255];
    return g[0] * x + g[1] * y;
  }

  return function noise(x, y) {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    x -= Math.floor(x);
    y -= Math.floor(y);
    const u = fade(x);
    const v = fade(y);
    const A = perm[X] + Y;
    const B = perm[X + 1] + Y;
    return lerp(
      lerp(grad(perm[A], x, y), grad(perm[B], x - 1, y), u),
      lerp(grad(perm[A + 1], x, y - 1), grad(perm[B + 1], x - 1, y - 1), u),
      v
    );
  };
}

export function loadJSON(url) {
  return fetch(url).then(r => r.json());
}

export function saveToStorage(key, data) {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch (e) {
    console.warn('Storage save failed:', e);
    return false;
  }
}

export function loadFromStorage(key, defaultValue = null) {
  try {
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : defaultValue;
  } catch (e) {
    console.warn('Storage load failed:', e);
    return defaultValue;
  }
}

export function generateId() {
  return Math.random().toString(36).substr(2, 9);
}

export function throttle(fn, limit) {
  let inThrottle;
  return function(...args) {
    if (!inThrottle) {
      fn.apply(this, args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limit);
    }
  };
}

export function debounce(fn, delay) {
  let timeoutId;
  return function(...args) {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn.apply(this, args), delay);
  };
}
