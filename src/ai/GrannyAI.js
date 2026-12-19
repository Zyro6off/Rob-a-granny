import * as THREE from 'three';
import { EventEmitter } from '../utils/helpers.js';
import { GAME_CONFIG } from '../utils/constants.js';
import { MathUtils } from '../utils/helpers.js';

export class GrannyAI extends EventEmitter {
  constructor(scene, navMesh, house) {
    super();
    this.scene = scene;
    this.navMesh = navMesh;
    this.house = house;
    this.state = GAME_CONFIG.GRANNY_STATES.SLEEPING;
    this.previousState = null;
    this.position = new THREE.Vector3();
    this.rotation = new THREE.Euler(0, 0, 0, 'YXZ');
    this.velocity = new THREE.Vector3();
    this.targetPosition = null;
    this.targetRotation = 0;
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
    this.hearingRange = GAME_CONFIG.GRANNY.HEARING_RANGE;
    this.visionRange = GAME_CONFIG.GRANNY.VISION_RANGE;
    this.visionAngle = GAME_CONFIG.GRANNY.VISION_ANGLE;
    this.attackRange = GAME_CONFIG.GRANNY.ATTACK_RANGE;
    this.mesh = null;
    this.animations = {};
    this.mixer = null;
    this.currentAction = null;
    this.stuckTimer = 0;
    this.lastPosition = new THREE.Vector3();
    this.path = [];
    this.pathIndex = 0;
    this.recalculatePathTimer = 0;
    this.investigationTargets = [];
    this.rageMode = false;
    this.rageTimer = 0;
    this.initMesh();
    this.generatePatrolPoints();
  }
  initMesh() {
    const bodyGeometry = new THREE.CapsuleGeometry(0.35, 1.2, 4, 8);
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0x8b7355,
      roughness: 0.8,
      metalness: 0.1,
    });
    this.mesh = new THREE.Group();
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    body.position.y = 1.0;
    body.castShadow = true;
    body.receiveShadow = true;
    this.mesh.add(body);
    const headGeometry = new THREE.SphereGeometry(0.2, 16, 16);
    const headMaterial = new THREE.MeshStandardMaterial({ color: 0xf5d6b4, roughness: 0.9 });
    const head = new THREE.Mesh(headGeometry, headMaterial);
    head.position.y = 1.85;
    head.castShadow = true;
    this.mesh.add(head);
    const hairGeometry = new THREE.SphereGeometry(0.22, 16, 16);
    const hairMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
    const hair = new THREE.Mesh(hairGeometry, hairMaterial);
    hair.position.y = 1.95;
    hair.scale.y = 0.7;
    this.mesh.add(hair);
    const apronGeometry = new THREE.PlaneGeometry(0.5, 0.6);
    const apronMaterial = new THREE.MeshStandardMaterial({ color: 0x8b4513, side: THREE.DoubleSide, roughness: 0.9 });
    const apron = new THREE.Mesh(apronGeometry, apronMaterial);
    apron.position.set(0, 1.1, 0.3);
    apron.rotation.x = -0.2;
    this.mesh.add(apron);
    const caneGeometry = new THREE.CylinderGeometry(0.02, 0.02, 0.9, 8);
    const caneMaterial = new THREE.MeshStandardMaterial({ color: 0x4a3728 });
    this.cane = new THREE.Mesh(caneGeometry, caneMaterial);
    this.cane.position.set(-0.35, 0.45, 0.2);
    this.cane.rotation.z = -0.3;
    this.cane.castShadow = true;
    this.mesh.add(this.cane);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.scene.add(this.mesh);
  }
  generatePatrolPoints() {
    if (this.house && this.house.rooms) {
      this.house.rooms.forEach(room => {
        if (room.center && room.type !== 'bedroom') {
          this.patrolPoints.push(room.center.clone());
        }
      });
      if (this.house.bedroom) {
        this.sleepPosition = this.house.bedroom.center.clone();
        this.sleepPosition.y = 0;
      }
    }
    if (this.patrolPoints.length === 0) {
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        this.patrolPoints.push(new THREE.Vector3(Math.cos(angle) * 5, 0, Math.sin(angle) * 5));
      }
      this.sleepPosition = new THREE.Vector3(0, 0, 0);
    }
  }
  setDifficulty(difficulty) {
    this.difficulty = difficulty;
    const scaling = GAME_CONFIG.GRANNY.DIFFICULTY_SCALING[difficulty] || GAME_CONFIG.GRANNY.DIFFICULTY_SCALING.normal;
    this.hearingRange = GAME_CONFIG.GRANNY.HEARING_RANGE * scaling.hearingMult;
    this.visionRange = GAME_CONFIG.GRANNY.VISION_RANGE * scaling.hearingMult;
    this.currentSpeed = GAME_CONFIG.GRANNY.WALK_SPEED * scaling.speedMult;
  }
  update(deltaTime, player) {
    if (!this.mesh) return;
    this.stateTimer += deltaTime;
    this.updateSuspicion(deltaTime);
    this.perceivePlayer(player);
    this.stateMachine(deltaTime, player);
    this.move(deltaTime);
    this.updateMesh(deltaTime);
    this.updateAnimations(deltaTime);
    this.checkStuck(deltaTime);
  }
  updateSuspicion(deltaTime) {
    this.suspicion = Math.max(0, this.suspicion - GAME_CONFIG.GRANNY.SUSPICION_DECAY * deltaTime);
    if (this.rageMode) {
      this.rageTimer -= deltaTime;
      if (this.rageTimer <= 0) this.rageMode = false;
    }
    this.emit('suspicionChanged', this.suspicion / this.maxSuspicion);
  }
  perceivePlayer(player) {
    if (!player || !player.enabled) return;
    const playerPos = player.position.clone();
    const toPlayer = playerPos.clone().sub(this.position);
    const distance = toPlayer.length();
    const direction = toPlayer.normalize();
    const forward = new THREE.Vector3(0, 0, -1).applyEuler(this.rotation);
    const dot = forward.dot(direction);
    const inVisionCone = dot > Math.cos(this.visionAngle);
    const inVisionRange = distance < this.visionRange;
    const canSee = inVisionCone && inVisionRange && !player.isHidden;
    if (canSee) {
      this.raycaster = this.raycaster || new THREE.Raycaster();
      this.raycaster.set(this.position.clone().add(new THREE.Vector3(0, 1.5, 0)), direction);
      this.raycaster.far = distance;
      const hits = this.raycaster.intersectObjects(this.scene.children, true);
      const blocked = hits.some(h => h.object !== this.mesh && h.distance < distance);
      if (!blocked) {
        this.lastKnownPlayerPos = playerPos.clone();
        this.increaseSuspicion(GAME_CONFIG.GRANNY.SUSPICION_INCREASE * 3);
        this.emit('playerSpotted', playerPos);
        if (this.state !== GAME_CONFIG.GRANNY_STATES.CHASING) {
          this.changeState(GAME_CONFIG.GRANNY_STATES.CHASING);
        }
      }
    }
    if (player.noiseLevel > 20) {
      const hearDistance = this.hearingRange * (player.noiseLevel / 100);
      if (distance < hearDistance) {
        this.lastHeardNoisePos = playerPos.clone();
        this.increaseSuspicion(GAME_CONFIG.GRANNY.SUSPICION_INCREASE);
        this.emit('noiseHeard', playerPos, player.noiseLevel);
        if (this.state === GAME_CONFIG.GRANNY_STATES.SLEEPING || this.state === GAME_CONFIG.GRANNY_STATES.PATROLLING) {
          this.changeState(GAME_CONFIG.GRANNY_STATES.HEARING);
        }
      }
    }
  }
  increaseSuspicion(amount) {
    this.suspicion = Math.min(this.maxSuspicion, this.suspicion + amount);
    if (this.suspicion >= this.maxSuspicion * 0.8 && !this.rageMode) {
      this.rageMode = true;
      this.rageTimer = 10;
      this.emit('rageMode', true);
    }
  }
  stateMachine(deltaTime, player) {
    switch (this.state) {
      case GAME_CONFIG.GRANNY_STATES.SLEEPING:
        this.stateSleeping(deltaTime, player);
        break;
      case GAME_CONFIG.GRANNY_STATES.PATROLLING:
        this.statePatrolling(deltaTime, player);
        break;
      case GAME_CONFIG.GRANNY_STATES.HEARING:
        this.stateHearing(deltaTime, player);
        break;
      case GAME_CONFIG.GRANNY_STATES.INSPECTING:
        this.stateInspecting(deltaTime, player);
        break;
      case GAME_CONFIG.GRANNY_STATES.SEARCHING:
        this.stateSearching(deltaTime, player);
        break;
      case GAME_CONFIG.GRANNY_STATES.CHASING:
        this.stateChasing(deltaTime, player);
        break;
      case GAME_CONFIG.GRANNY_STATES.RETURNING:
        this.stateReturning(deltaTime, player);
        break;
    }
  }
  stateSleeping(deltaTime, player) {
    this.currentSpeed = 0;
    if (this.suspicion > 30 || (this.lastHeardNoisePos && this.position.distanceTo(this.lastHeardNoisePos) < this.hearingRange)) {
      this.changeState(GAME_CONFIG.GRANNY_STATES.HEARING);
    } else if (this.stateTimer > 30 + Math.random() * 60) {
      this.changeState(GAME_CONFIG.GRANNY_STATES.PATROLLING);
    }
  }
  statePatrolling(deltaTime, player) {
    this.currentSpeed = GAME_CONFIG.GRANNY.PATROL_SPEED;
    if (this.patrolPoints.length === 0) return;
    const target = this.patrolPoints[this.currentPatrolIndex];
    const dist = this.position.distanceTo(target);
    if (dist < 1) {
      this.patrolWaitTimer += deltaTime;
      const waitTime = GAME_CONFIG.GRANNY.PATROL_WAIT_TIME.min + Math.random() * (GAME_CONFIG.GRANNY.PATROL_WAIT_TIME.max - GAME_CONFIG.GRANNY.PATROL_WAIT_TIME.min);
      if (this.patrolWaitTimer > waitTime) {
        this.currentPatrolIndex = (this.currentPatrolIndex + 1) % this.patrolPoints.length;
        this.patrolWaitTimer = 0;
      }
    } else {
      this.patrolWaitTimer = 0;
      this.setTargetPosition(target);
    }
    if (this.suspicion > 50) {
      this.changeState(GAME_CONFIG.GRANNY_STATES.SEARCHING);
    }
  }
  stateHearing(deltaTime, player) {
    this.currentSpeed = GAME_CONFIG.GRANNY.WALK_SPEED;
    if (this.lastHeardNoisePos) {
      this.setTargetPosition(this.lastHeardNoisePos);
      if (this.position.distanceTo(this.lastHeardNoisePos) < 2) {
        this.changeState(GAME_CONFIG.GRANNY_STATES.INSPECTING);
      }
    } else {
      this.changeState(GAME_CONFIG.GRANNY_STATES.PATROLLING);
    }
  }
  stateInspecting(deltaTime, player) {
    this.currentSpeed = 0;
    this.searchTimer += deltaTime;
    this.rotation.y += deltaTime * 0.5;
    if (this.searchTimer > 3) {
      if (this.suspicion > 40) {
        this.changeState(GAME_CONFIG.GRANNY_STATES.SEARCHING);
      } else {
        this.changeState(GAME_CONFIG.GRANNY_STATES.PATROLLING);
      }
    }
  }
  stateSearching(deltaTime, player) {
    this.currentSpeed = GAME_CONFIG.GRANNY.WALK_SPEED;
    this.searchTimer += deltaTime;
    if (this.lastKnownPlayerPos) {
      this.setTargetPosition(this.lastKnownPlayerPos);
      if (this.position.distanceTo(this.lastKnownPlayerPos) < 2) {
        this.investigationTargets.push(this.lastKnownPlayerPos.clone());
        this.lastKnownPlayerPos = null;
      }
    } else if (this.investigationTargets.length > 0) {
      const target = this.investigationTargets[0];
      this.setTargetPosition(target);
      if (this.position.distanceTo(target) < 1.5) {
        this.investigationTargets.shift();
      }
    } else {
      this.searchTimer = GAME_CONFIG.GRANNY.SEARCH_TIME;
    }
    if (this.searchTimer > GAME_CONFIG.GRANNY.SEARCH_TIME) {
      this.changeState(GAME_CONFIG.GRANNY_STATES.RETURNING);
    }
    if (this.suspicion < 20) {
      this.changeState(GAME_CONFIG.GRANNY_STATES.RETURNING);
    }
  }
  stateChasing(deltaTime, player) {
    this.currentSpeed = GAME_CONFIG.GRANNY.RUN_SPEED;
    if (player && player.position) {
      this.setTargetPosition(player.position);
      const dist = this.position.distanceTo(player.position);
      if (dist < this.attackRange) {
        this.attack(player);
      }
    } else if (this.lastKnownPlayerPos) {
      this.setTargetPosition(this.lastKnownPlayerPos);
      if (this.position.distanceTo(this.lastKnownPlayerPos) < 2) {
        this.lastKnownPlayerPos = null;
      }
    } else {
      this.changeState(GAME_CONFIG.GRANNY_STATES.SEARCHING);
    }
    if (this.suspicion < 30) {
      this.changeState(GAME_CONFIG.GRANNY_STATES.SEARCHING);
    }
  }
  stateReturning(deltaTime, player) {
    this.currentSpeed = GAME_CONFIG.GRANNY.WALK_SPEED;
    if (this.sleepPosition) {
      this.setTargetPosition(this.sleepPosition);
      if (this.position.distanceTo(this.sleepPosition) < 2) {
        this.changeState(GAME_CONFIG.GRANNY_STATES.SLEEPING);
      }
    } else {
      this.changeState(GAME_CONFIG.GRANNY_STATES.PATROLLING);
    }
  }
  changeState(newState) {
    if (this.state === newState) return;
    this.previousState = this.state;
    this.state = newState;
    this.stateTimer = 0;
    this.searchTimer = 0;
    this.emit('stateChanged', newState, this.previousState);
  }
  setTargetPosition(pos) {
    this.targetPosition = pos.clone();
    this.targetPosition.y = 0;
  }
  move(deltaTime) {
    if (!this.targetPosition) return;
    const toTarget = this.targetPosition.clone().sub(this.position);
    toTarget.y = 0;
    const distance = toTarget.length();
    if (distance < 0.5) {
      this.velocity.set(0, 0, 0);
      return;
    }
    const desiredDir = toTarget.normalize();
    const currentForward = new THREE.Vector3(0, 0, -1).applyEuler(this.rotation);
    const angle = Math.atan2(desiredDir.x, desiredDir.z) - Math.atan2(currentForward.x, currentForward.z);
    const normalizedAngle = MathUtils.normalizeAngle(angle);
    this.rotation.y += THREE.MathUtils.clamp(normalizedAngle, -3 * deltaTime, 3 * deltaTime);
    const forward = new THREE.Vector3(0, 0, -1).applyEuler(this.rotation);
    this.velocity.x = forward.x * this.currentSpeed;
    this.velocity.z = forward.z * this.currentSpeed;
    this.position.addScaledVector(this.velocity, deltaTime);
  }
  updateMesh(deltaTime) {
    this.mesh.position.lerp(this.position.clone().add(new THREE.Vector3(0, 1, 0)), 10 * deltaTime);
    this.mesh.rotation.y = THREE.MathUtils.lerp(this.mesh.rotation.y, this.rotation.y, 10 * deltaTime);
    const walkCycle = this.position.distanceTo(this.lastPosition) > 0.01 ? Date.now() * 0.01 : 0;
    if (this.cane) {
      this.cane.rotation.z = -0.3 + Math.sin(walkCycle) * 0.2 * (this.currentSpeed / GAME_CONFIG.GRANNY.RUN_SPEED);
    }
    this.lastPosition.copy(this.position);
  }
  updateAnimations(deltaTime) {
    if (this.mixer) this.mixer.update(deltaTime);
  }
  checkStuck(deltaTime) {
    const moved = this.position.distanceTo(this.lastPosition);
    if (moved < 0.05 && this.currentSpeed > 0) {
      this.stuckTimer += deltaTime;
      if (this.stuckTimer > 2) {
        this.targetPosition = null;
        this.stuckTimer = 0;
        if (this.state === GAME_CONFIG.GRANNY_STATES.CHASING) {
          this.changeState(GAME_CONFIG.GRANNY_STATES.SEARCHING);
        }
      }
    } else {
      this.stuckTimer = 0;
    }
  }
  attack(player) {
    this.emit('attack', player);
    this.changeState(GAME_CONFIG.GRANNY_STATES.SEARCHING);
  }
  onNoiseHeard(position, intensity) {
    if (intensity > 10) {
      this.lastHeardNoisePos = position.clone();
      this.increaseSuspicion(intensity * 0.5);
    }
  }
  onObjectDisturbed(object) {
    this.increaseSuspicion(10);
    this.lastHeardNoisePos = object.position.clone();
    if (this.state === GAME_CONFIG.GRANNY_STATES.SLEEPING || this.state === GAME_CONFIG.GRANNY_STATES.PATROLLING) {
      this.changeState(GAME_CONFIG.GRANNY_STATES.HEARING);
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
      this.mesh.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
    }
    if (this.mixer) this.mixer = null;
  }
}
