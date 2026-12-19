import * as THREE from 'three';
import { EventEmitter } from '../utils/helpers.js';
import { GAME_CONFIG } from '../utils/constants.js';

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _moveDir = new THREE.Vector3();

export class PlayerController extends EventEmitter {
  constructor(camera, domElement) {
    super();
    this.camera = camera;
    this.domElement = domElement;
    this.enabled = true;
    this.position = new THREE.Vector3(0, 0, 10.6);
    this.velocity = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    this.isGrounded = true;
    this.isCrouching = false;
    this.isRunning = false;
    this.isWalking = false;

    // Upgradeable stats
    this.speedMult = 1.0;
    this.noiseReduction = 0.0;
    this.walkNoiseMult = 1.0;
    this.stamina = GAME_CONFIG.PLAYER.STAMINA_MAX;
    this.maxStamina = GAME_CONFIG.PLAYER.STAMINA_MAX;
    this.staminaRegenBonus = 0;

    this.headBobTime = 0;
    this.crouchTransition = 0;
    this.currentCameraHeight = GAME_CONFIG.PLAYER.CAMERA_HEIGHT;
    this.noiseLevel = 0;
    this.maxNoiseLevel = 100;
    this.noiseDecay = 28;
    this.footstepTimer = 0;
    this.collisionRadius = GAME_CONFIG.PLAYER.COLLISION_RADIUS;
    this.interactionDistance = GAME_CONFIG.PLAYER.INTERACTION_DISTANCE;
    this.raycaster = new THREE.Raycaster();
    this.hidingSpot = null;
    this.isHidden = false;
    this.flashlight = null;
    this.flashlightEnabled = false;
    this.initFlashlight();
  }

  initFlashlight() {
    this.flashlight = new THREE.SpotLight(0xfff5dc, 12, 18, Math.PI / 5.2, 0.5, 1.4);
    this.flashlight.castShadow = false; // Keep GPU budget crisp & fast
    this.flashlight.visible = false;
    this.camera.add(this.flashlight);
    this.camera.add(this.flashlight.target);
    this.flashlight.position.set(0.18, -0.14, -0.15);
    this.flashlight.target.position.set(0, -0.05, -6);
  }

  applyFlashlightBoost(level = 0) {
    if (!this.flashlight) return;
    this.flashlight.intensity = 12 + level * 8;
    this.flashlight.distance = 18 + level * 10;
    this.flashlight.angle = Math.PI / 5.2 + level * 0.08;
  }

  toggleFlashlight() {
    this.flashlightEnabled = !this.flashlightEnabled;
    if (this.flashlight) this.flashlight.visible = this.flashlightEnabled;
    return this.flashlightEnabled;
  }

  update(deltaTime, input, house, scene) {
    if (this.isHidden) {
      this.noiseLevel = Math.max(0, this.noiseLevel - this.noiseDecay * 1.4 * deltaTime);
      this.stamina = Math.min(this.maxStamina, this.stamina + (GAME_CONFIG.PLAYER.STAMINA_REGEN + this.staminaRegenBonus) * deltaTime);
      if (this.hidingSpot) {
        this.camera.position.lerp(this.hidingSpot.cameraPosition, Math.min(1, deltaTime * 8));
        this.camera.lookAt(this.hidingSpot.lookAt);
      }
      return;
    }

    if (!this.enabled) return;

    this.handleInput(input);
    this.updateMovement(deltaTime, house);
    this.updateCrouch(deltaTime);
    this.updateCamera(deltaTime);
    this.updateStamina(deltaTime);
    this.updateNoise(deltaTime);
    this.checkInteractions(house ? house.getInteractables() : scene.children);
  }

  handleInput(input) {
    this.direction.set(0, 0, 0);
    this.isWalking = false;
    this.isRunning = false;

    if (input.isActionPressed('FORWARD')) this.direction.z -= 1;
    if (input.isActionPressed('BACKWARD')) this.direction.z += 1;
    if (input.isActionPressed('LEFT')) this.direction.x -= 1;
    if (input.isActionPressed('RIGHT')) this.direction.x += 1;

    const tm = input.getTouchMove?.();
    if (tm && (Math.abs(tm.x) > 0.1 || Math.abs(tm.y) > 0.1)) {
      this.direction.x += tm.x;
      this.direction.z += tm.y;
    }

    const gp = input.getGamepadState?.();
    if (gp && (Math.abs(gp.axes[0]) > 0.12 || Math.abs(gp.axes[1]) > 0.12)) {
      this.direction.x += gp.axes[0];
      this.direction.z += gp.axes[1];
    }

    const crouching = input.isActionPressed('CROUCH');
    if (this.direction.lengthSq() > 0.01) {
      this.direction.normalize();
      this.isWalking = true;
      const wantRun = input.isActionPressed('RUN') || !!gp?.buttons[5]?.pressed;
      if (wantRun && this.stamina > 8 && !crouching) {
        this.isRunning = true;
        this.isCrouching = false;
        this.currentSpeed = GAME_CONFIG.PLAYER.RUN_SPEED * this.speedMult;
      } else {
        this.isCrouching = crouching;
        this.currentSpeed = (crouching ? GAME_CONFIG.PLAYER.CROUCH_SPEED : GAME_CONFIG.PLAYER.MOVE_SPEED) * this.speedMult;
      }
    } else {
      this.isCrouching = crouching;
      this.currentSpeed = 0;
    }

    if (input.isActionPressed('JUMP') && this.isGrounded && !this.isCrouching) {
      this.velocity.y = GAME_CONFIG.PLAYER.JUMP_FORCE;
      this.isGrounded = false;
      this.makeNoise(GAME_CONFIG.NOISE.JUMP * this.walkNoiseMult);
    }
  }

  _resolveCollisions(x, z, y, colliders) {
    const r = this.collisionRadius;
    const minPlayerY = y + 0.2;
    const maxPlayerY = y + this.currentCameraHeight + 0.05;
    let outX = x;
    let outZ = z;

    for (const c of colliders) {
      if (!c.active) continue;
      if (maxPlayerY <= c.minY || minPlayerY >= c.maxY) continue;
      const closestX = Math.max(c.minX, Math.min(outX, c.maxX));
      const closestZ = Math.max(c.minZ, Math.min(outZ, c.maxZ));
      const dx = outX - closestX;
      const dz = outZ - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < r * r) {
        if (distSq > 0.00001) {
          const dist = Math.sqrt(distSq);
          const push = r - dist;
          outX += (dx / dist) * push;
          outZ += (dz / dist) * push;
        } else {
          // Inside box: push out toward nearest edge
          const penL = outX - c.minX;
          const penR = c.maxX - outX;
          const penT = outZ - c.minZ;
          const penB = c.maxZ - outZ;
          const m = Math.min(penL, penR, penT, penB);
          if (m === penL) outX = c.minX - r;
          else if (m === penR) outX = c.maxX + r;
          else if (m === penT) outZ = c.minZ - r;
          else outZ = c.maxZ + r;
        }
      }
    }
    return { x: outX, z: outZ };
  }

  updateMovement(deltaTime, house) {
    this.camera.getWorldDirection(_forward);
    _forward.y = 0;
    if (_forward.lengthSq() > 0.0001) _forward.normalize();
    _right.crossVectors(_forward, _up).normalize();

    _moveDir.set(0, 0, 0);
    _moveDir.addScaledVector(_forward, -this.direction.z);
    _moveDir.addScaledVector(_right, this.direction.x);
    if (_moveDir.lengthSq() > 0) _moveDir.normalize();

    const targetVx = _moveDir.x * this.currentSpeed;
    const targetVz = _moveDir.z * this.currentSpeed;
    const accel = 1 - Math.exp(-14 * deltaTime);
    this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, targetVx, accel);
    this.velocity.z = THREE.MathUtils.lerp(this.velocity.z, targetVz, accel);

    const nextX = this.position.x + this.velocity.x * deltaTime;
    const nextZ = this.position.z + this.velocity.z * deltaTime;

    if (house && house.colliders) {
      const resolved = this._resolveCollisions(nextX, nextZ, this.position.y, house.colliders);
      this.position.x = resolved.x;
      this.position.z = resolved.z;
    } else {
      this.position.x = nextX;
      this.position.z = nextZ;
    }

    // Vertical gravity & staircase elevation
    const groundY = house && house.getFloorHeightAt ? house.getFloorHeightAt(this.position.x, this.position.z, this.position.y) : 0;
    this.velocity.y -= GAME_CONFIG.PLAYER.GRAVITY * deltaTime;
    this.position.y += this.velocity.y * deltaTime;

    if (this.position.y <= groundY) {
      this.position.y = groundY;
      this.velocity.y = 0;
      this.isGrounded = true;
    }
  }

  updateCrouch(deltaTime) {
    const dir = this.isCrouching ? 1 : -1;
    this.crouchTransition = THREE.MathUtils.clamp(this.crouchTransition + dir * 7 * deltaTime, 0, 1);
    this.currentCameraHeight = THREE.MathUtils.lerp(
      GAME_CONFIG.PLAYER.CAMERA_HEIGHT,
      GAME_CONFIG.PLAYER.CROUCH_CAMERA_HEIGHT,
      this.crouchTransition
    );
  }

  updateCamera(deltaTime) {
    let bobY = 0;
    if (this.isWalking && this.isGrounded) {
      const speed = this.isRunning
        ? GAME_CONFIG.PLAYER.HEAD_BOB_SPEED * GAME_CONFIG.PLAYER.RUN_HEAD_BOB_MULTIPLIER
        : GAME_CONFIG.PLAYER.HEAD_BOB_SPEED * (this.isCrouching ? 0.65 : 1);
      this.headBobTime += deltaTime * speed;
      const amt = GAME_CONFIG.PLAYER.HEAD_BOB_AMOUNT * (this.isRunning ? 1.45 : this.isCrouching ? 0.5 : 1);
      bobY = Math.sin(this.headBobTime) * amt;

      this.footstepTimer += deltaTime;
      const stepInt = this.isRunning ? 0.28 : this.isCrouching ? 0.62 : 0.45;
      if (this.footstepTimer >= stepInt) {
        this.footstepTimer = 0;
        this.emit('footstep', { running: this.isRunning, crouching: this.isCrouching });
      }
    } else {
      this.headBobTime = 0;
      this.footstepTimer = 0.25;
    }

    this.camera.position.set(
      this.position.x,
      this.position.y + this.currentCameraHeight + bobY,
      this.position.z
    );
  }

  updateStamina(deltaTime) {
    if (this.isRunning && this.isWalking) {
      this.stamina = Math.max(0, this.stamina - GAME_CONFIG.PLAYER.STAMINA_DRAIN * deltaTime);
      if (this.stamina <= 0) this.isRunning = false;
    } else {
      const regen = GAME_CONFIG.PLAYER.STAMINA_REGEN + this.staminaRegenBonus;
      this.stamina = Math.min(this.maxStamina, this.stamina + regen * deltaTime);
    }
  }

  updateNoise(deltaTime) {
    let noiseGen = 0;
    if (this.isRunning) {
      noiseGen = GAME_CONFIG.NOISE.RUN * Math.max(0.25, 1 - this.noiseReduction);
    } else if (this.isWalking && !this.isCrouching) {
      noiseGen = GAME_CONFIG.NOISE.WALK * this.walkNoiseMult;
    } else if (this.isWalking && this.isCrouching) {
      noiseGen = GAME_CONFIG.NOISE.CROUCH * this.walkNoiseMult;
    }
    this.noiseLevel = THREE.MathUtils.clamp(
      this.noiseLevel + (noiseGen - this.noiseDecay * 0.72) * deltaTime,
      0,
      this.maxNoiseLevel
    );
  }

  makeNoise(amount) {
    this.noiseLevel = Math.min(this.maxNoiseLevel, this.noiseLevel + amount);
  }

  checkInteractions(interactables) {
    const camPos = this.camera.position;
    this.camera.getWorldDirection(_forward);
    this.raycaster.set(camPos, _forward);
    this.raycaster.far = this.interactionDistance;

    let best = null;
    let bestDist = this.interactionDistance;
    for (const item of interactables) {
      if (!item || !item.visible) continue;
      const dist = camPos.distanceTo(item.position);
      if (dist > this.interactionDistance + 0.8) continue;
      const hits = this.raycaster.intersectObject(item, true);
      if (hits.length > 0 && hits[0].distance < bestDist) {
        bestDist = hits[0].distance;
        best = item;
      }
    }

    // Fallback: closest interactable roughly in front of crosshair for easy looting/door play
    if (!best) {
      for (const item of interactables) {
        if (!item || !item.visible) continue;
        const d = camPos.distanceTo(item.position);
        if (d < 2.2) {
          const toItem = _moveDir.subVectors(item.position, camPos).normalize();
          if (_forward.dot(toItem) > 0.78 && d < bestDist) {
            bestDist = d;
            best = item;
          }
        }
      }
    }

    this.emit('interactableFound', best, bestDist);
  }

  enterHideSpot(spot) {
    if (!spot) return;
    this.isHidden = true;
    this.hidingSpot = spot;
    this.velocity.set(0, 0, 0);
    this.emit('hideEnter', spot);
  }

  exitHide() {
    if (!this.isHidden) return;
    if (this.hidingSpot?.exitPosition) {
      this.position.set(this.hidingSpot.exitPosition.x, 0, this.hidingSpot.exitPosition.z);
    }
    this.isHidden = false;
    this.hidingSpot = null;
    this.emit('hideExit');
  }

  toggleHide(nearbySpot = null) {
    if (this.isHidden) this.exitHide();
    else if (nearbySpot) this.enterHideSpot(nearbySpot);
  }

  interact() {
    this.emit('interact');
  }

  reset() {
    this.position.set(0, 0, 10.6);
    this.velocity.set(0, 0, 0);
    this.stamina = this.maxStamina;
    this.noiseLevel = 0;
    this.isCrouching = false;
    this.isRunning = false;
    this.isHidden = false;
    this.hidingSpot = null;
    this.enabled = true;
    this.crouchTransition = 0;
    this.currentCameraHeight = GAME_CONFIG.PLAYER.CAMERA_HEIGHT;
  }

  dispose() {
    this.clear();
  }
}
