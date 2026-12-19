import { EventEmitter } from '../utils/helpers.js';
import { GAME_CONFIG } from '../utils/constants.js';

export class UIManager extends EventEmitter {
  constructor(gameplay, audioManager) {
    super();
    this.gameplay = gameplay;
    this.audioManager = audioManager;
    this.screens = {};
    this.currentScreen = null;
    this.inventoryTab = 'bag';
    this.challengesTab = 'daily';
    this.hudCollapsed = false;
    this.toastTimer = 0;
    this.barkTimer = 0;
    this.settings = {
      quality: 'medium',
      timeOfDay: 'EVENING',
      fov: 75,
      sensitivity: 1.0,
      invertY: false,
      difficulty: 'normal',
    };
  }

  init() {
    this.screens.mainMenu = this._buildMainMenu();
    this.screens.hud = this._buildHUD();
    this.screens.pauseMenu = this._buildPauseMenu();
    this.screens.gameOver = this._buildGameOver();
    this.screens.victory = this._buildVictory();
    this.screens.levelSelect = this._buildModalShell('levelSelect', 'Choisir une maison');
    this.screens.shop = this._buildModalShell('shop', 'Boutique & équipement');
    this.screens.inventory = this._buildModalShell('inventory', 'Sac & collection');
    this.screens.challenges = this._buildModalShell('challenges', 'Défis & succès');
    this.screens.tutorial = this._buildTutorial();
    this.screens.settings = this._buildSettings();

    Object.values(this.screens).forEach((el) => {
      el.style.display = 'none';
      document.body.appendChild(el);
    });

    this.minimapCanvas = this.screens.hud.querySelector('#minimap-canvas');
    this.minimapCtx = this.minimapCanvas ? this.minimapCanvas.getContext('2d') : null;
    this.refreshMainMenuStats();
    this.showScreen('mainMenu');
  }

  setSettings(settings) {
    this.settings = { ...this.settings, ...settings };
    this._syncSettingsInputs();
  }

  _el(tag, className = '', html = '') {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (html) e.innerHTML = html;
    return e;
  }

  _formatMoney(val) {
    return `${Math.round(val || 0).toLocaleString('fr-FR')} $`;
  }

  _formatTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  _buildMainMenu() {
    const screen = this._el('div', 'screen menu-overlay');
    screen.innerHTML = `
      <div class="menu-shell">
        <div class="menu-kicker">Infiltration 3D · Édition complète</div>
        <h1 class="game-title">Rob a Granny</h1>
        <p class="game-subtitle">
          Glissez-vous dans la maison de Mamie, raflez ses antiquités et regagnez la camionnette avant qu’elle ne sorte sa canne.
        </p>
        <div class="menu-primary-row">
          <button class="btn btn-primary" data-action="play" type="button">Jouer</button>
          <button class="btn" data-action="levels" type="button">Niveaux</button>
        </div>
        <div class="menu-nav-grid">
          <button class="btn" data-action="shop" type="button">Boutique</button>
          <button class="btn" data-action="inventory" type="button">Sac &amp; codex</button>
          <button class="btn" data-action="challenges" type="button">Défis &amp; succès</button>
          <button class="btn" data-action="tutorial" type="button">Tutoriel</button>
          <button class="btn" data-action="settings" type="button">Paramètres</button>
          <button class="btn" data-action="mute" type="button" id="menu-mute-btn">Son : actif</button>
        </div>
        <div class="menu-meta" id="menu-meta-stats">
          <span>Cagnotte <strong id="mm-money">0 $</strong></span>
          <span>·</span>
          <span>Maisons <strong id="mm-houses">1/5</strong></span>
          <span>·</span>
          <span>Collection <strong id="mm-collection">0/27</strong></span>
        </div>
      </div>
    `;

    screen.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const a = btn.dataset.action;
      if (a === 'play') this.emit('startGame');
      if (a === 'levels') this.openLevels();
      if (a === 'shop') this.openShop();
      if (a === 'inventory') this.openInventory();
      if (a === 'challenges') this.openChallenges();
      if (a === 'tutorial') this.showScreen('tutorial');
      if (a === 'settings') this.openSettings();
      if (a === 'mute') {
        this.audioManager?.toggleMute();
        this.refreshMainMenuStats();
      }
    });
    return screen;
  }

  refreshMainMenuStats() {
    const catalogCount = Object.values(LOOT_TABLE).reduce((sum, list) => sum + list.length, 0);
    const mmMoney = this.screens.mainMenu?.querySelector('#mm-money');
    const mmHouses = this.screens.mainMenu?.querySelector('#mm-houses');
    const mmCol = this.screens.mainMenu?.querySelector('#mm-collection');
    const muteBtn = this.screens.mainMenu?.querySelector('#menu-mute-btn');
    if (mmMoney) mmMoney.textContent = this._formatMoney(this.gameplay.getTotalMoney());
    if (mmHouses) mmHouses.textContent = `${this.gameplay.unlockedHouses.length}/${GAME_CONFIG.HOUSES.length}`;
    if (mmCol) mmCol.textContent = `${this.gameplay.getCollection().length}/${catalogCount}`;
    if (muteBtn) muteBtn.textContent = this.audioManager?.muted ? 'Son : coupé' : 'Son : actif';
  }

  _buildHUD() {
    const screen = this._el('div', 'screen hud');
    screen.innerHTML = `
      <div class="danger-vignette" id="danger-vignette"></div>
      <div class="crosshair" id="hud-crosshair"></div>
      <div class="hud-interaction" id="hud-interaction" style="display:none"></div>
      <div class="hud-bark" id="hud-bark" style="display:none"></div>
      <div class="hud-toast" id="hud-toast" style="display:none"></div>

      <div class="hud-top">
        <div class="hud-strip interactive">
          <span class="val-money" id="hud-money">0 $</span>
          <span class="sep">·</span>
          <span id="hud-items">Sac 0/8</span>
          <span class="sep">·</span>
          <span id="hud-timer">10:00</span>
          <span class="sep">·</span>
          <button class="btn" style="padding:5px 12px;font-size:0.78rem" id="btn-hud-pause" type="button">Pause</button>
        </div>

        <div class="hud-center-top">
          <div class="hud-room" id="hud-room">Jardin</div>
          <div class="hud-objective" id="hud-objective">Entrez dans la maison et trouvez du butin</div>
        </div>

        <div class="hud-minimap-wrap">
          <canvas id="minimap-canvas" width="144" height="128"></canvas>
          <div class="minimap-caption" id="minimap-caption">Plan · Rez-de-chaussée</div>
        </div>
      </div>

      <div class="hud-bottom-wrap">
        <button class="btn interactive" id="btn-toggle-dock" type="button" style="padding:4px 12px;font-size:0.72rem">
          Masquer l’interface [Tab]
        </button>
        <div class="hud-dock" id="hud-dock">
          <div class="hud-bars">
            <div class="bar-group">
              <div class="bar-label"><span>Bruit</span><span id="val-noise">0%</span></div>
              <div class="bar-track"><div class="bar-fill noise" id="bar-noise"></div></div>
            </div>
            <div class="bar-group">
              <div class="bar-label"><span>Suspicion</span><span id="val-suspicion">0%</span></div>
              <div class="bar-track"><div class="bar-fill suspicion" id="bar-suspicion"></div></div>
            </div>
            <div class="bar-group">
              <div class="bar-label"><span>Endurance</span><span id="val-stamina">100%</span></div>
              <div class="bar-track"><div class="bar-fill stamina" id="bar-stamina"></div></div>
            </div>
            <div class="granny-readout" id="hud-granny-state">Mamie : Endormie</div>
          </div>
          <div class="hud-hints">
            <span><kbd>ZQSD</kbd>Bouger</span>
            <span><kbd>Shift</kbd>Courir</span>
            <span><kbd>Ctrl/C</kbd>Accroupir</span>
            <span><kbd>E</kbd>Interagir</span>
            <span><kbd>F</kbd>Lampe</span>
            <span><kbd>H</kbd>Sortir cachette</span>
            <span><kbd>G</kbd>Poser objet</span>
            <span><kbd>Esc</kbd>Pause</span>
          </div>
        </div>
      </div>
    `;

    screen.querySelector('#btn-hud-pause').addEventListener('click', () => this.emit('pause'));
    screen.querySelector('#btn-toggle-dock').addEventListener('click', () => this.toggleHudDock());
    return screen;
  }

  toggleHudDock() {
    this.hudCollapsed = !this.hudCollapsed;
    const dock = this.screens.hud?.querySelector('#hud-dock');
    const btn = this.screens.hud?.querySelector('#btn-toggle-dock');
    if (dock) dock.style.display = this.hudCollapsed ? 'none' : 'flex';
    if (btn) btn.textContent = this.hudCollapsed ? 'Afficher l’interface [Tab]' : 'Masquer l’interface [Tab]';
  }

  _buildPauseMenu() {
    const screen = this._el('div', 'screen modal-overlay');
    screen.innerHTML = `
      <div class="panel narrow">
        <div class="panel-header">
          <h2>Pause</h2>
          <span class="panel-balance" id="pause-balance">0 $</span>
        </div>
        <div class="panel-body">
          <div class="list-stack" style="gap:10px">
            <button class="btn btn-primary" data-action="resume" type="button">Reprendre la partie</button>
            <button class="btn" data-action="restart" type="button">Recommencer la maison</button>
            <button class="btn" data-action="settings" type="button">Paramètres</button>
            <button class="btn btn-danger" data-action="menu" type="button">Retour au menu principal</button>
          </div>
        </div>
      </div>
    `;
    screen.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const a = btn.dataset.action;
      if (a === 'resume') this.emit('resume');
      if (a === 'restart') this.emit('restart');
      if (a === 'settings') this.openSettings('pauseMenu');
      if (a === 'menu') this.emit('mainMenu');
    });
    return screen;
  }

  _buildGameOver() {
    const screen = this._el('div', 'screen modal-overlay');
    screen.innerHTML = `
      <div class="panel narrow">
        <div class="panel-header">
          <h2 class="result-title lose">Attrapé par Mamie</h2>
        </div>
        <div class="panel-body">
          <p class="result-quip" id="go-quip">« Rendez-moi ma télécommande ! »</p>
          <div class="stat-table">
            <div class="stat-row"><span>Temps écoulé</span><span id="go-time">00:00</span></div>
            <div class="stat-row"><span>Objets perdus</span><span id="go-items">0</span></div>
            <div class="stat-row total"><span>Butin perdu</span><span id="go-money">0 $</span></div>
          </div>
        </div>
        <div class="panel-footer">
          <button class="btn" data-action="menu" type="button">Menu principal</button>
          <button class="btn btn-primary" data-action="restart" type="button">Réessayer</button>
        </div>
      </div>
    `;
    screen.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'menu') this.emit('mainMenu');
      if (btn.dataset.action === 'restart') this.emit('restart');
    });
    return screen;
  }

  _buildVictory() {
    const screen = this._el('div', 'screen modal-overlay');
    screen.innerHTML = `
      <div class="panel narrow">
        <div class="panel-header">
          <h2 class="result-title win">Cambriolage réussi !</h2>
        </div>
        <div class="panel-body">
          <p class="result-quip" id="vic-quip">La camionnette démarre en trombe avant que Mamie n’ouvre les volets.</p>
          <div class="stat-table">
            <div class="stat-row"><span>Temps</span><span id="vic-time">00:00</span></div>
            <div class="stat-row"><span>Objets emportés</span><span id="vic-items">0</span></div>
            <div class="stat-row"><span>Valeur du butin</span><span id="vic-loot">0 $</span></div>
            <div class="stat-row"><span>Bonus furtivité</span><span id="vic-stealth">0 $</span></div>
            <div class="stat-row"><span>Bonus vitesse (&lt; 90 s)</span><span id="vic-speed">0 $</span></div>
            <div class="stat-row total"><span>Gain total</span><span id="vic-total">0 $</span></div>
          </div>
          <div id="vic-achievements" style="font-size:0.86rem;color:var(--accent)"></div>
        </div>
        <div class="panel-footer">
          <button class="btn" data-action="shop" type="button">Boutique</button>
          <button class="btn" data-action="menu" type="button">Menu</button>
          <button class="btn btn-primary" data-action="restart" type="button">Nouveau casse</button>
        </div>
      </div>
    `;
    screen.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      if (btn.dataset.action === 'shop') this.openShop();
      if (btn.dataset.action === 'menu') this.emit('mainMenu');
      if (btn.dataset.action === 'restart') this.emit('restart');
    });
    return screen;
  }

  _buildModalShell(id, title) {
    const screen = this._el('div', 'screen modal-overlay');
    screen.innerHTML = `
      <div class="panel">
        <div class="panel-header">
          <h2>${title}</h2>
          <span class="panel-balance" data-role="balance">0 $</span>
        </div>
        <div class="panel-body" data-role="body"></div>
        <div class="panel-footer">
          <span style="font-size:0.82rem;color:var(--text-muted)" data-role="hint">Progression sauvegardée localement</span>
          <button class="btn" data-action="back" type="button">Retour</button>
        </div>
      </div>
    `;
    screen.querySelector('button[data-action="back"]').addEventListener('click', () => {
      this.refreshMainMenuStats();
      this.showScreen(this._returnScreen || 'mainMenu');
    });
    return screen;
  }

  _buildTutorial() {
    const screen = this._el('div', 'screen modal-overlay');
    screen.innerHTML = `
      <div class="panel narrow">
        <div class="panel-header">
          <h2>Guide du cambrioleur</h2>
        </div>
        <div class="panel-body">
          <div class="list-stack">
            <div class="list-row"><div class="list-row-info"><div class="list-row-title">Déplacements</div><div class="list-row-desc">ZQSD / WASD ou flèches · Souris pour regarder (glisser ou verrouiller)</div></div></div>
            <div class="list-row"><div class="list-row-info"><div class="list-row-title">Discrétion</div><div class="list-row-desc">Maintenez Ctrl ou C pour vous accroupir et réduire le bruit. Évitez les vases fragiles !</div></div></div>
            <div class="list-row"><div class="list-row-info"><div class="list-row-title">Sprint &amp; lampe</div><div class="list-row-desc">Shift pour courir (très bruyant) · F pour allumer ou éteindre la lampe torche</div></div></div>
            <div class="list-row"><div class="list-row-info"><div class="list-row-title">Interactions</div><div class="list-row-desc">E pour ouvrir les portes, ramasser le butin, ouvrir la bibliothèque secrète ou vous cacher dans l’armoire / sous le lit</div></div></div>
            <div class="list-row"><div class="list-row-info"><div class="list-row-title">Multi-étages</div><div class="list-row-desc">Escalier à l’est vers le grenier · Escalier dans le garage vers la cave (Mamie reste au rez-de-chaussée !)</div></div></div>
            <div class="list-row"><div class="list-row-info"><div class="list-row-title">Extraction</div><div class="list-row-desc">Avec au moins un objet en poche, revenez près de la camionnette dans l’allée pour encaisser votre butin.</div></div></div>
          </div>
        </div>
        <div class="panel-footer">
          <button class="btn" data-action="back" type="button">Retour</button>
          <button class="btn btn-primary" data-action="play" type="button">Lancer un casse</button>
        </div>
      </div>
    `;
    screen.querySelector('button[data-action="back"]').addEventListener('click', () => this.showScreen('mainMenu'));
    screen.querySelector('button[data-action="play"]').addEventListener('click', () => this.emit('startGame'));
    return screen;
  }

  _buildSettings() {
    const screen = this._el('div', 'screen modal-overlay');
    screen.innerHTML = `
      <div class="panel">
        <div class="panel-header">
          <h2>Paramètres</h2>
        </div>
        <div class="panel-body">
          <div class="settings-grid">
            <div class="settings-group">
              <h3>Graphismes &amp; ambiance</h3>
              <div class="setting-row">
                <span>Qualité visuelle</span>
                <select id="set-quality">
                  <option value="low">Légère</option>
                  <option value="medium">Équilibrée</option>
                  <option value="high">Élevée</option>
                </select>
              </div>
              <div class="setting-row">
                <span>Ambiance lumineuse</span>
                <select id="set-time">
                  <option value="DAY">Journée</option>
                  <option value="EVENING">Fin de journée</option>
                  <option value="NIGHT">Nuit</option>
                </select>
              </div>
              <div class="setting-row">
                <span>Champ de vision (<span id="val-fov">75</span>°)</span>
                <input type="range" id="set-fov" min="60" max="100" step="1" value="75">
              </div>
            </div>

            <div class="settings-group">
              <h3>Audio</h3>
              <div class="setting-row">
                <span>Volume général</span>
                <input type="range" id="set-master" min="0" max="100" value="70">
              </div>
              <div class="setting-row">
                <span>Ambiance sonore</span>
                <input type="range" id="set-music" min="0" max="100" value="45">
              </div>
              <div class="setting-row">
                <span>Effets &amp; bruitages</span>
                <input type="range" id="set-sfx" min="0" max="100" value="85">
              </div>
            </div>

            <div class="settings-group">
              <h3>Contrôles &amp; difficulté</h3>
              <div class="setting-row">
                <span>Difficulté de Mamie</span>
                <select id="set-difficulty">
                  <option value="easy">Facile</option>
                  <option value="normal">Normal</option>
                  <option value="hard">Difficile</option>
                  <option value="nightmare">Cauchemar</option>
                </select>
              </div>
              <div class="setting-row">
                <span>Sensibilité souris</span>
                <input type="range" id="set-sens" min="0.4" max="2.4" step="0.1" value="1">
              </div>
              <div class="setting-row">
                <span>Inverser l’axe Y</span>
                <input type="checkbox" id="set-invert">
              </div>
            </div>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;padding-top:12px;border-top:1px solid var(--border)">
            <span style="font-size:0.84rem;color:var(--text-muted)">Réinitialise l’argent, les améliorations et la collection locale.</span>
            <button class="btn btn-danger" id="btn-reset-save" type="button">Effacer la sauvegarde</button>
          </div>
        </div>
        <div class="panel-footer">
          <span style="font-size:0.82rem;color:var(--text-muted)">Changements appliqués immédiatement</span>
          <button class="btn btn-primary" data-action="back" type="button">Fermer</button>
        </div>
      </div>
    `;

    const emitChange = (key, value) => {
      this.settings[key] = value;
      this.emit('settingChanged', { key, value });
    };

    screen.querySelector('#set-quality').addEventListener('change', (e) => emitChange('quality', e.target.value));
    screen.querySelector('#set-time').addEventListener('change', (e) => emitChange('timeOfDay', e.target.value));
    screen.querySelector('#set-fov').addEventListener('input', (e) => {
      const v = Number(e.target.value);
      screen.querySelector('#val-fov').textContent = String(v);
      emitChange('fov', v);
    });
    screen.querySelector('#set-master').addEventListener('input', (e) => {
      this.audioManager?.setMasterVolume(Number(e.target.value) / 100);
    });
    screen.querySelector('#set-music').addEventListener('input', (e) => {
      this.audioManager?.setMusicVolume(Number(e.target.value) / 100);
    });
    screen.querySelector('#set-sfx').addEventListener('input', (e) => {
      this.audioManager?.setSfxVolume(Number(e.target.value) / 100);
    });
    screen.querySelector('#set-difficulty').addEventListener('change', (e) => emitChange('difficulty', e.target.value));
    screen.querySelector('#set-sens').addEventListener('input', (e) => emitChange('sensitivity', Number(e.target.value)));
    screen.querySelector('#set-invert').addEventListener('change', (e) => emitChange('invertY', e.target.checked));

    let resetArmed = false;
    const resetBtn = screen.querySelector('#btn-reset-save');
    resetBtn.addEventListener('click', () => {
      if (!resetArmed) {
        resetArmed = true;
        resetBtn.textContent = 'Cliquer pour confirmer';
        setTimeout(() => {
          resetArmed = false;
          resetBtn.textContent = 'Effacer la sauvegarde';
        }, 3500);
        return;
      }
      resetArmed = false;
      resetBtn.textContent = 'Effacer la sauvegarde';
      this.emit('resetProgress');
    });

    screen.querySelector('button[data-action="back"]').addEventListener('click', () => {
      this.showScreen(this._returnScreen || 'mainMenu');
    });
    return screen;
  }

  _syncSettingsInputs() {
    const sc = this.screens.settings;
    if (!sc) return;
    sc.querySelector('#set-quality').value = this.settings.quality;
    sc.querySelector('#set-time').value = this.settings.timeOfDay;
    sc.querySelector('#set-fov').value = String(this.settings.fov);
    sc.querySelector('#val-fov').textContent = String(this.settings.fov);
    sc.querySelector('#set-difficulty').value = this.settings.difficulty;
    sc.querySelector('#set-sens').value = String(this.settings.sensitivity);
    sc.querySelector('#set-invert').checked = !!this.settings.invertY;
    if (this.audioManager) {
      sc.querySelector('#set-master').value = String(Math.round(this.audioManager.masterVolume * 100));
      sc.querySelector('#set-music').value = String(Math.round(this.audioManager.musicVolume * 100));
      sc.querySelector('#set-sfx').value = String(Math.round(this.audioManager.sfxVolume * 100));
    }
  }

  openSettings(returnScreen = 'mainMenu') {
    this._returnScreen = returnScreen;
    this._syncSettingsInputs();
    this.showScreen('settings');
  }

  openLevels() {
    this._returnScreen = 'mainMenu';
    const sc = this.screens.levelSelect;
    sc.querySelector('[data-role="balance"]').textContent = this._formatMoney(this.gameplay.getTotalMoney());
    const body = sc.querySelector('[data-role="body"]');
    const grid = this._el('div', 'card-grid');

    GAME_CONFIG.HOUSES.forEach((h) => {
      const unlocked = this.gameplay.isHouseUnlocked(h.id);
      const isCurrent = this.gameplay.currentHouse === h.id;
      const diffLabel = GAME_CONFIG.GRANNY.DIFFICULTY_SCALING[h.difficulty]?.label || h.difficulty;
      const card = this._el('div', `card ${unlocked ? (isCurrent ? 'owned' : '') : 'locked'}`);
      card.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:8px">
          <div class="swatch-bar" style="background:linear-gradient(90deg, ${h.exteriorColor}, ${h.wallColor}, ${h.accentColor})"></div>
          <div class="card-title">${h.name}</div>
          <div class="card-sub">${h.subtitle} · ${diffLabel} · Butin ×${h.lootModifier.toFixed(1)}</div>
          <div class="card-desc">${h.description}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <span class="card-price">${unlocked ? (isCurrent ? 'Active' : 'Débloquée') : this._formatMoney(h.cost)}</span>
          <button class="btn ${unlocked ? 'btn-primary' : ''}" type="button">
            ${unlocked ? 'Entrer' : 'Débloquer'}
          </button>
        </div>
      `;
      const btn = card.querySelector('button');
      if (!unlocked && this.gameplay.getTotalMoney() < h.cost) {
        btn.disabled = true;
      }
      btn.addEventListener('click', () => {
        if (unlocked) {
          this.emit('selectHouse', h.id);
        } else {
          this.emit('unlockHouse', h.id);
        }
      });
      grid.appendChild(card);
    });

    body.innerHTML = '';
    body.appendChild(grid);
    this.showScreen('levelSelect');
  }

  openShop() {
    this._returnScreen = 'mainMenu';
    const sc = this.screens.shop;
    sc.querySelector('[data-role="balance"]').textContent = this._formatMoney(this.gameplay.getTotalMoney());
    const body = sc.querySelector('[data-role="body"]');
    const grid = this._el('div', 'card-grid');

    GAME_CONFIG.UPGRADES.forEach((u) => {
      const level = this.gameplay.upgrades[u.id] || 0;
      const maxed = level >= u.maxLevel;
      const nextCost = Math.round(u.cost * (level + 1));
      const card = this._el('div', `card ${maxed ? 'owned' : ''}`);
      card.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:8px">
          <div class="card-title">${u.name}</div>
          <div class="card-sub">Niveau ${level}/${u.maxLevel}</div>
          <div class="card-desc">${u.desc}</div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <span class="card-price">${maxed ? 'Maximum' : this._formatMoney(nextCost)}</span>
          <button class="btn ${!maxed && this.gameplay.getTotalMoney() >= nextCost ? 'btn-primary' : ''}" type="button" ${maxed || this.gameplay.getTotalMoney() < nextCost ? 'disabled' : ''}>
            ${maxed ? 'Acquis' : 'Acheter'}
          </button>
        </div>
      `;
      card.querySelector('button').addEventListener('click', () => {
        this.emit('buyUpgrade', u.id);
      });
      grid.appendChild(card);
    });

    body.innerHTML = '';
    body.appendChild(grid);
    this.showScreen('shop');
  }

  openInventory() {
    this._returnScreen = 'mainMenu';
    const sc = this.screens.inventory;
    sc.querySelector('[data-role="balance"]').textContent = this._formatMoney(this.gameplay.getTotalMoney());
    const body = sc.querySelector('[data-role="body"]');
    body.innerHTML = '';

    const tabs = this._el('div', 'tab-bar');
    const bagBtn = this._el('button', `tab-btn ${this.inventoryTab === 'bag' ? 'active' : ''}`, 'Butin en cours');
    const colBtn = this._el('button', `tab-btn ${this.inventoryTab === 'collection' ? 'active' : ''}`, 'Collection');
    bagBtn.addEventListener('click', () => { this.inventoryTab = 'bag'; this.openInventory(); });
    colBtn.addEventListener('click', () => { this.inventoryTab = 'collection'; this.openInventory(); });
    tabs.append(bagBtn, colBtn);
    body.appendChild(tabs);

    if (this.inventoryTab === 'bag') {
      const inv = this.gameplay.getInventory();
      if (!inv.length) {
        body.appendChild(this._el('p', 'card-desc', 'Votre sac est vide pour le moment. Entrez dans une maison pour récupérer des objets !'));
      } else {
        const list = this._el('div', 'list-stack');
        inv.forEach((item) => {
          const r = GAME_CONFIG.RARITY[item.rarity] || GAME_CONFIG.RARITY.COMMON;
          const row = this._el('div', 'list-row');
          row.innerHTML = `
            <div class="list-row-info">
              <div class="list-row-title" style="color:${r.color}">${item.name}</div>
              <div class="list-row-desc">${r.name} · ${item.desc}</div>
            </div>
            <div class="list-row-meta">${this._formatMoney(item.finalPrice ?? item.value)}</div>
          `;
          list.appendChild(row);
        });
        body.appendChild(list);
        const totalVal = inv.reduce((s, i) => s + (i.finalPrice ?? i.value ?? 0), 0);
        const sellBar = this._el('div', 'list-row');
        sellBar.innerHTML = `
          <div class="list-row-info"><div class="list-row-title">Valeur estimée du sac</div></div>
          <button class="btn btn-primary" type="button">Tout vendre (${this._formatMoney(totalVal)})</button>
        `;
        sellBar.querySelector('button').addEventListener('click', () => this.emit('sellAll'));
        body.appendChild(sellBar);
      }
    } else {
      const col = this.gameplay.getCollection();
      if (!col.length) {
        body.appendChild(this._el('p', 'card-desc', 'Aucun objet découvert encore. Chaque trésor volé rejoint votre collection !'));
      } else {
        const grid = this._el('div', 'card-grid');
        col.forEach((c) => {
          const r = GAME_CONFIG.RARITY[c.rarity] || GAME_CONFIG.RARITY.COMMON;
          const card = this._el('div', 'card');
          card.innerHTML = `
            <div style="display:flex;flex-direction:column;gap:6px">
              <div class="card-title" style="color:${r.color}">${c.name}</div>
              <div class="card-sub">${r.name} · Trouvé ×${c.count}</div>
              <div class="card-desc">${c.desc}</div>
            </div>
            <div class="card-price">Record : ${this._formatMoney(c.bestPrice)}</div>
          `;
          grid.appendChild(card);
        });
        body.appendChild(grid);
      }
    }
    this.showScreen('inventory');
  }

  openChallenges() {
    this._returnScreen = 'mainMenu';
    const sc = this.screens.challenges;
    sc.querySelector('[data-role="balance"]').textContent = this._formatMoney(this.gameplay.getTotalMoney());
    const body = sc.querySelector('[data-role="body"]');
    body.innerHTML = '';

    const tabs = this._el('div', 'tab-bar');
    const dailyBtn = this._el('button', `tab-btn ${this.challengesTab === 'daily' ? 'active' : ''}`, 'Défis quotidiens');
    const achBtn = this._el('button', `tab-btn ${this.challengesTab === 'achievements' ? 'active' : ''}`, 'Succès');
    dailyBtn.addEventListener('click', () => { this.challengesTab = 'daily'; this.openChallenges(); });
    achBtn.addEventListener('click', () => { this.challengesTab = 'achievements'; this.openChallenges(); });
    tabs.append(dailyBtn, achBtn);
    body.appendChild(tabs);

    const list = this._el('div', 'list-stack');
    if (this.challengesTab === 'daily') {
      this.gameplay.getDailyChallenges().forEach((ch) => {
        const pct = Math.min(100, Math.round((ch.progress / ch.target) * 100));
        const row = this._el('div', 'list-row');
        row.innerHTML = `
          <div class="list-row-info">
            <div class="list-row-title">${ch.name}</div>
            <div class="list-row-desc">${ch.desc} (${ch.progress}/${ch.target})</div>
            <div class="progress-mini"><span style="width:${pct}%"></span></div>
          </div>
          <div style="display:flex;align-items:center;gap:12px">
            <span class="list-row-meta">+${this._formatMoney(ch.reward)}</span>
            ${ch.claimed
              ? '<span style="font-size:0.82rem;color:var(--safe)">Réclamé</span>'
              : ch.completed
                ? '<button class="btn btn-primary" type="button">Réclamer</button>'
                : '<span style="font-size:0.82rem;color:var(--text-muted)">En cours</span>'}
          </div>
        `;
        const btn = row.querySelector('button');
        if (btn) btn.addEventListener('click', () => this.emit('claimDaily', ch.id));
        list.appendChild(row);
      });
    } else {
      this.gameplay.getAchievements().forEach((a) => {
        const row = this._el('div', 'list-row');
        row.innerHTML = `
          <div class="list-row-info">
            <div class="list-row-title" style="color:${a.unlocked ? 'var(--safe)' : 'var(--text)'}">${a.name}</div>
            <div class="list-row-desc">${a.desc}</div>
          </div>
          <div class="list-row-meta">${a.unlocked ? 'Débloqué' : `+${this._formatMoney(a.reward)}`}</div>
        `;
        list.appendChild(row);
      });
    }
    body.appendChild(list);
    this.showScreen('challenges');
  }

  showScreen(name) {
    Object.entries(this.screens).forEach(([k, el]) => {
      el.style.display = k === name ? 'flex' : 'none';
    });
    this.currentScreen = name;
    if (name === 'pauseMenu') {
      const b = this.screens.pauseMenu.querySelector('#pause-balance');
      if (b) b.textContent = this._formatMoney(this.gameplay.getTotalMoney());
    }
    if (name === 'mainMenu') {
      this.refreshMainMenuStats();
    }
    const touch = document.getElementById('touch-controls');
    if (touch) touch.classList.toggle('active', name === 'hud');
  }

  showVictory(data) {
    const sc = this.screens.victory;
    sc.querySelector('#vic-time').textContent = this._formatTime(data.time);
    sc.querySelector('#vic-items').textContent = String(data.items?.length || 0);
    sc.querySelector('#vic-loot').textContent = this._formatMoney(data.money);
    sc.querySelector('#vic-stealth').textContent = `+${this._formatMoney(data.stealthBonus)}`;
    sc.querySelector('#vic-speed').textContent = `+${this._formatMoney(data.speedBonus)}`;
    sc.querySelector('#vic-total').textContent = this._formatMoney(data.totalWon);
    const achBox = sc.querySelector('#vic-achievements');
    if (data.achievements && data.achievements.length) {
      achBox.textContent = `Succès débloqués : ${data.achievements.map((a) => a.name).join(', ')}`;
    } else {
      achBox.textContent = '';
    }
    this.showScreen('victory');
  }

  showGameOver(data) {
    const sc = this.screens.gameOver;
    sc.querySelector('#go-quip').textContent = data.quip || '« Attrape-moi si tu peux ! »';
    sc.querySelector('#go-time').textContent = this._formatTime(data.timeSurvived);
    sc.querySelector('#go-items').textContent = String(data.itemsLost || 0);
    sc.querySelector('#go-money').textContent = this._formatMoney(data.lostMoney);
    this.showScreen('gameOver');
  }

  showToast(message, duration = 2600) {
    const el = this.screens.hud?.querySelector('#hud-toast');
    if (!el) return;
    el.textContent = message;
    el.style.display = 'block';
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { el.style.display = 'none'; }, duration);
  }

  showBark(message, duration = 3400) {
    const el = this.screens.hud?.querySelector('#hud-bark');
    if (!el) return;
    el.textContent = message;
    el.style.display = 'block';
    clearTimeout(this.barkTimer);
    this.barkTimer = setTimeout(() => { el.style.display = 'none'; }, duration);
  }

  setDangerLevel(level) {
    const el = this.screens.hud?.querySelector('#danger-vignette');
    if (el) el.style.opacity = String(Math.max(0, Math.min(1, level)));
  }

  updateInteraction(interactable, isHidden = false) {
    const crosshair = this.screens.hud?.querySelector('#hud-crosshair');
    const prompt = this.screens.hud?.querySelector('#hud-interaction');
    if (!prompt || !crosshair) return;
    if (isHidden) {
      crosshair.classList.remove('active');
      prompt.textContent = 'Caché · Appuyez sur H ou E pour sortir';
      prompt.style.display = 'block';
    } else if (interactable && interactable.userData?.label) {
      crosshair.classList.add('active');
      prompt.textContent = interactable.userData.label;
      prompt.style.display = 'block';
    } else {
      crosshair.classList.remove('active');
      prompt.style.display = 'none';
    }
  }

  updateHUD({ money, items, maxItems, timeLeft, roomName, objective, noise, suspicion, stamina, maxStamina, grannyState }) {
    const sc = this.screens.hud;
    if (!sc || this.currentScreen !== 'hud') return;
    sc.querySelector('#hud-money').textContent = this._formatMoney(money);
    sc.querySelector('#hud-items').textContent = `Sac ${items}/${maxItems}`;
    const timerEl = sc.querySelector('#hud-timer');
    timerEl.textContent = this._formatTime(timeLeft);
    timerEl.className = timeLeft < 60 ? 'val-warn' : '';
    sc.querySelector('#hud-room').textContent = roomName || 'Extérieur';
    sc.querySelector('#hud-objective').textContent = objective || '';

    const nPct = Math.round(Math.max(0, Math.min(100, noise || 0)));
    const sPct = Math.round(Math.max(0, Math.min(100, (suspicion || 0) * 100)));
    const stPct = Math.round(Math.max(0, Math.min(100, ((stamina || 0) / (maxStamina || 100)) * 100)));

    sc.querySelector('#bar-noise').style.width = `${nPct}%`;
    sc.querySelector('#val-noise').textContent = `${nPct}%`;
    sc.querySelector('#bar-suspicion').style.width = `${sPct}%`;
    sc.querySelector('#val-suspicion').textContent = `${sPct}%`;
    sc.querySelector('#bar-stamina').style.width = `${stPct}%`;
    sc.querySelector('#val-stamina').textContent = `${stPct}%`;

    const gEl = sc.querySelector('#hud-granny-state');
    gEl.textContent = `Mamie : ${GAME_CONFIG.GRANNY_STATE_LABELS[grannyState] || grannyState}`;
    gEl.className = `granny-readout ${grannyState || ''}`;
  }

  drawMinimap(player, granny, house, showGranny = false) {
    const ctx = this.minimapCtx;
    if (!ctx || !house || this.currentScreen !== 'hud') return;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0c121d';
    ctx.fillRect(0, 0, w, h);

    // Map world X:[-15..10], Z:[-8..17] -> canvas
    const toX = (wx) => ((wx + 15) / 25) * w;
    const toY = (wz) => ((wz + 8) / 25) * h;

    const floorLevel = player.position.y > 1.8 ? 1 : player.position.y < -1.5 ? -1 : 0;
    const caption = this.screens.hud?.querySelector('#minimap-caption');
    if (caption) {
      caption.textContent = floorLevel === 1 ? 'Plan · Grenier' : floorLevel === -1 ? 'Plan · Cave' : 'Plan · Rez-de-chaussée';
    }

    house.rooms.forEach((r) => {
      if (r.data.floor !== floorLevel || r.data.id === 'garden') return;
      const rx = toX(r.data.x);
      const ry = toY(r.data.z);
      const rw = (r.data.w / 25) * w;
      const rh = (r.data.d / 25) * h;
      ctx.fillStyle = r.data.id === 'secret_room' ? 'rgba(181,122,248,0.2)' : 'rgba(243,237,224,0.09)';
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = 'rgba(243,237,224,0.24)';
      ctx.lineWidth = 1;
      ctx.strokeRect(rx, ry, rw, rh);
    });

    // Van / extraction marker on ground floor
    if (floorLevel === 0) {
      const ex = house.getExitPosition();
      ctx.fillStyle = '#35d07f';
      ctx.beginPath();
      ctx.arc(toX(ex.x), toY(ex.z), 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Remaining loot blips on current floor
    house.lootSpots.forEach((spot) => {
      if (spot.looted) return;
      const spotFloor = spot.baseY > 1.8 ? 1 : spot.baseY < -1.5 ? -1 : 0;
      if (spotFloor !== floorLevel) return;
      ctx.fillStyle = '#e8a234';
      ctx.beginPath();
      ctx.arc(toX(spot.mesh.position.x), toY(spot.mesh.position.z), 2.3, 0, Math.PI * 2);
      ctx.fill();
    });

    // Granny blip (if Sixième sens upgrade owned OR chasing close)
    if (granny && floorLevel === 0 && (showGranny || granny.state === GAME_CONFIG.GRANNY_STATES.CHASING)) {
      ctx.fillStyle = '#e45448';
      ctx.beginPath();
      ctx.arc(toX(granny.position.x), toY(granny.position.z), 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player chevron
    const px = toX(player.position.x);
    const py = toY(player.position.z);
    ctx.fillStyle = '#f3ede0';
    ctx.beginPath();
    ctx.arc(px, py, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0c121d';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  dispose() {
    clearTimeout(this.toastTimer);
    clearTimeout(this.barkTimer);
    Object.values(this.screens).forEach((el) => el.remove());
    this.clear();
  }
}
