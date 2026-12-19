import * as THREE from 'three';

export class ProceduralMaterials {
  constructor(maxAnisotropy = 4) {
    this.maxAnisotropy = maxAnisotropy;
    this.textures = new Map();
    this.materials = new Map();
  }

  _configureTexture(canvas, repeatX = 1, repeatY = 1, isColor = true) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = this.maxAnisotropy;
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.generateMipmaps = true;
    return tex;
  }

  _makeCanvas(w = 512, h = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return { canvas, ctx: canvas.getContext('2d') };
  }

  getWoodPlanks(baseHex = '#6d4728', repeatX = 2, repeatY = 2) {
    const key = `wood_${baseHex}_${repeatX}_${repeatY}`;
    if (this.textures.has(key)) return this.textures.get(key);
    const { canvas, ctx } = this._makeCanvas(512, 512);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);

    const planks = 8;
    const plankH = 512 / planks;
    const baseCol = new THREE.Color(baseHex);

    for (let i = 0; i < planks; i++) {
      const y = i * plankH;
      const shade = 0.86 + ((i * 37) % 10) * 0.025;
      const c = baseCol.clone().multiplyScalar(shade);
      ctx.fillStyle = `#${c.getHexString()}`;
      ctx.fillRect(0, y + 1, 512, plankH - 2);

      // Subtle wood grain fibers
      ctx.strokeStyle = 'rgba(20, 10, 4, 0.16)';
      ctx.lineWidth = 1.4;
      for (let g = 0; g < 14; g++) {
        const gy = y + 4 + g * ((plankH - 8) / 14);
        ctx.beginPath();
        ctx.moveTo(0, gy);
        for (let x = 0; x <= 512; x += 32) {
          ctx.lineTo(x, gy + Math.sin(x * 0.02 + i * 1.9 + g) * 2.1);
        }
        ctx.stroke();
      }

      // Plank seams & vertical joints
      ctx.fillStyle = 'rgba(15, 8, 3, 0.52)';
      ctx.fillRect(0, y, 512, 2);
      const jointX = ((i * 193) % 420) + 46;
      ctx.fillRect(jointX, y, 2, plankH);

      // Highlight edge
      ctx.fillStyle = 'rgba(255, 225, 190, 0.06)';
      ctx.fillRect(0, y + 2, 512, 2);
    }

    const tex = this._configureTexture(canvas, repeatX, repeatY, true);
    this.textures.set(key, tex);
    return tex;
  }

  getWallpaper(baseHex = '#e9dfc9', pattern = 'striped', repeatX = 2, repeatY = 1) {
    const key = `wall_${baseHex}_${pattern}_${repeatX}_${repeatY}`;
    if (this.textures.has(key)) return this.textures.get(key);
    const { canvas, ctx } = this._makeCanvas(512, 512);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);

    const base = new THREE.Color(baseHex);
    const dark = base.clone().multiplyScalar(0.86);
    const light = base.clone().multiplyScalar(1.08);

    if (pattern === 'striped') {
      const stripeW = 32;
      for (let x = 0; x < 512; x += stripeW * 2) {
        ctx.fillStyle = `#${dark.getHexString()}`;
        ctx.globalAlpha = 0.28;
        ctx.fillRect(x, 0, stripeW, 512);
      }
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = `#${light.getHexString()}`;
      for (let x = stripeW + 10; x < 512; x += stripeW * 2) {
        ctx.fillRect(x, 0, 3, 512);
      }
      ctx.globalAlpha = 1;
    } else if (pattern === 'floral' || pattern === 'damask') {
      ctx.globalAlpha = pattern === 'damask' ? 0.24 : 0.18;
      for (let y = 32; y < 512; y += 96) {
        for (let x = 32; x < 512; x += 96) {
          const ox = (Math.floor(y / 96) % 2) * 48;
          ctx.fillStyle = pattern === 'damask' ? `#${light.getHexString()}` : `#${dark.getHexString()}`;
          ctx.beginPath();
          ctx.arc((x + ox) % 512, y, 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc((x + ox) % 512, y - 18, 7, 0, Math.PI * 2);
          ctx.arc((x + ox) % 512, y + 18, 7, 0, Math.PI * 2);
          ctx.arc(((x + ox) % 512) - 18, y, 7, 0, Math.PI * 2);
          ctx.arc(((x + ox) % 512) + 18, y, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    } else if (pattern === 'panel') {
      ctx.strokeStyle = 'rgba(100, 190, 235, 0.25)';
      ctx.lineWidth = 3;
      for (let y = 0; y < 512; y += 128) {
        for (let x = 0; x < 512; x += 128) {
          ctx.strokeRect(x + 8, y + 8, 112, 112);
        }
      }
    } else {
      // Subtle plaster speckle
      for (let i = 0; i < 2400; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)';
        ctx.fillRect((i * 73) % 512, (i * 151) % 512, 2, 2);
      }
    }

    // Wainscoting chair rail + baseboard hint
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, 'rgba(0,0,0,0.12)');
    grad.addColorStop(0.15, 'rgba(0,0,0,0)');
    grad.addColorStop(0.75, 'rgba(0,0,0,0.02)');
    grad.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    const tex = this._configureTexture(canvas, repeatX, repeatY, true);
    this.textures.set(key, tex);
    return tex;
  }

  getCheckerTiles(colA = '#e8e2d5', colB = '#353c48', repeatX = 4, repeatY = 4) {
    const key = `checker_${colA}_${colB}_${repeatX}_${repeatY}`;
    if (this.textures.has(key)) return this.textures.get(key);
    const { canvas, ctx } = this._makeCanvas(512, 512);
    const step = 64;
    for (let y = 0; y < 512; y += step) {
      for (let x = 0; x < 512; x += step) {
        const even = ((x / step) + (y / step)) % 2 === 0;
        ctx.fillStyle = even ? colA : colB;
        ctx.fillRect(x, y, step, step);
        ctx.strokeStyle = 'rgba(0,0,0,0.18)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, step - 2, step - 2);
      }
    }
    const tex = this._configureTexture(canvas, repeatX, repeatY, true);
    this.textures.set(key, tex);
    return tex;
  }

  getGrassTexture(repeatX = 10, repeatY = 10) {
    const key = `grass_${repeatX}_${repeatY}`;
    if (this.textures.has(key)) return this.textures.get(key);
    const { canvas, ctx } = this._makeCanvas(512, 512);
    ctx.fillStyle = '#3c6130';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 6000; i++) {
      const x = (i * 97 + Math.sin(i) * 40) & 511;
      const y = (i * 53 + Math.cos(i) * 40) & 511;
      const h = 4 + (i % 7);
      const greens = ['#335529', '#436c34', '#4d773c', '#2c4a23', '#567a42'];
      ctx.fillStyle = greens[i % greens.length];
      ctx.fillRect(x, y, 2, h);
    }
    const tex = this._configureTexture(canvas, repeatX, repeatY, true);
    this.textures.set(key, tex);
    return tex;
  }

  getRoofShingles(baseHex = '#5c382a', repeatX = 6, repeatY = 4) {
    const key = `roof_${baseHex}_${repeatX}_${repeatY}`;
    if (this.textures.has(key)) return this.textures.get(key);
    const { canvas, ctx } = this._makeCanvas(512, 512);
    const base = new THREE.Color(baseHex);
    ctx.fillStyle = `#${base.clone().multiplyScalar(0.6).getHexString()}`;
    ctx.fillRect(0, 0, 512, 512);
    const rowH = 32;
    const tileW = 48;
    for (let row = 0; row < 512 / rowH; row++) {
      const offset = (row % 2) * (tileW / 2);
      for (let x = -tileW; x < 512 + tileW; x += tileW) {
        const shade = 0.8 + (((row * 13 + x * 7) & 15) / 40);
        ctx.fillStyle = `#${base.clone().multiplyScalar(shade).getHexString()}`;
        ctx.fillRect(x + offset + 2, row * rowH + 2, tileW - 4, rowH - 3);
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.fillRect(x + offset + 2, (row + 1) * rowH - 3, tileW - 4, 3);
      }
    }
    const tex = this._configureTexture(canvas, repeatX, repeatY, true);
    this.textures.set(key, tex);
    return tex;
  }

  getConcrete(baseHex = '#6c7078', repeatX = 3, repeatY = 3) {
    const key = `concrete_${baseHex}_${repeatX}_${repeatY}`;
    if (this.textures.has(key)) return this.textures.get(key);
    const { canvas, ctx } = this._makeCanvas(512, 512);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4500; i++) {
      const x = (i * 113) % 512;
      const y = (i * 229) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
      ctx.fillRect(x, y, 3, 3);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, 256, 256);
    ctx.strokeRect(256, 0, 256, 256);
    ctx.strokeRect(0, 256, 256, 256);
    ctx.strokeRect(256, 256, 256, 256);
    const tex = this._configureTexture(canvas, repeatX, repeatY, true);
    this.textures.set(key, tex);
    return tex;
  }

  getRugTexture(primaryHex = '#7c2424', borderHex = '#c9a252') {
    const key = `rug_${primaryHex}_${borderHex}`;
    if (this.textures.has(key)) return this.textures.get(key);
    const { canvas, ctx } = this._makeCanvas(512, 512);
    ctx.fillStyle = primaryHex;
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 18;
    ctx.strokeRect(24, 24, 464, 464);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#efe0b8';
    ctx.strokeRect(48, 48, 416, 416);

    // Central medallion diamond
    ctx.fillStyle = borderHex;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(256, 120);
    ctx.lineTo(368, 256);
    ctx.lineTo(256, 392);
    ctx.lineTo(144, 256);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = primaryHex;
    ctx.beginPath();
    ctx.moveTo(256, 175);
    ctx.lineTo(318, 256);
    ctx.lineTo(256, 337);
    ctx.lineTo(194, 256);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;

    const tex = this._configureTexture(canvas, 1, 1, true);
    this.textures.set(key, tex);
    return tex;
  }

  getPaintingTexture(variant = 0) {
    const key = `painting_${variant}`;
    if (this.textures.has(key)) return this.textures.get(key);
    const { canvas, ctx } = this._makeCanvas(256, 192);
    if (variant % 3 === 0) {
      // Sunset landscape
      const sky = ctx.createLinearGradient(0, 0, 0, 120);
      sky.addColorStop(0, '#2a3356');
      sky.addColorStop(0.6, '#c76e4b');
      sky.addColorStop(1, '#f0be73');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, 256, 192);
      ctx.fillStyle = '#fce7a2';
      ctx.beginPath(); ctx.arc(178, 86, 20, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#332e42';
      ctx.beginPath(); ctx.moveTo(0, 130); ctx.lineTo(70, 80); ctx.lineTo(140, 120); ctx.lineTo(210, 88); ctx.lineTo(256, 126); ctx.lineTo(256, 192); ctx.lineTo(0, 192); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1e2c26';
      ctx.fillRect(0, 146, 256, 46);
    } else if (variant % 3 === 1) {
      // Funny portrait of Granny's cat
      ctx.fillStyle = '#36443d';
      ctx.fillRect(0, 0, 256, 192);
      ctx.fillStyle = '#d4aa6a';
      ctx.beginPath(); ctx.arc(128, 108, 44, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(92, 82); ctx.lineTo(84, 42); ctx.lineTo(116, 68); ctx.fill();
      ctx.beginPath(); ctx.moveTo(164, 82); ctx.lineTo(172, 42); ctx.lineTo(140, 68); ctx.fill();
      ctx.fillStyle = '#1d2122';
      ctx.beginPath(); ctx.arc(112, 98, 6, 0, Math.PI * 2); ctx.arc(144, 98, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c85858';
      ctx.beginPath(); ctx.arc(128, 114, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#efe5d0';
      ctx.lineWidth = 3;
      ctx.strokeRect(102, 145, 52, 24);
    } else {
      // Abstract modernist still life
      ctx.fillStyle = '#d9ccb2';
      ctx.fillRect(0, 0, 256, 192);
      ctx.fillStyle = '#2d4b6e';
      ctx.fillRect(28, 34, 92, 124);
      ctx.fillStyle = '#b94e3c';
      ctx.beginPath(); ctx.arc(172, 94, 44, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e5a93c';
      ctx.beginPath(); ctx.moveTo(90, 154); ctx.lineTo(140, 62); ctx.lineTo(192, 154); ctx.closePath(); ctx.fill();
    }
    const tex = this._configureTexture(canvas, 1, 1, true);
    this.textures.set(key, tex);
    return tex;
  }

  getBrickTexture(baseHex = '#b98f70', repeatX = 4, repeatY = 2) {
    const key = `brick_${baseHex}_${repeatX}_${repeatY}`;
    if (this.textures.has(key)) return this.textures.get(key);
    const { canvas, ctx } = this._makeCanvas(512, 512);
    const base = new THREE.Color(baseHex);
    ctx.fillStyle = '#332b26';
    ctx.fillRect(0, 0, 512, 512);
    const bh = 32;
    const bw = 85;
    for (let row = 0; row < 512 / bh; row++) {
      const offset = (row % 2) * (bw / 2);
      for (let x = -bw; x < 512 + bw; x += bw) {
        const shade = 0.86 + (((row * 19 + x * 5) & 15) / 55);
        ctx.fillStyle = `#${base.clone().multiplyScalar(shade).getHexString()}`;
        ctx.fillRect(x + offset + 3, row * bh + 3, bw - 5, bh - 5);
      }
    }
    const tex = this._configureTexture(canvas, repeatX, repeatY, true);
    this.textures.set(key, tex);
    return tex;
  }

  getContactShadow() {
    const key = 'contact_shadow';
    if (this.textures.has(key)) return this.textures.get(key);
    const { canvas, ctx } = this._makeCanvas(128, 128);
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    g.addColorStop(0, 'rgba(0,0,0,0.55)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.2)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = this._configureTexture(canvas, 1, 1, true);
    this.textures.set(key, tex);
    return tex;
  }

  getStandard(key, params) {
    if (this.materials.has(key)) return this.materials.get(key);
    const mat = new THREE.MeshStandardMaterial(params);
    this.materials.set(key, mat);
    return mat;
  }

  dispose() {
    this.textures.forEach((t) => t.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.clear();
    this.materials.clear();
  }
}
