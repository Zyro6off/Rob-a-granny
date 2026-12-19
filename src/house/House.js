import * as THREE from 'three';
import { EventEmitter } from '../utils/helpers.js';
import { GAME_CONFIG, LOOT_TABLE } from '../utils/constants.js';
import { ProceduralMaterials } from '../core/ProceduralMaterials.js';
import { ModelFactory } from '../core/ModelFactory.js';

const WALL_H = 3.2;
const WALL_T = 0.22;
const DOOR_W = 1.55;
const DOOR_H = 2.35;

export class House extends EventEmitter {
  constructor(assetManager, audioManager, config = {}, maxAnisotropy = 4) {
    super();
    this.assetManager = assetManager;
    this.audioManager = audioManager;
    this.config = config || GAME_CONFIG.HOUSES[0];
    this.mats = new ProceduralMaterials(maxAnisotropy);
    this.factory = new ModelFactory(this.mats);

    this.houseGroup = new THREE.Group();
    this.rooms = [];
    this.doors = [];
    this.secretDoors = [];
    this.interactables = [];
    this.lootSpots = [];
    this.breakableVases = [];
    this.hidingSpots = [];
    this.colliders = []; // Axis-aligned { minX, maxX, minY, maxY, minZ, maxZ, ref?, door? }
    this.collisionObjects = [];
    this.stairs = [];
    this.lights = [];
    this.windowPanes = [];
    this.pendulums = [];
    this.navNodes = [];
    this.navEdges = [];
    this.timeOfDay = this.config.timeOfDay || 'EVENING';
    this.flickerLights = [];
    this.extractionBeacon = null;

    this.generateHouse();
    this.setTimeOfDay(this.timeOfDay);
  }

  _addBoxCollider(minX, maxX, minY, maxY, minZ, maxZ, extra = {}) {
    const col = { minX, maxX, minY, maxY, minZ, maxZ, active: true, ...extra };
    this.colliders.push(col);
    return col;
  }

  _addSolidMesh(mesh, minY = null, maxY = null) {
    this.houseGroup.add(mesh);
    this.collisionObjects.push(mesh);
    const box = new THREE.Box3().setFromObject(mesh);
    this._addBoxCollider(
      box.min.x, box.max.x,
      minY !== null ? minY : box.min.y,
      maxY !== null ? maxY : box.max.y,
      box.min.z, box.max.z,
      { ref: mesh }
    );
  }

  _createWallSegment(x1, z1, x2, z2, yBase, height, mat, addCol = true, castShadow = true) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.sqrt(dx * dx + dz * dz);
    if (len < 0.05) return null;
    const isHorizontal = Math.abs(dx) >= Math.abs(dz);
    const w = isHorizontal ? len : WALL_T;
    const d = isHorizontal ? WALL_T : len;
    const geo = new THREE.BoxGeometry(w, height, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set((x1 + x2) / 2, yBase + height / 2, (z1 + z2) / 2);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    this.houseGroup.add(mesh);
    if (addCol) {
      this.collisionObjects.push(mesh);
      this._addBoxCollider(
        mesh.position.x - w / 2,
        mesh.position.x + w / 2,
        yBase,
        yBase + height,
        mesh.position.z - d / 2,
        mesh.position.z + d / 2
      );
    }
    return mesh;
  }

  // Build a straight wall with real doorway & window cutouts (openings: [{ t: center offset from start, width, bottom, top, isWindow }])
  _buildWallWithOpenings(x1, z1, x2, z2, yBase, height, mat, openings = [], castShadow = true) {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.sqrt(dx * dx + dz * dz);
    const ux = dx / len;
    const uz = dz / len;

    const sorted = [...openings].sort((a, b) => a.t - b.t);
    let cursor = 0;

    for (const op of sorted) {
      const start = Math.max(cursor, op.t - op.width / 2);
      const end = Math.min(len, op.t + op.width / 2);
      if (start > cursor + 0.04) {
        this._createWallSegment(
          x1 + ux * cursor, z1 + uz * cursor,
          x1 + ux * start, z1 + uz * start,
          yBase, height, mat, true, castShadow
        );
      }
      // Bottom sill (windows)
      if (op.bottom > 0.04) {
        this._createWallSegment(
          x1 + ux * start, z1 + uz * start,
          x1 + ux * end, z1 + uz * end,
          yBase, op.bottom, mat, true, castShadow
        );
      }
      // Top header lintel
      if (op.top < height - 0.04) {
        this._createWallSegment(
          x1 + ux * start, z1 + uz * start,
          x1 + ux * end, z1 + uz * end,
          yBase + op.top, height - op.top, mat, true, castShadow
        );
      }
      // Window glass pane + frame trim
      if (op.isWindow) {
        const cx = x1 + ux * ((start + end) / 2);
        const cz = z1 + uz * ((start + end) / 2);
        const isH = Math.abs(dx) >= Math.abs(dz);
        const paneMat = new THREE.MeshStandardMaterial({
          color: 0xffe4b3,
          emissive: 0xffc670,
          emissiveIntensity: 0.65,
          transparent: true,
          opacity: 0.42,
          roughness: 0.1,
          metalness: 0.6,
          side: THREE.DoubleSide,
        });
        const pane = new THREE.Mesh(
          new THREE.PlaneGeometry(op.width - 0.08, op.top - op.bottom - 0.08),
          paneMat
        );
        pane.position.set(cx, yBase + (op.bottom + op.top) / 2, cz);
        if (!isH) pane.rotation.y = Math.PI / 2;
        this.houseGroup.add(pane);
        this.windowPanes.push(paneMat);

        // Cross mullions
        const trimMat = this.factory.shared.woodDark;
        const barV = new THREE.Mesh(new THREE.BoxGeometry(0.06, op.top - op.bottom, 0.08), trimMat);
        barV.position.set(cx, yBase + (op.bottom + op.top) / 2, cz);
        const barH = new THREE.Mesh(new THREE.BoxGeometry(op.width, 0.06, 0.08), trimMat);
        barH.position.set(cx, yBase + (op.bottom + op.top) / 2, cz);
        if (!isH) {
          barV.rotation.y = Math.PI / 2;
          barH.rotation.y = Math.PI / 2;
        }
        this.houseGroup.add(barV, barH);
      }
      cursor = end;
    }

    if (cursor < len - 0.04) {
      this._createWallSegment(
        x1 + ux * cursor, z1 + uz * cursor,
        x2, z2,
        yBase, height, mat, true, castShadow
      );
    }
  }

  _addFloorSlab(x, z, w, d, y, mat, thickness = 0.16) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, thickness, d), mat);
    mesh.position.set(x, y - thickness / 2, z);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    this.houseGroup.add(mesh);
    return mesh;
  }

  generateHouse() {
    this._defineRooms();
    this._buildMaterials();
    this._buildExteriorWorld();
    this._buildGroundFloor();
    this._buildGarageAndSecret();
    this._buildUpperAttic();
    this._buildBasement();
    this._buildStaircases();
    this._buildDoors();
    this._buildRoof();
    this._populateFurniture();
    this._populateLoot();
    this._populateDecorAndHazards();
    this._buildLighting();
    this._buildNavGraph();
  }

  _defineRooms() {
    const floorDefs = [
      { id: 'entrance', name: 'Entrée', x: -2.5, z: 1.5, w: 5.0, d: 5.5, floor: 0, type: 'entrance' },
      { id: 'livingroom', name: 'Salon', x: -8.0, z: 1.5, w: 5.5, d: 5.5, floor: 0, type: 'livingroom' },
      { id: 'bathroom', name: 'Salle de bain', x: 2.5, z: 1.5, w: 3.4, d: 5.5, floor: 0, type: 'bathroom' },
      { id: 'kitchen', name: 'Cuisine', x: -8.0, z: -7.0, w: 5.5, d: 8.5, floor: 0, type: 'kitchen' },
      { id: 'diningroom', name: 'Salle à manger', x: -2.5, z: -7.0, w: 5.0, d: 8.5, floor: 0, type: 'diningroom' },
      { id: 'bedroom', name: 'Chambre de Mamie', x: 2.5, z: -7.0, w: 5.5, d: 8.5, floor: 0, type: 'bedroom' },
      { id: 'garage', name: 'Garage', x: -13.5, z: -7.0, w: 5.5, d: 7.5, floor: 0, type: 'garage' },
      { id: 'secret_room', name: 'Pièce Secrète', x: -12.0, z: 1.5, w: 4.0, d: 5.0, floor: 0, type: 'secret' },
      { id: 'attic', name: 'Grenier', x: -7.5, z: -6.5, w: 15.0, d: 13.0, floor: 1, type: 'attic' },
      { id: 'basement', name: 'Cave', x: -13.0, z: -6.8, w: 14.5, d: 6.3, floor: -1, type: 'basement' },
      { id: 'garden', name: 'Jardin', x: -15.0, z: 7.0, w: 30.0, d: 12.0, floor: 0, type: 'garden' },
    ];
    this.rooms = floorDefs.map((d) => ({
      data: d,
      center: new THREE.Vector3(d.x + d.w / 2, d.floor * WALL_H, d.z + d.d / 2),
      bounds: {
        min: new THREE.Vector3(d.x, d.floor * WALL_H - 0.5, d.z),
        max: new THREE.Vector3(d.x + d.w, d.floor * WALL_H + WALL_H, d.z + d.d),
      },
    }));
    this.entranceRoom = this.rooms.find((r) => r.data.id === 'entrance');
    this.livingroom = this.rooms.find((r) => r.data.id === 'livingroom');
    this.bedroom = this.rooms.find((r) => r.data.id === 'bedroom');
    this.kitchen = this.rooms.find((r) => r.data.id === 'kitchen');
    this.diningroom = this.rooms.find((r) => r.data.id === 'diningroom');
    this.bathroom = this.rooms.find((r) => r.data.id === 'bathroom');
    this.garage = this.rooms.find((r) => r.data.id === 'garage');
    this.secretRoom = this.rooms.find((r) => r.data.id === 'secret_room');
    this.attic = this.rooms.find((r) => r.data.id === 'attic');
    this.basement = this.rooms.find((r) => r.data.id === 'basement');
    this.garden = this.rooms.find((r) => r.data.id === 'garden');
  }

  _buildMaterials() {
    const c = this.config;
    this.wallMat = new THREE.MeshStandardMaterial({
      map: this.mats.getWallpaper(c.wallColor || '#e9dfc9', c.wallPattern || 'striped', 2, 1),
      roughness: 0.88,
      metalness: 0.02,
    });
    this.extWallMat = new THREE.MeshStandardMaterial({
      map: this.mats.getBrickTexture(c.exteriorColor || '#d9cdb3', 3, 2),
      roughness: 0.86,
      metalness: 0.02,
    });
    this.woodFloorMat = new THREE.MeshStandardMaterial({
      map: this.mats.getWoodPlanks(c.floorColor || '#6d4728', 3, 3),
      roughness: 0.62,
      metalness: 0.04,
    });
    this.kitchenTileMat = new THREE.MeshStandardMaterial({
      map: this.mats.getCheckerTiles('#ede6d6', '#3c434d', 3, 4),
      roughness: 0.34,
      metalness: 0.08,
    });
    this.bathTileMat = new THREE.MeshStandardMaterial({
      map: this.mats.getCheckerTiles('#dce9ea', '#89b0b4', 3, 3),
      roughness: 0.25,
      metalness: 0.1,
    });
    this.concreteMat = new THREE.MeshStandardMaterial({
      map: this.mats.getConcrete('#5c616a', 3, 3),
      roughness: 0.92,
      metalness: 0.02,
    });
    this.basementWallMat = new THREE.MeshStandardMaterial({
      map: this.mats.getBrickTexture('#585452', 3, 2),
      roughness: 0.95,
      metalness: 0.02,
    });
    this.roofMat = new THREE.MeshStandardMaterial({
      map: this.mats.getRoofShingles(c.roofColor || '#5c382a', 5, 3),
      roughness: 0.84,
      metalness: 0.05,
    });
    this.ceilingMat = new THREE.MeshStandardMaterial({
      color: 0xf0eadb,
      roughness: 0.95,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    this.accentMat = new THREE.MeshStandardMaterial({
      color: c.accentColor || '#7a4b32',
      roughness: 0.6,
      metalness: 0.08,
    });
  }

  _buildExteriorWorld() {
    // Expansive grass ground plane extending into fog
    const lawn = new THREE.Mesh(
      new THREE.PlaneGeometry(110, 110),
      new THREE.MeshStandardMaterial({ map: this.mats.getGrassTexture(22, 22), roughness: 0.94 })
    );
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.y = -0.05;
    lawn.receiveShadow = true;
    this.houseGroup.add(lawn);

    // Stone driveway & front porch path leading to the Escape Van
    const pathMat = new THREE.MeshStandardMaterial({ map: this.mats.getConcrete('#7a7d82', 2, 4), roughness: 0.9 });
    const driveway = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.06, 12.5), pathMat);
    driveway.position.set(0, -0.02, 13.0);
    driveway.receiveShadow = true;
    this.houseGroup.add(driveway);

    // Garage driveway extension
    const gDrive = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.06, 11.5), pathMat);
    gDrive.position.set(-10.8, -0.02, 6.4);
    gDrive.receiveShadow = true;
    this.houseGroup.add(gDrive);

    // Front porch deck & awning
    const porch = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.14, 2.2), this.factory.shared.woodMid);
    porch.position.set(0, 0.0, 8.0);
    porch.receiveShadow = true;
    this.houseGroup.add(porch);
    const awning = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.14, 2.4), this.roofMat);
    awning.position.set(0, 2.75, 8.1);
    awning.rotation.x = 0.12;
    awning.castShadow = true;
    this.houseGroup.add(awning);
    [-2.7, 2.7].forEach((px) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.7, 0.16), this.factory.shared.fabricCream);
      post.position.set(px, 1.35, 8.95);
      post.castShadow = true;
      this.houseGroup.add(post);
    });

    // Backyard wooden deck
    const backDeck = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.12, 2.4), this.factory.shared.woodMid);
    backDeck.position.set(0, -0.01, -8.2);
    backDeck.receiveShadow = true;
    this.houseGroup.add(backDeck);

    // Perimeter wooden fence (with front driveway opening for escape!)
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.88 });
    const buildFence = (x1, z1, x2, z2) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.sqrt(dx * dx + dz * dz);
      const isH = Math.abs(dx) >= Math.abs(dz);
      const w = isH ? len : 0.16;
      const d = isH ? 0.16 : len;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 1.15, d), fenceMat);
      rail.position.set((x1 + x2) / 2, 0.57, (z1 + z2) / 2);
      rail.castShadow = true;
      rail.receiveShadow = true;
      this.houseGroup.add(rail);
      this._addBoxCollider(
        rail.position.x - w / 2, rail.position.x + w / 2,
        0, 1.5,
        rail.position.z - d / 2, rail.position.z + d / 2
      );
    };
    buildFence(-17.5, -13.5, 14.5, -13.5);
    buildFence(-17.5, -13.5, -17.5, 19.0);
    buildFence(14.5, -13.5, 14.5, 19.0);
    buildFence(-17.5, 19.0, -3.2, 19.0);
    buildFence(3.2, 19.0, 14.5, 19.0);

    // Escape Van parked outside in the driveway
    const van = this.factory.createEscapeVan();
    van.position.set(0, 0, 15.8);
    van.rotation.y = Math.PI / 2;
    this.houseGroup.add(van);
    this.extractionBeacon = van.getObjectByName('extractionBeacon');

    // Extraction zone glowing ground ring near the front/side of the van
    const exRing = new THREE.Mesh(
      new THREE.RingGeometry(1.7, 2.0, 32),
      new THREE.MeshBasicMaterial({ color: 0x35d07f, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
    );
    exRing.rotation.x = -Math.PI / 2;
    exRing.position.set(0, 0.03, 13.0);
    exRing.name = 'extractionZoneRing';
    this.houseGroup.add(exRing);

    // Garden lanterns lighting the path
    [[-2.5, 10.6], [2.5, 10.6], [-2.5, 16.0], [2.5, 16.0]].forEach(([lx, lz]) => {
      const lamp = this.factory.createGardenLantern();
      lamp.position.set(lx, 0, lz);
      this.houseGroup.add(lamp);
    });

    // Trees & bushes surrounding the property (natural horizon framing)
    const treePositions = [
      [-14.5, 13.5, 1.15], [10.5, 13.5, 1.25], [12.0, 3.0, 1.1], [11.8, -8.0, 1.3],
      [-15.2, -10.2, 1.15], [4.5, -11.5, 1.05], [-6.5, -11.2, 1.2], [-22, 6, 1.6],
      [20, 4, 1.7], [18, -14, 1.5], [-21, -16, 1.5], [12, 24, 1.5], [-14, 24, 1.4],
    ];
    treePositions.forEach(([tx, tz, s]) => {
      const tree = this.factory.createTree(s);
      tree.position.set(tx, 0, tz);
      this.houseGroup.add(tree);
    });

    const bushPositions = [
      [-5.5, 9.2, 1.0], [5.5, 9.2, 1.1], [9.5, 0.5, 0.9], [-14.2, 4.5, 1.0], [7.2, -9.8, 1.0],
    ];
    bushPositions.forEach(([bx, bz, s]) => {
      const bush = this.factory.createBush(s);
      bush.position.set(bx, 0, bz);
      this.houseGroup.add(bush);
    });
  }

  _buildGroundFloor() {
    // Ground floor slabs (distinct materials per room!)
    this._addFloorSlab(0, 4.25, 5.0, 5.5, 0, this.woodFloorMat);       // Entrée
    this._addFloorSlab(-5.25, 4.25, 5.5, 5.5, 0, this.woodFloorMat);   // Salon
    this._addFloorSlab(4.2, 4.25, 3.4, 5.5, 0, this.bathTileMat);      // Salle de bain
    this._addFloorSlab(-5.25, -2.75, 5.5, 8.5, 0, this.kitchenTileMat);// Cuisine
    this._addFloorSlab(0, -2.75, 5.0, 8.5, 0, this.woodFloorMat);      // Salle à manger
    this._addFloorSlab(5.25, -2.75, 5.5, 8.5, 0, this.woodFloorMat);   // Chambre de Mamie
    this._addFloorSlab(6.95, 4.25, 2.1, 5.5, 0, this.woodFloorMat);    // Stairwell base

    // Exterior walls with real doors & windows
    // Front wall (Z = +7.0)
    this._buildWallWithOpenings(-8.0, 7.0, 8.0, 7.0, 0, WALL_H, this.extWallMat, [
      { t: 2.8, width: 1.9, bottom: 0.95, top: 2.25, isWindow: true },   // Salon window
      { t: 8.0, width: 1.75, bottom: 0, top: DOOR_H },                   // Front door (X=0)
      { t: 12.2, width: 1.5, bottom: 1.1, top: 2.25, isWindow: true },   // Bathroom frosted window
    ]);
    // Back wall (Z = -7.0)
    this._buildWallWithOpenings(-8.0, -7.0, 8.0, -7.0, 0, WALL_H, this.extWallMat, [
      { t: 2.8, width: 1.8, bottom: 1.0, top: 2.25, isWindow: true },    // Kitchen window
      { t: 8.0, width: 1.65, bottom: 0, top: DOOR_H },                   // Back patio door (X=0)
      { t: 13.2, width: 1.9, bottom: 0.95, top: 2.25, isWindow: true },  // Bedroom window
    ]);
    // East wall (X = +8.0)
    this._buildWallWithOpenings(8.0, -7.0, 8.0, 7.0, 0, WALL_H, this.extWallMat, [
      { t: 4.0, width: 1.8, bottom: 0.95, top: 2.25, isWindow: true },
      { t: 10.6, width: 1.8, bottom: 0.95, top: 2.25, isWindow: true },
    ]);
    // West main house wall (X = -8.0): openings to Garage (Z=-3.0) and Secret Room (Z=+4.0)
    this._buildWallWithOpenings(-8.0, -7.0, -8.0, 7.0, 0, WALL_H, this.wallMat, [
      { t: 4.0, width: DOOR_W, bottom: 0, top: DOOR_H },   // Kitchen <-> Garage (Z=-3.0)
      { t: 11.0, width: 1.6, bottom: 0, top: DOOR_H },     // Salon <-> Secret Room (Z=+4.0)
    ]);

    // Interior dividing walls with crisp open doorways
    // Z = +1.5 wall (separating front rooms from back rooms)
    this._buildWallWithOpenings(-8.0, 1.5, 8.0, 1.5, 0, WALL_H, this.wallMat, [
      { t: 2.75, width: DOOR_W, bottom: 0, top: DOOR_H },   // Salon <-> Kitchen (X=-5.25)
      { t: 8.0, width: 2.2, bottom: 0, top: 2.55 },         // Entrée <-> Dining wide archway (X=0)
      { t: 14.95, width: 1.8, bottom: 0, top: 2.65 },       // Chambre <-> Attic Staircase (X=+6.95)
    ]);
    // X = -2.5 wall (separating west rooms from center)
    this._buildWallWithOpenings(-2.5, -7.0, -2.5, 7.0, 0, WALL_H, this.wallMat, [
      { t: 4.5, width: DOOR_W, bottom: 0, top: DOOR_H },    // Dining <-> Kitchen (Z=-2.5)
      { t: 11.2, width: DOOR_W, bottom: 0, top: DOOR_H },   // Entrée <-> Salon (Z=+4.2)
    ]);
    // X = +2.5 wall (separating center from east rooms)
    this._buildWallWithOpenings(2.5, -7.0, 2.5, 7.0, 0, WALL_H, this.wallMat, [
      { t: 4.5, width: DOOR_W, bottom: 0, top: DOOR_H },    // Dining <-> Bedroom (Z=-2.5)
      { t: 11.2, width: DOOR_W, bottom: 0, top: DOOR_H },   // Entrée <-> Bathroom (Z=+4.2)
    ]);
    // X = +5.9 wall (separating Bathroom from Attic Stairwell)
    this._createWallSegment(5.9, 1.5, 5.9, 7.0, 0, WALL_H, this.wallMat, true);
  }

  _buildGarageAndSecret() {
    // Garage floor (leave cutout for basement stairs at X:-13.2..-11.3, Z:-5.7..-0.5)
    this._addFloorSlab(-9.65, -3.25, 3.3, 7.5, 0, this.concreteMat);   // East side of garage
    this._addFloorSlab(-12.4, 0.0, 2.2, 1.0, 0, this.concreteMat);     // Front landing above stairs
    this._addFloorSlab(-12.4, -6.35, 2.2, 1.3, 0, this.concreteMat);   // Back landing

    // Garage exterior walls
    this._buildWallWithOpenings(-13.5, -7.0, -13.5, 0.5, 0, WALL_H, this.concreteMat, []);
    this._buildWallWithOpenings(-13.5, -7.0, -8.0, -7.0, 0, WALL_H, this.concreteMat, []);
    this._buildWallWithOpenings(-13.5, 0.5, -8.0, 0.5, 0, WALL_H, this.extWallMat, [
      { t: 3.1, width: 1.65, bottom: 0, top: DOOR_H }, // Side exit to driveway/garden
    ]);
    // Garage ceiling
    this._addFloorSlab(-10.75, -3.25, 5.5, 7.5, WALL_H, this.concreteMat);

    // Secret room behind sliding bookshelf in Salon
    const secretFloorMat = new THREE.MeshStandardMaterial({
      map: this.mats.getRugTexture('#4b2c4e', '#e5b34f'),
      roughness: 0.8,
    });
    this._addFloorSlab(-10.0, 4.0, 4.0, 5.0, 0, secretFloorMat);
    this._createWallSegment(-12.0, 1.5, -12.0, 6.5, 0, WALL_H, this.accentMat);
    this._createWallSegment(-12.0, 1.5, -8.0, 1.5, 0, WALL_H, this.accentMat);
    this._createWallSegment(-12.0, 6.5, -8.0, 6.5, 0, WALL_H, this.accentMat);
    this._addFloorSlab(-10.0, 4.0, 4.0, 5.0, WALL_H, this.accentMat);

    // Interactive sliding bookshelf concealing Secret Room (X = -8.0, Z = +4.0)
    const shelfGroup = new THREE.Group();
    const shelf = this.factory.createBookshelf(1.68);
    shelf.rotation.y = Math.PI / 2;
    shelfGroup.add(shelf);
    shelfGroup.position.set(-8.0, 0, 4.0);
    shelfGroup.userData = { interactable: true, isSecretDoor: true, label: 'Bibliothèque suspecte [E]' };
    this.houseGroup.add(shelfGroup);
    const col = this._addBoxCollider(-8.22, -7.78, 0, 2.2, 3.15, 4.85);
    const secretObj = {
      group: shelfGroup,
      collider: col,
      isOpen: false,
      closedZ: 4.0,
      openZ: 5.75,
      currentZ: 4.0,
      toggle: () => {
        secretObj.isOpen = !secretObj.isOpen;
        col.active = !secretObj.isOpen;
        if (this.audioManager) {
          this.audioManager.playProceduralSound('creak', shelfGroup.position, { volume: 0.8 });
        }
        this.emit('secretDoorOpened', secretObj.isOpen);
      },
      update: (dt) => {
        const target = secretObj.isOpen ? secretObj.openZ : secretObj.closedZ;
        secretObj.currentZ = THREE.MathUtils.lerp(secretObj.currentZ, target, Math.min(1, dt * 4));
        shelfGroup.position.z = secretObj.currentZ;
      },
    };
    this.secretDoors.push(secretObj);
    this.interactables.push(shelfGroup);
  }

  _buildUpperAttic() {
    // Attic floor at Y = WALL_H (leaving cutout at X:5.9..8.0, Z:1.5..6.8 for the staircase)
    this._addFloorSlab(-1.05, 0, 13.9, 14.0, WALL_H, this.woodFloorMat);
    this._addFloorSlab(6.95, -2.75, 2.1, 8.5, WALL_H, this.woodFloorMat);

    // Attic knee walls
    const atticH = 2.6;
    this._buildWallWithOpenings(-8.0, 7.0, 8.0, 7.0, WALL_H, atticH, this.extWallMat, [
      { t: 8.0, width: 1.6, bottom: 0.8, top: 2.0, isWindow: true },
    ], false);
    this._buildWallWithOpenings(-8.0, -7.0, 8.0, -7.0, WALL_H, atticH, this.extWallMat, [
      { t: 8.0, width: 1.6, bottom: 0.8, top: 2.0, isWindow: true },
    ], false);
    this._buildWallWithOpenings(-8.0, -7.0, -8.0, 7.0, WALL_H, atticH, this.wallMat, [], false);
    this._buildWallWithOpenings(8.0, -7.0, 8.0, 7.0, WALL_H, atticH, this.wallMat, [], false);

    // Safety railing around stair cutout in attic
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.95, 5.2), this.factory.shared.woodDark);
    rail.position.set(5.85, WALL_H + 0.48, 4.1);
    this.houseGroup.add(rail);
    this._addBoxCollider(5.75, 5.95, WALL_H, WALL_H + 1.0, 1.5, 6.4);
  }

  _buildBasement() {
    const by = -3.0;
    this._addFloorSlab(-5.75, -3.65, 15.5, 6.7, by, this.concreteMat);
    this._createWallSegment(-13.5, -7.0, 2.0, -7.0, by, 3.0, this.basementWallMat, true, false);
    this._createWallSegment(-13.5, -0.3, 2.0, -0.3, by, 3.0, this.basementWallMat, true, false);
    this._createWallSegment(-13.5, -7.0, -13.5, -0.3, by, 3.0, this.basementWallMat, true, false);
    this._createWallSegment(2.0, -7.0, 2.0, -0.3, by, 3.0, this.basementWallMat, true, false);
    // Low basement beam accent
    for (let bx = -10; bx <= 0; bx += 5) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 6.6), this.factory.shared.woodDark);
      beam.position.set(bx, by + 2.86, -3.65);
      this.houseGroup.add(beam);
    }
  }

  _buildStaircases() {
    const addStair = (minX, maxX, zStart, yStart, zEnd, yEnd, steps = 14) => {
      this.stairs.push({ minX, maxX, zStart, yStart, zEnd, yEnd });
      const w = maxX - minX;
      const cx = (minX + maxX) / 2;
      const totalZ = zEnd - zStart;
      const totalY = yEnd - yStart;
      const stepD = Math.abs(totalZ) / steps;
      const stepH = Math.abs(totalY) / steps;
      const stepMat = this.factory.shared.woodMid;
      for (let i = 0; i < steps; i++) {
        const t = (i + 0.5) / steps;
        const sz = zStart + totalZ * t;
        const sy = yStart + totalY * t;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, stepH, stepD * 1.08), stepMat);
        mesh.position.set(cx, sy - stepH * 0.2, sz);
        mesh.receiveShadow = true;
        mesh.castShadow = true;
        this.houseGroup.add(mesh);
      }
      // Subtle handrail
      const len = Math.sqrt(totalZ * totalZ + totalY * totalY);
      const angle = Math.atan2(totalY, Math.abs(totalZ)) * (totalZ > 0 ? -1 : 1);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, len), this.factory.shared.woodDark);
      rail.position.set(minX + 0.08, (yStart + yEnd) / 2 + 0.9, (zStart + zEnd) / 2);
      rail.rotation.x = angle;
      this.houseGroup.add(rail);
    };

    // Staircase UP to Grenier (inside East corridor X: 5.95..7.9, Z: 1.6 -> 6.6, Y: 0 -> 3.2)
    addStair(6.0, 7.85, 1.7, 0.0, 6.45, WALL_H, 14);
    // Staircase DOWN to Cave (inside Garage west bay X: -13.1..-11.4, Z: -0.5 -> -5.7, Y: 0 -> -3.0)
    addStair(-13.1, -11.4, -0.5, 0.0, -5.7, -3.0, 14);
  }

  _buildDoors() {
    const doorConfigs = [
      { id: 'front', x: 0, z: 7.0, rot: 0, label: 'Porte d’entrée [E]' },
      { id: 'back', x: 0, z: -7.0, rot: 0, label: 'Porte du jardin [E]' },
      { id: 'salon_hall', x: -2.5, z: 4.2, rot: Math.PI / 2, label: 'Porte du salon [E]' },
      { id: 'bath_hall', x: 2.5, z: 4.2, rot: Math.PI / 2, label: 'Porte salle de bain [E]' },
      { id: 'salon_kitchen', x: -5.25, z: 1.5, rot: 0, label: 'Porte de la cuisine [E]' },
      { id: 'kitchen_dining', x: -2.5, z: -2.5, rot: Math.PI / 2, label: 'Porte salle à manger [E]' },
      { id: 'dining_bed', x: 2.5, z: -2.5, rot: Math.PI / 2, label: 'Porte de Mamie [E]' },
      { id: 'kitchen_garage', x: -8.0, z: -3.0, rot: Math.PI / 2, label: 'Porte du garage [E]' },
      { id: 'garage_ext', x: -10.4, z: 0.5, rot: 0, label: 'Sortie garage [E]' },
    ];

    doorConfigs.forEach((cfg) => {
      const group = new THREE.Group();
      group.position.set(cfg.x, 0, cfg.z);
      group.rotation.y = cfg.rot;

      // Hinge pivot on the left jamb
      const pivot = new THREE.Group();
      pivot.position.set(-DOOR_W / 2 + 0.05, 0, 0);
      const leaf = new THREE.Mesh(
        new THREE.BoxGeometry(DOOR_W - 0.12, DOOR_H - 0.08, 0.09),
        new THREE.MeshStandardMaterial({ color: cfg.id === 'front' ? 0x6b2f26 : 0x7b5230, roughness: 0.55 })
      );
      leaf.position.set((DOOR_W - 0.12) / 2, (DOOR_H - 0.08) / 2, 0);
      leaf.castShadow = true;
      leaf.receiveShadow = true;
      pivot.add(leaf);

      // Decorative recessed panel + brass doorknob
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), this.factory.shared.brass);
      knob.position.set(DOOR_W - 0.28, 1.02, 0.08);
      pivot.add(knob);
      const knobBack = knob.clone();
      knobBack.position.z = -0.08;
      pivot.add(knobBack);

      group.add(pivot);
      group.userData = { interactable: true, isDoor: true, doorId: cfg.id, label: cfg.label };
      this.houseGroup.add(group);
      this.interactables.push(group);

      // Slight door collision when closed
      const isH = cfg.rot === 0;
      const col = this._addBoxCollider(
        cfg.x - (isH ? DOOR_W / 2 : 0.12),
        cfg.x + (isH ? DOOR_W / 2 : 0.12),
        0,
        DOOR_H,
        cfg.z - (isH ? 0.12 : DOOR_W / 2),
        cfg.z + (isH ? 0.12 : DOOR_W / 2)
      );

      // Front door starts slightly ajar as a welcoming visual cue
      const startsOpen = cfg.id === 'front';
      col.active = !startsOpen;

      const audio = this.audioManager;
      const doorObj = {
        id: cfg.id,
        group,
        pivot,
        collider: col,
        isOpen: startsOpen,
        currentAngle: startsOpen ? -Math.PI * 0.42 : 0,
        targetAngle: startsOpen ? -Math.PI * 0.42 : 0,
        toggle() {
          this.isOpen = !this.isOpen;
          this.targetAngle = this.isOpen ? -Math.PI * 0.48 : 0;
          this.collider.active = !this.isOpen;
          if (audio) audio.playProceduralSound('door', this.group.position, { volume: 0.65 });
        },
        update(dt) {
          this.currentAngle = THREE.MathUtils.lerp(this.currentAngle, this.targetAngle, Math.min(1, dt * 8));
          this.pivot.rotation.y = this.currentAngle;
        },
      };
      this.doors.push(doorObj);
    });
  }

  _buildRoof() {
    const roofGroup = new THREE.Group();
    const slopeGeo = new THREE.BoxGeometry(17.6, 0.28, 9.6);
    const frontSlope = new THREE.Mesh(slopeGeo, this.roofMat);
    frontSlope.position.set(0, WALL_H + 3.65, 3.85);
    frontSlope.rotation.x = 0.46;
    frontSlope.castShadow = true;
    roofGroup.add(frontSlope);

    const backSlope = new THREE.Mesh(slopeGeo, this.roofMat);
    backSlope.position.set(0, WALL_H + 3.65, -3.85);
    backSlope.rotation.x = -0.46;
    backSlope.castShadow = true;
    roofGroup.add(backSlope);

    // Chimney
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.8, 1.15), this.extWallMat);
    chimney.position.set(-4.5, WALL_H + 4.9, -2.5);
    chimney.castShadow = true;
    roofGroup.add(chimney);

    this.houseGroup.add(roofGroup);
  }

  _place(mesh, x, y, z, rotY = 0, solid = true) {
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    if (solid) this._addSolidMesh(mesh);
    else this.houseGroup.add(mesh);
    return mesh;
  }

  _populateFurniture() {
    // ENTRÉE
    const clock = this.factory.createGrandfatherClock();
    this._place(clock, -1.85, 0, 2.25, 0, true);
    const pend = clock.getObjectByName('pendulum');
    if (pend) this.pendulums.push(pend);
    this._place(this.factory.createPlant(), 1.85, 0, 6.2, 0, true);
    this._place(this.factory.createFramedPainting(1), -2.32, 1.75, 5.4, Math.PI / 2, false);
    const hallRug = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.8), new THREE.MeshStandardMaterial({ map: this.mats.getRugTexture('#6e2525', '#d4a64a'), roughness: 0.9 }));
    hallRug.rotation.x = -Math.PI / 2;
    hallRug.position.set(0, 0.02, 4.3);
    hallRug.receiveShadow = true;
    this.houseGroup.add(hallRug);

    // SALON
    this._place(this.factory.createSofa(0x7c2d2d), -5.4, 0, 5.6, Math.PI, true);
    this._place(this.factory.createCoffeeTable(), -5.4, 0, 4.1, 0, true);
    this._place(this.factory.createArmchair(0x2f5a60), -3.5, 0, 4.8, -Math.PI * 0.65, true);
    this._place(this.factory.createTVSet(), -5.4, 0, 2.1, 0, true);
    this._place(this.factory.createFramedPainting(0, 1.4, 0.95), -5.4, 1.85, 6.82, Math.PI, false);
    const livingRug = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.8), new THREE.MeshStandardMaterial({ map: this.mats.getRugTexture('#384d5e', '#d6b472'), roughness: 0.9 }));
    livingRug.rotation.x = -Math.PI / 2;
    livingRug.position.set(-5.3, 0.02, 4.2);
    livingRug.receiveShadow = true;
    this.houseGroup.add(livingRug);

    // CUISINE
    this._place(this.factory.createKitchenCounter(3.0), -6.2, 0, -6.45, 0, true);
    this._place(this.factory.createStove(), -3.8, 0, -6.45, 0, true);
    this._place(this.factory.createFridge(), -7.35, 0, -0.7, Math.PI / 2, true);
    this._place(this.factory.createKitchenCounter(2.2), -7.45, 0, -4.8, Math.PI / 2, true);

    // SALLE À MANGER
    this._place(this.factory.createDiningTable(), 0, 0, -2.5, 0, true);
    [[-1.4, -2.5, Math.PI / 2], [1.4, -2.5, -Math.PI / 2], [0, -3.5, 0], [0, -1.5, Math.PI]].forEach(([cx, cz, cr]) => {
      this._place(this.factory.createChair(), cx, 0, cz, cr, false);
    });
    this._place(this.factory.createFramedPainting(2), -2.32, 1.75, -5.2, Math.PI / 2, false);

    // CHAMBRE DE MAMIE (with Wardrobe & Under-Bed hiding spots!)
    this._place(this.factory.createBed(), 6.3, 0, -4.6, -Math.PI / 2, true);
    this._place(this.factory.createNightstand(), 6.9, 0, -6.0, -Math.PI / 2, true);
    const wardrobe = this.factory.createWardrobe();
    this._place(wardrobe, 3.6, 0, -6.35, 0, true);
    this._addHidingSpot(wardrobe, new THREE.Vector3(3.6, 1.35, -6.1), new THREE.Vector3(3.6, 1.35, -3.0), 'Se cacher dans l’armoire [E]');
    this._addHidingSpot(
      null,
      new THREE.Vector3(6.2, 0.45, -4.6),
      new THREE.Vector3(3.2, 0.55, -4.6),
      'Se cacher sous le lit [E]',
      new THREE.Vector3(5.6, 0.55, -4.6)
    );
    const bedRug = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.4), new THREE.MeshStandardMaterial({ map: this.mats.getRugTexture('#6e3a4c', '#e0c090'), roughness: 0.9 }));
    bedRug.rotation.x = -Math.PI / 2;
    bedRug.position.set(5.2, 0.02, -3.5);
    bedRug.receiveShadow = true;
    this.houseGroup.add(bedRug);

    // SALLE DE BAIN
    this._place(this.factory.createBathtub(), 4.9, 0, 4.9, Math.PI / 2, true);
    this._place(this.factory.createToilet(), 3.6, 0, 6.25, Math.PI, true);
    this._place(this.factory.createSink(), 3.3, 0, 2.35, 0, true);

    // GARAGE
    this._place(this.factory.createWorkbench(), -9.6, 0, -6.35, 0, true);
    this._place(this.factory.createBookshelf(1.6), -8.5, 0, -0.7, Math.PI / 2, true);

    // PIÈCE SECRÈTE
    this._place(this.factory.createChest(), -10.8, 0, 2.5, Math.PI / 4, true);
    this._place(this.factory.createChest(), -10.8, 0, 5.2, -Math.PI / 4, true);

    // GRENIER (Attic at Y = WALL_H)
    this._place(this.factory.createChest(), -5.5, WALL_H, -4.8, 0, true);
    this._place(this.factory.createChest(), -3.5, WALL_H, -4.8, 0.2, true);
    this._place(this.factory.createChest(), 1.2, WALL_H, -4.6, -0.25, true);
    this._place(this.factory.createBookshelf(2.0), -6.5, WALL_H, 2.0, Math.PI / 2, true);

    // CAVE (Basement at Y = -3.0)
    this._place(this.factory.createChest(), -4.0, -3.0, -3.6, Math.PI / 2, true);
    this._place(this.factory.createBookshelf(2.2), 0.2, -3.0, -5.8, 0, true);

    // Ceiling pendant lamps (visual fixtures)
    [[0, 4.2], [-5.3, 4.2], [-5.3, -2.8], [0, -2.5], [5.2, -2.8], [4.2, 4.2]].forEach(([lx, lz]) => {
      const lamp = this.factory.createCeilingLamp();
      lamp.position.set(lx, WALL_H, lz);
      this.houseGroup.add(lamp);
    });
  }

  _addHidingSpot(ownerGroup, camPos, lookAtPos, label, boxPos = null) {
    const spot = {
      cameraPosition: camPos,
      lookAt: lookAtPos,
      exitPosition: lookAtPos.clone(),
      label,
    };
    this.hidingSpots.push(spot);
    const marker = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 1.4, 0.9),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    marker.position.copy(boxPos || camPos);
    marker.userData = { interactable: true, isHidingSpot: true, hidingSpot: spot, label };
    this.houseGroup.add(marker);
    this.interactables.push(marker);
  }

  _populateDecorAndHazards() {
    // Breakable ceramic vases that shatter noisily if bumped into or knocked over!
    const vaseCoords = [
      [-1.7, 0.0, 6.2],
      [-3.2, 0.0, 2.1],
      [2.1, 0.0, -0.6],
      [-4.2, 0.0, -3.2],
    ];
    vaseCoords.forEach(([vx, vy, vz]) => {
      const vase = this.factory.createBreakableVase();
      vase.position.set(vx, vy, vz);
      this.houseGroup.add(vase);
      this.breakableVases.push({ mesh: vase, pos: new THREE.Vector3(vx, vy, vz), broken: false });
    });
  }

  _populateLoot() {
    // Visible, grounded 3D loot spots distributed across EVERY room including Secret, Attic, Basement!
    const spots = [
      { pos: [-5.4, 0.46, 4.1], table: ['COMMON', 'RARE'], label: 'Table basse' },
      { pos: [-5.0, 0.61, 2.1], table: ['COMMON', 'RARE'], label: 'Meuble TV' },
      { pos: [-6.4, 0.94, -6.35], table: ['COMMON', 'RARE'], label: 'Plan de travail' },
      { pos: [-5.4, 0.94, -6.35], table: ['COMMON'], label: 'Comptoir cuisine' },
      { pos: [0.55, 0.82, -2.5], table: ['COMMON', 'RARE', 'EPIC'], label: 'Table à manger' },
      { pos: [-0.55, 0.82, -2.5], table: ['RARE', 'EPIC'], label: 'Argenterie' },
      { pos: [6.85, 0.63, -6.0], table: ['RARE', 'EPIC'], label: 'Table de nuit' },
      { pos: [3.3, 0.91, 2.35], table: ['COMMON', 'RARE'], label: 'Lavabo' },
      { pos: [-9.2, 0.92, -6.3], table: ['COMMON', 'RARE'], label: 'Établi du garage' },
      { pos: [-10.8, 0.62, 2.5], table: ['EPIC', 'LEGENDARY'], label: 'Coffre secret I' },
      { pos: [-10.8, 0.62, 5.2], table: ['EPIC', 'LEGENDARY'], label: 'Coffre secret II' },
      { pos: [-5.5, WALL_H + 0.62, -4.8], table: ['RARE', 'EPIC'], label: 'Coffre du grenier' },
      { pos: [-3.5, WALL_H + 0.62, -4.8], table: ['EPIC', 'LEGENDARY'], label: 'Malle ancienne' },
      { pos: [1.2, WALL_H + 0.62, -4.6], table: ['RARE', 'EPIC'], label: 'Souvenir du grenier' },
      { pos: [-4.0, -3.0 + 0.62, -3.6], table: ['EPIC', 'LEGENDARY'], label: 'Coffre de la cave' },
      { pos: [0.2, -3.0 + 1.05, -5.8], table: ['RARE', 'EPIC'], label: 'Étagère de la cave' },
      { pos: [1.85, 0.0, 2.5], table: ['COMMON', 'RARE'], label: 'Hall d’entrée' },
    ];

    spots.forEach((s, i) => {
      const rarity = this.rollRarity(s.table);
      const loot = this.generateLoot(rarity);
      const rarityCfg = GAME_CONFIG.RARITY[rarity];
      const mesh = this.factory.createLootMesh(loot.model, rarityCfg.hex);
      mesh.position.set(s.pos[0], s.pos[1], s.pos[2]);
      mesh.userData = {
        interactable: true,
        isLoot: true,
        spotIndex: i,
        label: `${loot.name} · ${rarityCfg.name} (${loot.finalPrice} $) [E]`,
      };
      this.houseGroup.add(mesh);
      this.interactables.push(mesh);
      this.lootSpots.push({
        id: i,
        mesh,
        baseY: s.pos[1],
        loot,
        looted: false,
        lootTable: s.table,
      });
    });
  }

  _buildLighting() {
    // 1. Hemisphere Sky/Ground fill (warm/cool contrast)
    this.hemiLight = new THREE.HemisphereLight(0x8fa0cc, 0x3d2c26, 0.5);
    this.houseGroup.add(this.hemiLight);
    this.lights.push(this.hemiLight);

    // 2. Single primary shadow-casting DirectionalLight (Sun/Moon) — keeps GPU cost tight!
    this.sunLight = new THREE.DirectionalLight(0xffb573, 1.5);
    this.sunLight.position.set(22, 16, 14);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 65;
    this.sunLight.shadow.camera.left = -22;
    this.sunLight.shadow.camera.right = 22;
    this.sunLight.shadow.camera.top = 22;
    this.sunLight.shadow.camera.bottom = -22;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.houseGroup.add(this.sunLight);
    this.lights.push(this.sunLight);

    // 3. Unshadowed warm interior room lights (cozy haunted glow)
    const accentHex = this.config.id === 'futuristic' ? 0x6ce0ff : 0xffd292;
    const roomLightCoords = [
      [0, 2.65, 4.2, 10],
      [-5.3, 2.65, 4.2, 10],
      [-5.3, 2.65, -3.2, 11],
      [0, 2.65, -2.5, 11],
      [5.2, 2.65, -3.2, 10],
      [4.2, 2.65, 4.2, 8],
      [-10.8, 2.65, -3.2, 9],
      [-10.0, 2.6, 4.0, 7],        // Secret room warm glow
      [-2.0, WALL_H + 2.2, -1.0, 14], // Attic lamp
      [-5.0, -0.5, -3.5, 12],      // Basement lamp
      [0, 2.6, 11.2, 12],          // Front porch light
    ];
    this.roomLights = roomLightCoords.map(([lx, ly, lz, dist], idx) => {
      const p = new THREE.PointLight(idx === 7 ? 0xffcc66 : accentHex, 2.2, dist, 2);
      p.position.set(lx, ly, lz);
      this.houseGroup.add(p);
      this.lights.push(p);
      if (this.config.special === 'ghost_events' && idx % 2 === 1) {
        this.flickerLights.push({ light: p, base: 2.2, phase: idx * 1.7 });
      }
      return p;
    });
  }

  setTimeOfDay(timeOfDay) {
    this.timeOfDay = timeOfDay;
    const t = GAME_CONFIG.TIME_OF_DAY[timeOfDay] || GAME_CONFIG.TIME_OF_DAY.EVENING;
    if (this.hemiLight) {
      this.hemiLight.color.set(t.hemiSky);
      this.hemiLight.groundColor.set(t.hemiGround);
      this.hemiLight.intensity = t.ambientIntensity * 1.3;
    }
    if (this.sunLight) {
      this.sunLight.color.set(t.sunColor);
      this.sunLight.intensity = t.sunIntensity;
      this.sunLight.position.set(...t.sunPos);
    }
    if (this.roomLights) {
      this.roomLights.forEach((l) => {
        l.intensity = t.roomLightIntensity;
      });
    }
    this.windowPanes.forEach((m) => {
      m.emissive.setHex(t.windowGlow);
      m.emissiveIntensity = t.windowEmissive;
    });
    if (this.scene) {
      this.scene.background = new THREE.Color(t.skyColor);
      this.scene.fog = new THREE.FogExp2(t.fogColor, t.fogDensity);
    }
  }

  getLoot(interactable) {
    const spot = this.lootSpots.find((s) => s.mesh === interactable || s.mesh.children.includes(interactable));
    if (!spot || spot.looted) return null;
    spot.looted = true;
    spot.mesh.visible = false;
    this.emit('lootFound', spot.loot, spot.mesh);
    return spot.loot;
  }

  rollRarity(lootTables) {
    const weights = { COMMON: 48, RARE: 32, EPIC: 16, LEGENDARY: 6 };
    let total = 0;
    lootTables.forEach((t) => (total += weights[t] || 10));
    let roll = Math.random() * total;
    for (const t of lootTables) {
      roll -= weights[t] || 10;
      if (roll <= 0) return t;
    }
    return 'COMMON';
  }

  generateLoot(rarity) {
    const table = LOOT_TABLE[rarity] || LOOT_TABLE.COMMON;
    let total = 0;
    table.forEach((i) => (total += i.weight));
    let roll = Math.random() * total;
    let picked = table[0];
    for (const item of table) {
      roll -= item.weight;
      if (roll <= 0) {
        picked = item;
        break;
      }
    }
    const houseMod = this.config.lootModifier || 1.0;
    const finalPrice = Math.round(picked.basePrice * houseMod * (0.9 + Math.random() * 0.25));
    return { ...picked, rarity, value: finalPrice, finalPrice };
  }

  getFloorHeightAt(x, z, currentY = 0) {
    // Check staircases first (smooth ramp interpolation!)
    for (const s of this.stairs) {
      if (x >= s.minX - 0.1 && x <= s.maxX + 0.1) {
        const minZ = Math.min(s.zStart, s.zEnd);
        const maxZ = Math.max(s.zStart, s.zEnd);
        if (z >= minZ && z <= maxZ) {
          const t = (z - s.zStart) / (s.zEnd - s.zStart);
          const stairY = THREE.MathUtils.lerp(s.yStart, s.yEnd, THREE.MathUtils.clamp(t, 0, 1));
          if (Math.abs(stairY - currentY) < 1.65) {
            return stairY;
          }
        }
      }
    }
    // Attic floor if already upstairs
    if (currentY > 1.8 && x >= -7.8 && x <= 7.8 && z >= -6.8 && z <= 6.8) {
      return WALL_H;
    }
    // Basement floor if already downstairs
    if (currentY < -1.5 && x >= -13.4 && x <= 2.0 && z >= -6.9 && z <= -0.3) {
      return -3.0;
    }
    return 0;
  }

  _buildNavGraph() {
    // Door-aligned waypoints so Granny navigates cleanly THROUGH doorways (never through walls!)
    this.navNodes = [
      { id: 'hall', p: new THREE.Vector3(0, 0, 4.2) },
      { id: 'd_salon', p: new THREE.Vector3(-2.5, 0, 4.2) },
      { id: 'salon', p: new THREE.Vector3(-5.3, 0, 4.2) },
      { id: 'd_sk', p: new THREE.Vector3(-5.25, 0, 1.5) },
      { id: 'kitchen', p: new THREE.Vector3(-5.3, 0, -2.5) },
      { id: 'd_kd', p: new THREE.Vector3(-2.5, 0, -2.5) },
      { id: 'dining', p: new THREE.Vector3(0, 0, -2.5) },
      { id: 'd_hd', p: new THREE.Vector3(0, 0, 1.5) },
      { id: 'd_db', p: new THREE.Vector3(2.5, 0, -2.5) },
      { id: 'bedroom', p: new THREE.Vector3(4.8, 0, -2.5) },
      { id: 'd_bh', p: new THREE.Vector3(2.5, 0, 4.2) },
      { id: 'bath', p: new THREE.Vector3(4.2, 0, 4.2) },
      { id: 'd_kg', p: new THREE.Vector3(-8.0, 0, -3.0) },
      { id: 'garage', p: new THREE.Vector3(-10.2, 0, -3.0) },
    ];
    this.navEdges = [
      ['hall', 'd_salon'], ['d_salon', 'salon'],
      ['salon', 'd_sk'], ['d_sk', 'kitchen'],
      ['kitchen', 'd_kd'], ['d_kd', 'dining'],
      ['dining', 'd_hd'], ['d_hd', 'hall'],
      ['dining', 'd_db'], ['d_db', 'bedroom'],
      ['hall', 'd_bh'], ['d_bh', 'bath'],
      ['kitchen', 'd_kg'], ['d_kg', 'garage'],
    ];
  }

  findPath(from, to) {
    if (!this.navNodes.length) return [to.clone()];
    const nearest = (pos) => {
      let best = this.navNodes[0];
      let dMin = Infinity;
      for (const n of this.navNodes) {
        const d = Math.hypot(pos.x - n.p.x, pos.z - n.p.z);
        if (d < dMin) { dMin = d; best = n; }
      }
      return best;
    };
    const start = nearest(from);
    const goal = nearest(to);
    if (start.id === goal.id) return [new THREE.Vector3(to.x, 0, to.z)];

    // BFS shortest path (tiny graph, instant!)
    const queue = [[start.id]];
    const visited = new Set([start.id]);
    while (queue.length > 0) {
      const pathIds = queue.shift();
      const last = pathIds[pathIds.length - 1];
      if (last === goal.id) {
        const pts = pathIds.map((id) => this.navNodes.find((n) => n.id === id).p.clone());
        pts.push(new THREE.Vector3(to.x, 0, to.z));
        return pts;
      }
      for (const [a, b] of this.navEdges) {
        const next = a === last ? b : b === last ? a : null;
        if (next && !visited.has(next)) {
          visited.add(next);
          queue.push([...pathIds, next]);
        }
      }
    }
    return [new THREE.Vector3(to.x, 0, to.z)];
  }

  checkBreakableVases(playerPos, radius = 0.55) {
    for (const v of this.breakableVases) {
      if (v.broken) continue;
      if (Math.abs(playerPos.y - v.pos.y) < 1.2 && Math.hypot(playerPos.x - v.pos.x, playerPos.z - v.pos.z) < radius) {
        v.broken = true;
        // Tip over and fragment look
        v.mesh.rotation.set(1.4, Math.random() * Math.PI, 0.3);
        v.mesh.position.y = v.pos.y + 0.08;
        v.mesh.scale.set(1.15, 0.45, 1.15);
        this.emit('vaseBroken', v.pos);
        return v.pos;
      }
    }
    return null;
  }

  update(deltaTime, elapsedTime = 0) {
    this.doors.forEach((d) => d.update(deltaTime));
    this.secretDoors.forEach((s) => s.update(deltaTime));
    this.pendulums.forEach((p) => { p.rotation.z = Math.sin(elapsedTime * 2.2) * 0.22; });
    this.lootSpots.forEach((spot, idx) => {
      if (!spot.looted) {
        spot.mesh.position.y = spot.baseY + Math.sin(elapsedTime * 2.1 + idx) * 0.04;
        spot.mesh.rotation.y += deltaTime * 0.9;
      }
    });
    if (this.extractionBeacon) {
      this.extractionBeacon.rotation.y += deltaTime * 4;
      this.extractionBeacon.material.emissiveIntensity = 1.6 + Math.sin(elapsedTime * 4) * 0.6;
    }
    // Haunted house flickering lights
    for (const fl of this.flickerLights) {
      const wave = Math.sin(elapsedTime * 7 + fl.phase) * Math.sin(elapsedTime * 19 + fl.phase);
      fl.light.intensity = wave > 0.65 ? fl.base * 0.2 : fl.base;
    }
  }

  getCollisionObjects() {
    return this.collisionObjects;
  }

  getInteractables() {
    return this.interactables;
  }

  getGroup() {
    return this.houseGroup;
  }

  getNavMesh() {
    return { points: this.navNodes.map((n) => n.p), connections: this.navEdges };
  }

  getRoomAtPosition(pos) {
    return this.rooms.find((r) =>
      pos.x >= r.bounds.min.x && pos.x <= r.bounds.max.x &&
      pos.z >= r.bounds.min.z && pos.z <= r.bounds.max.z &&
      pos.y >= r.bounds.min.y && pos.y <= r.bounds.max.y
    );
  }

  getEntrancePosition() {
    // Spawn on front porch looking straight through the slightly open front door!
    return new THREE.Vector3(0, 0, 10.6);
  }

  getExitPosition() {
    // Extraction zone right next to the parked getaway van
    return new THREE.Vector3(0, 0, 13.2);
  }

  getBedroomPosition() {
    return new THREE.Vector3(4.8, 0, -2.5);
  }

  dispose() {
    this.houseGroup.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.mats.dispose();
    this.clear();
  }
}
