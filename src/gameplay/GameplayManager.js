import * as THREE from 'three';
import { EventEmitter } from '../utils/helpers.js';
import { GAME_CONFIG, LOOT_TABLE } from '../utils/constants.js';
import { MathUtils } from '../utils/helpers.js';

export class GameplayManager extends EventEmitter {
  constructor(house, player, granny, audioManager) {
    super();
    this.house = house;
    this.player = player;
    this.granny = granny;
    this.audioManager = audioManager;
    this.inventory = [];
    this.maxInventorySlots = 8;
    this.currentLoot = [];
    this.totalMoney = 0;
    this.sessionMoney = 0;
    this.collectedItems = [];
    this.gameState = GAME_CONFIG.GAME_STATES.MENU;
    this.difficulty = 'normal';
    this.currentHouse = 'classic';
    this.timeOfDay = 'EVENING';
    this.gameTimer = 0;
    this.startTime = 0;
    this.lootCount = 0;
    this.noiseAlerts = 0;
    this.timesCaught = 0;
    this.escapedCount = 0;
    this.perfectEscapes = 0;
    this.legendaryFound = 0;
    this.upgrades = {};
    this.achievements = {};
    this.dailyChallenges = {};
    this.lastDailyReset = 0;
    this.stats = {
      totalPlayTime: 0,
      totalRuns: 0,
      successfulRuns: 0,
      totalItemsCollected: 0,
      totalMoneyEarned: 0,
      highestSingleRun: 0,
      favoriteHouse: 'classic',
    };
    this.loadProgress();
    this.initDailyChallenges();
  }
  initDailyChallenges() {
    const today = new Date().toDateString();
    if (this.lastDailyReset !== today) {
      this.lastDailyReset = today;
      GAME_CONFIG.DAILY_CHALLENGES.forEach(challenge => {
        this.dailyChallenges[challenge.id] = {
          ...challenge,
          progress: 0,
          completed: false,
          claimed: false,
        };
      });
      this.saveProgress();
    }
  }
  startGame(houseId = 'classic', difficulty = 'normal', timeOfDay = 'EVENING') {
    this.currentHouse = houseId;
    this.difficulty = difficulty;
    this.timeOfDay = timeOfDay;
    this.gameState = GAME_CONFIG.GAME_STATES.PLAYING;
    this.sessionMoney = 0;
    this.collectedItems = [];
    this.lootCount = 0;
    this.noiseAlerts = 0;
    this.startTime = performance.now();
    this.gameTimer = 0;
    this.inventory = [];
    this.house.lootSpots.forEach(spot => spot.looted = false);
    this.granny.setDifficulty(difficulty);
    this.house.setTimeOfDay(timeOfDay);
    this.player.reset();
    this.player.position.copy(this.house.getEntrancePosition());
    this.granny.position.copy(this.house.getBedroomPosition());
    this.granny.changeState(GAME_CONFIG.GRANNY_STATES.SLEEPING);
    this.emit('gameStarted', { houseId, difficulty, timeOfDay });
  }
  update(deltaTime) {
    if (this.gameState !== GAME_CONFIG.GAME_STATES.PLAYING) return;
    this.gameTimer += deltaTime;
    this.checkWinCondition();
    this.updateDailyChallenges(deltaTime);
  }
  checkWinCondition() {
    const exitPos = this.house.getExitPosition();
    const distToExit = this.player.position.distanceTo(exitPos);
    if (distToExit < 3 && this.inventory.length > 0) {
      this.victory();
    } else if (distToExit < 3 && this.inventory.length === 0) {
      this.emit('exitBlocked', 'Il faut au moins un objet pour sortir !');
    }
  }
  onLootFound(loot, interactable) {
    if (this.inventory.length >= this.getMaxSlots()) {
      this.emit('inventoryFull');
      return;
    }
    this.inventory.push(loot);
    this.collectedItems.push(loot);
    this.lootCount++;
    this.sessionMoney += loot.finalPrice;
    this.emit('itemCollected', loot, this.inventory.length, this.getMaxSlots());
    this.checkAchievements(loot);
    this.updateDailyProgress('total_loot', 1);
    if (loot.rarity === 'LEGENDARY') {
      this.legendaryFound++;
      this.updateDailyProgress('legendary_found', 1);
    }
    this.audioManager.playProceduralSound('footstep', this.player.position, { volume: 0.3 });
  }
  onItemCollected(loot) {
  }
  checkAchievements(loot) {
    GAME_CONFIG.ACHIEVEMENTS.forEach(achievement => {
      if (this.achievements[achievement.id]) return;
      let unlocked = false;
      switch (achievement.id) {
        case 'first_loot':
          unlocked = this.collectedItems.length >= 1;
          break;
        case 'legend_hunter':
          unlocked = loot.rarity === 'LEGENDARY';
          break;
        case 'hoarder':
          unlocked = this.inventory.length >= 20;
          break;
      }
      if (unlocked) {
        this.unlockAchievement(achievement.id);
      }
    });
  }
  unlockAchievement(id) {
    const achievement = GAME_CONFIG.ACHIEVEMENTS.find(a => a.id === id);
    if (!achievement || this.achievements[id]) return;
    this.achievements[id] = { unlocked: true, date: new Date().toISOString() };
    this.totalMoney += achievement.reward;
    this.emit('achievementUnlocked', achievement);
    this.saveProgress();
  }
  updateDailyProgress(type, amount) {
    Object.values(this.dailyChallenges).forEach(challenge => {
      if (challenge.type === type && !challenge.completed) {
        challenge.progress = Math.min(challenge.target, challenge.progress + amount);
        if (challenge.progress >= challenge.target) {
          challenge.completed = true;
          this.emit('dailyChallengeCompleted', challenge);
        }
      }
    });
    this.saveProgress();
  }
  claimDailyReward(challengeId) {
    const challenge = this.dailyChallenges[challengeId];
    if (challenge && challenge.completed && !challenge.claimed) {
      challenge.claimed = true;
      this.totalMoney += challenge.reward;
      this.emit('dailyRewardClaimed', challenge.reward);
      this.saveProgress();
      return challenge.reward;
    }
    return 0;
  }
  victory() {
    this.gameState = GAME_CONFIG.GAME_STATES.VICTORY;
    this.totalMoney += this.sessionMoney;
    this.stats.totalRuns++;
    this.stats.successfulRuns++;
    this.stats.totalItemsCollected += this.lootCount;
    this.stats.totalMoneyEarned += this.sessionMoney;
    this.stats.totalPlayTime += this.gameTimer;
    if (this.sessionMoney > this.stats.highestSingleRun) {
      this.stats.highestSingleRun = this.sessionMoney;
    }
    const time = this.gameTimer;
    if (time < 180) this.unlockAchievement('speedrunner');
    if (this.player.noiseLevel < 10) this.unlockAchievement('ghost');
    this.escapedCount++;
    if (this.noiseAlerts === 0) this.perfectEscapes++;
    this.unlockAchievement('clean_escape');
    this.checkHouseUnlocks();
    this.emit('victory', {
      money: this.sessionMoney,
      items: this.collectedItems,
      time: this.gameTimer,
      noiseLevel: this.player.noiseLevel,
    });
    this.saveProgress();
  }
  gameOver(reason = 'caught') {
    this.gameState = GAME_CONFIG.GAME_STATES.GAME_OVER;
    this.timesCaught++;
    this.stats.totalRuns++;
    this.stats.totalPlayTime += this.gameTimer;
    const lostMoney = Math.floor(this.sessionMoney * 0.5);
    this.sessionMoney = 0;
    this.emit('gameOver', { reason, lostMoney, itemsLost: this.inventory.length });
    this.saveProgress();
  }
  checkHouseUnlocks() {
    GAME_CONFIG.HOUSES.forEach(house => {
      if (!house.unlocked && this.totalMoney >= house.cost) {
        house.unlocked = true;
        this.emit('houseUnlocked', house);
      }
    });
    if (Object.values(this.achievements).length >= GAME_CONFIG.ACHIEVEMENTS.length) {
      this.unlockAchievement('house_collector');
    }
  }
  buyUpgrade(upgradeId) {
    const upgrade = GAME_CONFIG.UPGRADES.find(u => u.id === upgradeId);
    if (!upgrade) return false;
    const currentLevel = this.upgrades[upgradeId] || 0;
    if (currentLevel >= upgrade.maxLevel) return false;
    const cost = upgrade.cost * (currentLevel + 1);
    if (this.totalMoney < cost) return false;
    this.totalMoney -= cost;
    this.upgrades[upgradeId] = currentLevel + 1;
    this.applyUpgradeEffects(upgradeId, currentLevel + 1);
    this.emit('upgradeBought', upgradeId, currentLevel + 1);
    this.checkAchievements('upgrade_master');
    this.saveProgress();
    return true;
  }
  applyUpgradeEffects(upgradeId, level) {
    const upgrade = GAME_CONFIG.UPGRADES.find(u => u.id === upgradeId);
    if (!upgrade) return;
    const effects = upgrade.effect(level);
    Object.entries(effects).forEach(([key, value]) => {
      switch (key) {
        case 'noiseReduction':
          this.player.noiseDecay *= (1 + value);
          break;
        case 'staminaBonus':
          this.player.maxStamina = GAME_CONFIG.PLAYER.STAMINA_MAX + value;
          this.player.stamina = this.player.maxStamina;
          break;
        case 'silentWalk':
          GAME_CONFIG.NOISE.WALK = 0;
          break;
        case 'nightVision':
          break;
        case 'extraSlots':
          this.maxInventorySlots += value;
          break;
        case 'lockpickSpeed':
          break;
        case 'hideExitSpeed':
          break;
        case 'grannyProximityAlert':
          break;
      }
    });
  }
  getUpgradeLevel(upgradeId) {
    return this.upgrades[upgradeId] || 0;
  }
  getMaxSlots() {
    return this.maxInventorySlots;
  }
  getInventory() {
    return this.inventory;
  }
  getTotalMoney() {
    return this.totalMoney;
  }
  getSessionMoney() {
    return this.sessionMoney;
  }
  sellInventory() {
    const total = this.inventory.reduce((sum, item) => sum + item.finalPrice, 0);
    this.totalMoney += total;
    this.inventory = [];
    this.emit('inventorySold', total);
    this.saveProgress();
    return total;
  }
  dropItem(index) {
    if (index >= 0 && index < this.inventory.length) {
      const item = this.inventory.splice(index, 1)[0];
      this.emit('itemDropped', item);
    }
  }
  getStats() {
    return { ...this.stats };
  }
  getAchievements() {
    return GAME_CONFIG.ACHIEVEMENTS.map(a => ({
      ...a,
      unlocked: !!this.achievements[a.id],
      unlockDate: this.achievements[a.id]?.date,
    }));
  }
  getDailyChallenges() {
    return Object.values(this.dailyChallenges);
  }
  getUpgrades() {
    return GAME_CONFIG.UPGRADES.map(u => ({
      ...u,
      level: this.upgrades[u.id] || 0,
      canAfford: this.totalMoney >= u.cost * ((this.upgrades[u.id] || 0) + 1),
    }));
  }
  getAvailableHouses() {
    return GAME_CONFIG.HOUSES.map(h => ({
      ...h,
      canAfford: this.totalMoney >= h.cost,
    }));
  }
  loadProgress() {
    const saved = localStorage.getItem('rob-a-granny-progress');
    if (saved) {
      try {
        const data = JSON.parse(saved);
        this.totalMoney = data.totalMoney || 0;
        this.stats = { ...this.stats, ...data.stats };
        this.upgrades = data.upgrades || {};
        this.achievements = data.achievements || {};
        this.dailyChallenges = data.dailyChallenges || {};
        this.lastDailyReset = data.lastDailyReset || 0;
        this.currentHouse = data.currentHouse || 'classic';
        Object.entries(this.upgrades).forEach(([id, level]) => {
          this.applyUpgradeEffects(id, level);
        });
      } catch (e) {
        console.warn('Failed to load progress:', e);
      }
    }
    const houses = localStorage.getItem('rob-a-granny-houses');
    if (houses) {
      try {
        const data = JSON.parse(houses);
        GAME_CONFIG.HOUSES.forEach(h => {
          if (data[h.id]) h.unlocked = data[h.id].unlocked;
        });
      } catch (e) {}
    }
  }
  saveProgress() {
    const data = {
      totalMoney: this.totalMoney,
      stats: this.stats,
      upgrades: this.upgrades,
      achievements: this.achievements,
      dailyChallenges: this.dailyChallenges,
      lastDailyReset: this.lastDailyReset,
      currentHouse: this.currentHouse,
    };
    localStorage.setItem('rob-a-granny-progress', JSON.stringify(data));
    const houses = {};
    GAME_CONFIG.HOUSES.forEach(h => {
      houses[h.id] = { unlocked: h.unlocked };
    });
    localStorage.setItem('rob-a-granny-houses', JSON.stringify(houses));
  }
  resetProgress() {
    this.totalMoney = 0;
    this.stats = {
      totalPlayTime: 0,
      totalRuns: 0,
      successfulRuns: 0,
      totalItemsCollected: 0,
      totalMoneyEarned: 0,
      highestSingleRun: 0,
      favoriteHouse: 'classic',
    };
    this.upgrades = {};
    this.achievements = {};
    this.dailyChallenges = {};
    this.lastDailyReset = 0;
    this.currentHouse = 'classic';
    GAME_CONFIG.HOUSES.forEach(h => {
      h.unlocked = h.id === 'classic';
    });
    localStorage.removeItem('rob-a-granny-progress');
    localStorage.removeItem('rob-a-granny-houses');
    this.emit('progressReset');
  }
  pause() {
    if (this.gameState === GAME_CONFIG.GAME_STATES.PLAYING) {
      this.gameState = GAME_CONFIG.GAME_STATES.PAUSED;
      this.emit('paused');
    }
  }
  resume() {
    if (this.gameState === GAME_CONFIG.GAME_STATES.PAUSED) {
      this.gameState = GAME_CONFIG.GAME_STATES.PLAYING;
      this.emit('resumed');
    }
  }
  getGameState() {
    return this.gameState;
  }
  getGameTime() {
    return this.gameTimer;
  }
  dispose() {
    this.clear();
  }
}
