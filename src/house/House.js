import * as THREE from 'three';
import { EventEmitter } from '../utils/helpers.js';
import { GAME_CONFIG } from '../utils/constants.js';
import { MathUtils } from '../utils/helpers.js';

export class House extends EventEmitter {
  constructor(assetManager, audioManager, config = {}) {
    super();
    this.assetManager = assetManager;
    this.audioManager = audioManager;
    this.config = config;
    this.houseGroup = new THREE.Group();
    this.rooms = [];
    this.doors = [];
    this.interactables = [];
    this.lootSpots = [];
    this.collisionObjects = [];
    this.navMesh = null;
    this.furniture = [];
    this.lights = [];
    this.timeOfDay = config.timeOfDay || 'EVENING';
    this.generateHouse();
  }
  generateHouse() {
    this.createFloorPlan();
    this.createWalls();
    this.createFloors();
    this.createCeilings();
    this.createDoors();
    this.createWindows();
    this.createRooms();
    this.createFurniture();
    this.createLighting();
    this.createLootSpots();
    this.createCollisionMesh();
    this.createNavigationMesh();
  }
  createFloorPlan() {
    const layout = this.config.layout || { rooms: 10, floors: 2, secretRooms: 1 };
    this.floorPlan = {
      width: 20,
      depth: 18,
      wallHeight: 3,
      wallThickness: 0.2,
      floorHeight: 0.1,
      rooms: [
        { id: 'entrance', name: 'Entree', x: 0, z: 6, w: 6, d: 4, floor: 0, type: 'entrance', connections: ['livingroom', 'diningroom'] },
        { id: 'livingroom', name: 'Salon', x: -7, z: 6, w: 7, d: 6, floor: 0, type: 'livingroom', connections: ['entrance', 'kitchen'] },
        { id: 'kitchen', name: 'Cuisine', x: -7, z: 0, w: 7, d: 6, floor: 0, type: 'kitchen', connections: ['livingroom', 'diningroom', 'garage'] },
        { id: 'diningroom', name: 'Salle a manger', x: 0, z: 0, w: 6, d: 6, floor: 0, type: 'diningroom', connections: ['entrance', 'kitchen', 'basement'] },
        { id: 'bathroom', name: 'Salle de bain', x: 7, z: 6, w: 4, d: 4, floor: 0, type: 'bathroom', connections: ['entrance'] },
        { id: 'bedroom', name: 'Chambre de Mamie', x: 7, z: 0, w: 6, d: 6, floor: 0, type: 'bedroom', connections: ['diningroom'] },
        { id: 'garage', name: 'Garage', x: -7, z: -6, w: 7, d: 6, floor: 0, type: 'garage', connections: ['kitchen', 'garden'] },
        { id: 'garden', name: 'Jardin', x: 0, z: -6, w: 13, d: 10, floor: 0, type: 'garden', connections: ['garage', 'entrance'] },
        { id: 'attic', name: 'Grenier', x: 0, z: 0, w: 14, d: 12, floor: 1, type: 'attic', connections: ['bedroom'] },
        { id: 'basement', name: 'Cave', x: 0, z: 0, w: 14, d: 12, floor: -1, type: 'basement', connections: ['diningroom'] },
      ],
    };
    if (layout.secretRooms > 0) {
      this.floorPlan.rooms.push({
        id: 'secret_room',
        name: 'Piece Secrete',
        x: -10,
        z: -3,
        w: 4,
        d: 4,
        floor: 0,
        type: 'secret',
        connections: ['livingroom'],
        hidden: true,
      });
    }
  }
  createRooms() {
    this.floorPlan.rooms.forEach(roomData => {
      const room = this.createRoom(roomData);
      this.rooms.push(room);
      this.houseGroup.add(room.group);
      roomData.threeRoom = room;
    });
    this.entranceRoom = this.rooms.find(r => r.data.type === 'entrance');
    this.bedroom = this.rooms.find(r => r.data.type === 'bedroom');
    this.livingroom = this.rooms.find(r => r.data.type === 'livingroom');
    this.kitchen = this.rooms.find(r => r.data.type === 'kitchen');
    this.diningroom = this.rooms.find(r => r.data.type === 'diningroom');
    this.bathroom = this.rooms.find(r => r.data.type === 'bathroom');
    this.attic = this.rooms.find(r => r.data.type === 'attic');
    this.basement = this.rooms.find(r => r.data.type === 'basement');
    this.garage = this.rooms.find(r => r.data.type === 'garage');
    this.garden = this.rooms.find(r => r.data.type === 'garden');
    this.secretRoom = this.rooms.find(r => r.data.type === 'secret');
  }
  createRoom(data) {
    const group = new THREE.Group();
    const center = new THREE.Vector3(
      data.x + data.w / 2,
      data.floor * 3.5 + 1.5,
      data.z + data.d / 2
    );
    const floorGeometry = new THREE.PlaneGeometry(data.w, data.d);
    const floorMaterial = new THREE.MeshStandardMaterial({
      color: 0x6b4423,
      roughness: 0.8,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });
    const floor = new THREE.Mesh(floorGeometry, floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(center.x, data.floor * 3.5, center.z);
    floor.receiveShadow = true;
    group.add(floor);
    if (this.assetManager) {
      const floorTex = this.assetManager.createFloorTexture('#6b4423', 'wood');
      floorMaterial.map = floorTex;
      floorMaterial.needsUpdate = true;
    }
    return {
      group,
      data,
      center,
      floor,
      bounds: {
        min: new THREE.Vector3(data.x, data.floor * 3.5, data.z),
        max: new THREE.Vector3(data.x + data.w, data.floor * 3.5 + 3, data.z + data.d),
      },
    };
  }
  createWalls() {
    const wallMaterial = new THREE.MeshStandardMaterial({
      color: 0xf5f0e1,
      roughness: 0.9,
      metalness: 0.05,
    });
    if (this.assetManager) {
      const wallTex = this.assetManager.createWallTexture('#f5f0e1', 'wallpaper');
      wallMaterial.map = wallTex;
      wallMaterial.needsUpdate = true;
    }
    this.floorPlan.rooms.forEach(room => {
      const y = room.floor * 3.5;
      const halfW = room.w / 2;
      const halfD = room.d / 2;
      const cx = room.x + halfW;
      const cz = room.z + halfD;
      const walls = [
        { pos: [cx, y + 1.5, room.z], rot: [0, 0, 0], scale: [room.w, 3, 0.2] },
        { pos: [cx, y + 1.5, room.z + room.d], rot: [0, 0, 0], scale: [room.w, 3, 0.2] },
        { pos: [room.x, y + 1.5, cz], rot: [0, Math.PI / 2, 0], scale: [room.d, 3, 0.2] },
        { pos: [room.x + room.w, y + 1.5, cz], rot: [0, Math.PI / 2, 0], scale: [room.d, 3, 0.2] },
      ];
      walls.forEach(w => {
        const geometry = new THREE.BoxGeometry(w.scale[0], w.scale[1], w.scale[2]);
        const mesh = new THREE.Mesh(geometry, wallMaterial);
        mesh.position.set(...w.pos);
        mesh.rotation.set(...w.rot);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.roomId = room.id;
        this.houseGroup.add(mesh);
        this.collisionObjects.push(mesh);
      });
    });
  }
  createFloors() {
  }
  createCeilings() {
    const ceilingMaterial = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    this.floorPlan.rooms.forEach(room => {
      if (room.floor >= 0) {
        const geometry = new THREE.PlaneGeometry(room.w, room.d);
        const mesh = new THREE.Mesh(geometry, ceilingMaterial);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(room.x + room.w / 2, (room.floor + 1) * 3.5, room.z + room.d / 2);
        mesh.receiveShadow = true;
        this.houseGroup.add(mesh);
      }
    });
  }
  createDoors() {
    const doorConfig = [
      { from: 'entrance', to: 'livingroom', x: -3.5, z: 8, rot: 0 },
      { from: 'entrance', to: 'diningroom', x: 3, z: 6, rot: Math.PI / 2 },
      { from: 'entrance', to: 'bathroom', x: 7, z: 8, rot: 0 },
      { from: 'livingroom', to: 'kitchen', x: -7, z: 3, rot: Math.PI / 2 },
      { from: 'kitchen', to: 'diningroom', x: -3.5, z: 0, rot: 0 },
      { from: 'kitchen', to: 'garage', x: -7, z: -3, rot: Math.PI / 2 },
      { from: 'diningroom', to: 'bedroom', x: 7, z: 3, rot: Math.PI / 2 },
      { from: 'diningroom', to: 'basement', x: 0, z: -1, rot: 0, isStairs: true },
      { from: 'bedroom', to: 'attic', x: 10, z: 3, rot: 0, isStairs: true },
      { from: 'garage', to: 'garden', x: -3.5, z: -6, rot: 0, isOutside: true },
    ];
    doorConfig.forEach(d => {
      const door = this.createDoor(d);
      this.doors.push(door);
      this.houseGroup.add(door.group);
      this.interactables.push(door);
    });
  }
  createDoor(config) {
    const group = new THREE.Group();
    const frameGeometry = new THREE.BoxGeometry(1.2, 2.2, 0.15);
    const frameMaterial = new THREE.MeshStandardMaterial({ color: 0x4a3728, roughness: 0.7 });
    const frame = new THREE.Mesh(frameGeometry, frameMaterial);
    frame.position.y = 1.1;
    frame.castShadow = true;
    group.add(frame);
    const doorGeometry = new THREE.BoxGeometry(0.9, 2.0, 0.05);
    const doorMaterial = new THREE.MeshStandardMaterial({ color: 0x8b4513, roughness: 0.6 });
    const door = new THREE.Mesh(doorGeometry, doorMaterial);
    door.position.set(0, 1.0, 0.05);
    door.castShadow = true;
    door.userData.door = true;
    group.add(door);
    const handleGeometry = new THREE.SphereGeometry(0.04, 8, 8);
    const handleMaterial = new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 1, roughness: 0.2 });
    const handle = new THREE.Mesh(handleGeometry, handleMaterial);
    handle.position.set(0.4, 1.0, 0.1);
    group.add(handle);
    group.position.set(config.x, config.rot === Math.PI / 2 ? 0 : 0, config.z);
    group.rotation.y = config.rot;
    return {
      group,
      door,
      config,
      isOpen: false,
      targetRotation: 0,
      currentRotation: 0,
      open: function() {
        if (this.isOpen) return;
        this.isOpen = true;
        this.targetRotation = -Math.PI / 2;
        if (this.audioManager) this.audioManager.playProceduralSound('door', this.group.position, { volume: 0.5 });
      },
      close: function() {
        if (!this.isOpen) return;
        this.isOpen = false;
        this.targetRotation = 0;
        if (this.audioManager) this.audioManager.playProceduralSound('door', this.group.position, { volume: 0.4 });
      },
      toggle: function() {
        if (this.isOpen) this.close(); else this.open();
      },
      update: function(deltaTime) {
        this.currentRotation = THREE.MathUtils.lerp(this.currentRotation, this.targetRotation, 10 * deltaTime);
        this.door.rotation.y = this.currentRotation;
      },
    };
  }
  createWindows() {
    const windowMaterial = new THREE.MeshStandardMaterial({
      color: 0x87ceeb,
      transparent: true,
      opacity: 0.3,
      roughness: 0.1,
      metalness: 0.8,
      side: THREE.DoubleSide,
    });
    this.floorPlan.rooms.forEach(room => {
      if (room.type === 'garden' || room.type === 'garage' || room.floor !== 0) return;
      const y = room.floor * 3.5;
      const walls = [
        { pos: [room.x - 0.1, y + 1.8, room.z + room.d / 2], rot: [0, Math.PI / 2, 0], scale: [2, 1.5, 0.05] },
        { pos: [room.x + room.w + 0.1, y + 1.8, room.z + room.d / 2], rot: [0, Math.PI / 2, 0], scale: [2, 1.5, 0.05] },
        { pos: [room.x + room.w / 2, y + 1.8, room.z - 0.1], rot: [0, 0, 0], scale: [2, 1.5, 0.05] },
        { pos: [room.x + room.w / 2, y + 1.8, room.z + room.d + 0.1], rot: [0, 0, 0], scale: [2, 1.5, 0.05] },
      ];
      walls.forEach(w => {
        if (Math.random() > 0.5) {
          const geometry = new THREE.BoxGeometry(w.scale[0], w.scale[1], w.scale[2]);
          const mesh = new THREE.Mesh(geometry, windowMaterial);
          mesh.position.set(...w.pos);
          mesh.rotation.set(...w.rot);
          this.houseGroup.add(mesh);
        }
      });
    });
  }
  createFurniture() {
    this.createEntranceFurniture();
    this.createLivingroomFurniture();
    this.createKitchenFurniture();
    this.createDiningroomFurniture();
    this.createBedroomFurniture();
    this.createBathroomFurniture();
    this.createAtticFurniture();
    this.createBasementFurniture();
    this.createGarageFurniture();
    this.createGardenFurniture();
  }
  createFurniturePiece(type, position, rotation, scale, color, receiveShadow = true) {
    let geometry, material;
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.1 });
    switch (type) {
      case 'sofa':
        geometry = new THREE.BoxGeometry(2, 0.8, 0.9);
        break;
      case 'armchair':
        geometry = new THREE.BoxGeometry(0.9, 0.9, 0.9);
        break;
      case 'coffee_table':
        geometry = new THREE.CylinderGeometry(0.5, 0.5, 0.4, 8);
        break;
      case 'tv_stand':
        geometry = new THREE.BoxGeometry(1.5, 0.5, 0.4);
        break;
      case 'tv':
        geometry = new THREE.BoxGeometry(1.2, 0.7, 0.05);
        material = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.1, metalness: 0.9 });
        break;
      case 'dining_table':
        geometry = new THREE.BoxGeometry(1.8, 0.05, 1.2);
        break;
      case 'chair':
        geometry = new THREE.BoxGeometry(0.45, 0.9, 0.45);
        break;
      case 'bed':
        geometry = new THREE.BoxGeometry(1.6, 0.5, 2.0);
        break;
      case 'nightstand':
        geometry = new THREE.BoxGeometry(0.4, 0.6, 0.4);
        break;
      case 'wardrobe':
        geometry = new THREE.BoxGeometry(1.2, 2.0, 0.6);
        break;
      case 'dresser':
        geometry = new THREE.BoxGeometry(0.8, 0.8, 0.45);
        break;
      case 'kitchen_counter':
        geometry = new THREE.BoxGeometry(2.5, 0.9, 0.65);
        break;
      case 'stove':
        geometry = new THREE.BoxGeometry(0.6, 0.85, 0.6);
        break;
      case 'fridge':
        geometry = new THREE.BoxGeometry(0.7, 1.8, 0.7);
        break;
      case 'sink':
        geometry = new THREE.CylinderGeometry(0.25, 0.25, 0.2, 16);
        material = new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.8, roughness: 0.2 });
        break;
      case 'bathtub':
        geometry = new THREE.BoxGeometry(1.7, 0.5, 0.75);
        break;
      case 'toilet':
        geometry = new THREE.BoxGeometry(0.4, 0.7, 0.6);
        break;
      case 'bookshelf':
        geometry = new THREE.BoxGeometry(1.0, 1.8, 0.3);
        break;
      case 'desk':
        geometry = new THREE.BoxGeometry(1.2, 0.75, 0.6);
        break;
      case 'chest':
        geometry = new THREE.BoxGeometry(0.8, 0.5, 0.5);
        break;
      case 'workbench':
        geometry = new THREE.BoxGeometry(2.0, 0.9, 0.6);
        break;
      case 'toolbox':
        geometry = new THREE.BoxGeometry(0.4, 0.2, 0.3);
        break;
      case 'shelves':
        geometry = new THREE.BoxGeometry(1.5, 1.8, 0.4);
        break;
      case 'plant':
        geometry = new THREE.ConeGeometry(0.3, 1.0, 8);
        material = new THREE.MeshStandardMaterial({ color: 0x228b22, roughness: 0.9 });
        break;
      case 'bush':
        geometry = new THREE.SphereGeometry(0.5, 8, 8);
        material = new THREE.MeshStandardMaterial({ color: 0x2d5a27, roughness: 0.9 });
        break;
      case 'tree':
        geometry = new THREE.ConeGeometry(0.8, 2.5, 8);
        material = new THREE.MeshStandardMaterial({ color: 0x2d5a27, roughness: 0.9 });
        break;
      default:
        geometry = new THREE.BoxGeometry(1, 1, 1);
    }
    const mesh = new THREE.Mesh(geometry, material || mat);
    mesh.position.copy(position);
    mesh.rotation.set(...rotation);
    mesh.scale.set(...scale);
    mesh.castShadow = true;
    mesh.receiveShadow = receiveShadow;
    this.houseGroup.add(mesh);
    this.collisionObjects.push(mesh);
    this.furniture.push(mesh);
    return mesh;
  }
  createEntranceFurniture() {
    const r = this.entranceRoom;
    if (!r) return;
    this.createFurniturePiece('shelves', new THREE.Vector3(r.center.x - 2, 0.9, r.center.z - 1.5), [0, 0, 0], [1, 1, 1], 0x5d4e37);
    this.createFurniturePiece('plant', new THREE.Vector3(r.center.x + 2, 0.5, r.center.z - 1.5), [0, 0, 0], [1, 1, 1], 0x228b22);
    this.createInteractable('coat_rack', new THREE.Vector3(r.center.x - 2.5, 1, r.center.z + 1.5), 'Porte-manteau');
  }
  createLivingroomFurniture() {
    const r = this.livingroom;
    if (!r) return;
    const sofa = this.createFurniturePiece('sofa', new THREE.Vector3(r.center.x, 0.4, r.center.z + 1.5), [0, 0, 0], [1, 1, 1], 0x8b4513);
    this.createFurniturePiece('armchair', new THREE.Vector3(r.center.x - 2, 0.45, r.center.z - 1), [0, 0, 0], [1, 1, 1], 0x8b4513);
    this.createFurniturePiece('armchair', new THREE.Vector3(r.center.x + 2, 0.45, r.center.z - 1), [0, 0, 0], [1, 1, 1], 0x8b4513);
    this.createFurniturePiece('coffee_table', new THREE.Vector3(r.center.x, 0.2, r.center.z + 0.2), [0, 0, 0], [1, 1, 1], 0x5d4e37);
    this.createFurniturePiece('tv_stand', new THREE.Vector3(r.center.x, 0.25, r.center.z + 2.5), [0, 0, 0], [1, 1, 1], 0x4a3728);
    this.createFurniturePiece('tv', new THREE.Vector3(r.center.x, 0.85, r.center.z + 2.5), [0, 0, 0], [1, 1, 1], 0x111111);
    this.createFurniturePiece('bookshelf', new THREE.Vector3(r.center.x - 3, 0.9, r.center.z - 2.5), [0, 0, 0], [1, 1, 1], 0x4a3728);
    this.createInteractable('drawer', new THREE.Vector3(r.center.x - 3, 0.4, r.center.z - 2.5), 'Tiroir du meuble TV');
    this.createInteractable('cabinet', new THREE.Vector3(r.center.x + 3, 0.9, r.center.z - 2.5), 'Armoire du salon');
    this.createInteractable('chest', new THREE.Vector3(r.center.x - 2.5, 0.25, r.center.z + 0.2), 'Coffre sous la table');
  }
  createKitchenFurniture() {
    const r = this.kitchen;
    if (!r) return;
    this.createFurniturePiece('kitchen_counter', new THREE.Vector3(r.center.x - 2.5, 0.45, r.center.z + 2.5), [0, 0, 0], [1, 1, 1], 0x8b7355);
    this.createFurniturePiece('stove', new THREE.Vector3(r.center.x - 1, 0.425, r.center.z + 2.5), [0, 0, 0], [1, 1, 1], 0x222222);
    this.createFurniturePiece('sink', new THREE.Vector3(r.center.x + 0.5, 0.5, r.center.z + 2.5), [0, 0, 0], [1, 1, 1], 0xcccccc);
    this.createFurniturePiece('fridge', new THREE.Vector3(r.center.x + 2.5, 0.9, r.center.z + 2.5), [0, 0, 0], [1, 1, 1], 0xffffff);
    this.createFurniturePiece('kitchen_counter', new THREE.Vector3(r.center.x, 0.45, r.center.z - 2.5), [0, 0, 0], [1, 1, 1], 0x8b7355);
    this.createInteractable('fridge', new THREE.Vector3(r.center.x + 2.5, 0.9, r.center.z + 2.5), 'Réfrigérateur');
    this.createInteractable('cabinet', new THREE.Vector3(r.center.x - 2.5, 1.2, r.center.z + 2.5), 'Placard haut');
    this.createInteractable('drawer', new THREE.Vector3(r.center.x - 1, 0.4, r.center.z + 2.5), 'Tiroir couverts');
    this.createInteractable('oven', new THREE.Vector3(r.center.x - 1, 0.425, r.center.z + 2.5), 'Four');
  }
  createDiningroomFurniture() {
    const r = this.diningroom;
    if (!r) return;
    this.createFurniturePiece('dining_table', new THREE.Vector3(r.center.x, 0.75, r.center.z), [0, 0, 0], [1, 1, 1], 0x5d4e37);
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2;
      const x = r.center.x + Math.cos(angle) * 1.2;
      const z = r.center.z + Math.sin(angle) * 0.8;
      this.createFurniturePiece('chair', new THREE.Vector3(x, 0.45, z), [0, angle + Math.PI / 2, 0], [1, 1, 1], 0x4a3728);
    }
    this.createFurniturePiece('cabinet', new THREE.Vector3(r.center.x + 2.5, 1.0, r.center.z - 2.5), [0, 0, 0], [1, 1, 1], 0x4a3728);
    this.createInteractable('cabinet', new THREE.Vector3(r.center.x + 2.5, 1.0, r.center.z - 2.5), 'Vaisselier');
    this.createInteractable('drawer', new THREE.Vector3(r.center.x - 2.5, 0.4, r.center.z - 2.5), 'Tiroir napperons');
  }
  createBedroomFurniture() {
    const r = this.bedroom;
    if (!r) return;
    this.createFurniturePiece('bed', new THREE.Vector3(r.center.x, 0.25, r.center.z - 1), [0, 0, 0], [1, 1, 1], 0x8b7355);
    this.createFurniturePiece('nightstand', new THREE.Vector3(r.center.x - 1.2, 0.3, r.center.z - 1), [0, 0, 0], [1, 1, 1], 0x5d4e37);
    this.createFurniturePiece('nightstand', new THREE.Vector3(r.center.x + 1.2, 0.3, r.center.z - 1), [0, 0, 0], [1, 1, 1], 0x5d4e37);
    this.createFurniturePiece('wardrobe', new THREE.Vector3(r.center.x, 1.0, r.center.z + 2.5), [0, 0, 0], [1, 1, 1], 0x4a3728);
    this.createFurniturePiece('dresser', new THREE.Vector3(r.center.x - 2.5, 0.4, r.center.z + 2), [0, 0, 0], [1, 1, 1], 0x5d4e37);
    this.createInteractable('wardrobe', new THREE.Vector3(r.center.x, 1.0, r.center.z + 2.5), 'Armoire de Mamie');
    this.createInteractable('nightstand_drawer', new THREE.Vector3(r.center.x - 1.2, 0.3, r.center.z - 1), 'Tiroir table de nuit');
    this.createInteractable('dresser_drawer', new THREE.Vector3(r.center.x - 2.5, 0.4, r.center.z + 2), 'Commode');
    this.createInteractable('under_bed', new THREE.Vector3(r.center.x, 0.1, r.center.z - 1), 'Sous le lit');
  }
  createBathroomFurniture() {
    const r = this.bathroom;
    if (!r) return;
    this.createFurniturePiece('bathtub', new THREE.Vector3(r.center.x - 1, 0.25, r.center.z), [0, 0, 0], [1, 1, 1], 0xffffff);
    this.createFurniturePiece('toilet', new THREE.Vector3(r.center.x + 1.5, 0.35, r.center.z), [0, 0, 0], [1, 1, 1], 0xffffff);
    this.createFurniturePiece('sink', new THREE.Vector3(r.center.x + 1.5, 0.5, r.center.z - 1.5), [0, 0, 0], [1, 1, 1], 0xcccccc);
    this.createInteractable('medicine_cabinet', new THREE.Vector3(r.center.x + 1.5, 1.2, r.center.z - 1.5), 'Armoire a pharmacie');
    this.createInteractable('bathtub', new THREE.Vector3(r.center.x - 1, 0.25, r.center.z), 'Baignoire');
  }
  createAtticFurniture() {
    const r = this.attic;
    if (!r) return;
    for (let i = 0; i < 5; i++) {
      this.createFurniturePiece('chest', new THREE.Vector3(r.center.x - 4 + i * 2, 0.25, r.center.z - 3), [0, 0, 0], [1, 1, 1], 0x5d4e37);
      this.createInteractable('chest', new THREE.Vector3(r.center.x - 4 + i * 2, 0.25, r.center.z - 3), `Coffre ${i + 1}`);
    }
    this.createFurniturePiece('bookshelf', new THREE.Vector3(r.center.x + 4, 0.9, r.center.z + 3), [0, 0, 0], [1, 1, 1], 0x4a3728);
    this.createInteractable('bookshelf', new THREE.Vector3(r.center.x + 4, 0.9, r.center.z + 3), 'Etagères poussiereuses');
  }
  createBasementFurniture() {
    const r = this.basement;
    if (!r) return;
    this.createFurniturePiece('shelves', new THREE.Vector3(r.center.x - 3, 0.9, r.center.z - 3), [0, 0, 0], [1, 1, 1], 0x5d4e37);
    this.createFurniturePiece('workbench', new THREE.Vector3(r.center.x + 3, 0.45, r.center.z + 3), [0, 0, 0], [1, 1, 1], 0x4a3728);
    this.createFurniturePiece('chest', new THREE.Vector3(r.center.x, 0.25, r.center.z), [0, 0, 0], [1, 1, 1], 0x5d4e37);
    this.createInteractable('chest', new THREE.Vector3(r.center.x, 0.25, r.center.z), 'Vieux coffre');
    this.createInteractable('shelves', new THREE.Vector3(r.center.x - 3, 0.9, r.center.z - 3), 'Étagères cave');
  }
  createGarageFurniture() {
    const r = this.garage;
    if (!r) return;
    this.createFurniturePiece('workbench', new THREE.Vector3(r.center.x - 2, 0.45, r.center.z + 2), [0, 0, 0], [1, 1, 1], 0x4a3728);
    this.createFurniturePiece('toolbox', new THREE.Vector3(r.center.x - 2, 0.55, r.center.z + 2.5), [0, 0, 0], [1, 1, 1], 0xcc0000);
    this.createFurniturePiece('shelves', new THREE.Vector3(r.center.x + 2, 0.9, r.center.z - 2), [0, 0, 0], [1, 1, 1], 0x5d4e37);
    this.createInteractable('toolbox', new THREE.Vector3(r.center.x - 2, 0.55, r.center.z + 2.5), 'Boite a outils');
    this.createInteractable('shelves', new THREE.Vector3(r.center.x + 2, 0.9, r.center.z - 2), 'Étagères garage');
  }
  createGardenFurniture() {
    const r = this.garden;
    if (!r) return;
    for (let i = 0; i < 8; i++) {
      const x = r.center.x - 5 + Math.random() * 10;
      const z = r.center.z - 3 + Math.random() * 6;
      if (Math.random() > 0.5) {
        this.createFurniturePiece('bush', new THREE.Vector3(x, 0.5, z), [0, 0, 0], [1, 1, 1], 0x2d5a27);
      } else {
        this.createFurniturePiece('tree', new THREE.Vector3(x, 1.25, z), [0, 0, 0], [1, 1, 1], 0x2d5a27);
      }
    }
    this.createFurniturePiece('shed', new THREE.Vector3(r.center.x + 5, 1.25, r.center.z - 4), [0, 0, 0], [2, 2.5, 1.5], 0x5d4e37);
    this.createInteractable('shed', new THREE.Vector3(r.center.x + 5, 1.25, r.center.z - 4), 'Cabane de jardin');
  }
  createInteractable(type, position, label) {
    const geometry = new THREE.BoxGeometry(0.5, 0.5, 0.5);
    const material = new THREE.MeshBasicMaterial({ color: 0xffff00, transparent: true, opacity: 0, visible: false });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.copy(position);
    mesh.userData = { interactable: true, type, label, lootTable: this.getLootTableForType(type) };
    this.houseGroup.add(mesh);
    this.interactables.push(mesh);
    return mesh;
  }
  getLootTableForType(type) {
    const tables = {
      wardrobe: ['COMMON', 'RARE'],
      nightstand_drawer: ['COMMON', 'RARE'],
      dresser_drawer: ['COMMON', 'RARE'],
      cabinet: ['COMMON', 'RARE'],
      drawer: ['COMMON'],
      fridge: ['COMMON'],
      oven: ['COMMON'],
      chest: ['RARE', 'EPIC', 'LEGENDARY'],
      bookshelf: ['COMMON', 'RARE'],
      medicine_cabinet: ['COMMON'],
      bathtub: ['COMMON'],
      under_bed: ['RARE', 'EPIC'],
      toolbox: ['COMMON', 'RARE'],
      shelves: ['COMMON', 'RARE'],
      shed: ['RARE', 'EPIC'],
      coat_rack: ['COMMON'],
    };
    return tables[type] || ['COMMON'];
  }
  createLighting() {
    const ambient = new THREE.AmbientLight(0xffffff, 0.3);
    this.houseGroup.add(ambient);
    this.lights.push(ambient);
    const timeConfig = GAME_CONFIG.TIME_OF_DAY[this.timeOfDay] || GAME_CONFIG.TIME_OF_DAY.EVENING;
    const sun = new THREE.DirectionalLight(0xffffee, timeConfig.sunIntensity);
    sun.position.set(10, 20, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 50;
    sun.shadow.camera.left = -25;
    sun.shadow.camera.right = 25;
    sun.shadow.camera.top = 25;
    sun.shadow.camera.bottom = -25;
    sun.shadow.bias = -0.0005;
    this.houseGroup.add(sun);
    this.lights.push(sun);
    this.rooms.forEach(room => {
      if (room.data.type !== 'garden' && room.data.type !== 'garage' && room.data.type !== 'attic') {
        const light = new THREE.PointLight(0xffddaa, 0.5, 8, 2);
        light.position.set(room.center.x, room.center.y + 1.5, room.center.z);
        light.castShadow = true;
        light.shadow.mapSize.set(512, 512);
        this.houseGroup.add(light);
        this.lights.push(light);
      }
    });
    if (this.bedroom) {
      const nightLight = new THREE.PointLight(0xffccaa, 0.3, 4, 2);
      nightLight.position.set(this.bedroom.center.x - 1.2, 0.8, this.bedroom.center.z - 1);
      this.houseGroup.add(nightLight);
      this.lights.push(nightLight);
    }
  }
  setTimeOfDay(timeOfDay) {
    this.timeOfDay = timeOfDay;
    const timeConfig = GAME_CONFIG.TIME_OF_DAY[timeOfDay] || GAME_CONFIG.TIME_OF_DAY.EVENING;
    this.lights.forEach(light => {
      if (light.isDirectionalLight) {
        light.intensity = timeConfig.sunIntensity;
        light.color.set(timeConfig.skyColor);
      } else if (light.isAmbientLight) {
        light.intensity = timeConfig.ambientIntensity;
        light.color.set(timeConfig.skyColor);
      } else if (light.isPointLight) {
        light.intensity = timeConfig.ambientIntensity * 2;
      }
    });
    if (this.scene && this.scene.fog) {
      this.scene.fog.color.set(timeConfig.fogColor);
    }
  }
  createLootSpots() {
    this.interactables.forEach(interactable => {
      if (interactable.userData.lootTable) {
        this.lootSpots.push({
          interactable,
          looted: false,
          lootTable: interactable.userData.lootTable,
        });
      }
    });
  }
  getLoot(interactable) {
    const spot = this.lootSpots.find(s => s.interactable === interactable);
    if (!spot || spot.looted) return null;
    spot.looted = true;
    const rarity = this.rollRarity(spot.lootTable);
    const loot = this.generateLoot(rarity);
    this.emit('lootFound', loot, interactable);
    return loot;
  }
  rollRarity(lootTables) {
    const weights = { COMMON: 50, RARE: 30, EPIC: 15, LEGENDARY: 5 };
    let totalWeight = 0;
    lootTables.forEach(t => totalWeight += weights[t] || 0);
    let roll = Math.random() * totalWeight;
    for (const table of lootTables) {
      roll -= weights[table] || 0;
      if (roll <= 0) return table;
    }
    return 'COMMON';
  }
  generateLoot(rarity) {
    const table = LOOT_TABLE[rarity] || LOOT_TABLE.COMMON;
    let totalWeight = 0;
    table.forEach(item => totalWeight += item.weight);
    let roll = Math.random() * totalWeight;
    for (const item of table) {
      roll -= item.weight;
      if (roll <= 0) {
        return { ...item, rarity, finalPrice: Math.round(item.basePrice * GAME_CONFIG.RARITY[rarity].priceMult * (0.8 + Math.random() * 0.4)) };
      }
    }
    return { ...table[0], rarity, finalPrice: table[0].basePrice };
  }
  createCollisionMesh() {
  }
  createNavigationMesh() {
    const navPoints = [];
    this.rooms.forEach(room => {
      if (room.data.type !== 'garden') {
        navPoints.push(room.center.clone());
      }
    });
    this.navMesh = { points: navPoints, connections: [] };
    this.floorPlan.rooms.forEach(room => {
      room.connections.forEach(connId => {
        const from = this.rooms.find(r => r.data.id === room.id);
        const to = this.rooms.find(r => r.data.id === connId);
        if (from && to) {
          this.navMesh.connections.push({ from: from.center, to: to.center });
        }
      });
    });
  }
  findPath(from, to) {
    if (!this.navMesh) return null;
    const start = this.findNearestNavPoint(from);
    const end = this.findNearestNavPoint(to);
    if (!start || !end) return [from, to];
    const path = this.aStar(start, end);
    return path ? [from, ...path, to] : [from, to];
  }
  findNearestNavPoint(pos) {
    let nearest = null;
    let minDist = Infinity;
    this.navMesh.points.forEach(p => {
      const d = pos.distanceTo(p);
      if (d < minDist) {
        minDist = d;
        nearest = p;
      }
    });
    return nearest;
  }
  aStar(start, goal) {
    const openSet = [start];
    const cameFrom = new Map();
    const gScore = new Map();
    const fScore = new Map();
    const key = p => `${p.x.toFixed(2)},${p.z.toFixed(2)}`;
    gScore.set(key(start), 0);
    fScore.set(key(start), start.distanceTo(goal));
    while (openSet.length > 0) {
      let current = openSet.reduce((a, b) => fScore.get(key(a)) < fScore.get(key(b)) ? a : b);
      if (current === goal) {
        const path = [];
        while (cameFrom.has(key(current))) {
          path.unshift(current);
          current = cameFrom.get(key(current));
        }
        return path;
      }
      openSet.splice(openSet.indexOf(current), 1);
      const neighbors = this.navMesh.connections
        .filter(c => c.from === current || c.to === current)
        .map(c => c.from === current ? c.to : c.from);
      for (const neighbor of neighbors) {
        const tentativeG = gScore.get(key(current)) + current.distanceTo(neighbor);
        if (tentativeG < (gScore.get(key(neighbor)) || Infinity)) {
          cameFrom.set(key(neighbor), current);
          gScore.set(key(neighbor), tentativeG);
          fScore.set(key(neighbor), tentativeG + neighbor.distanceTo(goal));
          if (!openSet.includes(neighbor)) openSet.push(neighbor);
        }
      }
    }
    return null;
  }
  update(deltaTime) {
    this.doors.forEach(door => door.update && door.update(deltaTime));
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
    return this.navMesh;
  }
  getRoomAtPosition(pos) {
    return this.rooms.find(room => {
      const bounds = room.bounds;
      return pos.x >= bounds.min.x && pos.x <= bounds.max.x &&
             pos.z >= bounds.min.z && pos.z <= bounds.max.z &&
             pos.y >= bounds.min.y && pos.y <= bounds.max.y;
    });
  }
  getEntrancePosition() {
    return this.entranceRoom ? this.entranceRoom.center.clone() : new THREE.Vector3(0, 1.65, 6);
  }
  getExitPosition() {
    return this.garden ? new THREE.Vector3(this.garden.center.x, 1.65, this.garden.center.z - 5) : new THREE.Vector3(0, 1.65, -10);
  }
  getBedroomPosition() {
    return this.bedroom ? this.bedroom.center.clone() : new THREE.Vector3(10, 1.65, 3);
  }
  dispose() {
    this.houseGroup.traverse(obj => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
        else obj.material.dispose();
      }
    });
    this.clear();
  }
}

import { LOOT_TABLE } from '../utils/constants.js';
