import audio from './audio.js';
import network from './network.js';

class Game {
  constructor() {
    this.materials = {
      ore: 0,
      iron: 0,
      copper: 0,
      steel: 0,
      circuit: 0,
      turret: 0
    };

    this.materialLabels = {
      ore: '原鉱',
      iron: '鉄鋼',
      copper: '銅線',
      steel: '合金鋼',
      circuit: '回路',
      turret: '防衛砲'
    };

    this.minePower = 1;
    this.productionRate = 0;
    this.life = 20;
    this.maxLife = 20;
    this.wave = 0;
    this.waveActive = false;
    this.score = 0;
    this.canvas = null;
    this.ctx = null;
    this.gridWidth = 16;
    this.gridHeight = 12;
    this.tileSize = 40;
    this.path = [
      { x: 0, y: 5 },
      { x: 4, y: 5 },
      { x: 4, y: 2 },
      { x: 8, y: 2 },
      { x: 8, y: 9 },
      { x: 12, y: 9 },
      { x: 12, y: 5 },
      { x: 15, y: 5 }
    ];

    this.towers = [];
    this.enemies = [];
    this.projectiles = [];
    this.particles = [];

    this.machines = [
      {
        id: 'miner',
        name: '採掘ドリル',
        cost: { ore: 20 },
        count: 0,
        rate: 1.0,
        output: { ore: 1 },
        desc: '地下鉱脈から原鉱を自動で掘り出す。'
      },
      {
        id: 'smelter',
        name: '高温精錬炉',
        cost: { ore: 35 },
        count: 0,
        rate: 0.8,
        consume: { ore: 2 },
        output: { iron: 1 },
        desc: '原鉱を精錬して鉄鋼に変換する。'
      },
      {
        id: 'circuitFab',
        name: '回路組立機',
        cost: { copper: 40, iron: 15 },
        count: 0,
        rate: 0.5,
        consume: { copper: 2, iron: 1 },
        output: { circuit: 1 },
        desc: '電子部品を自動で組み立てる。'
      },
      {
        id: 'compressor',
        name: '超圧縮プレス',
        cost: { iron: 25, ore: 25 },
        count: 0,
        rate: 0.4,
        consume: { iron: 2, ore: 1 },
        output: { steel: 1 },
        desc: '素材を高密度鋼材へ圧縮する。'
      }
    ];

    this.recipes = [
      {
        id: 'iron',
        name: '鉄鋼精製',
        cost: { ore: 3 },
        output: { iron: 1 },
        desc: '原鉱を鉄鋼素材に精製する。'
      },
      {
        id: 'copper',
        name: '銅線加工',
        cost: { ore: 3 },
        output: { copper: 1 },
        desc: '原鉱を銅線へ加工する。'
      },
      {
        id: 'steel',
        name: '合金鋼圧縮',
        cost: { iron: 2, ore: 1 },
        output: { steel: 1 },
        desc: '鉄鋼と原鉱を圧縮して合金鋼にする。'
      },
      {
        id: 'circuit',
        name: '回路生産',
        cost: { copper: 2, iron: 1 },
        output: { circuit: 1 },
        desc: '銅線と鉄鋼を組み合わせて回路を作る。'
      },
      {
        id: 'turret',
        name: '防衛砲組立',
        cost: { steel: 3, circuit: 2 },
        output: { turret: 1 },
        desc: '砲塔を組み立て、攻撃資源を蓄える。'
      }
    ];

    this.towerTemplates = {
      cannon: {
        type: 'cannon',
        name: '重装キャノン',
        cost: { steel: 2, circuit: 1 },
        range: 120,
        damage: 18,
        fireRate: 1000,
        color: '#ff5722',
        desc: '重装甲を貫く高威力砲。'
      },
      sniper: {
        type: 'sniper',
        name: 'レールスナイパー',
        cost: { steel: 1, copper: 2 },
        range: 150,
        damage: 9,
        fireRate: 900,
        color: '#00bcd4',
        desc: '遠距離の敵を優先して狙う精密砲。'
      },
      rocket: {
        type: 'rocket',
        name: 'ロケット台座',
        cost: { steel: 3, circuit: 2 },
        range: 170,
        damage: 28,
        fireRate: 2200,
        color: '#8bc34a',
        splashRadius: 55,
        desc: '爆発範囲で複数の敵を削るロケット。'
      }
    };

    this.upgrades = [
      {
        id: 'drill_boost',
        name: '改良ドリル',
        cost: { ore: 30 },
        purchased: false,
        desc: '手動採掘の効率が上がる。',
        effect: () => {
          this.minePower += 1;
        }
      },
      {
        id: 'factory_ai',
        name: '工場AI',
        cost: { circuit: 4, iron: 5 },
        purchased: false,
        desc: '自動化ラインの生産力がアップ。',
        effect: () => {
          this.machines.forEach(m => { m.rate *= 1.2; });
          this.recalculateProduction();
        }
      },
      {
        id: 'armor_tuning',
        name: '防衛調整',
        cost: { steel: 4, circuit: 2 },
        purchased: false,
        desc: 'タワーの攻撃力と射程を強化する。',
        effect: () => {
          Object.values(this.towerTemplates).forEach(template => {
            template.damage = Math.floor(template.damage * 1.3);
            template.range = Math.floor(template.range * 1.05);
          });
        }
      }
    ];

    this.selectedTowerType = null;
    this.hoverTile = null;
    this.friendProgress = null;
    this.lastTime = 0;
    this.productionInterval = null;
  }

  init() {
    this.canvas = document.getElementById('gameCanvas');
    this.ctx = this.canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.setupEventListeners();
    this.updateUI();
    this.recalculateProduction();
    this.productionInterval = setInterval(() => {
      this.processAutomation();
    }, 1000);
    requestAnimationFrame((t) => this.loop(t));
  }

  setupEventListeners() {
    document.getElementById('mineBtn').addEventListener('click', () => this.mineOre());
    this.canvas.addEventListener('click', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      this.handleCanvasClick(x, y);
    });
    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const tileX = Math.floor(x / this.tileSize);
      const tileY = Math.floor(y / this.tileSize);
      if (tileX >= 0 && tileX < this.gridWidth && tileY >= 0 && tileY < this.gridHeight) {
        this.hoverTile = { x: tileX, y: tileY };
      } else {
        this.hoverTile = null;
      }
    });
    this.canvas.addEventListener('mouseleave', () => {
      this.hoverTile = null;
    });
    document.querySelectorAll('.tower-card').forEach(btn => {
      btn.addEventListener('click', () => {
        const type = btn.getAttribute('data-type');
        if (this.selectedTowerType === type) {
          this.selectedTowerType = null;
          btn.classList.remove('selected');
        } else {
          document.querySelectorAll('.tower-card').forEach(b => b.classList.remove('selected'));
          this.selectedTowerType = type;
          btn.classList.add('selected');
        }
      });
    });
    document.getElementById('startWaveBtn').addEventListener('click', () => this.startNextWave());
    document.getElementById('muteBtn').addEventListener('click', () => {
      const isMuted = audio.toggleMute();
      document.getElementById('muteBtn').innerText = isMuted ? '🔈 消音中' : '🔊 サウンドON';
      document.getElementById('muteBtn').classList.toggle('muted', isMuted);
    });
  }

  mineOre() {
    audio.playMine();
    this.addMaterial('ore', this.minePower);
    this.spawnFloatingText(`+${this.formatNumber(this.minePower)} 原鉱`, 320, 240);
    this.recalculateProduction();
    this.updateUI();
    this.syncWithFriend();
  }

  addMaterial(type, amount) {
    if (!this.materials.hasOwnProperty(type) || amount <= 0) return;
    this.materials[type] += amount;
  }

  hasMaterials(cost) {
    return Object.entries(cost).every(([key, value]) => this.materials[key] >= value);
  }

  spendMaterials(cost) {
    if (!this.hasMaterials(cost)) return false;
    Object.entries(cost).forEach(([key, value]) => {
      this.materials[key] -= value;
    });
    return true;
  }

  addMaterials(output) {
    Object.entries(output).forEach(([key, value]) => {
      this.addMaterial(key, value);
    });
  }

  processAutomation() {
    let produced = false;
    this.machines.forEach(machine => {
      if (!machine.count) return;
      if (!machine.progress) machine.progress = 0;
      machine.progress += machine.count * machine.rate;
      while (machine.progress >= 1) {
        if (machine.consume && !this.hasMaterials(machine.consume)) break;
        if (machine.consume) this.spendMaterials(machine.consume);
        this.addMaterials(machine.output);
        produced = true;
        machine.progress -= 1;
      }
    });
    if (produced) {
      audio.playCraft();
      this.recalculateProduction();
      this.updateUI();
      this.syncWithFriend();
    }
  }

  recalculateProduction() {
    const autoRate = this.machines.reduce((sum, machine) => sum + machine.count * machine.rate, 0);
    this.productionRate = autoRate + this.minePower;
    const prodCounter = document.getElementById('prodCounter');
    if (prodCounter) prodCounter.innerText = `${this.productionRate.toFixed(1)}/s`;
  }

  updateUI() {
    const resourceGrid = document.getElementById('resourceGrid');
    resourceGrid.innerHTML = '';
    const materialIcons = {
      ore: '⛏️',
      iron: '🧱',
      copper: '🔌',
      steel: '⚙️',
      circuit: '💠',
      turret: '🛡️'
    };
    Object.entries(this.materials).forEach(([key, value]) => {
      const card = document.createElement('div');
      card.className = 'res-card';
      card.innerHTML = `
        <div class="res-icon">${materialIcons[key] || '◼️'}</div>
        <div class="res-info">
          <div class="res-name">${this.materialLabels[key]}</div>
          <div class="res-value">${this.formatNumber(value)}</div>
        </div>
      `;
      resourceGrid.appendChild(card);
    });

    const machinesList = document.getElementById('machinesList');
    machinesList.innerHTML = '';
    this.machines.forEach((machine, index) => {
      const card = document.createElement('div');
      card.className = 'machine-card';
      card.innerHTML = `
        <div class="machine-summary">
          <div class="machine-name">${machine.name}</div>
          <div class="machine-desc">${machine.desc}</div>
          <div class="cost-row">${this.formatCost(machine.cost)}</div>
        </div>
        <div class="machine-controls">
          <div class="machine-count">x${machine.count}</div>
          <button class="btn btn-secondary btn-sm">建造</button>
        </div>
      `;
      const button = card.querySelector('button');
      button.disabled = !this.hasMaterials(machine.cost);
      button.addEventListener('click', () => this.buildMachine(index));
      machinesList.appendChild(card);
    });

    const recipeList = document.getElementById('recipeList');
    recipeList.innerHTML = '';
    this.recipes.forEach((recipe, index) => {
      const card = document.createElement('div');
      card.className = 'recipe-item';
      card.innerHTML = `
        <div class="recipe-summary">
          <div class="recipe-name">${recipe.name}</div>
          <div class="recipe-desc">${recipe.desc}</div>
          <div class="recipe-cost">${this.formatCost(recipe.cost)} → ${this.formatCost(recipe.output, true)}</div>
        </div>
        <button class="btn btn-secondary btn-sm">加工</button>
      `;
      const button = card.querySelector('button');
      button.disabled = !this.hasMaterials(recipe.cost);
      button.addEventListener('click', () => this.craftRecipe(index));
      recipeList.appendChild(card);
    });

    const upgradesList = document.getElementById('upgradesList');
    upgradesList.innerHTML = '';
    this.upgrades.forEach((upgrade, index) => {
      if (upgrade.purchased) return;
      const card = document.createElement('div');
      card.className = 'recipe-item';
      card.innerHTML = `
        <div class="recipe-summary">
          <div class="recipe-name">${upgrade.name}</div>
          <div class="recipe-desc">${upgrade.desc}</div>
          <div class="recipe-cost">${this.formatCost(upgrade.cost)}</div>
        </div>
        <button class="btn btn-secondary btn-sm">購入</button>
      `;
      const button = card.querySelector('button');
      button.disabled = !this.hasMaterials(upgrade.cost);
      button.addEventListener('click', () => this.buyUpgrade(index));
      upgradesList.appendChild(card);
    });

    document.querySelectorAll('.tower-card').forEach(card => {
      const type = card.getAttribute('data-type');
      const template = this.towerTemplates[type];
      card.classList.toggle('locked', !this.hasMaterials(template.cost));
    });

    this.recalculateProduction();
    document.getElementById('lifeCounter').innerText = `${this.life} / ${this.maxLife}`;
    document.getElementById('waveCounter').innerText = this.wave;
    document.getElementById('scoreCounter').innerText = this.score;
  }

  formatNumber(num) {
    if (num >= 1000000) return (num / 1000000).toFixed(2) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return num.toString();
  }

  formatCost(resources, compact = false) {
    return Object.entries(resources).map(([key, value]) => {
      if (compact) return `${value}${this.materialLabels[key]}`;
      return `${this.materialLabels[key]} ${value}`;
    }).join(' + ');
  }

  buildMachine(index) {
    const machine = this.machines[index];
    if (this.spendMaterials(machine.cost)) {
      audio.playUpgrade();
      machine.count += 1;
      this.recalculateProduction();
      this.updateUI();
      this.syncWithFriend();
    }
  }

  craftRecipe(index) {
    const recipe = this.recipes[index];
    if (this.spendMaterials(recipe.cost)) {
      audio.playCraft();
      this.addMaterials(recipe.output);
      this.recalculateProduction();
      this.updateUI();
      this.syncWithFriend();
    }
  }

  buyUpgrade(index) {
    const upgrade = this.upgrades[index];
    if (this.spendMaterials(upgrade.cost)) {
      audio.playUpgrade();
      upgrade.purchased = true;
      upgrade.effect();
      this.recalculateProduction();
      this.updateUI();
      this.syncWithFriend();
    }
  }

  handleCanvasClick(x, y) {
    const tileX = Math.floor(x / this.tileSize);
    const tileY = Math.floor(y / this.tileSize);
    const isOnPath = this.isTileOnPath(tileX, tileY);
    const existingTower = this.towers.find(t => t.gridX === tileX && t.gridY === tileY);
    if (this.selectedTowerType) {
      if (isOnPath) {
        this.addAlert('通路上にはタワーを設置できません。');
        return;
      }
      if (existingTower) {
        this.addAlert('そこには既にタワーがあります。');
        return;
      }
      const template = this.towerTemplates[this.selectedTowerType];
      if (this.spendMaterials(template.cost)) {
        audio.playUpgrade();
        this.towers.push({
          gridX: tileX,
          gridY: tileY,
          x: tileX * this.tileSize + this.tileSize / 2,
          y: tileY * this.tileSize + this.tileSize / 2,
          type: this.selectedTowerType,
          name: template.name,
          color: template.color,
          range: template.range,
          damage: template.damage,
          fireRate: template.fireRate,
          splashRadius: template.splashRadius || 0,
          lastShotTime: 0,
          level: 1,
          upgradeCost: { steel: 1, circuit: 1 }
        });
        this.selectedTowerType = null;
        document.querySelectorAll('.tower-card').forEach(btn => btn.classList.remove('selected'));
        this.updateUI();
      } else {
        this.addAlert('素材が不足しています。');
      }
    } else if (existingTower) {
      if (this.spendMaterials(existingTower.upgradeCost)) {
        audio.playUpgrade();
        existingTower.level += 1;
        existingTower.damage = Math.floor(existingTower.damage * 1.4);
        existingTower.range = Math.floor(existingTower.range * 1.08);
        existingTower.upgradeCost.steel = (existingTower.upgradeCost.steel || 1) + 1;
        existingTower.upgradeCost.circuit = (existingTower.upgradeCost.circuit || 1) + 1;
        this.spawnFloatingText(`LV${existingTower.level}`, existingTower.x, existingTower.y - 10);
        this.updateUI();
      } else {
        this.addAlert('アップグレード素材が足りません。');
      }
    }
  }

  isTileOnPath(tx, ty) {
    for (let i = 0; i < this.path.length - 1; i += 1) {
      const p1 = this.path[i];
      const p2 = this.path[i + 1];
      const minX = Math.min(p1.x, p2.x);
      const maxX = Math.max(p1.x, p2.x);
      const minY = Math.min(p1.y, p2.y);
      const maxY = Math.max(p1.y, p2.y);
      if (tx >= minX && tx <= maxX && ty >= minY && ty <= maxY) {
        return true;
      }
    }
    return false;
  }

  addAlert(msg) {
    const alertBox = document.getElementById('gameAlert');
    alertBox.innerText = msg;
    alertBox.classList.add('show');
    setTimeout(() => alertBox.classList.remove('show'), 2200);
  }

  spawnFloatingText(text, x, y) {
    this.particles.push({
      type: 'text',
      text,
      x,
      y,
      vx: (Math.random() - 0.5) * 1.5,
      vy: -1.5 - Math.random() * 1.5,
      alpha: 1,
      life: 50
    });
  }

  spawnReactionEmoji(emoji) {
    const rx = 120 + Math.random() * (this.canvas.width - 240);
    const ry = 160 + Math.random() * (this.canvas.height - 260);
    this.particles.push({
      type: 'emoji',
      text: emoji,
      x: rx,
      y: ry,
      vx: (Math.random() - 0.5) * 1,
      vy: -1.2 - Math.random() * 1.5,
      alpha: 1,
      size: 36,
      life: 90
    });
  }

  spawnExplosionParticles(x, y, color) {
    for (let i = 0; i < 8; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * 3;
      this.particles.push({
        type: 'pixel',
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3 + Math.floor(Math.random() * 3),
        color: color || '#ffeb3b',
        alpha: 1,
        life: 28 + Math.random() * 18
      });
    }
  }

  startNextWave() {
    if (this.waveActive) return;
    this.wave += 1;
    this.waveActive = true;
    document.getElementById('startWaveBtn').disabled = true;
    audio.playUpgrade();
    const enemyCount = 5 + this.wave * 3;
    const spawnInterval = Math.max(400, 1500 - this.wave * 100);
    let spawned = 0;
    const spawnTimer = setInterval(() => {
      if (spawned >= enemyCount) {
        clearInterval(spawnTimer);
        return;
      }
      this.spawnEnemy();
      spawned += 1;
    }, spawnInterval);
    this.syncWithFriend();
  }

  spawnEnemy() {
    const level = Math.pow(1.17, this.wave - 1);
    const roll = Math.random();
    let hp = Math.floor(30 * level);
    let speed = 1.3;
    let reward = Math.floor(12 * level);
    let color = '#8d6e63';
    let size = 12;
    if (this.wave >= 5 && roll > 0.8) {
      hp = Math.floor(260 * level);
      speed = 0.55;
      reward = Math.floor(160 * level);
      color = '#e91e63';
      size = 20;
    } else if (this.wave >= 3 && roll > 0.6) {
      hp = Math.floor(75 * level);
      speed = 1.75;
      reward = Math.floor(52 * level);
      color = '#9c27b0';
      size = 14;
    } else if (roll > 0.5) {
      hp = Math.floor(45 * level);
      speed = 1.05;
      reward = Math.floor(28 * level);
      color = '#9e9e9e';
      size = 14;
    }
    const start = this.getPixelPosition(this.path[0].x, this.path[0].y);
    this.enemies.push({
      x: start.x,
      y: start.y,
      hp,
      maxHp: hp,
      speed,
      currentSpeed: speed,
      reward,
      color,
      size,
      pathIndex: 0,
      slowDuration: 0
    });
  }

  getPixelPosition(tx, ty) {
    return { x: tx * this.tileSize + this.tileSize / 2, y: ty * this.tileSize + this.tileSize / 2 };
  }

  syncWithFriend() {
    network.sendSync({
      username: network.username || 'オペレーター',
      materials: this.materials,
      wave: this.wave,
      score: this.score
    });
  }

  updateFriendProgress(data) {
    this.friendProgress = data;
    const container = document.getElementById('friendProgressInfo');
    if (!container) return;
    if (!data) {
      container.innerHTML = '<div style="color:#aaa; text-align:center;">接続が切断されました</div>';
      return;
    }
    const materialRows = Object.entries(data.materials || {}).map(([key, value]) => {
      const name = this.materialLabels[key] || key;
      return `<div>${name}: ${this.formatNumber(value)}</div>`;
    }).join('');
    container.innerHTML = `
      <div style="font-weight:700; color:#ffd54f; margin-bottom:6px;">${data.username} の進捗</div>
      ${materialRows}
      <div>Wave: ${data.wave || 0}</div>
      <div>Score: ${data.score || 0}</div>
    `;
  }

  loop(timestamp) {
    if (!this.lastTime) this.lastTime = timestamp;
    const dt = timestamp - this.lastTime;
    this.lastTime = timestamp;
    this.update(dt);
    this.render();
    requestAnimationFrame((t) => this.loop(t));
  }

  update(dt) {
    for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
      const enemy = this.enemies[i];
      if (enemy.slowDuration > 0) {
        enemy.slowDuration -= dt;
        if (enemy.slowDuration <= 0) enemy.currentSpeed = enemy.speed;
      }
      const nextNode = this.path[enemy.pathIndex + 1];
      if (!nextNode) {
        this.enemies.splice(i, 1);
        this.life -= 1;
        audio.playHit();
        this.updateUI();
        if (this.life <= 0) this.gameOver();
        continue;
      }
      const target = this.getPixelPosition(nextNode.x, nextNode.y);
      const dx = target.x - enemy.x;
      const dy = target.y - enemy.y;
      const dist = Math.hypot(dx, dy);
      const move = enemy.currentSpeed * (dt / 16);
      if (dist <= move) {
        enemy.x = target.x;
        enemy.y = target.y;
        enemy.pathIndex += 1;
      } else {
        enemy.x += (dx / dist) * move;
        enemy.y += (dy / dist) * move;
      }
    }
    if (this.waveActive && this.enemies.length === 0) {
      this.waveActive = false;
      document.getElementById('startWaveBtn').disabled = false;
    }
    const now = Date.now();
    this.towers.forEach(tower => {
      if (now - tower.lastShotTime < tower.fireRate) return;
      let targetEnemy = null;
      let bestProgress = -1;
      this.enemies.forEach(enemy => {
        const dist = Math.hypot(enemy.x - tower.x, enemy.y - tower.y);
        if (dist <= tower.range) {
          const progress = enemy.pathIndex * 1000 + (1 / (dist + 1));
          if (progress > bestProgress) {
            bestProgress = progress;
            targetEnemy = enemy;
          }
        }
      });
      if (targetEnemy) {
        this.shoot(tower, targetEnemy);
        tower.lastShotTime = now;
      }
    });
    for (let i = this.projectiles.length - 1; i >= 0; i -= 1) {
      const proj = this.projectiles[i];
      const dx = proj.targetX - proj.x;
      const dy = proj.targetY - proj.y;
      const dist = Math.hypot(dx, dy);
      const speed = proj.speed * (dt / 16);
      if (dist <= speed) {
        this.hitTarget(proj);
        this.projectiles.splice(i, 1);
      } else {
        proj.x += (dx / dist) * speed;
        proj.y += (dy / dist) * speed;
        if (this.enemies.includes(proj.target)) {
          proj.targetX = proj.target.x;
          proj.targetY = proj.target.y;
        }
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const particle = this.particles[i];
      particle.life -= 1;
      particle.x += particle.vx;
      particle.y += particle.vy;
      particle.alpha = Math.max(0, particle.life / 50);
      if (particle.life <= 0) this.particles.splice(i, 1);
    }
  }

  shoot(tower, enemy) {
    audio.playShoot();
    this.projectiles.push({
      x: tower.x,
      y: tower.y,
      target: enemy,
      targetX: enemy.x,
      targetY: enemy.y,
      speed: 7,
      damage: tower.damage,
      color: tower.color,
      splashRadius: tower.splashRadius || 0
    });
  }

  hitTarget(projectile) {
    audio.playHit();
    if (projectile.splashRadius > 0) {
      this.spawnExplosionParticles(projectile.x, projectile.y, projectile.color);
      for (let i = this.enemies.length - 1; i >= 0; i -= 1) {
        const enemy = this.enemies[i];
        const dist = Math.hypot(enemy.x - projectile.x, enemy.y - projectile.y);
        if (dist <= projectile.splashRadius) {
          this.applyDamage(enemy, projectile.damage);
        }
      }
    } else {
      const enemy = projectile.target;
      if (this.enemies.includes(enemy)) {
        this.applyDamage(enemy, projectile.damage);
        this.spawnExplosionParticles(enemy.x, enemy.y, projectile.color);
      }
    }
  }

  applyDamage(enemy, amount) {
    enemy.hp -= amount;
    if (enemy.hp <= 0) {
      const index = this.enemies.indexOf(enemy);
      if (index !== -1) {
        this.enemies.splice(index, 1);
        audio.playExplosion();
        this.addMaterial('ore', Math.floor(enemy.reward / 4));
        this.score += Math.floor(enemy.reward / 2);
        this.spawnFloatingText(`+${this.formatNumber(enemy.reward)} pts`, enemy.x, enemy.y);
        this.updateUI();
      }
    }
  }

  gameOver() {
    this.addAlert('ゲームオーバー！資源基地が壊滅しました。');
    audio.playExplosion();
    this.life = this.maxLife;
    this.wave = 0;
    this.score = 0;
    this.towers = [];
    this.enemies = [];
    this.projectiles = [];
    this.particles = [];
    this.materials = { ore: 0, iron: 0, copper: 0, steel: 0, circuit: 0, turret: 0 };
    this.machines.forEach(machine => {
      machine.count = 0;
      machine.progress = 0;
    });
    this.upgrades.forEach(upgrade => { upgrade.purchased = false; });
    this.minePower = 1;
    this.recalculateProduction();
    this.updateUI();
  }

  render() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.renderMap();
    this.renderPreview();
    this.towers.forEach(tower => this.renderTower(tower));
    this.enemies.forEach(enemy => this.renderEnemy(enemy));
    this.projectiles.forEach(projectile => this.renderProjectile(projectile));
    this.particles.forEach(particle => this.renderParticle(particle));
  }

  renderMap() {
    const ctx = this.ctx;
    ctx.fillStyle = '#0b1420';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= this.gridWidth; x += 1) {
      ctx.beginPath();
      ctx.moveTo(x * this.tileSize, 0);
      ctx.lineTo(x * this.tileSize, this.canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y <= this.gridHeight; y += 1) {
      ctx.beginPath();
      ctx.moveTo(0, y * this.tileSize);
      ctx.lineTo(this.canvas.width, y * this.tileSize);
      ctx.stroke();
    }
    ctx.fillStyle = '#3f3f44';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = '#42341f';
    for (let i = 0; i < this.path.length - 1; i += 1) {
      const p1 = this.path[i];
      const p2 = this.path[i + 1];
      const minX = Math.min(p1.x, p2.x) * this.tileSize;
      const minY = Math.min(p1.y, p2.y) * this.tileSize;
      const width = (Math.abs(p1.x - p2.x) + 1) * this.tileSize;
      const height = (Math.abs(p1.y - p2.y) + 1) * this.tileSize;
      ctx.fillRect(minX, minY, width, height);
    }
    const goal = this.getPixelPosition(this.path[this.path.length - 1].x, this.path[this.path.length - 1].y);
    ctx.fillStyle = '#ffc107';
    ctx.fillRect(goal.x - 18, goal.y - 18, 36, 36);
    ctx.strokeStyle = '#ff6f00';
    ctx.lineWidth = 3;
    ctx.strokeRect(goal.x - 18, goal.y - 18, 36, 36);
    ctx.fillStyle = '#6d4c41';
    ctx.fillRect(goal.x - 8, goal.y - 8, 5, 5);
    ctx.fillRect(goal.x + 3, goal.y - 8, 5, 5);
    ctx.fillRect(goal.x - 8, goal.y + 3, 5, 5);
    ctx.fillRect(goal.x + 3, goal.y + 3, 5, 5);
  }

  renderPreview() {
    if (!this.hoverTile || !this.selectedTowerType) return;
    const ctx = this.ctx;
    const x = this.hoverTile.x * this.tileSize;
    const y = this.hoverTile.y * this.tileSize;
    const template = this.towerTemplates[this.selectedTowerType];
    const isOnPath = this.isTileOnPath(this.hoverTile.x, this.hoverTile.y);
    const hasTower = this.towers.some(t => t.gridX === this.hoverTile.x && t.gridY === this.hoverTile.y);
    const placeable = !isOnPath && !hasTower;
    ctx.beginPath();
    ctx.arc(x + this.tileSize / 2, y + this.tileSize / 2, template.range, 0, Math.PI * 2);
    ctx.fillStyle = placeable ? 'rgba(56, 142, 60, 0.16)' : 'rgba(244, 67, 54, 0.16)';
    ctx.fill();
    ctx.strokeStyle = placeable ? '#4caf50' : '#f44336';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = template.color;
    ctx.globalAlpha = 0.65;
    ctx.fillRect(x + 6, y + 6, this.tileSize - 12, this.tileSize - 12);
    ctx.globalAlpha = 1;
  }

  renderTower(tower) {
    const ctx = this.ctx;
    const size = this.tileSize - 14;
    ctx.fillStyle = '#cfd8dc';
    ctx.fillRect(tower.x - size / 2, tower.y - size / 2, size, size);
    ctx.strokeStyle = '#37474f';
    ctx.lineWidth = 2;
    ctx.strokeRect(tower.x - size / 2, tower.y - size / 2, size, size);
    ctx.fillStyle = tower.color;
    ctx.fillRect(tower.x - size / 4, tower.y - size / 4, size / 2, size / 2);
    ctx.fillStyle = '#000';
    ctx.font = '8px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`L${tower.level}`, tower.x, tower.y + 4);
  }

  renderEnemy(enemy) {
    const ctx = this.ctx;
    ctx.fillStyle = enemy.slowDuration > 0 ? '#90caf9' : enemy.color;
    ctx.fillRect(enemy.x - enemy.size / 2, enemy.y - enemy.size / 2, enemy.size, enemy.size);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;
    ctx.strokeRect(enemy.x - enemy.size / 2, enemy.y - enemy.size / 2, enemy.size, enemy.size);
    const barWidth = enemy.size + 4;
    const hpRatio = Math.max(0, enemy.hp / enemy.maxHp);
    ctx.fillStyle = '#d32f2f';
    ctx.fillRect(enemy.x - barWidth / 2, enemy.y - enemy.size / 2 - 8, barWidth, 4);
    ctx.fillStyle = '#66bb6a';
    ctx.fillRect(enemy.x - barWidth / 2, enemy.y - enemy.size / 2 - 8, barWidth * hpRatio, 4);
  }

  renderProjectile(projectile) {
    const ctx = this.ctx;
    ctx.fillStyle = projectile.color;
    ctx.fillRect(projectile.x - 3, projectile.y - 3, 6, 6);
  }

  renderParticle(particle) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = particle.alpha;
    if (particle.type === 'text') {
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 3;
      ctx.strokeText(particle.text, particle.x, particle.y);
      ctx.fillText(particle.text, particle.x, particle.y);
    } else if (particle.type === 'emoji') {
      ctx.font = `${particle.size}px serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(particle.text, particle.x, particle.y);
    } else if (particle.type === 'pixel') {
      ctx.fillStyle = particle.color;
      ctx.fillRect(particle.x - particle.size / 2, particle.y - particle.size / 2, particle.size, particle.size);
    }
    ctx.restore();
  }
}

const game = new Game();
window.game = game;
export default game;
