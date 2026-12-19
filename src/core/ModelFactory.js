import * as THREE from 'three';

function addPart(group, geometry, material, pos = [0, 0, 0], rot = [0, 0, 0], castShadow = true, receiveShadow = true) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(pos[0], pos[1], pos[2]);
  m.rotation.set(rot[0], rot[1], rot[2]);
  m.castShadow = castShadow;
  m.receiveShadow = receiveShadow;
  group.add(m);
  return m;
}

export class ModelFactory {
  constructor(materials) {
    this.mats = materials;
    this.shared = {
      woodDark: new THREE.MeshStandardMaterial({ color: 0x452d1d, roughness: 0.62, metalness: 0.04 }),
      woodMid: new THREE.MeshStandardMaterial({ color: 0x6e472b, roughness: 0.58, metalness: 0.05 }),
      woodLight: new THREE.MeshStandardMaterial({ color: 0x9b7248, roughness: 0.64, metalness: 0.02 }),
      brass: new THREE.MeshStandardMaterial({ color: 0xd9a845, roughness: 0.25, metalness: 0.92 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xf5c344, roughness: 0.2, metalness: 0.96 }),
      chrome: new THREE.MeshStandardMaterial({ color: 0xd4dbe2, roughness: 0.22, metalness: 0.92 }),
      porcelain: new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.18, metalness: 0.05 }),
      fabricRed: new THREE.MeshStandardMaterial({ color: 0x7b2d2d, roughness: 0.9, metalness: 0.0 }),
      fabricCream: new THREE.MeshStandardMaterial({ color: 0xe6d8be, roughness: 0.92, metalness: 0.0 }),
      fabricTeal: new THREE.MeshStandardMaterial({ color: 0x2f5a60, roughness: 0.88, metalness: 0.0 }),
      iron: new THREE.MeshStandardMaterial({ color: 0x22252b, roughness: 0.45, metalness: 0.8 }),
      screenGlass: new THREE.MeshStandardMaterial({ color: 0x101318, roughness: 0.12, metalness: 0.65 }),
      foliageA: new THREE.MeshStandardMaterial({ color: 0x2f5d2a, roughness: 0.88, metalness: 0.0 }),
      foliageB: new THREE.MeshStandardMaterial({ color: 0x3f7334, roughness: 0.85, metalness: 0.0 }),
      redPaint: new THREE.MeshStandardMaterial({ color: 0xb6362b, roughness: 0.35, metalness: 0.4 }),
      terracotta: new THREE.MeshStandardMaterial({ color: 0x9e5435, roughness: 0.82, metalness: 0.0 }),
      lampGlow: new THREE.MeshStandardMaterial({ color: 0xfff0c4, emissive: 0xffc668, emissiveIntensity: 1.5, roughness: 0.4 }),
    };
  }

  createSofa(colorHex = 0x7b2d2d) {
    const g = new THREE.Group();
    const fabric = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.88, metalness: 0.0 });
    const legGeo = new THREE.CylinderGeometry(0.04, 0.025, 0.18, 8);
    [[-0.95, 0.09, -0.35], [0.95, 0.09, -0.35], [-0.95, 0.09, 0.35], [0.95, 0.09, 0.35]].forEach((p) => {
      addPart(g, legGeo, this.shared.woodDark, p);
    });
    addPart(g, new THREE.BoxGeometry(2.2, 0.24, 0.9), this.shared.woodDark, [0, 0.28, 0]);
    addPart(g, new THREE.BoxGeometry(1.9, 0.18, 0.78), fabric, [0, 0.45, 0.04]);
    addPart(g, new THREE.BoxGeometry(2.2, 0.56, 0.2), fabric, [0, 0.66, -0.36], [-0.1, 0, 0]);
    addPart(g, new THREE.BoxGeometry(0.22, 0.4, 0.88), fabric, [-1.02, 0.52, 0.01]);
    addPart(g, new THREE.BoxGeometry(0.22, 0.4, 0.88), fabric, [1.02, 0.52, 0.01]);
    // 2 throw cushions
    addPart(g, new THREE.BoxGeometry(0.32, 0.3, 0.12), this.shared.fabricCream, [-0.68, 0.68, -0.18], [0.22, 0.32, 0.1]);
    addPart(g, new THREE.BoxGeometry(0.32, 0.3, 0.12), this.shared.brass, [0.68, 0.68, -0.18], [0.22, -0.28, -0.1]);
    return g;
  }

  createArmchair(colorHex = 0x2f5a60) {
    const g = new THREE.Group();
    const fabric = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.88 });
    const legGeo = new THREE.CylinderGeometry(0.035, 0.025, 0.2, 8);
    [[-0.36, 0.1, -0.34], [0.36, 0.1, -0.34], [-0.36, 0.1, 0.34], [0.36, 0.1, 0.34]].forEach((p) => {
      addPart(g, legGeo, this.shared.woodDark, p);
    });
    addPart(g, new THREE.BoxGeometry(0.86, 0.22, 0.82), fabric, [0, 0.3, 0]);
    addPart(g, new THREE.BoxGeometry(0.66, 0.15, 0.7), this.shared.fabricCream, [0, 0.44, 0.04]);
    addPart(g, new THREE.BoxGeometry(0.86, 0.56, 0.2), fabric, [0, 0.66, -0.32], [-0.1, 0, 0]);
    addPart(g, new THREE.BoxGeometry(0.15, 0.36, 0.78), fabric, [-0.38, 0.52, 0]);
    addPart(g, new THREE.BoxGeometry(0.15, 0.36, 0.78), fabric, [0.38, 0.52, 0]);
    return g;
  }

  createCoffeeTable() {
    const g = new THREE.Group();
    const wood = this.shared.woodMid;
    const legGeo = new THREE.CylinderGeometry(0.035, 0.025, 0.42, 8);
    [[-0.52, 0.21, -0.28], [0.52, 0.21, -0.28], [-0.52, 0.21, 0.28], [0.52, 0.21, 0.28]].forEach((p) => {
      addPart(g, legGeo, this.shared.woodDark, p);
    });
    addPart(g, new THREE.BoxGeometry(1.24, 0.06, 0.72), wood, [0, 0.43, 0]);
    addPart(g, new THREE.BoxGeometry(1.04, 0.04, 0.52), this.shared.woodDark, [0, 0.16, 0]);
    return g;
  }

  createTVSet() {
    const g = new THREE.Group();
    addPart(g, new THREE.BoxGeometry(1.8, 0.56, 0.46), this.shared.woodDark, [0, 0.28, 0]);
    addPart(g, new THREE.BoxGeometry(1.66, 0.04, 0.42), this.shared.woodMid, [0, 0.57, 0]);
    addPart(g, new THREE.BoxGeometry(0.8, 0.18, 0.04), this.shared.woodLight, [-0.42, 0.32, 0.24]);
    addPart(g, new THREE.BoxGeometry(0.8, 0.18, 0.04), this.shared.woodLight, [0.42, 0.32, 0.24]);
    addPart(g, new THREE.SphereGeometry(0.025, 8, 8), this.shared.brass, [-0.42, 0.32, 0.27]);
    addPart(g, new THREE.SphereGeometry(0.025, 8, 8), this.shared.brass, [0.42, 0.32, 0.27]);
    // Retro boxy TV with rabbit-ear antennas
    addPart(g, new THREE.BoxGeometry(0.92, 0.68, 0.42), this.shared.woodMid, [0, 0.94, 0]);
    addPart(g, new THREE.BoxGeometry(0.68, 0.5, 0.05), this.shared.screenGlass, [-0.08, 0.95, 0.2]);
    addPart(g, new THREE.CylinderGeometry(0.04, 0.04, 0.04, 10), this.shared.brass, [0.35, 1.05, 0.21], [Math.PI / 2, 0, 0]);
    addPart(g, new THREE.CylinderGeometry(0.03, 0.03, 0.04, 10), this.shared.brass, [0.35, 0.9, 0.21], [Math.PI / 2, 0, 0]);
    addPart(g, new THREE.CylinderGeometry(0.008, 0.008, 0.55, 6), this.shared.chrome, [-0.14, 1.48, -0.05], [0, 0, 0.42]);
    addPart(g, new THREE.CylinderGeometry(0.008, 0.008, 0.55, 6), this.shared.chrome, [0.14, 1.48, -0.05], [0, 0, -0.42]);
    return g;
  }

  createDiningTable() {
    const g = new THREE.Group();
    const legGeo = new THREE.BoxGeometry(0.09, 0.76, 0.09);
    [[-0.95, 0.38, -0.48], [0.95, 0.38, -0.48], [-0.95, 0.38, 0.48], [0.95, 0.38, 0.48]].forEach((p) => {
      addPart(g, legGeo, this.shared.woodDark, p);
    });
    addPart(g, new THREE.BoxGeometry(2.2, 0.08, 1.24), this.shared.woodMid, [0, 0.78, 0]);
    addPart(g, new THREE.BoxGeometry(1.9, 0.02, 0.42), this.shared.fabricCream, [0, 0.83, 0], [0, 0, 0], false, true);
    // Centerpiece candlestick
    addPart(g, new THREE.CylinderGeometry(0.08, 0.11, 0.06, 12), this.shared.brass, [0, 0.86, 0]);
    addPart(g, new THREE.CylinderGeometry(0.025, 0.03, 0.24, 10), this.shared.brass, [0, 1.0, 0]);
    addPart(g, new THREE.CylinderGeometry(0.028, 0.028, 0.14, 8), this.shared.fabricCream, [0, 1.18, 0]);
    return g;
  }

  createChair() {
    const g = new THREE.Group();
    const legGeo = new THREE.BoxGeometry(0.05, 0.46, 0.05);
    [[-0.2, 0.23, -0.2], [0.2, 0.23, -0.2], [-0.2, 0.23, 0.2], [0.2, 0.23, 0.2]].forEach((p) => {
      addPart(g, legGeo, this.shared.woodDark, p);
    });
    addPart(g, new THREE.BoxGeometry(0.48, 0.05, 0.48), this.shared.woodMid, [0, 0.47, 0]);
    addPart(g, new THREE.BoxGeometry(0.42, 0.04, 0.42), this.shared.fabricRed, [0, 0.51, 0]);
    addPart(g, new THREE.BoxGeometry(0.05, 0.52, 0.05), this.shared.woodDark, [-0.2, 0.74, -0.21]);
    addPart(g, new THREE.BoxGeometry(0.05, 0.52, 0.05), this.shared.woodDark, [0.2, 0.74, -0.21]);
    addPart(g, new THREE.BoxGeometry(0.46, 0.12, 0.04), this.shared.woodMid, [0, 0.94, -0.21]);
    addPart(g, new THREE.BoxGeometry(0.42, 0.08, 0.03), this.shared.woodMid, [0, 0.74, -0.21]);
    return g;
  }

  createBed() {
    const g = new THREE.Group();
    const blanket = new THREE.MeshStandardMaterial({ color: 0x7e3746, roughness: 0.9 });
    // Frame & headboard
    addPart(g, new THREE.BoxGeometry(1.76, 0.3, 2.2), this.shared.woodDark, [0, 0.25, 0]);
    addPart(g, new THREE.BoxGeometry(1.86, 1.12, 0.12), this.shared.woodDark, [0, 0.6, -1.08]);
    addPart(g, new THREE.BoxGeometry(1.82, 0.62, 0.1), this.shared.woodDark, [0, 0.36, 1.08]);
    // 4 short posts
    [[-0.86, 0.12, -1.05], [0.86, 0.12, -1.05], [-0.86, 0.12, 1.05], [0.86, 0.12, 1.05]].forEach((p) => {
      addPart(g, new THREE.BoxGeometry(0.1, 0.24, 0.1), this.shared.woodDark, p);
    });
    // Mattress + quilt + pillows
    addPart(g, new THREE.BoxGeometry(1.62, 0.26, 2.02), this.shared.fabricCream, [0, 0.48, 0]);
    addPart(g, new THREE.BoxGeometry(1.68, 0.12, 1.38), blanket, [0, 0.58, 0.32]);
    addPart(g, new THREE.BoxGeometry(0.62, 0.16, 0.38), this.shared.porcelain, [-0.42, 0.67, -0.75], [0.1, 0, 0]);
    addPart(g, new THREE.BoxGeometry(0.62, 0.16, 0.38), this.shared.porcelain, [0.42, 0.67, -0.75], [0.1, 0, 0]);
    return g;
  }

  createNightstand() {
    const g = new THREE.Group();
    addPart(g, new THREE.BoxGeometry(0.54, 0.6, 0.48), this.shared.woodDark, [0, 0.3, 0]);
    addPart(g, new THREE.BoxGeometry(0.6, 0.04, 0.54), this.shared.woodMid, [0, 0.61, 0]);
    addPart(g, new THREE.BoxGeometry(0.42, 0.16, 0.03), this.shared.woodLight, [0, 0.44, 0.25]);
    addPart(g, new THREE.BoxGeometry(0.42, 0.16, 0.03), this.shared.woodLight, [0, 0.22, 0.25]);
    addPart(g, new THREE.SphereGeometry(0.02, 8, 8), this.shared.brass, [0, 0.44, 0.28]);
    addPart(g, new THREE.SphereGeometry(0.02, 8, 8), this.shared.brass, [0, 0.22, 0.28]);
    // Bedside lamp
    addPart(g, new THREE.CylinderGeometry(0.08, 0.11, 0.06, 12), this.shared.brass, [0, 0.66, 0]);
    addPart(g, new THREE.CylinderGeometry(0.02, 0.02, 0.24, 8), this.shared.brass, [0, 0.8, 0]);
    addPart(g, new THREE.CylinderGeometry(0.11, 0.18, 0.2, 12, 1, true), this.shared.lampGlow, [0, 0.96, 0], [0, 0, 0], false, false);
    return g;
  }

  createWardrobe() {
    const g = new THREE.Group();
    addPart(g, new THREE.BoxGeometry(1.5, 2.25, 0.72), this.shared.woodDark, [0, 1.125, 0]);
    addPart(g, new THREE.BoxGeometry(1.62, 0.1, 0.82), this.shared.woodMid, [0, 2.28, 0]);
    addPart(g, new THREE.BoxGeometry(0.68, 1.98, 0.04), this.shared.woodMid, [-0.36, 1.12, 0.37]);
    addPart(g, new THREE.BoxGeometry(0.68, 1.98, 0.04), this.shared.woodMid, [0.36, 1.12, 0.37]);
    addPart(g, new THREE.SphereGeometry(0.032, 10, 10), this.shared.brass, [-0.08, 1.12, 0.41]);
    addPart(g, new THREE.SphereGeometry(0.032, 10, 10), this.shared.brass, [0.08, 1.12, 0.41]);
    // Base molding
    addPart(g, new THREE.BoxGeometry(1.58, 0.12, 0.78), this.shared.woodDark, [0, 0.06, 0]);
    return g;
  }

  createBookshelf(width = 1.6) {
    const g = new THREE.Group();
    addPart(g, new THREE.BoxGeometry(width, 2.1, 0.38), this.shared.woodDark, [0, 1.05, 0]);
    const shelfYs = [0.22, 0.62, 1.02, 1.42, 1.82];
    const bookColors = [0x8c2f2f, 0x2f4d6e, 0x3b633c, 0xc79238, 0x5c3c6e, 0xa85f32];
    shelfYs.forEach((sy, sIdx) => {
      addPart(g, new THREE.BoxGeometry(width - 0.12, 0.04, 0.36), this.shared.woodMid, [0, sy, 0.02]);
      if (sIdx < 4) {
        const count = Math.floor((width - 0.3) / 0.12);
        for (let i = 0; i < count; i++) {
          if ((i + sIdx) % 5 === 0) continue;
          const bh = 0.22 + ((i * 19 + sIdx * 7) % 10) * 0.012;
          const mat = new THREE.MeshStandardMaterial({ color: bookColors[(i + sIdx * 3) % bookColors.length], roughness: 0.85 });
          addPart(g, new THREE.BoxGeometry(0.07, bh, 0.22), mat, [-width / 2 + 0.2 + i * 0.12, sy + 0.02 + bh / 2, 0.08], [0, 0, ((i % 4) - 1.5) * 0.02], false, true);
        }
      }
    });
    return g;
  }

  createKitchenCounter(length = 2.4) {
    const g = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: 0xd9d4ca, roughness: 0.35, metalness: 0.08 });
    addPart(g, new THREE.BoxGeometry(length, 0.88, 0.68), this.shared.woodLight, [0, 0.44, 0]);
    addPart(g, new THREE.BoxGeometry(length + 0.06, 0.06, 0.74), stone, [0, 0.91, 0]);
    const doors = Math.max(2, Math.floor(length / 0.65));
    const dw = (length - 0.14) / doors;
    for (let i = 0; i < doors; i++) {
      const dx = -length / 2 + 0.07 + dw / 2 + i * dw;
      addPart(g, new THREE.BoxGeometry(dw - 0.04, 0.66, 0.03), this.shared.fabricCream, [dx, 0.44, 0.35]);
      addPart(g, new THREE.CylinderGeometry(0.012, 0.012, 0.1, 8), this.shared.brass, [dx + dw * 0.3, 0.62, 0.38]);
    }
    return g;
  }

  createFridge() {
    const g = new THREE.Group();
    const enamel = new THREE.MeshStandardMaterial({ color: 0xe6e1d5, roughness: 0.22, metalness: 0.25 });
    addPart(g, new THREE.BoxGeometry(0.86, 1.9, 0.78), enamel, [0, 0.95, 0]);
    addPart(g, new THREE.BoxGeometry(0.82, 0.03, 0.04), this.shared.iron, [0, 1.32, 0.4]);
    addPart(g, new THREE.CylinderGeometry(0.018, 0.018, 0.32, 8), this.shared.chrome, [0.3, 1.56, 0.42]);
    addPart(g, new THREE.CylinderGeometry(0.018, 0.018, 0.44, 8), this.shared.chrome, [0.3, 0.94, 0.42]);
    // Fridge magnet color accents
    addPart(g, new THREE.BoxGeometry(0.08, 0.08, 0.02), this.shared.redPaint, [-0.18, 1.55, 0.4]);
    addPart(g, new THREE.BoxGeometry(0.1, 0.12, 0.02), this.shared.fabricCream, [-0.08, 1.08, 0.4]);
    return g;
  }

  createStove() {
    const g = new THREE.Group();
    addPart(g, new THREE.BoxGeometry(0.8, 0.88, 0.72), this.shared.porcelain, [0, 0.44, 0]);
    addPart(g, new THREE.BoxGeometry(0.76, 0.46, 0.04), this.shared.screenGlass, [0, 0.38, 0.37]);
    addPart(g, new THREE.CylinderGeometry(0.015, 0.015, 0.56, 8), this.shared.chrome, [0, 0.66, 0.41], [0, 0, Math.PI / 2]);
    [[-0.2, -0.15], [0.2, -0.15], [-0.2, 0.15], [0.2, 0.15]].forEach(([bx, bz]) => {
      addPart(g, new THREE.CylinderGeometry(0.1, 0.11, 0.03, 14), this.shared.iron, [bx, 0.89, bz]);
    });
    // Copper cooking pot on stove
    addPart(g, new THREE.CylinderGeometry(0.13, 0.11, 0.14, 14), this.shared.terracotta, [-0.2, 0.97, -0.15]);
    return g;
  }

  createBathtub() {
    const g = new THREE.Group();
    addPart(g, new THREE.BoxGeometry(1.75, 0.56, 0.82), this.shared.porcelain, [0, 0.34, 0]);
    addPart(g, new THREE.BoxGeometry(1.5, 0.4, 0.6), new THREE.MeshStandardMaterial({ color: 0xbad9e6, roughness: 0.18, metalness: 0.1 }), [0, 0.46, 0]);
    // Feet & brass faucet
    [[-0.7, 0.08, -0.32], [0.7, 0.08, -0.32], [-0.7, 0.08, 0.32], [0.7, 0.08, 0.32]].forEach((p) => {
      addPart(g, new THREE.SphereGeometry(0.08, 10, 8), this.shared.brass, p);
    });
    addPart(g, new THREE.CylinderGeometry(0.025, 0.025, 0.24, 8), this.shared.chrome, [0.76, 0.72, 0]);
    addPart(g, new THREE.BoxGeometry(0.16, 0.04, 0.04), this.shared.chrome, [0.69, 0.82, 0]);
    return g;
  }

  createToilet() {
    const g = new THREE.Group();
    addPart(g, new THREE.CylinderGeometry(0.18, 0.15, 0.4, 12), this.shared.porcelain, [0, 0.2, 0.08]);
    addPart(g, new THREE.BoxGeometry(0.42, 0.06, 0.46), this.shared.porcelain, [0, 0.42, 0.08]);
    addPart(g, new THREE.BoxGeometry(0.42, 0.48, 0.22), this.shared.porcelain, [0, 0.56, -0.22]);
    addPart(g, new THREE.BoxGeometry(0.45, 0.04, 0.25), this.shared.porcelain, [0, 0.81, -0.22]);
    addPart(g, new THREE.BoxGeometry(0.08, 0.03, 0.03), this.shared.chrome, [0.22, 0.72, -0.22]);
    return g;
  }

  createSink() {
    const g = new THREE.Group();
    addPart(g, new THREE.CylinderGeometry(0.12, 0.1, 0.78, 12), this.shared.porcelain, [0, 0.39, 0]);
    addPart(g, new THREE.BoxGeometry(0.68, 0.14, 0.52), this.shared.porcelain, [0, 0.84, 0]);
    addPart(g, new THREE.CylinderGeometry(0.02, 0.02, 0.18, 8), this.shared.chrome, [0, 0.99, -0.18]);
    addPart(g, new THREE.BoxGeometry(0.04, 0.04, 0.16), this.shared.chrome, [0, 1.06, -0.12]);
    return g;
  }

  createChest() {
    const g = new THREE.Group();
    addPart(g, new THREE.BoxGeometry(0.92, 0.46, 0.58), this.shared.woodMid, [0, 0.23, 0]);
    addPart(g, new THREE.BoxGeometry(0.96, 0.16, 0.62), this.shared.woodDark, [0, 0.52, 0]);
    // Brass corner bands & lock plate
    addPart(g, new THREE.BoxGeometry(0.06, 0.62, 0.64), this.shared.brass, [-0.36, 0.31, 0]);
    addPart(g, new THREE.BoxGeometry(0.06, 0.62, 0.64), this.shared.brass, [0.36, 0.31, 0]);
    addPart(g, new THREE.BoxGeometry(0.14, 0.16, 0.04), this.shared.gold, [0, 0.44, 0.31]);
    return g;
  }

  createWorkbench() {
    const g = new THREE.Group();
    const legGeo = new THREE.BoxGeometry(0.08, 0.86, 0.08);
    [[-0.95, 0.43, -0.28], [0.95, 0.43, -0.28], [-0.95, 0.43, 0.28], [0.95, 0.43, 0.28]].forEach((p) => {
      addPart(g, legGeo, this.shared.iron, p);
    });
    addPart(g, new THREE.BoxGeometry(2.1, 0.08, 0.72), this.shared.woodLight, [0, 0.88, 0]);
    addPart(g, new THREE.BoxGeometry(1.9, 0.04, 0.54), this.shared.woodMid, [0, 0.25, 0]);
    // Red metal toolbox on top
    addPart(g, new THREE.BoxGeometry(0.46, 0.22, 0.24), this.shared.redPaint, [-0.55, 1.03, 0]);
    addPart(g, new THREE.BoxGeometry(0.24, 0.03, 0.03), this.shared.chrome, [-0.55, 1.18, 0]);
    return g;
  }

  createGrandfatherClock() {
    const g = new THREE.Group();
    addPart(g, new THREE.BoxGeometry(0.62, 0.3, 0.42), this.shared.woodDark, [0, 0.15, 0]);
    addPart(g, new THREE.BoxGeometry(0.48, 1.38, 0.34), this.shared.woodMid, [0, 0.99, 0]);
    addPart(g, new THREE.BoxGeometry(0.64, 0.58, 0.44), this.shared.woodDark, [0, 1.94, 0]);
    addPart(g, new THREE.CylinderGeometry(0.2, 0.2, 0.04, 18), this.shared.porcelain, [0, 1.94, 0.22], [Math.PI / 2, 0, 0]);
    addPart(g, new THREE.CylinderGeometry(0.22, 0.22, 0.02, 18, 1, true), this.shared.brass, [0, 1.94, 0.23], [Math.PI / 2, 0, 0]);
    // Brass pendulum
    const pendulum = new THREE.Group();
    pendulum.position.set(0, 1.5, 0.18);
    addPart(pendulum, new THREE.CylinderGeometry(0.012, 0.012, 0.72, 6), this.shared.brass, [0, -0.36, 0], [0, 0, 0], false);
    addPart(pendulum, new THREE.CylinderGeometry(0.09, 0.09, 0.03, 14), this.shared.gold, [0, -0.74, 0], [Math.PI / 2, 0, 0], false);
    pendulum.name = 'pendulum';
    g.add(pendulum);
    return g;
  }

  createPlant() {
    const g = new THREE.Group();
    addPart(g, new THREE.CylinderGeometry(0.22, 0.16, 0.38, 10), this.shared.terracotta, [0, 0.19, 0]);
    addPart(g, new THREE.CylinderGeometry(0.04, 0.05, 0.55, 8), this.shared.woodDark, [0, 0.58, 0]);
    addPart(g, new THREE.DodecahedronGeometry(0.32, 0), this.shared.foliageA, [0, 0.96, 0]);
    addPart(g, new THREE.DodecahedronGeometry(0.24, 0), this.shared.foliageB, [0.18, 1.18, 0.12]);
    addPart(g, new THREE.DodecahedronGeometry(0.2, 0), this.shared.foliageA, [-0.16, 1.12, -0.1]);
    return g;
  }

  createTree(scale = 1) {
    const g = new THREE.Group();
    addPart(g, new THREE.CylinderGeometry(0.18, 0.28, 2.2, 10), this.shared.woodDark, [0, 1.1, 0]);
    addPart(g, new THREE.DodecahedronGeometry(1.25, 1), this.shared.foliageA, [0, 2.8, 0]);
    addPart(g, new THREE.DodecahedronGeometry(0.95, 1), this.shared.foliageB, [0.65, 3.25, 0.35]);
    addPart(g, new THREE.DodecahedronGeometry(0.85, 1), this.shared.foliageA, [-0.55, 3.45, -0.35]);
    g.scale.setScalar(scale);
    return g;
  }

  createBush(scale = 1) {
    const g = new THREE.Group();
    addPart(g, new THREE.DodecahedronGeometry(0.56, 1), this.shared.foliageA, [0, 0.42, 0]);
    addPart(g, new THREE.DodecahedronGeometry(0.4, 1), this.shared.foliageB, [0.35, 0.36, 0.18]);
    addPart(g, new THREE.DodecahedronGeometry(0.38, 1), this.shared.foliageA, [-0.32, 0.34, -0.15]);
    g.scale.setScalar(scale);
    return g;
  }

  createGardenLantern() {
    const g = new THREE.Group();
    addPart(g, new THREE.CylinderGeometry(0.14, 0.18, 0.14, 8), this.shared.iron, [0, 0.07, 0]);
    addPart(g, new THREE.CylinderGeometry(0.045, 0.06, 2.3, 8), this.shared.iron, [0, 1.25, 0]);
    addPart(g, new THREE.BoxGeometry(0.28, 0.32, 0.28), this.shared.lampGlow, [0, 2.52, 0], [0, 0, 0], false);
    addPart(g, new THREE.ConeGeometry(0.28, 0.22, 4), this.shared.iron, [0, 2.78, 0], [0, Math.PI / 4, 0]);
    return g;
  }

  createBreakableVase() {
    const g = new THREE.Group();
    const glaze = new THREE.MeshStandardMaterial({ color: 0x3b6e8c, roughness: 0.18, metalness: 0.12 });
    const pts = [
      new THREE.Vector2(0.09, 0),
      new THREE.Vector2(0.17, 0.16),
      new THREE.Vector2(0.16, 0.3),
      new THREE.Vector2(0.07, 0.4),
      new THREE.Vector2(0.1, 0.46),
    ];
    addPart(g, new THREE.LatheGeometry(pts, 16), glaze, [0, 0, 0]);
    return g;
  }

  createFramedPainting(variant = 0, w = 1.25, h = 0.92) {
    const g = new THREE.Group();
    addPart(g, new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.06), this.shared.brass, [0, 0, 0], [0, 0, 0], false);
    const canvasMat = new THREE.MeshStandardMaterial({ map: this.mats.getPaintingTexture(variant), roughness: 0.65 });
    addPart(g, new THREE.PlaneGeometry(w, h), canvasMat, [0, 0, 0.035], [0, 0, 0], false, true);
    return g;
  }

  createEscapeVan() {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x262f3d, roughness: 0.38, metalness: 0.55 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xe8a234, roughness: 0.45, metalness: 0.3 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.9, metalness: 0.05 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x7cb0d8, roughness: 0.15, metalness: 0.85, transparent: true, opacity: 0.72 });

    // Cargo body + front cab
    addPart(g, new THREE.BoxGeometry(2.15, 1.85, 3.6), bodyMat, [0, 1.38, -0.45]);
    addPart(g, new THREE.BoxGeometry(2.08, 1.15, 1.45), bodyMat, [0, 1.02, 1.95]);
    addPart(g, new THREE.BoxGeometry(2.18, 0.18, 5.0), trimMat, [0, 0.85, 0.18]);
    // Windshield
    addPart(g, new THREE.BoxGeometry(1.88, 0.68, 0.08), glassMat, [0, 1.68, 1.56], [-0.45, 0, 0], false);
    // Roof rack + glowing extraction beacon
    addPart(g, new THREE.BoxGeometry(1.75, 0.08, 2.6), this.shared.iron, [0, 2.34, -0.45]);
    const beacon = addPart(g, new THREE.CylinderGeometry(0.18, 0.22, 0.2, 14), new THREE.MeshStandardMaterial({ color: 0x35d07f, emissive: 0x35d07f, emissiveIntensity: 2.2, roughness: 0.2 }), [0, 2.48, 0.8], [0, 0, 0], false);
    beacon.name = 'extractionBeacon';
    // Headlights & taillights
    addPart(g, new THREE.BoxGeometry(0.32, 0.2, 0.06), this.shared.lampGlow, [-0.72, 0.88, 2.69], [0, 0, 0], false);
    addPart(g, new THREE.BoxGeometry(0.32, 0.2, 0.06), this.shared.lampGlow, [0.72, 0.88, 2.69], [0, 0, 0], false);
    addPart(g, new THREE.BoxGeometry(0.26, 0.28, 0.06), new THREE.MeshStandardMaterial({ color: 0xd83232, emissive: 0xd83232, emissiveIntensity: 1.4 }), [-0.82, 0.96, -2.26], [0, 0, 0], false);
    addPart(g, new THREE.BoxGeometry(0.26, 0.28, 0.06), new THREE.MeshStandardMaterial({ color: 0xd83232, emissive: 0xd83232, emissiveIntensity: 1.4 }), [0.82, 0.96, -2.26], [0, 0, 0], false);
    // 4 wheels
    const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.28, 16);
    const hubGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 12);
    [[-1.02, 0.42, 1.55], [1.02, 0.42, 1.55], [-1.02, 0.42, -1.35], [1.02, 0.42, -1.35]].forEach((p) => {
      addPart(g, wheelGeo, tireMat, p, [0, 0, Math.PI / 2]);
      addPart(g, hubGeo, this.shared.chrome, p, [0, 0, Math.PI / 2]);
    });
    return g;
  }

  createLootMesh(modelType = 'remote', rarityHex = 0x9aa3b2) {
    const g = new THREE.Group();
    const glowMat = new THREE.MeshStandardMaterial({
      color: rarityHex,
      emissive: rarityHex,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.65,
    });

    switch (modelType) {
      case 'vase_chinese':
        addPart(g, new THREE.LatheGeometry([
          new THREE.Vector2(0.08, 0), new THREE.Vector2(0.16, 0.14), new THREE.Vector2(0.14, 0.28),
          new THREE.Vector2(0.06, 0.36), new THREE.Vector2(0.09, 0.44),
        ], 16), new THREE.MeshStandardMaterial({ color: 0x265d9c, roughness: 0.16, metalness: 0.15 }), [0, 0, 0]);
        addPart(g, new THREE.TorusGeometry(0.09, 0.015, 8, 16), this.shared.gold, [0, 0.42, 0], [Math.PI / 2, 0, 0]);
        break;
      case 'gold_bar':
        addPart(g, new THREE.BoxGeometry(0.32, 0.12, 0.16), this.shared.gold, [0, 0.06, 0]);
        addPart(g, new THREE.BoxGeometry(0.24, 0.04, 0.1), this.shared.brass, [0, 0.13, 0]);
        break;
      case 'diamond_ring':
      case 'crown_jewels':
        addPart(g, new THREE.TorusGeometry(0.16, 0.032, 10, 20), this.shared.gold, [0, 0.16, 0]);
        addPart(g, new THREE.OctahedronGeometry(0.1, 0), new THREE.MeshStandardMaterial({ color: 0xdff6ff, emissive: 0x99e0ff, emissiveIntensity: 0.7, roughness: 0.05, metalness: 0.1 }), [0, 0.34, 0]);
        break;
      case 'artifact':
        addPart(g, new THREE.OctahedronGeometry(0.18, 0), glowMat, [0, 0.28, 0]);
        addPart(g, new THREE.TorusGeometry(0.26, 0.02, 8, 24), this.shared.gold, [0, 0.28, 0], [0.5, 0.2, 0]);
        break;
      case 'watch':
      case 'coin_box':
        addPart(g, new THREE.CylinderGeometry(0.14, 0.14, 0.06, 16), this.shared.gold, [0, 0.12, 0], [Math.PI / 2, 0, 0]);
        addPart(g, new THREE.CylinderGeometry(0.11, 0.11, 0.07, 16), this.shared.porcelain, [0, 0.12, 0], [Math.PI / 2, 0, 0]);
        break;
      case 'necklace':
      case 'brooch':
        addPart(g, new THREE.TorusGeometry(0.15, 0.025, 10, 18), this.shared.porcelain, [0, 0.12, 0], [Math.PI / 2.2, 0, 0]);
        addPart(g, new THREE.OctahedronGeometry(0.06, 0), glowMat, [0, 0.08, 0.16]);
        break;
      case 'painting_large':
        addPart(g, new THREE.BoxGeometry(0.48, 0.36, 0.05), this.shared.gold, [0, 0.22, 0]);
        addPart(g, new THREE.PlaneGeometry(0.38, 0.28), new THREE.MeshStandardMaterial({ map: this.mats.getPaintingTexture(1), roughness: 0.5 }), [0, 0.22, 0.03]);
        break;
      case 'vintage_radio':
        addPart(g, new THREE.BoxGeometry(0.38, 0.26, 0.2), this.shared.woodMid, [0, 0.13, 0]);
        addPart(g, new THREE.BoxGeometry(0.18, 0.16, 0.02), this.shared.fabricCream, [-0.07, 0.14, 0.105]);
        addPart(g, new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10), this.shared.brass, [0.11, 0.16, 0.11], [Math.PI / 2, 0, 0]);
        break;
      case 'teacup':
        addPart(g, new THREE.CylinderGeometry(0.15, 0.1, 0.03, 14), this.shared.porcelain, [0, 0.02, 0]);
        addPart(g, new THREE.CylinderGeometry(0.1, 0.07, 0.12, 14), this.shared.porcelain, [0, 0.09, 0]);
        addPart(g, new THREE.TorusGeometry(0.04, 0.012, 6, 12), this.shared.brass, [0.11, 0.09, 0]);
        break;
      case 'diary_locked':
      case 'old_book':
        addPart(g, new THREE.BoxGeometry(0.26, 0.08, 0.34), new THREE.MeshStandardMaterial({ color: 0x6b2626, roughness: 0.72 }), [0, 0.05, 0]);
        addPart(g, new THREE.BoxGeometry(0.05, 0.09, 0.08), this.shared.gold, [0.13, 0.05, 0]);
        break;
      default:
        addPart(g, new THREE.BoxGeometry(0.24, 0.1, 0.14), this.shared.iron, [0, 0.05, 0]);
        addPart(g, new THREE.SphereGeometry(0.03, 8, 8), glowMat, [0, 0.12, 0.03]);
        break;
    }

    // Subtle glowing rarity halo base ring
    const ring = addPart(
      g,
      new THREE.RingGeometry(0.22, 0.27, 24),
      new THREE.MeshBasicMaterial({ color: rarityHex, side: THREE.DoubleSide, transparent: true, opacity: 0.75 }),
      [0, 0.02, 0],
      [-Math.PI / 2, 0, 0],
      false,
      false
    );
    ring.name = 'rarityRing';
    return g;
  }

  createCeilingLamp() {
    const g = new THREE.Group();
    addPart(g, new THREE.CylinderGeometry(0.03, 0.03, 0.34, 8), this.shared.brass, [0, -0.17, 0], [0, 0, 0], false);
    addPart(g, new THREE.CylinderGeometry(0.14, 0.28, 0.18, 12, 1, true), this.shared.brass, [0, -0.36, 0], [0, 0, 0], false);
    addPart(g, new THREE.SphereGeometry(0.09, 10, 8), this.shared.lampGlow, [0, -0.4, 0], [0, 0, 0], false);
    return g;
  }
}
