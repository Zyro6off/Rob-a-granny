import { EventEmitter } from '../utils/helpers.js';
import { GAME_CONFIG } from '../utils/constants.js';

export class GameplayManager extends EventEmitter {
  constructor(house, player, granny, audioManager) {
    super();
    this.house = house;
    this.player = player;
    this.granny = granny;
    this.audioManager = audioManager;

    this.inventory = [];
    this.maxInventorySlots = 8;
    this.sellMult = 1.0;
    this.doorNoiseMult = 1.0;
    this.grannyRadar = false;
    this.totalMoney = 0;
    this.sessionMoney = 0;
    this.collectedItems = [];
    this.collection = {}; // { itemId: { name, rarity, count, bestPrice } }
    this.unlockedHouses = ['classic'];

    this.gameState = GAME_CONFIG.GAME_STATES.MENU;
    this.difficulty = 'normal';
    this.currentHouse = 'classic';
    this.timeOfDay = 'EVENING';
    this.gameTimer = 0;
    this.lootCount = 0;
    this.wasChased = false;
    this.foundSecretThisRun = false;
    this.timesCaught = 0;
    this.escapedCount = 0;
    this.perfectEscapes = 0;
    this.upgrades = {};
    this.achievements = {};
    this.dailyChallenges = {};
    this.lastDailyReset = '';
    this.newlyUnlockedAchievements = [];
    this.stats = {
      totalPlayTime: 0,
      totalRuns: 0,
      successfulRuns: 0,
      totalItemsCollected: 0,
      totalMoneyEarned: 0,
      highestSingleRun: 0,
    };

    this.loadProgress();
    this.initDailyChallenges();
    this.applyAllUpgrades();
  }

  get totalMoneyEarned() {
    return this.totalMoney;
  }

  initDailyChallenges() {
    const today = new Date().toDateString();
    if (this.lastDailyReset !== today) {
      this.lastDailyReset = today;
      this.dailyChallenges = {};
      GAME_CONFIG.DAILY_CHALLENGES.forEach((c) => {
        this.dailyChallenges[c.id] = { ...c, progress: 0, completed: false, claimed: false };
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
    this.inventory = [];
    this.lootCount = 0;
    this.gameTimer = 0;
    this.wasChased = false;
    this.foundSecretThisRun = false;
    this.newlyUnlockedAchievements = [];

    this.applyAllUpgrades();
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
  }

  checkWinCondition() {
    const exitPos = this.house.getExitPosition();
    const dist = Math.hypot(this.player.position.x - exitPos.x, this.player.position.z - exitPos.z);
    if (dist < 2.6 && Math.abs(this.player.position.y) < 1.0 && this.inventory.length > 0) {
      this.victory();
    }
  }

  markChased() {
    this.wasChased = true;
  }

  markSecretFound() {
    if (!this.foundSecretThisRun) {
      this.foundSecretThisRun = true;
      this.unlockAchievement('secret_finder');
      this.updateDailyProgress('secret_found', 1);
    }
  }

  onLootFound(loot) {
    if (this.inventory.length >= this.getMaxSlots()) {
      this.emit('inventoryFull');
      return false;
    }
    const finalVal = Math.round((loot.finalPrice ?? loot.value ?? 50) * this.sellMult);
    const normalized = { ...loot, value: finalVal, finalPrice: finalVal };
    this.inventory.push(normalized);
    this.collectedItems.push(normalized);
    this.lootCount++;
    this.sessionMoney += finalVal;
    this.stats.totalItemsCollected++;

    // Record in permanent Collection codex
    const existing = this.collection[normalized.id];
    if (existing) {
      existing.count++;
      existing.bestPrice = Math.max(existing.bestPrice, finalVal);
    } else {
      this.collection[normalized.id] = {
        id: normalized.id,
        name: normalized.name,
        desc: normalized.desc,
        rarity: normalized.rarity,
        model: normalized.model,
        count: 1,
        bestPrice: finalVal,
      };
    }

    const rCfg = GAME_CONFIG.RARITY[normalized.rarity] || GAME_CONFIG.RARITY.COMMON;
    this.audioManager?.playProceduralSound('pickup', null, { rarityOrder: rCfg.order, volume: 0.75 });
    this.emit('itemCollected', normalized, this.inventory.length, this.getMaxSlots());

    this.unlockAchievement('first_loot');
    if (normalized.rarity === 'LEGENDARY') this.unlockAchievement('legend_hunter');
    if (this.stats.totalItemsCollected >= 25) this.unlockAchievement('master_thief');
    this.updateDailyProgress('total_loot', 1);
    if (rCfg.order >= 1) this.updateDailyProgress('rare_found', 1);
    this.saveProgress();
    return true;
  }

  unlockAchievement(id) {
    const ach = GAME_CONFIG.ACHIEVEMENTS.find((a) => a.id === id);
    if (!ach || this.achievements[id]) return;
    this.achievements[id] = { unlocked: true, date: new Date().toISOString() };
    this.totalMoney += ach.reward;
    this.stats.totalMoneyEarned += ach.reward;
    this.newlyUnlockedAchievements.push(ach);
    this.emit('achievementUnlocked', ach);
    this.saveProgress();
  }

  updateDailyProgress(type, amount) {
    Object.values(this.dailyChallenges).forEach((ch) => {
      if (ch.type === type && !ch.completed) {
        ch.progress = Math.min(ch.target, ch.progress + amount);
        if (ch.progress >= ch.target) {
          ch.completed = true;
          this.emit('dailyChallengeCompleted', ch);
        }
      }
    });
    this.saveProgress();
  }

  claimDailyReward(challengeId) {
    const ch = this.dailyChallenges[challengeId];
    if (ch && ch.completed && !ch.claimed) {
      ch.claimed = true;
      this.totalMoney += ch.reward;
      this.stats.totalMoneyEarned += ch.reward;
      this.audioManager?.playProceduralSound('sell', null, { volume: 0.8 });
      this.emit('dailyRewardClaimed', ch);
      this.saveProgress();
      return ch.reward;
    }
    return 0;
  }

  victory() {
    this.gameState = GAME_CONFIG.GAME_STATES.VICTORY;
    const stealthBonus = !this.wasChased ? Math.round(250 + this.sessionMoney * 0.2) : 0;
    const speedBonus = this.gameTimer < 90 ? 300 : 0;
    const totalWon = this.sessionMoney + stealthBonus + speedBonus;

    this.totalMoney += totalWon;
    this.stats.totalRuns++;
    this.stats.successfulRuns++;
    this.stats.totalMoneyEarned += totalWon;
    this.stats.totalPlayTime += this.gameTimer;
    this.stats.highestSingleRun = Math.max(this.stats.highestSingleRun, totalWon);
    this.escapedCount++;
    if (!this.wasChased) {
      this.perfectEscapes++;
      this.unlockAchievement('ghost');
      this.updateDailyProgress('stealth_runs', 1);
    }
    this.unlockAchievement('clean_escape');
    if (totalWon >= 1500) this.unlockAchievement('big_haul');
    if (this.gameTimer < 90) this.unlockAchievement('speedrunner');
    this.updateDailyProgress('daily_money', totalWon);

    this.audioManager?.playProceduralSound('victory', null, { volume: 0.85 });
    this.emit('victory', {
      money: this.sessionMoney,
      stealthBonus,
      speedBonus,
      totalWon,
      items: this.collectedItems,
      time: this.gameTimer,
      wasChased: this.wasChased,
      achievements: this.newlyUnlockedAchievements,
    });
    this.saveProgress();
  }

  gameOver(reason = 'caught') {
    this.gameState = GAME_CONFIG.GAME_STATES.GAME_OVER;
    this.timesCaught++;
    this.stats.totalRuns++;
    this.stats.totalPlayTime += this.gameTimer;
    const lostMoney = this.sessionMoney;
    const itemsLost = this.inventory.length;
    this.sessionMoney = 0;
    this.inventory = [];
    this.audioManager?.playProceduralSound('caught', null, { volume: 0.85 });

    const quips = GAME_CONFIG.GRANNY_QUIPS_CAUGHT;
    const quip = reason === 'timeout'
      ? '« Il fait trop nuit, j’ai fermé les volets à double tour ! »'
      : quips[Math.floor(Math.random() * quips.length)];

    this.emit('gameOver', { reason, lostMoney, itemsLost, timeSurvived: this.gameTimer, quip });
    this.saveProgress();
  }

  unlockHouse(houseId) {
    const h = GAME_CONFIG.HOUSES.find((x) => x.id === houseId);
    if (!h || this.isHouseUnlocked(houseId)) return false;
    if (this.totalMoney < h.cost) return false;
    this.totalMoney -= h.cost;
    this.unlockedHouses.push(houseId);
    h.unlocked = true;
    this.audioManager?.playProceduralSound('sell', null, { volume: 0.8 });
    if (this.unlockedHouses.length >= GAME_CONFIG.HOUSES.length) {
      this.unlockAchievement('house_collector');
    }
    this.saveProgress();
    return true;
  }

  isHouseUnlocked(houseId) {
    return houseId === 'classic' || this.unlockedHouses.includes(houseId);
  }

  buyUpgrade(upgradeId) {
    const up = GAME_CONFIG.UPGRADES.find((u) => u.id === upgradeId);
    if (!up) return false;
    const cur = this.upgrades[upgradeId] || 0;
    if (cur >= up.maxLevel) return false;
    const cost = Math.round(up.cost * (cur + 1));
    if (this.totalMoney < cost) return false;

    this.totalMoney -= cost;
    this.upgrades[upgradeId] = cur + 1;
    this.applyAllUpgrades();
    this.audioManager?.playProceduralSound('sell', null, { volume: 0.75 });

    const totalLevels = Object.values(this.upgrades).reduce((a, b) => a + b, 0);
    if (totalLevels >= 5) this.unlockAchievement('upgrade_master');

    this.emit('upgradeBought', upgradeId, cur + 1);
    this.saveProgress();
    return true;
  }

  applyAllUpgrades() {
    this.maxInventorySlots = 8;
    this.sellMult = 1.0;
    this.doorNoiseMult = 1.0;
    this.grannyRadar = false;
    if (this.player) {
      this.player.speedMult = 1.0;
      this.player.noiseReduction = 0.0;
      this.player.walkNoiseMult = 1.0;
      this.player.maxStamina = GAME_CONFIG.PLAYER.STAMINA_MAX;
      this.player.staminaRegenBonus = 0;
      this.player.applyFlashlightBoost(0);
    }

    Object.entries(this.upgrades).forEach(([id, level]) => {
      const up = GAME_CONFIG.UPGRADES.find((u) => u.id === id);
      if (!up || !level) return;
      const fx = up.effect(level);
      if (fx.extraSlots) this.maxInventorySlots += fx.extraSlots;
      if (fx.sellMult) this.sellMult = fx.sellMult;
      if (fx.doorNoiseMult) this.doorNoiseMult = fx.doorNoiseMult;
      if (fx.grannyRadar) this.grannyRadar = true;
      if (this.player) {
        if (fx.speedMult) this.player.speedMult = fx.speedMult;
        if (fx.noiseReduction) this.player.noiseReduction = fx.noiseReduction;
        if (fx.walkNoiseMult) this.player.walkNoiseMult = fx.walkNoiseMult;
        if (fx.staminaBonus) this.player.maxStamina = GAME_CONFIG.PLAYER.STAMINA_MAX + fx.staminaBonus;
        if (fx.regenBonus) this.player.staminaRegenBonus = fx.regenBonus;
        if (fx.flashlightBoost) this.player.applyFlashlightBoost(fx.flashlightBoost);
      }
    });
  }

  getMaxSlots() { return this.maxInventorySlots; }
  getInventory() { return this.inventory; }
  getCollection() { return Object.values(this.collection); }
  getTotalMoney() { return this.totalMoney; }
  getSessionMoney() { return this.sessionMoney; }
  getGameTime() { return this.gameTimer; }
  getDailyChallenges() { return Object.values(this.dailyChallenges); }

  getAchievements() {
    return GAME_CONFIG.ACHIEVEMENTS.map((a) => ({
      ...a,
      unlocked: !!this.achievements[a.id],
    }));
  }

  sellInventory() {
    const total = this.inventory.reduce((s, i) => s + (i.finalPrice ?? i.value ?? 0), 0);
    if (total > 0) {
      this.totalMoney += total;
      this.stats.totalMoneyEarned += total;
      this.inventory = [];
      this.sessionMoney = 0;
      this.audioManager?.playProceduralSound('sell', null, { volume: 0.75 });
      this.saveProgress();
    }
    return total;
  }

  dropItem(index) {
    if (index >= 0 && index < this.inventory.length) {
      const [item] = this.inventory.splice(index, 1);
      this.sessionMoney = Math.max(0, this.sessionMoney - (item.finalPrice ?? 0));
      this.emit('itemDropped', item);
    }
  }

  loadProgress() {
    try {
      const data = JSON.parse(localStorage.getItem('rob-a-granny-progress-v2') || 'null');
      if (data) {
        this.totalMoney = data.totalMoney || 0;
        this.stats = { ...this.stats, ...(data.stats || {}) };
        this.upgrades = data.upgrades || {};
        this.achievements = data.achievements || {};
        this.dailyChallenges = data.dailyChallenges || {};
        this.lastDailyReset = data.lastDailyReset || '';
        this.collection = data.collection || {};
        this.unlockedHouses = Array.isArray(data.unlockedHouses) ? data.unlockedHouses : ['classic'];
        this.escapedCount = data.escapedCount || 0;
        this.perfectEscapes = data.perfectEscapes || 0;
        this.timesCaught = data.timesCaught || 0;
        GAME_CONFIG.HOUSES.forEach((h) => {
          h.unlocked = this.isHouseUnlocked(h.id);
        });
      }
    } catch {}
  }

  saveProgress() {
    try {
      localStorage.setItem('rob-a-granny-progress-v2', JSON.stringify({
        totalMoney: this.totalMoney,
        stats: this.stats,
        upgrades: this.upgrades,
        achievements: this.achievements,
        dailyChallenges: this.dailyChallenges,
        lastDailyReset: this.lastDailyReset,
        collection: this.collection,
        unlockedHouses: this.unlockedHouses,
        escapedCount: this.escapedCount,
        perfectEscapes: this.perfectEscapes,
        timesCaught: this.timesCaught,
      }));
    } catch {}
  }

  resetProgress() {
    this.totalMoney = 0;
    this.upgrades = {};
    this.achievements = {};
    this.collection = {};
    this.unlockedHouses = ['classic'];
    this.escapedCount = 0;
    this.perfectEscapes = 0;
    this.timesCaught = 0;
    this.stats = { totalPlayTime: 0, totalRuns: 0, successfulRuns: 0, totalItemsCollected: 0, totalMoneyEarned: 0, highestSingleRun: 0 };
    this.lastDailyReset = '';
    GAME_CONFIG.HOUSES.forEach((h) => (h.unlocked = h.id === 'classic'));
    localStorage.removeItem('rob-a-granny-progress-v2');
    this.initDailyChallenges();
    this.applyAllUpgrades();
  }

  pause() { if (this.gameState === GAME_CONFIG.GAME_STATES.PLAYING) this.gameState = GAME_CONFIG.GAME_STATES.PAUSED; }
  resume() { if (this.gameState === GAME_CONFIG.GAME_STATES.PAUSED) this.gameState = GAME_CONFIG.GAME_STATES.PLAYING; }
  dispose() { this.clear(); }
}
