import { GameEngine } from './core/GameEngine.js';
import { AssetManager } from './core/AssetManager.js';
import { AudioManager } from './audio/AudioManager.js';
import { House } from './house/House.js';
import { GrannyAI } from './ai/GrannyAI.js';
import { PlayerController } from './player/PlayerController.js';
import { GameplayManager } from './gameplay/GameplayManager.js';
import { UIManager } from './ui/UIManager.js';
import { GAME_CONFIG } from './utils/constants.js';

const SETTINGS_KEY = 'rob-a-granny-settings-v1';
const RUN_TIME_LIMIT = 600; // 10 minutes per heist

function loadSettings() {
  try {
    return {
      quality: 'medium',
      timeOfDay: 'EVENING',
      fov: 75,
      sensitivity: 1.0,
      invertY: false,
      difficulty: 'normal',
      ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}'),
    };
  } catch {
    return { quality: 'medium', timeOfDay: 'EVENING', fov: 75, sensitivity: 1.0, invertY: false, difficulty: 'normal' };
  }
}

function saveSettings(s) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {}
}

class RobAGrannyApp {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.loadingEl = document.getElementById('loading');
    this.loadingText = document.getElementById('loading-text');
    this.loadingFill = document.getElementById('loading-progress');

    this.settings = loadSettings();
    this.engine = null;
    this.assetManager = null;
    this.audioManager = null;
    this.house = null;
    this.granny = null;
    this.player = null;
    this.gameplay = null;
    this.ui = null;

    this.currentInteractable = null;
    this.playerYaw = 0;
    this.playerPitch = -0.05;
    this.isDraggingLook = false;
    this.lastDragX = 0;
    this.lastDragY = 0;
    this.ambientEventTimer = 18;
    this.currentHouseId = 'classic';
  }

  _progress(pct, text) {
    if (this.loadingFill) this.loadingFill.style.width = `${pct}%`;
    if (this.loadingText && text) this.loadingText.textContent = text;
  }

  async init() {
    this._progress(15, 'Initialisation du moteur 3D...');
    this.engine = new GameEngine(this.canvas);
    this.engine.setQuality(this.settings.quality);
    this.engine.camera.fov = this.settings.fov;
    this.engine.camera.updateProjectionMatrix();

    this.assetManager = new AssetManager();
    this.audioManager = new AudioManager(null);

    this._progress(40, 'Construction de la maison de Mamie...');
    this.player = new PlayerController(this.engine.camera, this.canvas);
    this._buildHouseAndGranny(this.currentHouseId);

    this._progress(75, 'Préparation du butin et des systèmes...');
    this.gameplay = new GameplayManager(this.house, this.player, this.granny, this.audioManager);
    this.gameplay.difficulty = this.settings.difficulty;
    this.gameplay.currentHouse = this.currentHouseId;

    this.ui = new UIManager(this.gameplay, this.audioManager);
    this.ui.init();
    this.ui.setSettings(this.settings);

    this._bindGameplayEvents();
    this._bindPlayerEvents();
    this._bindUIEvents();
    this._bindInputEvents();
    this._bindTouchControls();

    this.engine.on('update', (dt) => this.update(dt));
    this.engine.start();

    this._progress(100, 'Prêt !');
    setTimeout(() => {
      if (this.loadingEl) this.loadingEl.style.display = 'none';
    }, 220);
  }

  _buildHouseAndGranny(houseId) {
    const cfg = GAME_CONFIG.HOUSES.find((h) => h.id === houseId) || GAME_CONFIG.HOUSES[0];
    this.currentHouseId = cfg.id;

    if (this.granny) {
      this.granny.dispose();
      this.granny = null;
    }
    if (this.house) {
      this.engine.scene.remove(this.house.getGroup());
      this.house.dispose();
      this.house = null;
    }

    const maxAniso = this.engine.renderer.capabilities.getMaxAnisotropy();
    this.house = new House(this.assetManager, this.audioManager, cfg, maxAniso);
    this.house.scene = this.engine.scene;
    this.engine.scene.add(this.house.getGroup());

    const tod = this.settings.timeOfDay || cfg.timeOfDay || 'EVENING';
    this.house.setTimeOfDay(tod);
    this._applyExposure(tod);

    this.house.on('secretDoorOpened', (isOpen) => {
      if (isOpen) {
        this.gameplay?.markSecretFound();
        this.player?.makeNoise(GAME_CONFIG.NOISE.SECRET_DOOR);
        this.granny?.onNoiseHeard(this.player.position, GAME_CONFIG.NOISE.SECRET_DOOR);
        this.ui?.showToast('Passage secret découvert derrière la bibliothèque !', 3400);
      }
    });

    this.house.on('vaseBroken', (pos) => {
      this.audioManager?.playProceduralSound('shatter', pos, { volume: 0.9 });
      this.player?.makeNoise(GAME_CONFIG.NOISE.BREAKABLE);
      this.granny?.onNoiseHeard(pos, GAME_CONFIG.NOISE.BREAKABLE);
      this.ui?.showToast('Aïe ! Un vase brisé ! Mamie a dû entendre...', 2800);
    });

    this.granny = new GrannyAI(this.engine.scene, this.house.getNavMesh(), this.house);
    this.granny.setDifficulty(this.settings.difficulty);
    this._bindGrannyEvents();

    if (this.gameplay) {
      this.gameplay.house = this.house;
      this.gameplay.granny = this.granny;
      this.gameplay.currentHouse = cfg.id;
    }
  }

  _applyExposure(tod) {
    const t = GAME_CONFIG.TIME_OF_DAY[tod] || GAME_CONFIG.TIME_OF_DAY.EVENING;
    if (this.engine?.renderer) {
      this.engine.renderer.toneMappingExposure = t.exposure || 1.1;
    }
  }

  _bindGrannyEvents() {
    this.granny.on('bark', (msg) => {
      if (this.gameplay?.gameState === GAME_CONFIG.GAME_STATES.PLAYING) {
        this.ui?.showBark(msg);
      }
    });
    this.granny.on('stateChanged', (next) => {
      if (this.gameplay?.gameState !== GAME_CONFIG.GAME_STATES.PLAYING) return;
      if (next === GAME_CONFIG.GRANNY_STATES.CHASING) {
        this.gameplay.markChased();
        this.audioManager?.playProceduralSound('alert', null, { volume: 0.9 });
      }
    });
    this.granny.on('attack', () => {
      if (this.gameplay?.gameState === GAME_CONFIG.GAME_STATES.PLAYING) {
        this.engine.input.unlockPointer();
        this.gameplay.gameOver('caught');
      }
    });
  }

  _bindGameplayEvents() {
    this.gameplay.on('itemCollected', (item, count, max) => {
      const r = GAME_CONFIG.RARITY[item.rarity] || GAME_CONFIG.RARITY.COMMON;
      this.ui.showToast(`+${item.name} (${r.name}) · ${item.finalPrice} $ [${count}/${max}]`);
    });
    this.gameplay.on('inventoryFull', () => {
      this.ui.showToast('Sac plein ! Revenez vers la camionnette pour encaisser.', 3000);
    });
    this.gameplay.on('achievementUnlocked', (ach) => {
      this.ui.showToast(`Succès : ${ach.name} (+${ach.reward} $)`, 3400);
    });
    this.gameplay.on('dailyChallengeCompleted', (ch) => {
      this.ui.showToast(`Défi accompli : ${ch.name} !`, 3200);
    });
    this.gameplay.on('victory', (data) => {
      this.engine.input.unlockPointer();
      this.ui.setDangerLevel(0);
      this.ui.showVictory(data);
    });
    this.gameplay.on('gameOver', (data) => {
      this.engine.input.unlockPointer();
      this.ui.setDangerLevel(0);
      this.ui.showGameOver(data);
    });
  }

  _bindPlayerEvents() {
    this.player.on('interactableFound', (obj) => {
      this.currentInteractable = obj;
      if (this.gameplay.gameState === GAME_CONFIG.GAME_STATES.PLAYING) {
        this.ui.updateInteraction(obj, this.player.isHidden);
      }
    });
    this.player.on('footstep', ({ running, crouching }) => {
      const vol = running ? 0.65 : crouching ? 0.14 : 0.34;
      this.audioManager.playProceduralSound('footstep', null, { running, crouching, volume: vol });
    });
    this.player.on('hideEnter', () => {
      this.ui.showToast('Bien caché ! Appuyez sur H ou E pour ressortir.', 2600);
    });
  }

  _bindUIEvents() {
    this.ui.on('startGame', () => this.startRun(this.currentHouseId));
    this.ui.on('restart', () => this.startRun(this.currentHouseId));
    this.ui.on('resume', () => this.resumeRun());
    this.ui.on('pause', () => this.pauseRun());
    this.ui.on('mainMenu', () => {
      this.gameplay.gameState = GAME_CONFIG.GAME_STATES.MENU;
      this.engine.input.unlockPointer();
      this.ui.setDangerLevel(0);
      this.ui.showScreen('mainMenu');
    });
    this.ui.on('selectHouse', (houseId) => {
      const cfg = GAME_CONFIG.HOUSES.find((h) => h.id === houseId);
      if (cfg && cfg.timeOfDay) {
        this.settings.timeOfDay = cfg.timeOfDay;
        saveSettings(this.settings);
        this.ui.setSettings(this.settings);
      }
      this.startRun(houseId);
    });
    this.ui.on('unlockHouse', (houseId) => {
      if (this.gameplay.unlockHouse(houseId)) {
        this.ui.openLevels();
      }
    });
    this.ui.on('buyUpgrade', (id) => {
      if (this.gameplay.buyUpgrade(id)) {
        this.ui.openShop();
      }
    });
    this.ui.on('sellAll', () => {
      this.gameplay.sellInventory();
      this.ui.openInventory();
    });
    this.ui.on('claimDaily', (id) => {
      this.gameplay.claimDailyReward(id);
      this.ui.openChallenges();
    });
    this.ui.on('resetProgress', () => {
      this.gameplay.resetProgress();
      this.ui.refreshMainMenuStats();
      this.ui.showScreen('mainMenu');
    });
    this.ui.on('settingChanged', ({ key, value }) => {
      this.settings[key] = value;
      saveSettings(this.settings);
      if (key === 'quality') this.engine.setQuality(value);
      if (key === 'fov') {
        this.engine.camera.fov = value;
        this.engine.camera.updateProjectionMatrix();
      }
      if (key === 'timeOfDay') {
        this.house.setTimeOfDay(value);
        this._applyExposure(value);
      }
      if (key === 'difficulty') {
        this.gameplay.difficulty = value;
        this.granny.setDifficulty(value);
      }
    });
  }

  _bindInputEvents() {
    this.engine.input.on('keydown', (code) => {
      const st = this.gameplay.gameState;
      if (code === 'Escape') {
        if (st === GAME_CONFIG.GAME_STATES.PLAYING) this.pauseRun();
        else if (st === GAME_CONFIG.GAME_STATES.PAUSED) this.resumeRun();
        return;
      }
      if (code === 'Tab' && st === GAME_CONFIG.GAME_STATES.PLAYING) {
        this.ui.toggleHudDock();
        return;
      }
      if (st !== GAME_CONFIG.GAME_STATES.PLAYING) return;

      if (code === 'KeyE') this._handleInteract();
      if (code === 'KeyF') {
        const on = this.player.toggleFlashlight();
        this.ui.showToast(on ? 'Lampe allumée' : 'Lampe éteinte', 1000);
      }
      if (code === 'KeyH' && this.player.isHidden) this.player.exitHide();
      if (code === 'KeyG' && this.gameplay.inventory.length > 0) {
        this.gameplay.dropItem(this.gameplay.inventory.length - 1);
        this.player.makeNoise(GAME_CONFIG.NOISE.ITEM_DROP);
        this.granny.onNoiseHeard(this.player.position, GAME_CONFIG.NOISE.ITEM_DROP);
        this.ui.showToast('Objet lâché ! Mamie a entendu le bruit.', 1800);
      }
    });

    // Pointer lock on canvas click during active play + drag-look fallback for iframes
    this.canvas.addEventListener('mousedown', (e) => {
      if (this.gameplay.gameState !== GAME_CONFIG.GAME_STATES.PLAYING) return;
      this.audioManager.startAmbient();
      if (!this.engine.input.mouse.locked) {
        this.isDraggingLook = true;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        this.engine.input.lockPointer(this.canvas);
      }
    });
    window.addEventListener('mousemove', (e) => {
      if (this.gameplay.gameState !== GAME_CONFIG.GAME_STATES.PLAYING) return;
      if (this.isDraggingLook && !this.engine.input.mouse.locked) {
        const dx = e.clientX - this.lastDragX;
        const dy = e.clientY - this.lastDragY;
        this.lastDragX = e.clientX;
        this.lastDragY = e.clientY;
        this._applyLook(dx, dy);
      }
    });
    window.addEventListener('mouseup', () => {
      this.isDraggingLook = false;
    });
  }

  _bindTouchControls() {
    const base = document.getElementById('joystick-base');
    const knob = document.getElementById('joystick-knob');
    if (base && knob) {
      let activeId = null;
      const maxR = 36;
      const reset = () => {
        activeId = null;
        knob.style.transform = 'translate(-50%, -50%)';
        this.engine.input.setTouchMove(0, 0);
      };
      const move = (clientX, clientY) => {
        const rect = base.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        let dx = clientX - cx;
        let dy = clientY - cy;
        const d = Math.hypot(dx, dy);
        if (d > maxR) {
          dx = (dx / d) * maxR;
          dy = (dy / d) * maxR;
        }
        knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
        this.engine.input.setTouchMove(dx / maxR, dy / maxR);
      };
      base.addEventListener('touchstart', (e) => {
        if (e.changedTouches.length) {
          activeId = e.changedTouches[0].identifier;
          move(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
        }
      }, { passive: true });
      base.addEventListener('touchmove', (e) => {
        for (const t of e.changedTouches) {
          if (t.identifier === activeId) move(t.clientX, t.clientY);
        }
      }, { passive: true });
      base.addEventListener('touchend', reset);
      base.addEventListener('touchcancel', reset);
    }

    const bindHold = (id, keyCode) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.engine.input.keys.add(keyCode);
      });
      const up = () => this.engine.input.keys.delete(keyCode);
      btn.addEventListener('touchend', up);
      btn.addEventListener('touchcancel', up);
    };
    bindHold('btn-touch-run', 'ShiftLeft');
    bindHold('btn-touch-crouch', 'ControlLeft');

    document.getElementById('btn-touch-interact')?.addEventListener('click', () => {
      if (this.gameplay.gameState === GAME_CONFIG.GAME_STATES.PLAYING) this._handleInteract();
    });
    document.getElementById('btn-touch-lamp')?.addEventListener('click', () => {
      if (this.gameplay.gameState === GAME_CONFIG.GAME_STATES.PLAYING) this.player.toggleFlashlight();
    });
  }

  _handleInteract() {
    if (this.player.isHidden) {
      this.player.exitHide();
      return;
    }
    const obj = this.currentInteractable;
    if (!obj || !obj.userData) return;

    if (obj.userData.isLoot) {
      const loot = this.house.getLoot(obj);
      if (loot) {
        this.gameplay.onLootFound(loot);
        this.player.makeNoise(GAME_CONFIG.NOISE.ITEM_PICKUP);
        this.currentInteractable = null;
      }
      return;
    }
    if (obj.userData.isDoor) {
      const door = this.house.doors.find((d) => d.id === obj.userData.doorId);
      if (door) {
        door.toggle();
        const noise = (door.isOpen ? GAME_CONFIG.NOISE.DOOR_OPEN : GAME_CONFIG.NOISE.DOOR_CLOSE) * this.gameplay.doorNoiseMult;
        this.player.makeNoise(noise);
        if (noise > 15) this.granny.onNoiseHeard(door.group.position, noise);
      }
      return;
    }
    if (obj.userData.isSecretDoor) {
      this.house.secretDoors[0]?.toggle();
      return;
    }
    if (obj.userData.isHidingSpot && obj.userData.hidingSpot) {
      this.player.enterHideSpot(obj.userData.hidingSpot);
    }
  }

  _applyLook(dx, dy) {
    const sens = 0.0024 * this.settings.sensitivity;
    const inv = this.settings.invertY ? -1 : 1;
    this.playerYaw -= dx * sens;
    this.playerPitch = Math.max(-1.35, Math.min(1.35, this.playerPitch - dy * sens * inv));
    this.engine.camera.rotation.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
  }

  startRun(houseId) {
    this.audioManager.startAmbient();
    this._buildHouseAndGranny(houseId);
    this.playerYaw = 0; // Face north (-Z) straight into front porch & ajar front door
    this.playerPitch = -0.04;
    this.engine.camera.rotation.set(this.playerPitch, this.playerYaw, 0, 'YXZ');
    this.gameplay.startGame(houseId, this.settings.difficulty, this.settings.timeOfDay);
    this.ui.showScreen('hud');
    this.ui.setDangerLevel(0);
    this.ui.showToast('Entrez par la porte entrouverte et surveillez vos bruits.', 3200);
    this.engine.input.lockPointer(this.canvas);
  }

  pauseRun() {
    this.gameplay.pause();
    this.engine.input.unlockPointer();
    this.ui.showScreen('pauseMenu');
  }

  resumeRun() {
    this.gameplay.resume();
    this.ui.showScreen('hud');
    this.engine.input.lockPointer(this.canvas);
  }

  update(dt) {
    this.house.update(dt, this.engine.time);

    if (this.gameplay.gameState !== GAME_CONFIG.GAME_STATES.PLAYING) {
      // Orbit camera gracefully around the house facade on menu/modal screens
      const angle = this.engine.time * 0.14;
      const dist = 21;
      const cx = Math.sin(angle) * dist * 0.85;
      const cz = 12 + Math.cos(angle) * dist * 0.52;
      this.engine.camera.position.set(cx, 7.6 + Math.sin(this.engine.time * 0.25) * 0.8, Math.max(8, cz));
      this.engine.camera.lookAt(0, 2.2, 0.5);
      return;
    }

    // Apply pointer-lock mouse delta
    const md = this.engine.input.getMouseDelta();
    if (md.x !== 0 || md.y !== 0) {
      this._applyLook(md.x, md.y);
    }

    this.player.update(dt, this.engine.input, this.house, this.engine.scene);
    this.granny.update(dt, this.player);
    this.gameplay.update(dt);

    // Check breakable vases
    if (!this.player.isHidden) {
      this.house.checkBreakableVases(this.player.position);
    }

    // Timeout check
    const timeLeft = RUN_TIME_LIMIT - this.gameplay.getGameTime();
    if (timeLeft <= 0) {
      this.gameplay.gameOver('timeout');
      return;
    }

    // Heartbeat & danger vignette
    const gDist = Math.hypot(this.granny.position.x - this.player.position.x, this.granny.position.z - this.player.position.z);
    const isChasing = this.granny.state === GAME_CONFIG.GRANNY_STATES.CHASING;
    this.audioManager.updateHeartbeat(dt, gDist, isChasing);
    const danger = isChasing ? 0.85 : Math.max(0, 1 - gDist / 10) * 0.45;
    this.ui.setDangerLevel(this.player.isHidden ? danger * 0.25 : danger);

    // Subtle periodic house atmosphere creak
    this.ambientEventTimer -= dt;
    if (this.ambientEventTimer <= 0) {
      this.ambientEventTimer = 18 + Math.random() * 18;
      if (this.player.position.z < 7) {
        this.audioManager.playProceduralSound('creak', null, { volume: 0.22 });
      }
    }

    const room = this.house.getRoomAtPosition(this.player.position);
    const roomName = room ? room.data.name : 'Extérieur';
    const invCount = this.gameplay.inventory.length;
    const objective = isChasing
      ? 'Fuyez ! Cachez-vous ou courez vers la camionnette'
      : invCount === 0
        ? 'Explorez la maison et trouvez du butin'
        : `Retournez à la camionnette (${invCount} objet${invCount > 1 ? 's' : ''}) ou continuez`;

    this.ui.updateHUD({
      money: this.gameplay.getSessionMoney(),
      items: invCount,
      maxItems: this.gameplay.getMaxSlots(),
      timeLeft,
      roomName,
      objective,
      noise: this.player.noiseLevel,
      suspicion: this.granny.getSuspicion(),
      stamina: this.player.stamina,
      maxStamina: this.player.maxStamina,
      grannyState: this.granny.getState(),
    });
    this.ui.drawMinimap(this.player, this.granny, this.house, this.gameplay.grannyRadar);
  }
}

const app = new RobAGrannyApp();
app.init();
