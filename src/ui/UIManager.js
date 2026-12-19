 export class UIManager {
   constructor(gameEngine) {
     this.engine = gameEngine;
     this.elements = {};
     this.currentScreen = 'mainMenu';
     this.animations = new Map();
   }
 
   init() {
     this.createMainMenu();
     this.createHUD();
     this.createPauseMenu();
     this.createGameOverScreen();
     this.createVictoryScreen();
     this.createSettingsMenu();
     this.createInventoryScreen();
     this.createShopScreen();
     this.createLevelSelectScreen();
     this.bindEvents();
     this.showScreen('mainMenu');
   }
 
   createMainMenu() {
     const container = document.createElement('div');
     container.id = 'main-menu';
     container.className = 'screen';
     container.innerHTML = '<div class="menu-background"></div><div class="menu-content"><h1 class="game-title">ROB A GRANNY</h1><p class="game-subtitle">Infiltrez la maison. Volez les tresors. Ne vous faites pas attraper.</p><div class="menu-buttons"><button id="btn-play" class="menu-btn primary">JOUER</button><button id="btn-levels" class="menu-btn">NIVEAUX</button><button id="btn-shop" class="menu-btn">BOUTIQUE</button><button id="btn-inventory" class="menu-btn">INVENTAIRE</button><button id="btn-settings" class="menu-btn">PARAMETRES</button><button id="btn-quit" class="menu-btn danger">QUITTER</button></div><div class="menu-footer"><span id="total-money">Total: 0 $</span><span id="houses-completed">Maisons: 0</span></div></div>';
     document.body.appendChild(container);
     this.elements.mainMenu = container;
   }
 
   createHUD() {
     const container = document.createElement('div');
     container.id = 'hud';
     container.className = 'screen hud';
     container.style.display = 'none';
     container.innerHTML = '<div class="hud-top"><div class="hud-item money"><span class="icon">💰</span><span id="hud-money">0 $</span></div><div class="hud-item items"><span class="icon">📦</span><span id="hud-items">0/20</span></div><div class="hud-item objective"><span id="hud-objective">Entrez dans la maison</span></div><div class="hud-item timer"><span class="icon">⏱️</span><span id="hud-timer">10:00</span></div></div><div class="hud-bottom"><div class="hud-bars"><div class="bar-container noise"><div class="bar-label">BRUIT</div><div class="bar"><div id="noise-bar" class="bar-fill"></div></div></div><div class="bar-container suspicion"><div class="bar-label">SUSPICION</div><div class="bar"><div id="suspicion-bar" class="bar-fill"></div></div></div><div class="bar-container stamina"><div class="bar-label">ENDURANCE</div><div class="bar"><div id="stamina-bar" class="bar-fill"></div></div></div></div><div class="hud-interaction" id="hud-interaction" style="display:none;"><span class="key">[E]</span> <span id="interaction-text">Interagir</span></div><div class="hud-controls"><div class="control-hint"><kbd>WASD/ZQSD</kbd> Deplacer</div><div class="control-hint"><kbd>SHIFT</kbd> Courir</div><div class="control-hint"><kbd>CTRL</kbd> S\'accroupir</div><div class="control-hint"><kbd>E</kbd> Interagir</div><div class="control-hint"><kbd>ESC</kbd> Pause</div></div></div><div class="hud-granny-state" id="hud-granny-state"></div>';
     document.body.appendChild(container);
     this.elements.hud = container;
   }
 
   createPauseMenu() {
     const container = document.createElement('div');
     container.id = 'pause-menu';
     container.className = 'screen overlay';
     container.style.display = 'none';
     container.innerHTML = '<div class="overlay-bg"></div><div class="pause-content"><h2>PAUSE</h2><div class="menu-buttons"><button id="btn-resume" class="menu-btn primary">REPRENDRE</button><button id="btn-restart" class="menu-btn">RECOMMENCER</button><button id="btn-settings-pause" class="menu-btn">PARAMETRES</button><button id="btn-main-menu" class="menu-btn danger">MENU PRINCIPAL</button></div></div>';
     document.body.appendChild(container);
     this.elements.pauseMenu = container;
   }
 
   createGameOverScreen() {
     const container = document.createElement('div');
     container.id = 'game-over';
     container.className = 'screen overlay';
     container.style.display = 'none';
     container.innerHTML = '<div class="overlay-bg"></div><div class="game-over-content"><h2 class="defeat">ATTRAPE !</h2><p>Mamie vous a attrape...</p><div class="stats"><div><span>Argent perdu:</span> <span id="lost-money">0 $</span></div><div><span>Objets trouves:</span> <span id="lost-items">0</span></div><div><span>Temps survécu:</span> <span id="lost-time">0:00</span></div></div><div class="menu-buttons"><button id="btn-retry" class="menu-btn primary">REESSAYER</button><button id="btn-main-menu-go" class="menu-btn">MENU PRINCIPAL</button></div></div>';
     document.body.appendChild(container);
     this.elements.gameOver = container;
   }
 
   createVictoryScreen() {
     const container = document.createElement('div');
     container.id = 'victory';
     container.className = 'screen overlay';
     container.style.display = 'none';
     container.innerHTML = '<div class="overlay-bg"></div><div class="victory-content"><h2 class="victory">ECHAPPE !</h2><p>Vous avez reussi a sortir avec votre butin !</p><div class="stats"><div><span>Argent gagne:</span> <span id="won-money">0 $</span></div><div><span>Objets voles:</span> <span id="won-items">0</span></div><div><span>Temps restant:</span> <span id="won-time">0:00</span></div><div><span>Bonus discretion:</span> <span id="stealth-bonus">0 $</span></div><div class="total"><span>TOTAL:</span> <span id="won-total">0 $</span></div></div><div id="challenges-completed" class="challenges"></div><div class="menu-buttons"><button id="btn-continue" class="menu-btn primary">CONTINUER</button><button id="btn-next-level" class="menu-btn">NIVEAU SUIVANT</button><button id="btn-main-menu-victory" class="menu-btn">MENU PRINCIPAL</button></div></div>';
     document.body.appendChild(container);
     this.elements.victory = container;
   }
 
   createSettingsMenu() {
     const container = document.createElement('div');
     container.id = 'settings-menu';
     container.className = 'screen';
     container.style.display = 'none';
     container.innerHTML = '<div class="menu-content settings"><h2>PARAMETRES</h2><div class="settings-section"><h3>Graphismes</h3><label>Qualite <select id="setting-graphics"><option value="low">Faible</option><option value="medium" selected>Moyen</option><option value="high">Eleve</option></select></label><label>Ombres <input type="checkbox" id="setting-shadows" checked></label><label>VSync <input type="checkbox" id="setting-vsync" checked></label><label>FOV <input type="range" id="setting-fov" min="60" max="100" value="75"> <span id="fov-value">75</span></label></div><div class="settings-section"><h3>Audio</h3><label>General <input type="range" id="setting-master" min="0" max="1" step="0.1" value="0.7"></label><label>Effets <input type="range" id="setting-sfx" min="0" max="1" step="0.1" value="0.8"></label><label>Musique <input type="range" id="setting-music" min="0" max="1" step="0.1" value="0.5"></label><label>Voix <input type="range" id="setting-voice" min="0" max="1" step="0.1" value="0.9"></label></div><div class="settings-section"><h3>Controles</h3><label>Sensibilite <input type="range" id="setting-sensitivity" min="0.5" max="2" step="0.1" value="1"></label><label>Inverser Y <input type="checkbox" id="setting-invert"></label><label>Tactile <input type="checkbox" id="setting-touch" checked></label></div><div class="settings-section"><h3>Gameplay</h3><label>Difficulte <select id="setting-difficulty"><option value="easy">Facile</option><option value="normal" selected>Normal</option><option value="hard">Difficile</option><option value="nightmare">Cauchemar</option></select></label><label>Indices <input type="checkbox" id="setting-hints" checked></label></div><button id="btn-back-settings" class="menu-btn">RETOUR</button></div>';
     document.body.appendChild(container);
     this.elements.settingsMenu = container;
   }
 
   createInventoryScreen() {
     const container = document.createElement('div');
     container.id = 'inventory-screen';
     container.className = 'screen';
     container.style.display = 'none';
     container.innerHTML = '<div class="menu-content inventory"><div class="inventory-header"><h2>INVENTAIRE</h2><span id="inv-money">0 $</span></div><div id="inventory-grid" class="inventory-grid"></div><div class="inventory-actions"><button id="btn-sell-all" class="menu-btn primary">TOUT VENDRE</button><button id="btn-back-inv" class="menu-btn">RETOUR</button></div></div>';
     document.body.appendChild(container);
     this.elements.inventoryScreen = container;
   }
 
   createShopScreen() {
     const container = document.createElement('div');
     container.id = 'shop-screen';
     container.className = 'screen';
     container.style.display = 'none';
     container.innerHTML = '<div class="menu-content shop"><div class="shop-header"><h2>BOUTIQUE</h2><span id="shop-money">0 $</span></div><div id="shop-items" class="shop-grid"></div><button id="btn-back-shop" class="menu-btn">RETOUR</button></div>';
     document.body.appendChild(container);
     this.elements.shopScreen = container;
   }
 
   createLevelSelectScreen() {
     const container = document.createElement('div');
     container.id = 'level-select';
     container.className = 'screen';
     container.style.display = 'none';
     container.innerHTML = '<div class="menu-content levels"><h2>SELECTION DU NIVEAU</h2><div id="level-grid" class="level-grid"></div><button id="btn-back-levels" class="menu-btn">RETOUR</button></div>';
     document.body.appendChild(container);
     this.elements.levelSelect = container;
   }
 
   bindEvents() {
     this.on('btn-play', 'click', () => this.engine.startGame());
     this.on('btn-levels', 'click', () => this.showScreen('levelSelect'));
     this.on('btn-shop', 'click', () => this.showScreen('shop'));
     this.on('btn-inventory', 'click', () => this.showScreen('inventory'));
     this.on('btn-settings', 'click', () => this.showScreen('settings'));
     this.on('btn-quit', 'click', () => window.close());
 
     this.on('btn-resume', 'click', () => this.engine.setGameState('playing'));
     this.on('btn-restart', 'click', () => this.engine.restartLevel());
     this.on('btn-settings-pause', 'click', () => this.showScreen('settings'));
     this.on('btn-main-menu', 'click', () => this.engine.returnToMenu());
 
     this.on('btn-retry', 'click', () => this.engine.restartLevel());
     this.on('btn-main-menu-go', 'click', () => this.engine.returnToMenu());
 
     this.on('btn-continue', 'click', () => this.engine.returnToMenu());
     this.on('btn-next-level', 'click', () => this.engine.nextLevel());
     this.on('btn-main-menu-victory', 'click', () => this.engine.returnToMenu());
 
     this.on('btn-back-settings', 'click', () => this.showPreviousScreen());
     this.on('setting-graphics', 'change', (e) => this.engine.settings.graphics.quality = e.target.value);
     this.on('setting-shadows', 'change', (e) => this.engine.settings.graphics.shadows = e.target.checked);
     this.on('setting-fov', 'input', (e) => { this.engine.settings.graphics.fov = parseInt(e.target.value); document.getElementById('fov-value').textContent = e.target.value; });
     this.on('setting-master', 'input', (e) => this.engine.audioManager?.setMasterVolume(parseFloat(e.target.value)));
     this.on('setting-sfx', 'input', (e) => this.engine.audioManager?.setSFXVolume(parseFloat(e.target.value)));
     this.on('setting-music', 'input', (e) => this.engine.audioManager?.setMusicVolume(parseFloat(e.target.value)));
     this.on('setting-voice', 'input', (e) => this.engine.audioManager?.setVoiceVolume(parseFloat(e.target.value)));
     this.on('setting-sensitivity', 'input', (e) => this.engine.settings.controls.sensitivity = parseFloat(e.target.value));
     this.on('setting-invert', 'change', (e) => this.engine.settings.controls.invertY = e.target.checked);
     this.on('setting-difficulty', 'change', (e) => { this.engine.settings.gameplay.difficulty = e.target.value; this.engine.granny?.setDifficulty(e.target.value); });
 
     this.on('btn-sell-all', 'click', () => this.engine.gameplay.sellInventory());
     this.on('btn-back-inv', 'click', () => this.showPreviousScreen());
 
     this.on('btn-back-shop', 'click', () => this.showPreviousScreen());
 
     this.on('btn-back-levels', 'click', () => this.showPreviousScreen());
   }
 
   on(id, event, handler) {
     const el = document.getElementById(id);
     if (el) el.addEventListener(event, handler);
   }
 
   showScreen(screenName) {
     Object.values(this.elements).forEach(el => {
       if (el.classList.contains('screen')) el.style.display = 'none';
     });
 
     const screen = this.elements[screenName];
     if (screen) {
       screen.style.display = 'flex';
       this.animateIn(screen);
       this.currentScreen = screenName;
     }
 
     if (screenName === 'hud') {
       this.elements.hud.style.display = 'block';
     }
   }
 
   showPreviousScreen() {
     if (this.engine.gameState === 'playing') {
       this.showScreen('hud');
     } else {
       this.showScreen('mainMenu');
     }
   }
 
   animateIn(element) {
     element.style.opacity = '0';
     element.style.transform = 'translateY(20px)';
     requestAnimationFrame(() => {
       element.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
       element.style.opacity = '1';
       element.style.transform = 'translateY(0)';
     });
   }
 
   updateHUD(data) {
     if (data.moneyCollected !== undefined) {
       document.getElementById('hud-money').textContent = data.moneyCollected + ' $';
       document.getElementById('total-money').textContent = 'Total: ' + (this.engine.gameplay?.totalMoneyEarned || 0) + ' $';
     }
     if (data.itemsCollected !== undefined) {
       document.getElementById('hud-items').textContent = data.itemsCollected + '/' + this.engine.gameplay?.maxInventorySlots;
     }
     if (data.timeRemaining !== undefined) {
       const m = Math.floor(data.timeRemaining / 60);
       const s = Math.floor(data.timeRemaining % 60);
       document.getElementById('hud-timer').textContent = m + ':' + s.toString().padStart(2, '0');
     }
     if (data.noiseLevel !== undefined) {
       document.getElementById('noise-bar').style.width = (data.noiseLevel / data.maxNoiseLevel * 100) + '%';
     }
     if (data.suspicion !== undefined) {
       document.getElementById('suspicion-bar').style.width = (data.suspicion / data.maxSuspicion * 100) + '%';
     }
     if (data.stamina !== undefined) {
       document.getElementById('stamina-bar').style.width = (data.stamina / data.maxStamina * 100) + '%';
     }
     if (data.objective) {
       document.getElementById('hud-objective').textContent = data.objective;
     }
     if (data.interactable) {
       const el = document.getElementById('hud-interaction');
       document.getElementById('interaction-text').textContent = data.interactable;
       el.style.display = 'flex';
     } else {
       document.getElementById('hud-interaction').style.display = 'none';
     }
     if (data.grannyState) {
       const el = document.getElementById('hud-granny-state');
       el.textContent = 'Mamie: ' + data.grannyState;
       el.className = 'hud-granny-state ' + data.grannyState;
     }
   }
 
   updateInventory(inventory) {
     const grid = document.getElementById('inventory-grid');
     grid.innerHTML = '';
     inventory.forEach((item) => {
       const slot = document.createElement('div');
       slot.className = 'inventory-slot ' + item.rarity;
       slot.innerHTML = '<div class="item-icon">' + this.getItemIcon(item.id) + '</div><div class="item-name">' + item.name + '</div><div class="item-value">' + item.value + ' $</div><div class="item-rarity">' + item.rarity + '</div>';
       grid.appendChild(slot);
     });
     const total = inventory.reduce((s, i) => s + i.value, 0);
     document.getElementById('inv-money').textContent = total + ' $';
   }
 
   updateShop(upgrades, money) {
     const grid = document.getElementById('shop-items');
     const upgradeData = {
       speed: { name: 'Vitesse', desc: '+10% vitesse de deplacement', baseCost: 500, icon: '🏃' },
       stamina: { name: 'Endurance', desc: '+20% endurance max', baseCost: 500, icon: '💪' },
       stealth: { name: 'Discretion', desc: '-10% bruit genere', baseCost: 750, icon: '👻' },
       lockpick: { name: 'Crochetage', desc: 'Ouverture instantanee', baseCost: 1000, icon: '🔓' },
       backpack: { name: 'Sac a dos', desc: '+5 emplacements', baseCost: 1500, icon: '🎒' },
     };
     grid.innerHTML = '';
     Object.entries(upgradeData).forEach(([key, data]) => {
       const level = upgrades[key] || 0;
       const cost = data.baseCost * (level + 1);
       const canAfford = money >= cost;
       const card = document.createElement('div');
       card.className = 'shop-item' + (canAfford ? '' : ' disabled') + (level > 0 ? ' owned' : '');
       card.innerHTML = '<div class="shop-icon">' + data.icon + '</div><div class="shop-name">' + data.name + (level > 0 ? ' (Niv. ' + level + ')' : '') + '</div><div class="shop-desc">' + data.desc + '</div><div class="shop-cost">' + cost + ' $</div><button class="shop-buy" data-upgrade="' + key + '" ' + (!canAfford || level >= 5 ? 'disabled' : '') + '>ACHETER</button>';
       grid.appendChild(card);
     });
     document.getElementById('shop-money').textContent = money + ' $';
 
     grid.querySelectorAll('.shop-buy').forEach(btn => {
       btn.addEventListener('click', (e) => {
         const upgrade = e.target.dataset.upgrade;
         this.engine.gameplay.buyUpgrade(upgrade);
         this.updateShop(this.engine.gameplay.upgrades, this.engine.gameplay.totalMoneyEarned);
       });
     });
   }
 
   updateLevels(levels, completed) {
     const grid = document.getElementById('level-grid');
     grid.innerHTML = '';
     levels.forEach((level, i) => {
       const card = document.createElement('div');
       card.className = 'level-card' + (i > completed ? ' locked' : '');
       card.innerHTML = '<div class="level-name">' + level.name + '</div><div class="level-desc">' + level.description + '</div><div class="level-reward">Recompense: ' + level.reward + ' $</div>' + (i <= completed ? '<button class="level-play" data-level="' + i + '">JOUER</button>' : '<div class="level-lock">🔒</div>');
       grid.appendChild(card);
     });
     grid.querySelectorAll('.level-play').forEach(btn => {
       btn.addEventListener('click', (e) => this.engine.startLevel(parseInt(e.target.dataset.level)));
     });
   }
 
   showGameOver(stats) {
     document.getElementById('lost-money').textContent = stats.moneyLost + ' $';
     document.getElementById('lost-items').textContent = stats.itemsCollected;
     document.getElementById('lost-time').textContent = this.formatTime(stats.timeSurvived);
     this.showScreen('gameOver');
   }
 
   showVictory(stats) {
     document.getElementById('won-money').textContent = stats.moneyEarned + ' $';
     document.getElementById('won-items').textContent = stats.itemsCollected;
     document.getElementById('won-time').textContent = this.formatTime(stats.timeRemaining);
     document.getElementById('stealth-bonus').textContent = stats.stealthBonus + ' $';
     document.getElementById('won-total').textContent = (stats.moneyEarned + stats.stealthBonus) + ' $';
 
     const challengesEl = document.getElementById('challenges-completed');
     challengesEl.innerHTML = '';
     if (stats.completedChallenges.length > 0) {
       challengesEl.innerHTML = '<h3>Defis reussis:</h3>' + stats.completedChallenges.map(c => '<div class="challenge">✓ ' + c.name + ' (+' + c.reward + ' $)</div>').join('');
     }
     this.showScreen('victory');
   }
 
   formatTime(seconds) {
     const m = Math.floor(seconds / 60);
     const s = Math.floor(seconds % 60);
     return m + ':' + s.toString().padStart(2, '0');
   }
 
   getItemIcon(id) {
     const icons = { remote: '📺', old_photo: '🖼️', plate: '🍽️', cup: '☕', spoon: '🥄', watch: '⌚', necklace: '📿', ring: '💍', coin_collection: '🪙', stamp_album: '📚', brooch: '💎', cufflinks: '🔗', painting: '🎨', antique_vase: '🏺', grandfather_clock: '🕰️', silver_service: '🍵', rare_book: '📖', ivory_chess: '♟️', crown_jewels: '👑', secret_formula: '📜', golden_statue: '🗿', diamond_tiara: '💎' };
     return icons[id] || '📦';
   }
 
   update(deltaTime) {
   }
 }
