import * as THREE from 'three';
import { EventEmitter, MathUtils } from '../utils/helpers.js';
import { GAME_CONFIG } from '../utils/constants.js';

export class GrannyAI extends EventEmitter {
  constructor(scene, navMesh, house) {
    super();
    this.scene = scene;
    this.navMesh = navMesh;
    this.house = house;
    this.state = GAME_CONFIG.GRANNY_STATES.SLEEPING;
    this.previousState = null;
    this.position = new THREE.Vector3(4.8, 0, -2.5);
    this.rotation = new THREE.Euler(0, 0, 0, 'YXZ');
    this.currentSpeed = 0;
    this.suspicion = 0;
    this.maxSuspicion = GAME_CONFIG.GRANNY.SUSPICION_MAX;
    this.lastKnownPlayerPos = null;
    this.lastHeardNoisePos = null;
    this.patrolPoints = [];
    this.currentPatrolIndex = 0;
    this.patrolWaitTimer = 0;
    this.searchTimer = 0;
    this.stateTimer = 0;
    this.difficulty = 'normal';
    this.speedMult = 1.0;
    this.hearingRange = GAME_CONFIG.GRANNY.HEARING_RANGE;
    this.visionRange = GAME_CONFIG.GRANNY.VISION_RANGE;
    this.visionAngle = GAME_CONFIG.GRANNY.VISION_ANGLE;
    this.attackRange = GAME_CONFIG.GRANNY.ATTACK_RANGE;
    this.path = [];
    this.pathIndex = 0;
    this.pathRefreshTimer = 0;
    this.rageMode = false;
    this.rageTimer = 0;
    this.walkPhase = 0;
    this.lastBarkTime = 0;
    this.raycaster = new THREE.Raycaster();
    this.sleepPosition = new THREE.Vector3(4.8, 0, -2.5);
    this.mesh = null;
    this.eyeMat = null;
    this.leftArm = null;
    this.rightArm = null;
    this.leftLeg = null;
    this.rightLeg = null;
    this.headGroup = null;
    this.alertSign = null;

    this.initMesh();
    this.generatePatrolPoints();
  }

  initMesh() {
    this.mesh = new THREE.Group();

    const dressMat = new THREE.MeshStandardMaterial({ color: 0x5c4654, roughness: 0.9, metalness: 0.02 });
    const shawlMat = new THREE.MeshStandardMaterial({ color: 0x8b6e58, roughness: 0.88, metalness: 0.02 });
    const apronMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd1, roughness: 0.92, metalness: 0.0 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xecc9a7, roughness: 0.78, metalness: 0.0 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0xd9d9e0, roughness: 0.9, metalness: 0.02 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x4c3220, roughness: 0.6 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a845, roughness: 0.3, metalness: 0.88 });
    this.eyeMat = new THREE.MeshStandardMaterial({ color: 0x202020, emissive: 0x111111, emissiveIntensity: 0.2, roughness: 0.2 });

    // Legs (animated)
    const legGeo = new THREE.CylinderGeometry(0.08, 0.07, 0.55, 10);
    const shoeGeo = new THREE.BoxGeometry(0.16, 0.1, 0.26);
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x2a2320, roughness: 0.8 });

    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(-0.14, 0.5, 0);
    const llMesh = new THREE.Mesh(legGeo, dressMat);
    llMesh.position.y = -0.22;
    const lsMesh = new THREE.Mesh(shoeGeo, shoeMat);
    lsMesh.position.set(0, -0.46, 0.05);
    this.leftLeg.add(llMesh, lsMesh);

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(0.14, 0.5, 0);
    const rlMesh = new THREE.Mesh(legGeo, dressMat);
    rlMesh.position.y = -0.22;
    const rsMesh = new THREE.Mesh(shoeGeo, shoeMat);
    rsMesh.position.set(0, -0.46, 0.05);
    this.rightLeg.add(rlMesh, rsMesh);
    this.mesh.add(this.leftLeg, this.rightLeg);

    // Skirt & Torso (slightly hunched forward silhouette)
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 0.72, 14), dressMat);
    skirt.position.y = 0.78;
    skirt.castShadow = true;
    this.mesh.add(skirt);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.58, 12), shawlMat);
    torso.position.set(0, 1.32, 0.04);
    torso.rotation.x = 0.14;
    torso.castShadow = true;
    this.mesh.add(torso);

    // Front apron
    const apron = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.78, 0.04), apronMat);
    apron.position.set(0, 1.0, 0.32);
    apron.rotation.x = -0.14;
    this.mesh.add(apron);

    // Head group with hair bun, spectacles & glowing eyes
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.72, 0.1);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 16), skinMat);
    head.castShadow = true;
    this.headGroup.add(head);

    // Hair & bun on back
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
    hairCap.position.set(0, 0.04, -0.02);
    hairCap.rotation.x = -0.2;
    this.headGroup.add(hairCap);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), hairMat);
    bun.position.set(0, 0.14, -0.2);
    this.headGroup.add(bun);

    // Knitting needles poking out of the bun (humorous signature!)
    const pinGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.36, 6);
    const pin1 = new THREE.Mesh(pinGeo, brassMat);
    pin1.position.set(0.04, 0.19, -0.2);
    pin1.rotation.z = 0.65;
    const pin2 = new THREE.Mesh(pinGeo, brassMat);
    pin2.position.set(-0.04, 0.19, -0.2);
    pin2.rotation.z = -0.65;
    this.headGroup.add(pin1, pin2);

    // Nose & round glasses
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), skinMat);
    nose.position.set(0, -0.02, 0.21);
    this.headGroup.add(nose);

    const glassGeo = new THREE.TorusGeometry(0.06, 0.012, 8, 16);
    const gL = new THREE.Mesh(glassGeo, brassMat);
    gL.position.set(-0.08, 0.03, 0.195);
    const gR = new THREE.Mesh(glassGeo, brassMat);
    gR.position.set(0.08, 0.03, 0.195);
    this.headGroup.add(gL, gR);

    const eyeGeo = new THREE.SphereGeometry(0.026, 8, 8);
    const eL = new THREE.Mesh(eyeGeo, this.eyeMat);
    eL.position.set(-0.08, 0.03, 0.19);
    const eR = new THREE.Mesh(eyeGeo, this.eyeMat);
    eR.position.set(0.08, 0.03, 0.19);
    this.headGroup.add(eL, eR);

    this.mesh.add(this.headGroup);

    // Arms + wooden rolling pin/cane
    const armGeo = new THREE.CylinderGeometry(0.065, 0.055, 0.56, 8);
    this.leftArm = new THREE.Group();
    this.leftArm.position.set(-0.34, 1.48, 0.04);
    const la = new THREE.Mesh(armGeo, shawlMat);
    la.position.y = -0.24;
    this.leftArm.add(la);
    const handL = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), skinMat);
    handL.position.y = -0.52;
    this.leftArm.add(handL);

    this.rightArm = new THREE.Group();
    this.rightArm.position.set(0.34, 1.48, 0.04);
    const ra = new THREE.Mesh(armGeo, shawlMat);
    ra.position.y = -0.24;
    this.rightArm.add(ra);
    const handR = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), skinMat);
    handR.position.y = -0.52;
    this.rightArm.add(handR);

    // Wooden cane
    this.cane = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.92, 8), woodMat);
    this.cane.position.set(0, -0.78, 0.16);
    this.cane.rotation.x = 0.25;
    this.cane.castShadow = true;
    this.rightArm.add(this.cane);
    this.mesh.add(this.leftArm, this.rightArm);

    // Floating alert marker ("!" above head when spotting/chasing)
    this.alertSign = new THREE.Group();
    this.alertSign.position.set(0, 2.38, 0);
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.09, 0.34, 0.09),
      new THREE.MeshBasicMaterial({ color: 0xff4438 })
    );
    bar.position.y = 0.18;
    const dot = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.1, 0.1),
      new THREE.MeshBasicMaterial({ color: 0xff4438 })
    );
    dot.position.y = -0.06;
    this.alertSign.add(bar, dot);
    this.alertSign.visible = false;
    this.mesh.add(this.alertSign);

    this.mesh.position.copy(this.position);
    this.scene.add(this.mesh);
  }

  generatePatrolPoints() {
    this.patrolPoints = [
      new THREE.Vector3(0, 0, 4.2),     // Entrée
      new THREE.Vector3(-5.3, 0, 4.2),  // Salon
      new THREE.Vector3(-5.3, 0, -2.5), // Cuisine
      new THREE.Vector3(0, 0, -2.5),    // Salle à manger
      new THREE.Vector3(4.2, 0, 4.2),   // Salle de bain
      new THREE.Vector3(4.8, 0, -2.5),  // Chambre
    ];
    this.sleepPosition = new THREE.Vector3(4.8, 0, -2.5);
  }

  setDifficulty(difficulty) {
    this.difficulty = difficulty;
    const s = GAME_CONFIG.GRANNY.DIFFICULTY_SCALING[difficulty] || GAME_CONFIG.GRANNY.DIFFICULTY_SCALING.normal;
    this.speedMult = s.speedMult;
    this.hearingRange = GAME_CONFIG.GRANNY.HEARING_RANGE * s.hearingMult;
    this.visionRange = GAME_CONFIG.GRANNY.VISION_RANGE * s.hearingMult;
  }

  _say(list) {
    const now = performance.now();
    if (now - this.lastBarkTime < 4500) return;
    this.lastBarkTime = now;
    const msg = list[Math.floor(Math.random() * list.length)];
    this.emit('bark', msg);
  }

  _setDestination(pos) {
    if (!pos) return;
    const target = new THREE.Vector3(pos.x, 0, pos.z);
    if (this.house && typeof this.house.findPath === 'function') {
      this.path = this.house.findPath(this.position, target);
      this.pathIndex = 0;
    } else {
      this.path = [target];
      this.pathIndex = 0;
    }
  }

  update(deltaTime, player) {
    if (!this.mesh) return;
    this.stateTimer += deltaTime;
    this.pathRefreshTimer -= deltaTime;

    this.updateSuspicion(deltaTime);
    this.perceivePlayer(player);
    this.stateMachine(deltaTime, player);
    this.followPath(deltaTime);
    this.updateVisuals(deltaTime);

    // Open closed doors Granny walks right up to
    if (this.house && this.house.doors && this.state !== GAME_CONFIG.GRANNY_STATES.SLEEPING) {
      for (const d of this.house.doors) {
        if (!d.isOpen && d.group.position.distanceTo(this.position) < 1.55) {
          d.toggle();
        }
      }
    }
  }

  updateSuspicion(deltaTime) {
    const decay = this.state === GAME_CONFIG.GRANNY_STATES.CHASING ? 1.5 : GAME_CONFIG.GRANNY.SUSPICION_DECAY;
    this.suspicion = Math.max(0, this.suspicion - decay * deltaTime);
    if (this.rageMode) {
      this.rageTimer -= deltaTime;
      if (this.rageTimer <= 0) this.rageMode = false;
    }
  }

  perceivePlayer(player) {
    if (!player || player.isHidden) return;
    // Granny stays on ground floor — harder to spot player upstairs in attic or down in basement
    const yDiff = Math.abs(player.position.y - this.position.y);
    const toPlayer = new THREE.Vector3().subVectors(player.position, this.position);
    const distance = Math.hypot(toPlayer.x, toPlayer.z);

    // Vision cone check
    if (yDiff < 1.8 && distance < this.visionRange) {
      const dir = new THREE.Vector3(toPlayer.x, 0, toPlayer.z).normalize();
      const forward = new THREE.Vector3(0, 0, 1).applyEuler(this.rotation);
      const dot = forward.dot(dir);
      const wideDetect = distance < 2.3; // Feel player right behind her!

      if (dot > Math.cos(this.visionAngle) || wideDetect) {
        const origin = new THREE.Vector3(this.position.x, 1.55, this.position.z);
        const target = new THREE.Vector3(player.position.x, player.position.y + 1.2, player.position.z);
        const rayDir = target.clone().sub(origin).normalize();
        const rayDist = origin.distanceTo(target);
        this.raycaster.set(origin, rayDir);
        this.raycaster.far = rayDist;
        const walls = this.house ? this.house.getCollisionObjects() : [];
        const hits = this.raycaster.intersectObjects(walls, false);
        const blocked = hits.length > 0 && hits[0].distance < rayDist - 0.35;

        if (!blocked) {
          this.lastKnownPlayerPos = player.position.clone();
          this.increaseSuspicion(45);
          if (this.state !== GAME_CONFIG.GRANNY_STATES.CHASING) {
            this.changeState(GAME_CONFIG.GRANNY_STATES.CHASING);
            this._say(GAME_CONFIG.GRANNY_QUIPS_CHASE);
            this.emit('playerSpotted', player.position);
          }
          return;
        }
      }
    }

    // Hearing check (noise + distance)
    if (player.noiseLevel > 18) {
      const hearDist = this.hearingRange * (0.45 + player.noiseLevel / 100);
      if (distance < hearDist) {
        this.lastHeardNoisePos = player.position.clone();
        this.increaseSuspicion(GAME_CONFIG.GRANNY.SUSPICION_INCREASE * 0.45);
        if (this.state === GAME_CONFIG.GRANNY_STATES.SLEEPING || this.state === GAME_CONFIG.GRANNY_STATES.PATROLLING || this.state === GAME_CONFIG.GRANNY_STATES.RETURNING) {
          this.changeState(GAME_CONFIG.GRANNY_STATES.HEARING);
          this._say(GAME_CONFIG.GRANNY_QUIPS_HEAR);
          this.emit('noiseHeard', player.position, player.noiseLevel);
        }
      }
    }
  }

  increaseSuspicion(amount) {
    this.suspicion = Math.min(this.maxSuspicion, this.suspicion + amount);
    if (this.suspicion >= 85 && !this.rageMode) {
      this.rageMode = true;
      this.rageTimer = 10;
    }
  }

  stateMachine(deltaTime, player) {
    const S = GAME_CONFIG.GRANNY_STATES;
    switch (this.state) {
      case S.SLEEPING:
        this.currentSpeed = 0;
        // Wake up after a short cozy nap so gameplay stays exciting!
        if (this.stateTimer > 6.0 || this.suspicion > 25) {
          this.changeState(S.PATROLLING);
        }
        break;

      case S.PATROLLING:
        this.currentSpeed = GAME_CONFIG.GRANNY.PATROL_SPEED * this.speedMult;
        const target = this.patrolPoints[this.currentPatrolIndex];
        if (!target) break;
        const dist = Math.hypot(this.position.x - target.x, this.position.z - target.z);
        if (dist < 0.9) {
          this.patrolWaitTimer += deltaTime;
          if (this.patrolWaitTimer > 2.2) {
            this.currentPatrolIndex = (this.currentPatrolIndex + 1) % this.patrolPoints.length;
            this.patrolWaitTimer = 0;
            this._setDestination(this.patrolPoints[this.currentPatrolIndex]);
          }
        } else if (this.path.length === 0) {
          this._setDestination(target);
        }
        break;

      case S.HEARING:
        this.currentSpeed = GAME_CONFIG.GRANNY.WALK_SPEED * this.speedMult;
        if (this.lastHeardNoisePos) {
          if (this.pathRefreshTimer <= 0) {
            this._setDestination(this.lastHeardNoisePos);
            this.pathRefreshTimer = 1.2;
          }
          if (Math.hypot(this.position.x - this.lastHeardNoisePos.x, this.position.z - this.lastHeardNoisePos.z) < 1.8) {
            this.changeState(S.INSPECTING);
          }
        } else {
          this.changeState(S.PATROLLING);
        }
        break;

      case S.INSPECTING:
        this.currentSpeed = 0;
        this.searchTimer += deltaTime;
        this.rotation.y += Math.sin(this.searchTimer * 2.1) * deltaTime * 1.6;
        if (this.searchTimer > 3.2) {
          this.changeState(this.suspicion > 35 ? S.SEARCHING : S.PATROLLING);
        }
        break;

      case S.SEARCHING:
        this.currentSpeed = GAME_CONFIG.GRANNY.WALK_SPEED * this.speedMult;
        this.searchTimer += deltaTime;
        if (this.lastKnownPlayerPos && this.path.length === 0) {
          this._setDestination(this.lastKnownPlayerPos);
        }
        if (this.searchTimer > GAME_CONFIG.GRANNY.SEARCH_TIME || this.suspicion < 12) {
          this.changeState(S.PATROLLING);
        }
        break;

      case S.CHASING:
        this.currentSpeed = GAME_CONFIG.GRANNY.RUN_SPEED * this.speedMult * (this.rageMode ? 1.12 : 1.0);
        if (player && !player.isHidden) {
          const d = Math.hypot(this.position.x - player.position.x, this.position.z - player.position.z);
          if (this.pathRefreshTimer <= 0) {
            this._setDestination(player.position);
            this.pathRefreshTimer = 0.35;
          }
          if (d < this.attackRange && Math.abs(this.position.y - player.position.y) < 1.3) {
            this.emit('attack', player);
            this.changeState(S.SEARCHING);
          }
          // If player escaped outside near van or hid far away, eventually lose track
          if (d > this.visionRange * 1.45 && this.suspicion < 45) {
            this.changeState(S.SEARCHING);
          }
        } else {
          this.changeState(S.SEARCHING);
        }
        break;

      case S.RETURNING:
        this.currentSpeed = GAME_CONFIG.GRANNY.PATROL_SPEED * this.speedMult;
        if (this.path.length === 0) this._setDestination(this.sleepPosition);
        if (Math.hypot(this.position.x - this.sleepPosition.x, this.position.z - this.sleepPosition.z) < 1.2) {
          this.changeState(S.SLEEPING);
        }
        break;
    }
  }

  followPath(deltaTime) {
    if (this.currentSpeed <= 0.01 || this.pathIndex >= this.path.length) return;
    const node = this.path[this.pathIndex];
    const dx = node.x - this.position.x;
    const dz = node.z - this.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.45) {
      this.pathIndex++;
      if (this.pathIndex >= this.path.length) this.path = [];
      return;
    }

    const desiredYaw = Math.atan2(dx, dz);
    const diff = MathUtils.normalizeAngle(desiredYaw - this.rotation.y);
    this.rotation.y += THREE.MathUtils.clamp(diff, -5.5 * deltaTime, 5.5 * deltaTime);

    const step = Math.min(dist, this.currentSpeed * deltaTime);
    this.position.x += (dx / dist) * step;
    this.position.z += (dz / dist) * step;
  }

  updateVisuals(deltaTime) {
    this.mesh.position.x = this.position.x;
    this.mesh.position.z = this.position.z;
    this.mesh.position.y = this.position.y;
    this.mesh.rotation.y = this.rotation.y;

    const S = GAME_CONFIG.GRANNY_STATES;
    if (this.currentSpeed > 0.2) {
      this.walkPhase += deltaTime * (this.currentSpeed * 2.6);
      const swing = Math.sin(this.walkPhase) * (this.state === S.CHASING ? 0.65 : 0.35);
      this.leftLeg.rotation.x = swing;
      this.rightLeg.rotation.x = -swing;
      this.leftArm.rotation.x = -swing * 0.8;
      this.rightArm.rotation.x = this.state === S.CHASING ? -1.35 + Math.sin(this.walkPhase * 1.6) * 0.35 : swing * 0.6;
      this.mesh.position.y = this.position.y + Math.abs(Math.sin(this.walkPhase)) * 0.06;
    } else {
      // Gentle breathing bob
      this.leftLeg.rotation.x *= 0.85;
      this.rightLeg.rotation.x *= 0.85;
      this.leftArm.rotation.x *= 0.85;
      this.rightArm.rotation.x *= 0.85;
      this.headGroup.rotation.x = this.state === S.SLEEPING ? 0.25 + Math.sin(this.stateTimer * 1.5) * 0.06 : 0;
    }

    // Eye glow & floating alert icon
    if (this.state === S.CHASING) {
      this.eyeMat.emissive.setHex(0xff2b20);
      this.eyeMat.emissiveIntensity = 2.6;
      this.alertSign.visible = true;
      this.alertSign.rotation.y += deltaTime * 4;
    } else if (this.state === S.HEARING || this.state === S.INSPECTING || this.state === S.SEARCHING) {
      this.eyeMat.emissive.setHex(0xffa732);
      this.eyeMat.emissiveIntensity = 1.6;
      this.alertSign.visible = true;
      this.alertSign.rotation.y += deltaTime * 2;
    } else {
      this.eyeMat.emissive.setHex(0x111111);
      this.eyeMat.emissiveIntensity = 0.2;
      this.alertSign.visible = false;
    }
  }

  changeState(newState) {
    if (this.state === newState) return;
    this.previousState = this.state;
    this.state = newState;
    this.stateTimer = 0;
    this.searchTimer = 0;
    this.path = [];
    this.pathIndex = 0;
    this.emit('stateChanged', newState, this.previousState);
  }

  onNoiseHeard(position, intensity) {
    if (intensity >= 20) {
      this.lastHeardNoisePos = position.clone();
      this.increaseSuspicion(Math.min(55, intensity * 0.85));
      if (this.state !== GAME_CONFIG.GRANNY_STATES.CHASING) {
        this.changeState(GAME_CONFIG.GRANNY_STATES.HEARING);
        this._say(GAME_CONFIG.GRANNY_QUIPS_HEAR);
      }
    }
  }

  getState() {
    return this.state;
  }

  getSuspicion() {
    return this.suspicion / this.maxSuspicion;
  }

  dispose() {
    this.clear();
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) o.material.dispose();
      });
    }
  }
}
