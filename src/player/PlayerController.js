import * as THREE from 'three';
import { EventEmitter } from '../utils/helpers.js';
import { GAME_CONFIG } from '../utils/constants.js';

export class PlayerController extends EventEmitter {
  constructor(camera, domElement) {
    super();
    this.camera = camera;
    this.domElement = domElement;
    this.enabled = true;
    this.velocity = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    this.position = new THREE.Vector3();
    this.rotation = new THREE.Euler(0, 0, 0, 'YXZ');
    this.isGrounded = false;
    this.isCrouching = false;
    this.isRunning = false;
    this.isWalking = false;
    this.stamina = GAME_CONFIG.PLAYER.STAMINA_MAX;
    this.maxStamina = GAME_CONFIG.PLAYER.STAMINA_MAX;
    this.headBobTime = 0;
    this.headBobActive = false;
    this.crouchTransition = 0;
    this.targetCameraHeight = GAME_CONFIG.PLAYER.CAMERA_HEIGHT;
    this.currentCameraHeight = GAME_CONFIG.PLAYER.CAMERA_HEIGHT;
    this.noiseLevel = 0;
    this.maxNoiseLevel = 100;
    this.noiseDecay = 30;
    this.footstepTimer = 0;
    this.footstepInterval = 0.4;
    this.collisionRadius = GAME_CONFIG.PLAYER.COLLISION_RADIUS;
    this.stepHeight = GAME_CONFIG.PLAYER.STEP_HEIGHT;
    this.slopeLimit = GAME_CONFIG.PLAYER.SLOPE_LIMIT;
    this.interactionDistance = GAME_CONFIG.PLAYER.INTERACTION_DISTANCE;
    this.raycaster = new THREE.Raycaster();
    this.raycaster.near = 0.1;
    this.raycaster.far = this.interactionDistance;
    this.interactableLayer = 1;
    this.hidingSpot = null;
    this.isHidden = false;
    this.hideTransition = 0;
    this.flashlight = null;
    this.flashlightEnabled = false;
    this.initFlashlight();
  }
  initFlashlight() {
    this.flashlight = new THREE.SpotLight(0xffffee, 10, 15, Math.PI / 6, 0.5, 1);
    this.flashlight.castShadow = true;
    this.flashlight.shadow.mapSize.set(512, 512);
    this.flashlight.shadow.camera.near = 0.5;
    this.flashlight.shadow.camera.far = 15;
    this.flashlight.visible = false;
    this.camera.add(this.flashlight);
  }
  toggleFlashlight() {
    this.flashlightEnabled = !this.flashlightEnabled;
    this.flashlight.visible = this.flashlightEnabled;
    return this.flashlightEnabled;
  }
  update(deltaTime, input, physicsWorld, scene) {
    if (!this.enabled) return;
    this.handleInput(input, deltaTime);
    this.updateMovement(deltaTime, physicsWorld);
    this.updateCamera(deltaTime);
    this.updateStamina(deltaTime);
    this.updateNoise(deltaTime);
    this.updateHeadBob(deltaTime);
    this.updateCrouch(deltaTime);
    this.updateFlashlight();
    this.checkInteractions(scene);
    this.updateHiding(deltaTime);
    this.raycaster.set(this.camera.getWorldPosition(new THREE.Vector3()), this.camera.getWorldDirection(new THREE.Vector3()));
  }
  handleInput(input, deltaTime) {
    this.direction.set(0, 0, 0);
    this.isWalking = false;
    this.isRunning = false;
    const moveSpeed = this.isCrouching ? GAME_CONFIG.PLAYER.CROUCH_SPEED : GAME_CONFIG.PLAYER.MOVE_SPEED;
    const runSpeed = GAME_CONFIG.PLAYER.RUN_SPEED;
    if (input.isActionPressed('FORWARD')) this.direction.z -= 1;
    if (input.isActionPressed('BACKWARD')) this.direction.z += 1;
    if (input.isActionPressed('LEFT')) this.direction.x -= 1;
    if (input.isActionPressed('RIGHT')) this.direction.x += 1;
    if (this.direction.lengthSq() > 0) {
      this.direction.normalize();
      this.isWalking = true;
      if (input.isActionPressed('RUN') && this.stamina > 10 && !this.isCrouching) {
        this.isRunning = true;
        this.currentSpeed = runSpeed;
      } else {
        this.currentSpeed = moveSpeed;
      }
    } else {
      this.currentSpeed = 0;
    }
    if (input.isActionPressed('CROUCH') && !this.isRunning) {
      this.setCrouch(true);
    } else {
      this.setCrouch(false);
    }
    if (input.isActionPressed('JUMP') && this.isGrounded && !this.isCrouching) {
      this.jump();
    }
    if (input.isActionPressed('INTERACT')) {
      this.interact();
    }
    if (input.isActionPressed('FLASHLIGHT')) {
      this.toggleFlashlight();
    }
    if (input.isActionPressed('HIDE')) {
      this.toggleHide();
    }
    if (input.isActionPressed('DROP')) {
      this.emit('dropItem');
    }
    const gp = input.getGamepadState();
    if (gp) {
      const [lx, ly] = gp.axes;
      if (Math.abs(lx) > 0.1 || Math.abs(ly) > 0.1) {
        this.direction.x = lx;
        this.direction.z = ly;
        this.direction.normalize();
        this.isWalking = true;
        this.currentSpeed = moveSpeed;
      }
      if (gp.buttons[5]?.pressed && this.stamina > 10 && !this.isCrouching) {
        this.isRunning = true;
        this.currentSpeed = runSpeed;
      }
      if (gp.buttons[0]?.pressed && this.isGrounded && !this.isCrouching) this.jump();
      if (gp.buttons[3]?.pressed) this.interact();
    }
  }
  setCrouch(crouch) {
    this.isCrouching = crouch;
    this.targetCameraHeight = crouch ? GAME_CONFIG.PLAYER.CROUCH_CAMERA_HEIGHT : GAME_CONFIG.PLAYER.CAMERA_HEIGHT;
  }
  updateCrouch(deltaTime) {
    const speed = 8;
    this.crouchTransition += (this.isCrouching ? 1 : -1) * speed * deltaTime;
    this.crouchTransition = THREE.MathUtils.clamp(this.crouchTransition, 0, 1);
    this.currentCameraHeight = THREE.MathUtils.lerp(GAME_CONFIG.PLAYER.CAMERA_HEIGHT, GAME_CONFIG.PLAYER.CROUCH_CAMERA_HEIGHT, this.crouchTransition);
    this.collisionRadius = THREE.MathUtils.lerp(GAME_CONFIG.PLAYER.COLLISION_RADIUS, GAME_CONFIG.PLAYER.COLLISION_RADIUS * 0.6, this.crouchTransition);
  }
  jump() {
    this.velocity.y = GAME_CONFIG.PLAYER.JUMP_FORCE;
    this.isGrounded = false;
    this.makeNoise(GAME_CONFIG.NOISE.JUMP);
  }
  updateMovement(deltaTime, physicsWorld) {
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
    const moveDir = new THREE.Vector3();
    moveDir.addScaledVector(forward, -this.direction.z);
    moveDir.addScaledVector(right, this.direction.x);
    if (moveDir.lengthSq() > 0) {
      moveDir.normalize();
      this.velocity.x = moveDir.x * this.currentSpeed;
      this.velocity.z = moveDir.z * this.currentSpeed;
    } else {
      this.velocity.x *= 0.9;
      this.velocity.z *= 0.9;
    }
    this.velocity.y -= GAME_CONFIG.PLAYER.GRAVITY * deltaTime;
    this.velocity.y = Math.max(this.velocity.y, -40);
    const newPos = this.position.clone().addScaledVector(this.velocity, deltaTime);
    if (physicsWorld) {
      this.checkCollisions(newPos, physicsWorld, deltaTime);
    } else {
      this.position.copy(newPos);
    }
    this.checkGround(physicsWorld);
  }
  checkCollisions(newPos, physicsWorld, deltaTime) {
    const originalPos = this.position.clone();
    this.position.x = newPos.x;
    this.checkHorizontalCollisions(physicsWorld);
    this.position.y = newPos.y;
    this.checkVerticalCollisions(physicsWorld);
    this.position.z = newPos.z;
    this.checkHorizontalCollisions(physicsWorld);
    this.position.y = Math.max(this.position.y, this.currentCameraHeight * 0.5);
  }
  checkHorizontalCollisions(physicsWorld) {
    const directions = [
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(-1, 0, 0),
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(0.7, 0, 0.7).normalize(),
      new THREE.Vector3(-0.7, 0, 0.7).normalize(),
      new THREE.Vector3(0.7, 0, -0.7).normalize(),
      new THREE.Vector3(-0.7, 0, -0.7).normalize(),
    ];
    for (const dir of directions) {
      this.raycaster.set(this.position.clone().add(new THREE.Vector3(0, this.currentCameraHeight * 0.5, 0)), dir);
      this.raycaster.far = this.collisionRadius + 0.05;
      const intersects = this.raycaster.intersectObjects(physicsWorld, true);
      if (intersects.length > 0) {
        const push = this.collisionRadius + 0.05 - intersects[0].distance;
        this.position.addScaledVector(dir, push);
      }
    }
  }
  checkVerticalCollisions(physicsWorld) {
    this.raycaster.set(this.position, new THREE.Vector3(0, -1, 0));
    this.raycaster.far = this.currentCameraHeight * 0.5 + 0.1;
    const intersects = this.raycaster.intersectObjects(physicsWorld, true);
    if (intersects.length > 0 && intersects[0].distance < this.currentCameraHeight * 0.5) {
      this.position.y = intersects[0].point.y + this.currentCameraHeight * 0.5;
      this.velocity.y = 0;
      this.isGrounded = true;
    }
    this.raycaster.set(this.position, new THREE.Vector3(0, 1, 0));
    this.raycaster.far = this.currentCameraHeight * 0.5 + 0.1;
    const ceilingHits = this.raycaster.intersectObjects(physicsWorld, true);
    if (ceilingHits.length > 0 && ceilingHits[0].distance < this.currentCameraHeight * 0.5) {
      this.position.y = ceilingHits[0].point.y - this.currentCameraHeight * 0.5;
      this.velocity.y = 0;
    }
  }
  checkGround(physicsWorld) {
    this.raycaster.set(this.position, new THREE.Vector3(0, -1, 0));
    this.raycaster.far = this.currentCameraHeight * 0.5 + 0.2;
    const intersects = this.raycaster.intersectObjects(physicsWorld, true);
    this.isGrounded = intersects.length > 0 && intersects[0].distance <= this.currentCameraHeight * 0.5 + 0.15;
    if (this.isGrounded && this.velocity.y < 0) {
      this.velocity.y = 0;
      this.position.y = intersects[0].point.y + this.currentCameraHeight * 0.5;
    }
  }
  updateCamera(deltaTime) {
    const targetPos = this.position.clone();
    targetPos.y += this.currentCameraHeight;
    if (this.isHidden && this.hidingSpot) {
      targetPos.lerp(this.hidingSpot.cameraPosition, this.hideTransition);
      this.camera.quaternion.slerp(this.hidingSpot.cameraRotation, this.hideTransition);
    } else {
      this.camera.position.lerp(targetPos, 1 - Math.pow(0.001, deltaTime));
    }
  }
  updateStamina(deltaTime) {
    if (this.isRunning && this.isWalking) {
      this.stamina = Math.max(0, this.stamina - GAME_CONFIG.PLAYER.STAMINA_DRAIN * deltaTime);
      if (this.stamina <= 0) this.isRunning = false;
    } else if (!this.isRunning) {
      this.stamina = Math.min(this.maxStamina, this.stamina + GAME_CONFIG.PLAYER.STAMINA_REGEN * deltaTime);
    }
    this.emit('staminaChanged', this.stamina / this.maxStamina);
  }
  updateNoise(deltaTime) {
    let noiseGen = 0;
    if (this.isWalking && !this.isRunning && !this.isCrouching) noiseGen = GAME_CONFIG.NOISE.WALK;
    else if (this.isRunning) noiseGen = GAME_CONFIG.NOISE.RUN;
    else if (this.isCrouching && this.isWalking) noiseGen = GAME_CONFIG.NOISE.CROUCH;
    this.noiseLevel = Math.min(this.maxNoiseLevel, this.noiseLevel + noiseGen * deltaTime);
    this.noiseLevel = Math.max(0, this.noiseLevel - this.noiseDecay * deltaTime);
    this.emit('noiseChanged', this.noiseLevel / this.maxNoiseLevel);
  }
  makeNoise(amount) {
    this.noiseLevel = Math.min(this.maxNoiseLevel, this.noiseLevel + amount);
    this.emit('noiseChanged', this.noiseLevel / this.maxNoiseLevel);
  }
  updateHeadBob(deltaTime) {
    if (this.isWalking && this.isGrounded) {
      this.headBobActive = true;
      const speed = this.isRunning ? GAME_CONFIG.PLAYER.HEAD_BOB_SPEED * GAME_CONFIG.PLAYER.RUN_HEAD_BOB_MULTIPLIER : GAME_CONFIG.PLAYER.HEAD_BOB_SPEED;
      this.headBobTime += deltaTime * speed;
      const bobY = Math.sin(this.headBobTime) * GAME_CONFIG.PLAYER.HEAD_BOB_AMOUNT * (this.isRunning ? GAME_CONFIG.PLAYER.RUN_HEAD_BOB_MULTIPLIER : 1);
      const bobX = Math.sin(this.headBobTime * 0.5) * GAME_CONFIG.PLAYER.HEAD_BOB_AMOUNT * 0.5;
      this.camera.position.y += bobY;
      this.camera.position.x += bobX;
    } else {
      this.headBobActive = false;
      this.headBobTime = 0;
    }
  }
  updateFlashlight() {
    if (this.flashlight) {
      this.flashlight.target.position.copy(this.camera.getWorldDirection(new THREE.Vector3()).add(this.camera.getWorldPosition(new THREE.Vector3())));
    }
  }
  checkInteractions(scene) {
    this.raycaster.set(this.camera.getWorldPosition(new THREE.Vector3()), this.camera.getWorldDirection(new THREE.Vector3()));
    this.raycaster.far = this.interactionDistance;
    const intersects = this.raycaster.intersectObjects(scene.children, true);
    for (const hit of intersects) {
      let obj = hit.object;
      while (obj.parent && !obj.userData.interactable) obj = obj.parent;
      if (obj.userData.interactable) {
        this.emit('interactableFound', obj, hit.distance);
        return;
      }
    }
    this.emit('interactableFound', null, 0);
  }
  interact() {
    this.emit('interact');
  }
  toggleHide() {
    if (this.isHidden) {
      this.exitHide();
    } else {
      this.enterHide();
    }
  }
  enterHide() {
    this.raycaster.set(this.camera.getWorldPosition(new THREE.Vector3()), this.camera.getWorldDirection(new THREE.Vector3()));
    this.raycaster.far = this.interactionDistance;
    const intersects = this.raycaster.intersectObjects(this.domElement.querySelectorAll ? [] : [], true);
    this.isHidden = true;
    this.hideTransition = 0;
    this.enabled = false;
    this.velocity.set(0, 0, 0);
    this.emit('hideEnter');
  }
  exitHide() {
    this.isHidden = false;
    this.hideTransition = 0;
    this.enabled = true;
    this.emit('hideExit');
  }
  updateHiding(deltaTime) {
    if (this.isHidden) {
      this.hideTransition = Math.min(1, this.hideTransition + deltaTime * 5);
    } else if (this.hideTransition > 0) {
      this.hideTransition = Math.max(0, this.hideTransition - deltaTime * 5);
    }
  }
  takeDamage() {
    this.emit('damage');
    this.makeNoise(GAME_CONFIG.NOISE.BREAKABLE);
  }
  reset() {
    this.position.set(0, 1.65, 0);
    this.velocity.set(0, 0, 0);
    this.rotation.set(0, 0, 0);
    this.stamina = this.maxStamina;
    this.noiseLevel = 0;
    this.isCrouching = false;
    this.isRunning = false;
    this.isHidden = false;
    this.enabled = true;
    this.crouchTransition = 0;
    this.currentCameraHeight = GAME_CONFIG.PLAYER.CAMERA_HEIGHT;
  }
  dispose() {
    this.clear();
  }
}
