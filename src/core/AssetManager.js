import * as THREE from 'three';
import { EventEmitter } from '../utils/helpers.js';

export class AssetManager extends EventEmitter {
  constructor() {
    super();
    this.loadingManager = new THREE.LoadingManager();
    this.textureLoader = new THREE.TextureLoader(this.loadingManager);
    this.gltfLoader = null;
    this.audioLoader = new THREE.AudioLoader(this.loadingManager);
    this.cubeTextureLoader = new THREE.CubeTextureLoader(this.loadingManager);
    this.assets = new Map();
    this.proceduralCache = new Map();
    this.loadingManager.onProgress = (url, loaded, total) => {
      this.emit('progress', loaded / total, url);
    };
    this.loadingManager.onLoad = () => this.emit('complete');
    this.loadingManager.onError = (url) => this.emit('error', url);
    this.initGLTFLoader();
  }
  async initGLTFLoader() {
    try {
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      this.gltfLoader = new GLTFLoader(this.loadingManager);
      if (typeof this.gltfLoader.setParserOptions === 'function') {
        this.gltfLoader.setParserOptions({ onlyExtract: false });
      }
    } catch (e) {
      console.warn('GLTFLoader not available:', e);
    }
  }
  loadTexture(url, options = {}) {
    const key = `texture:${url}`;
    if (this.assets.has(key)) return Promise.resolve(this.assets.get(key));
    return new Promise((resolve, reject) => {
      this.textureLoader.load(url,
        texture => {
          texture.colorSpace = THREE.SRGBColorSpace;
          if (options.generateMipmaps !== false) texture.generateMipmaps = true;
          texture.minFilter = options.minFilter || THREE.LinearMipmapLinearFilter;
          texture.magFilter = options.magFilter || THREE.LinearFilter;
          texture.wrapS = options.wrapS || THREE.RepeatWrapping;
          texture.wrapT = options.wrapT || THREE.RepeatWrapping;
          if (options.repeat) texture.repeat.set(...options.repeat);
          if (options.offset) texture.offset.set(...options.offset);
          this.assets.set(key, texture);
          resolve(texture);
        },
        undefined,
        reject
      );
    });
  }
  loadGLTF(url) {
    const key = `gltf:${url}`;
    if (this.assets.has(key)) return Promise.resolve(this.assets.get(key).clone());
    if (!this.gltfLoader) return Promise.reject(new Error('GLTFLoader not initialized'));
    return new Promise((resolve, reject) => {
      this.gltfLoader.load(url,
        gltf => {
          this.assets.set(key, gltf);
          resolve(gltf.scene.clone(true));
        },
        undefined,
        reject
      );
    });
  }
  loadAudio(url) {
    const key = `audio:${url}`;
    if (this.assets.has(key)) return Promise.resolve(this.assets.get(key));
    return new Promise((resolve, reject) => {
      this.audioLoader.load(url,
        buffer => {
          this.assets.set(key, buffer);
          resolve(buffer);
        },
        undefined,
        reject
      );
    });
  }
  loadCubeTexture(urls) {
    const key = `cubetex:${urls.join(',')}`;
    if (this.assets.has(key)) return Promise.resolve(this.assets.get(key));
    return new Promise((resolve, reject) => {
      this.cubeTextureLoader.load(urls,
        texture => {
          texture.colorSpace = THREE.SRGBColorSpace;
          this.assets.set(key, texture);
          resolve(texture);
        },
        undefined,
        reject
      );
    });
  }
  getTexture(key) {
    return this.assets.get(`texture:${key}`) || this.assets.get(key);
  }
  getGLTF(key) {
    return this.assets.get(`gltf:${key}`) || this.assets.get(key);
  }
  getAudio(key) {
    return this.assets.get(`audio:${key}`) || this.assets.get(key);
  }
  createProceduralTexture(name, generator) {
    if (this.proceduralCache.has(name)) return this.proceduralCache.get(name);
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    generator(ctx, canvas.width, canvas.height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.generateMipmaps = true;
    this.proceduralCache.set(name, texture);
    return texture;
  }
  createWoodTexture(color = '#8b6914', grainIntensity = 0.3) {
    return this.createProceduralTexture(`wood_${color}_${grainIntensity}`, (ctx, w, h) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 20; i++) {
        const y = Math.random() * h;
        const thickness = 1 + Math.random() * 3;
        const grainColor = `rgba(0,0,0,${grainIntensity * Math.random() * 0.15})`;
        ctx.fillStyle = grainColor;
        ctx.beginPath();
        ctx.moveTo(0, y);
        for (let x = 0; x < w; x += 10) {
          ctx.lineTo(x, y + Math.sin(x * 0.05) * thickness);
        }
        ctx.lineTo(w, y);
        ctx.lineTo(w, y + thickness);
        for (let x = w; x >= 0; x -= 10) {
          ctx.lineTo(x, y + thickness + Math.sin(x * 0.05) * thickness);
        }
        ctx.closePath();
        ctx.fill();
      }
      for (let i = 0; i < 50; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const r = 2 + Math.random() * 8;
        ctx.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.1})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }
  createFabricTexture(color = '#ffffff', patternScale = 4) {
    return this.createProceduralTexture(`fabric_${color}_${patternScale}`, (ctx, w, h) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = (y * w + x) * 4;
          const noise = (Math.sin(x * patternScale) + Math.cos(y * patternScale)) * 0.5;
          const variation = (noise + Math.random() * 0.1) * 15;
          data[idx] = Math.min(255, Math.max(0, data[idx] + variation));
          data[idx + 1] = Math.min(255, Math.max(0, data[idx + 1] + variation));
          data[idx + 2] = Math.min(255, Math.max(0, data[idx + 2] + variation));
        }
      }
      ctx.putImageData(imgData, 0, 0);
    });
  }
  createMetalTexture(color = '#cccccc', roughness = 0.3) {
    return this.createProceduralTexture(`metal_${color}_${roughness}`, (ctx, w, h) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 200; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const r = Math.random() * 3;
        const alpha = Math.random() * roughness * 0.3;
        ctx.fillStyle = `rgba(255,255,255,${alpha})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 50; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const len = 10 + Math.random() * 50;
        const angle = Math.random() * Math.PI * 2;
        ctx.strokeStyle = `rgba(0,0,0,${roughness * 0.1})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
        ctx.stroke();
      }
    });
  }
  createWallTexture(color = '#f5f0e1', pattern = 'wallpaper') {
    return this.createProceduralTexture(`wall_${color}_${pattern}`, (ctx, w, h) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, w, h);
      if (pattern === 'wallpaper') {
        ctx.fillStyle = `rgba(0,0,0,0.03)`;
        for (let y = 0; y < h; y += 64) {
          for (let x = 0; x < w; x += 64) {
            ctx.beginPath();
            ctx.arc(x + 32, y + 32, 8, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (pattern === 'tiles') {
        ctx.strokeStyle = `rgba(0,0,0,0.1)`;
        ctx.lineWidth = 2;
        for (let y = 0; y <= h; y += 128) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
        for (let x = 0; x <= w; x += 128) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.stroke();
        }
      }
    });
  }
  createFloorTexture(color = '#6b4423', type = 'wood') {
    return this.createProceduralTexture(`floor_${color}_${type}`, (ctx, w, h) => {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, w, h);
      if (type === 'wood') {
        for (let i = 0; i < 15; i++) {
          const y = (h / 15) * i + Math.random() * 5;
          ctx.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.1})`;
          ctx.fillRect(0, y, w, 2 + Math.random() * 3);
        }
      } else if (type === 'tiles') {
        ctx.strokeStyle = `rgba(0,0,0,0.15)`;
        ctx.lineWidth = 3;
        const tileSize = 128;
        for (let y = 0; y <= h; y += tileSize) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }
        for (let x = 0; x <= w; x += tileSize) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
          ctx.stroke();
        }
      } else if (type === 'carpet') {
        for (let i = 0; i < 5000; i++) {
          const x = Math.random() * w;
          const y = Math.random() * h;
          const c = 200 + Math.random() * 55;
          ctx.fillStyle = `rgb(${c},${c},${c})`;
          ctx.fillRect(x, y, 1, 1);
        }
      }
    });
  }
  createNormalMap(baseTexture) {
    const canvas = document.createElement('canvas');
    canvas.width = baseTexture.image.width;
    canvas.height = baseTexture.image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(baseTexture.image, 0, 0);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;
    const normalData = new Uint8ClampedArray(data.length);
    for (let y = 1; y < canvas.height - 1; y++) {
      for (let x = 1; x < canvas.width - 1; x++) {
        const idx = (y * canvas.width + x) * 4;
        const idxL = (y * canvas.width + (x - 1)) * 4;
        const idxR = (y * canvas.width + (x + 1)) * 4;
        const idxU = ((y - 1) * canvas.width + x) * 4;
        const idxD = ((y + 1) * canvas.width + x) * 4;
        const hL = (data[idxL] + data[idxL + 1] + data[idxL + 2]) / 3;
        const hR = (data[idxR] + data[idxR + 1] + data[idxR + 2]) / 3;
        const hU = (data[idxU] + data[idxU + 1] + data[idxU + 2]) / 3;
        const hD = (data[idxD] + data[idxD + 1] + data[idxD + 2]) / 3;
        const dx = (hR - hL) / 255;
        const dy = (hD - hU) / 255;
        normalData[idx] = 128 + dx * 127;
        normalData[idx + 1] = 128 + dy * 127;
        normalData[idx + 2] = 255;
        normalData[idx + 3] = 255;
      }
    }
    ctx.putImageData(new ImageData(normalData, canvas.width, canvas.height), 0, 0);
    return new THREE.CanvasTexture(canvas);
  }
  dispose() {
    this.assets.forEach(asset => {
      if (asset.isTexture) asset.dispose();
      if (asset.isAudioBuffer) asset = null;
      if (asset.scene) asset.scene.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
          else o.material.dispose();
        }
      });
    });
    this.assets.clear();
    this.proceduralCache.forEach(t => t.dispose());
    this.proceduralCache.clear();
  }
}
