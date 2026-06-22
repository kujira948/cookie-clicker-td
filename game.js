// game.js - クッキークリッカー＆タワーディフェンスのメインゲームロジック
import audio from './audio.js';
import network from './network.js';

class Game {
  constructor() {
    // クリッカー状態
    this.cookies = 0;
    this.cps = 0;
    this.clickPower = 1;
    this.totalCookiesEarned = 0;

    // タワーディフェンス状態
    this.life = 20;
    this.maxLife = 20;
    this.wave = 0;
    this.waveActive = false;
    this.score = 0;

    // キャンバス設定
    this.canvas = null;
    this.ctx = null;
    this.gridWidth = 16;
    this.gridHeight = 12;
    this.tileSize = 40; // 640x480 キャンバス

    // パス (敵の通り道)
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

    // ゲーム内の実体
    this.towers = [];
    this.enemies = [];
    this.projectiles = [];
    this.particles = [];

    // 自動生産施設定義
    this.buildings = [
      { id: 'grandma', name: 'クッキーおばあちゃん', cost: 15, baseCost: 15, count: 0, cps: 0.2, desc: '優しくクッキーを焼いてくれる。' },
      { id: 'mixer', name: 'オートミキサー', cost: 100, baseCost: 100, count: 0, cps: 1.0, desc: '生地を自動で混ぜる機械。' },
      { id: 'bakery', name: '石窯ベーカリー', cost: 1100, baseCost: 1100, count: 0, cps: 8.0, desc: '高熱で一気に焼き上げる。' },
      { id: 'portal', name: 'クッキー異次元門', cost: 12000, baseCost: 12000, count: 0, cps: 47.0, desc: 'クッキー界から直接転送。' }
    ];

    // タワーの種類
    this.towerTemplates = {
      cannon: {
        type: 'cannon',
        name: 'チョコキャノン',
        cost: 100,
        range: 120, // ピクセル単位
        damage: 10,
        fireRate: 1000, // ミリ秒単位
        color: '#ff5722',
        desc: 'チョコチップを高速発射する標準的なタワー。'
      },
      milk: {
        type: 'milk',
        name: 'ミルクストロー',
        cost: 250,
        range: 100,
        damage: 3,
        fireRate: 800,
        color: '#00bcd4',
        slowEffect: 0.5, // 速度を50%にする
        slowDuration: 1500, // 1.5秒
        desc: 'ミルクを浴びせて敵の動きを鈍らせる。'
      },
      grenade: {
        type: 'grenade',
        name: 'ジンジャーグレネード',
        cost: 600,
        range: 150,
        damage: 35,
        fireRate: 2000,
        color: '#8bc34a',
        splashRadius: 60,
        desc: '着弾時に爆発し、範囲内の敵全員にダメージ。'
      }
    };

    // アップグレード定義
    this.upgrades = [
      { id: 'click_01', name: '強化グローブ', cost: 50, purchased: false, effect: () => { this.clickPower += 1; }, desc: 'クリックパワーが1増加。' },
      { id: 'click_02', name: '金のローリングピン', cost: 400, purchased: false, effect: () => { this.clickPower *= 2; }, desc: 'クリックパワーが2倍。' },
      { id: 'tower_dmg', name: 'ヘビーチョコ', cost: 1000, purchased: false, effect: () => { 
        this.towerTemplates.cannon.damage *= 1.5; 
        this.towers.forEach(t => { if (t.type === 'cannon') t.damage *= 1.5; });
      }, desc: 'チョコキャノンの攻撃力が1.5倍。' },
      { id: 'grandma_speed', name: 'おばあちゃんの知恵', cost: 500, purchased: false, effect: () => {
        const b = this.buildings.find(b => b.id === 'grandma');
        b.cps *= 2;
        this.recalculateCps();
      }, desc: 'おばあちゃんの生産力が2倍。' }
    ];

    // 配置用選択ステータス
    this.selectedTowerType = null;
    this.hoverTile = null;

    // 友達の進捗データ（P2P）
    this.friendProgress = null;

    // ゲームループ時間管理
    this.lastTime = 0;
    this.buildingInterval = null;
  }

  // 初期設定
  init() {
    this.canvas = document.getElementById('gameCanvas');
    this.ctx = this.canvas.getContext('2d');
    
    // ピクセルアートをにじませない設定
    this.ctx.imageSmoothingEnabled = false;

    this.setupEventListeners();
    this.renderMap();
    this.updateUI();

    // 1秒ごとに自動生産施設によるクッキー追加
    this.buildingInterval = setInterval(() => {
      if (this.cps > 0) {
        this.addCookies(this.cps);
        this.syncWithFriend();
      }
    }, 1000);

    // ゲームループ開始
    requestAnimationFrame((t) => this.loop(t));
  }

  setupEventListeners() {
    // クッキークリック
    const cookieBtn = document.getElementById('bigCookie');
    cookieBtn.addEventListener('click', (e) => {
      this.clickCookie(e);
    });

    // キャンバスクリック (タワー配置)
    this.canvas.addEventListener('click', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      this.handleCanvasClick(x, y);
    });

    // キャンバス上のマウス移動 (プレビュー用)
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

    // タワー配置選択ボタン
    document.querySelectorAll('.tower-select-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const type = btn.getAttribute('data-type');
        if (this.selectedTowerType === type) {
          this.selectedTowerType = null; // キャンセル
          btn.classList.remove('selected');
        } else {
          document.querySelectorAll('.tower-select-btn').forEach(b => b.classList.remove('selected'));
          this.selectedTowerType = type;
          btn.classList.add('selected');
        }
      });
    });

    // ウェーブ開始ボタン
    const startWaveBtn = document.getElementById('startWaveBtn');
    startWaveBtn.addEventListener('click', () => {
      this.startNextWave();
    });

    // BGM/Mute ボタン
    const muteBtn = document.getElementById('muteBtn');
    muteBtn.addEventListener('click', () => {
      const isMuted = audio.toggleMute();
      muteBtn.innerText = isMuted ? '🔈 消音中' : '🔊 サウンドON';
      muteBtn.classList.toggle('muted', isMuted);
    });
  }

  // クッキーのクリック
  clickCookie(e) {
    audio.playClick();
    this.addCookies(this.clickPower);

    // クリック位置にパーティクルを表示（DOMのクッキー画像内、または大体中央）
    let particleX = 150;
    let particleY = 150;
    if (e) {
      const rect = e.target.getBoundingClientRect();
      particleX = e.clientX - rect.left;
      particleY = e.clientY - rect.top;
    }

    // フローティングテキストの追加
    this.spawnFloatingText(`+${this.formatNumber(this.clickPower)}`, particleX, particleY);

    // クッキーのアニメーション
    const cookieImg = document.getElementById('bigCookie');
    cookieImg.style.transform = 'scale(0.92)';
    setTimeout(() => {
      cookieImg.style.transform = 'scale(1.0)';
    }, 80);

    this.syncWithFriend();
  }

  // クッキー追加
  addCookies(amount) {
    this.cookies += amount;
    this.totalCookiesEarned += amount;
    this.updateUI();
  }

  // クッキー消費
  spendCookies(amount) {
    if (this.cookies >= amount) {
      this.cookies -= amount;
      this.updateUI();
      return true;
    }
    return false;
  }

  // CPS再計算
  recalculateCps() {
    let newCps = 0;
    this.buildings.forEach(b => {
      newCps += b.count * b.cps;
    });
    this.cps = parseFloat(newCps.toFixed(1));
    this.updateUI();
  }

  // UIの更新
  updateUI() {
    document.getElementById('cookieCounter').innerText = this.formatNumber(Math.floor(this.cookies));
    document.getElementById('cpsCounter').innerText = this.formatNumber(this.cps);
    document.getElementById('lifeCounter').innerText = `${this.life} / ${this.maxLife}`;
    document.getElementById('waveCounter').innerText = this.wave;
    document.getElementById('scoreCounter').innerText = this.score;

    // 施設購入リストのレンダリング
    const bList = document.getElementById('buildingsList');
    bList.innerHTML = '';
    this.buildings.forEach((b, index) => {
      const item = document.createElement('div');
      item.className = `shop-item ${this.cookies >= b.cost ? 'affordable' : 'locked'}`;
      item.innerHTML = `
        <div class="shop-item-info">
          <div class="shop-item-name">${b.name} (${b.count})</div>
          <div class="shop-item-desc">${b.desc}</div>
          <div class="shop-item-cps">CPS +${b.cps}</div>
        </div>
        <button class="shop-buy-btn" ${this.cookies < b.cost ? 'disabled' : ''}>
          🍪 ${this.formatNumber(Math.floor(b.cost))}
        </button>
      `;
      item.querySelector('.shop-buy-btn').addEventListener('click', () => {
        this.buyBuilding(index);
      });
      bList.appendChild(item);
    });

    // アップグレードリストのレンダリング
    const uList = document.getElementById('upgradesList');
    uList.innerHTML = '';
    this.upgrades.forEach((u, index) => {
      if (u.purchased) return;
      const item = document.createElement('div');
      item.className = `shop-item ${this.cookies >= u.cost ? 'affordable' : 'locked'}`;
      item.innerHTML = `
        <div class="shop-item-info">
          <div class="shop-item-name">${u.name}</div>
          <div class="shop-item-desc">${u.desc}</div>
        </div>
        <button class="shop-buy-btn" ${this.cookies < u.cost ? 'disabled' : ''}>
          🍪 ${this.formatNumber(u.cost)}
        </button>
      `;
      item.querySelector('.shop-buy-btn').addEventListener('click', () => {
        this.buyUpgrade(index);
      });
      uList.appendChild(item);
    });

    // タワー選択ボタンの購入可能/不可能制御
    document.querySelectorAll('.tower-select-btn').forEach(btn => {
      const type = btn.getAttribute('data-type');
      const cost = this.towerTemplates[type].cost;
      const costSpan = btn.querySelector('.tower-cost');
      if (costSpan) costSpan.innerText = `🍪 ${cost}`;
      
      if (this.cookies < cost) {
        btn.classList.add('disabled-btn');
      } else {
        btn.classList.remove('disabled-btn');
      }
    });
  }

  // 施設購入
  buyBuilding(index) {
    const b = this.buildings[index];
    if (this.spendCookies(b.cost)) {
      audio.playUpgrade();
      b.count++;
      b.cost = Math.floor(b.baseCost * Math.pow(1.15, b.count));
      this.recalculateCps();
      this.updateUI();
      this.syncWithFriend();
    }
  }

  // アップグレード購入
  buyUpgrade(index) {
    const u = this.upgrades[index];
    if (this.spendCookies(u.cost)) {
      audio.playUpgrade();
      u.purchased = true;
      u.effect();
      this.updateUI();
      this.syncWithFriend();
    }
  }

  // キャンバスクリック時の処理（タワーの設置・アップグレード）
  handleCanvasClick(x, y) {
    const tileX = Math.floor(x / this.tileSize);
    const tileY = Math.floor(y / this.tileSize);

    // パス上か、またはすでにタワーがあるか判定
    const isOnPath = this.isTileOnPath(tileX, tileY);
    const existingTower = this.towers.find(t => t.gridX === tileX && t.gridY === tileY);

    if (this.selectedTowerType) {
      // タワー設置モード
      if (isOnPath) {
        this.addAlert('敵の通り道（パス）にはタワーを置けません！');
        return;
      }
      if (existingTower) {
        this.addAlert('そこには既にタワーが配置されています。');
        return;
      }

      const template = this.towerTemplates[this.selectedTowerType];
      if (this.spendCookies(template.cost)) {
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
          slowEffect: template.slowEffect || 0,
          slowDuration: template.slowDuration || 0,
          splashRadius: template.splashRadius || 0,
          lastShotTime: 0,
          level: 1,
          upgradeCost: Math.floor(template.cost * 1.5)
        });

        // 設置完了したら選択解除
        this.selectedTowerType = null;
        document.querySelectorAll('.tower-select-btn').forEach(btn => btn.classList.remove('selected'));
        this.updateUI();
      } else {
        this.addAlert('クッキーが足りません！');
      }
    } else {
      // タワーの選択・アップグレードモード
      if (existingTower) {
        // アップグレード可能な場合、クッキーを消費してアップグレード
        if (this.cookies >= existingTower.upgradeCost) {
          if (this.spendCookies(existingTower.upgradeCost)) {
            audio.playUpgrade();
            existingTower.level++;
            existingTower.damage = Math.floor(existingTower.damage * 1.5);
            existingTower.range = Math.floor(existingTower.range * 1.1);
            existingTower.upgradeCost = Math.floor(existingTower.upgradeCost * 1.5);
            this.spawnFloatingText(`Lv.${existingTower.level}!`, existingTower.x, existingTower.y - 10);
            this.updateUI();
          }
        } else {
          this.addAlert(`クッキー不足！アップグレードには 🍪 ${existingTower.upgradeCost} 必要です。`);
        }
      }
    }
  }

  isTileOnPath(tx, ty) {
    // 簡易的にパスの線分上にあるか判定
    for (let i = 0; i < this.path.length - 1; i++) {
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

  // アラートメッセージ表示
  addAlert(msg) {
    const alertBox = document.getElementById('gameAlert');
    alertBox.innerText = msg;
    alertBox.classList.add('show');
    setTimeout(() => {
      alertBox.classList.remove('show');
    }, 2500);
  }

  // フローティングテキストのスポーン
  spawnFloatingText(text, x, y) {
    this.particles.push({
      type: 'text',
      text: text,
      x: x,
      y: y,
      vx: (Math.random() - 0.5) * 1.5,
      vy: -1.5 - Math.random() * 1.5,
      alpha: 1.0,
      life: 60 // フレーム数
    });
  }

  // リアクション絵文字のスポーン
  spawnReactionEmoji(emoji) {
    const rx = 100 + Math.random() * (this.canvas.width - 200);
    const ry = 150 + Math.random() * (this.canvas.height - 250);
    this.particles.push({
      type: 'emoji',
      text: emoji,
      x: rx,
      y: ry,
      vx: (Math.random() - 0.5) * 1.0,
      vy: -1.0 - Math.random() * 1.5,
      alpha: 1.0,
      size: 32, // 大きく表示
      life: 90 // 1.5秒ほど表示
    });
  }

  // パーティクルエフェクトのスポーン
  spawnExplosionParticles(x, y, color) {
    for (let i = 0; i < 8; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * 3;
      this.particles.push({
        type: 'pixel',
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3 + Math.floor(Math.random() * 3),
        color: color || '#ffeb3b',
        alpha: 1.0,
        life: 30 + Math.random() * 20
      });
    }
  }

  // 次のウェーブ開始
  startNextWave() {
    if (this.waveActive) return;
    this.wave++;
    this.waveActive = true;
    document.getElementById('startWaveBtn').disabled = true;

    // ウェーブ開始の効果音
    audio.playUpgrade();

    // ウェーブ構成の生成
    const enemyCount = 5 + this.wave * 3;
    const spawnInterval = Math.max(400, 1500 - this.wave * 100);
    let spawned = 0;

    const spawnTimer = setInterval(() => {
      if (spawned >= enemyCount) {
        clearInterval(spawnTimer);
        return;
      }
      this.spawnEnemy();
      spawned++;
    }, spawnInterval);

    this.syncWithFriend();
  }

  // 敵の出現
  spawnEnemy() {
    // ウェーブ数に応じて敵の性能をスケール
    const levelScale = Math.pow(1.2, this.wave - 1);
    
    // 敵のタイプ決定
    let type = 'ant';
    let hp = Math.floor(20 * levelScale);
    let speed = 1.2;
    let reward = Math.floor(10 * levelScale);
    let color = '#8d6e63'; // 茶色（アリ）
    let size = 12;

    const roll = Math.random();
    if (this.wave >= 5 && roll > 0.8) {
      type = 'monster';
      hp = Math.floor(250 * levelScale);
      speed = 0.5;
      reward = Math.floor(150 * levelScale);
      color = '#e91e63'; // ピンク（モンスター）
      size = 20;
    } else if (this.wave >= 3 && roll > 0.6) {
      type = 'thief';
      hp = Math.floor(70 * levelScale);
      speed = 1.8;
      reward = Math.floor(50 * levelScale);
      color = '#9c27b0'; // 紫（泥棒）
      size = 14;
    } else if (roll > 0.5) {
      type = 'rat';
      hp = Math.floor(40 * levelScale);
      speed = 1.0;
      reward = Math.floor(25 * levelScale);
      color = '#9e9e9e'; // グレー（ネズミ）
      size = 14;
    }

    const startPos = this.getPixelPosition(this.path[0].x, this.path[0].y);

    this.enemies.push({
      type: type,
      x: startPos.x,
      y: startPos.y,
      hp: hp,
      maxHp: hp,
      speed: speed,
      currentSpeed: speed,
      reward: reward,
      color: color,
      size: size,
      pathIndex: 0,
      slowDuration: 0
    });
  }

  getPixelPosition(tx, ty) {
    return {
      x: tx * this.tileSize + this.tileSize / 2,
      y: ty * this.tileSize + this.tileSize / 2
    };
  }

  // P2Pチャットとの進捗同期
  syncWithFriend() {
    network.sendSyncData(Math.floor(this.cookies), this.cps, this.wave);
  }

  updateFriendProgress(data) {
    this.friendProgress = data;
    const progressEl = document.getElementById('friendProgressInfo');
    if (progressEl && data) {
      progressEl.innerHTML = `
        <div style="font-weight: bold; color: #ffeb3b; margin-bottom: 5px;">🔥 友達の進捗 (${data.username}):</div>
        <div>🍪 クッキー数: ${this.formatNumber(data.cookies)}</div>
        <div>⚡ CPS: ${this.formatNumber(data.cps)}</div>
        <div>🛡️ ウェーブ: ${data.wave}</div>
      `;
    }
  }

  // -------------------------------------------------------------
  // ゲームループ (描画 & 更新)
  // -------------------------------------------------------------
  loop(timestamp) {
    if (!this.lastTime) this.lastTime = timestamp;
    const dt = timestamp - this.lastTime;
    this.lastTime = timestamp;

    this.update(dt);
    this.render();

    requestAnimationFrame((t) => this.loop(t));
  }

  update(dt) {
    // 1. 敵の更新
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];

      // デバフ（スロー）の更新
      if (e.slowDuration > 0) {
        e.slowDuration -= dt;
        if (e.slowDuration <= 0) {
          e.currentSpeed = e.speed;
        }
      }

      // 次のパスノードに向かって移動
      const targetNode = this.path[e.pathIndex + 1];
      if (!targetNode) {
        // ゴール到達！ダメージ
        this.enemies.splice(i, 1);
        this.life--;
        audio.playHit();
        this.updateUI();

        if (this.life <= 0) {
          this.gameOver();
        }
        continue;
      }

      const targetPos = this.getPixelPosition(targetNode.x, targetNode.y);
      const dx = targetPos.x - e.x;
      const dy = targetPos.y - e.y;
      const dist = Math.hypot(dx, dy);

      const moveDist = e.currentSpeed * (dt / 16); // 60fps基準にスケーリング

      if (dist <= moveDist) {
        e.x = targetPos.x;
        e.y = targetPos.y;
        e.pathIndex++;
      } else {
        e.x += (dx / dist) * moveDist;
        e.y += (dy / dist) * moveDist;
      }
    }

    // ウェーブ終了検知
    if (this.waveActive && this.enemies.length === 0) {
      this.waveActive = false;
      document.getElementById('startWaveBtn').disabled = false;
    }

    // 2. タワーの攻撃処理
    const now = Date.now();
    this.towers.forEach(t => {
      if (now - t.lastShotTime < t.fireRate) return;

      // 射程内の最前線にいる敵を探す
      let bestEnemy = null;
      let maxProgress = -1;

      this.enemies.forEach(e => {
        const dist = Math.hypot(e.x - t.x, e.y - t.y);
        if (dist <= t.range) {
          const progress = e.pathIndex * 1000 + (1 - Math.hypot(e.x - t.x, e.y - t.y) / 1000); // 簡易プログレス
          if (progress > maxProgress) {
            maxProgress = progress;
            bestEnemy = e;
          }
        }
      });

      if (bestEnemy) {
        this.shoot(t, bestEnemy);
        t.lastShotTime = now;
      }
    });

    // 3. 弾の更新
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      
      // ターゲットが死んだ場合は、その最後の座標に向かう
      const dx = p.targetX - p.x;
      const dy = p.targetY - p.y;
      const dist = Math.hypot(dx, dy);

      const speed = p.speed * (dt / 16);

      if (dist <= speed) {
        // 着弾！
        this.hitTarget(p);
        this.projectiles.splice(i, 1);
      } else {
        p.x += (dx / dist) * speed;
        p.y += (dy / dist) * speed;

        // ターゲットが生きていれば座標更新
        if (this.enemies.includes(p.target)) {
          p.targetX = p.target.x;
          p.targetY = p.target.y;
        }
      }
    }

    // 4. パーティクルの更新
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life--;
      p.x += p.vx;
      p.y += p.vy;
      
      if (p.type === 'text') {
        p.alpha = Math.max(0, p.life / 60);
      } else if (p.type === 'emoji') {
        p.alpha = Math.max(0, p.life / 90);
      } else if (p.type === 'pixel') {
        p.alpha = Math.max(0, p.life / 50);
      }

      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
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
      slowEffect: tower.slowEffect,
      slowDuration: tower.slowDuration,
      splashRadius: tower.splashRadius
    });
  }

  hitTarget(p) {
    audio.playHit();
    
    // スプラッシュダメージ判定
    if (p.splashRadius > 0) {
      this.spawnExplosionParticles(p.x, p.y, p.color);
      
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const dist = Math.hypot(e.x - p.x, e.y - p.y);
        if (dist <= p.splashRadius) {
          this.applyDamage(e, p.damage, p);
        }
      }
    } else {
      // 単体攻撃
      const e = p.target;
      if (this.enemies.includes(e)) {
        this.applyDamage(e, p.damage, p);
        this.spawnExplosionParticles(e.x, e.y, p.color);
      }
    }
  }

  applyDamage(enemy, amount, projectile) {
    enemy.hp -= amount;

    // スロー効果の適用
    if (projectile.slowEffect > 0) {
      enemy.currentSpeed = enemy.speed * projectile.slowEffect;
      enemy.slowDuration = projectile.slowDuration;
    }

    if (enemy.hp <= 0) {
      const idx = this.enemies.indexOf(enemy);
      if (idx !== -1) {
        this.enemies.splice(idx, 1);
        audio.playExplosion();
        
        // 撃破報酬
        this.addCookies(enemy.reward);
        this.score += Math.floor(enemy.reward / 2);
        this.spawnFloatingText(`+${this.formatNumber(enemy.reward)}`, enemy.x, enemy.y);
        this.updateUI();
      }
    }
  }

  gameOver() {
    this.addAlert('ゲームオーバー！ライフが0になりました。');
    audio.playExplosion();
    
    // スコアのリセットなど
    this.life = this.maxLife;
    this.cookies = 0;
    this.cps = 0;
    this.wave = 0;
    this.enemies = [];
    this.towers = [];
    this.projectiles = [];
    this.buildings.forEach(b => {
      b.count = 0;
      b.cost = b.baseCost;
    });
    this.upgrades.forEach(u => u.purchased = false);
    this.clickPower = 1;
    this.recalculateCps();
    this.updateUI();
  }

  // -------------------------------------------------------------
  // Canvas描画処理
  // -------------------------------------------------------------
  render() {
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // 1. マップ（背景とパス）の描画
    this.renderMap();

    // 2. 配置プレビュー表示
    this.renderPreview();

    // 3. タワーの描画
    this.towers.forEach(t => this.renderTower(t));

    // 4. 敵の描画
    this.enemies.forEach(e => this.renderEnemy(e));

    // 5. 弾の描画
    this.projectiles.forEach(p => this.renderProjectile(p));

    // 6. パーティクルの描画
    this.particles.forEach(p => this.renderParticle(p));
  }

  renderMap() {
    const ctx = this.ctx;

    // 背景グリッド (レトロな草地風の深緑)
    ctx.fillStyle = '#1b5e20';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // グリッド線（ドット絵風に控えめに）
    ctx.strokeStyle = '#2e7d32';
    ctx.lineWidth = 1;
    for (let x = 0; x < this.gridWidth; x++) {
      ctx.beginPath();
      ctx.moveTo(x * this.tileSize, 0);
      ctx.lineTo(x * this.tileSize, this.canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < this.gridHeight; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * this.tileSize);
      ctx.lineTo(this.canvas.width, y * this.tileSize);
      ctx.stroke();
    }

    // パス（通り道）の描画（クッキーをこぼしたような茶色い小道）
    ctx.fillStyle = '#8d6e63';
    for (let i = 0; i < this.path.length - 1; i++) {
      const p1 = this.path[i];
      const p2 = this.path[i + 1];
      const minX = Math.min(p1.x, p2.x) * this.tileSize;
      const maxX = Math.max(p1.x, p2.x) * this.tileSize + this.tileSize;
      const minY = Math.min(p1.y, p2.y) * this.tileSize;
      const maxY = Math.max(p1.y, p2.y) * this.tileSize + this.tileSize;

      ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
    }

    // ゴール（クッキー保管庫）の描画
    const goalPos = this.getPixelPosition(this.path[this.path.length - 1].x, this.path[this.path.length - 1].y);
    ctx.fillStyle = '#ffb74d';
    ctx.fillRect(goalPos.x - 18, goalPos.y - 18, 36, 36);
    ctx.strokeStyle = '#e65100';
    ctx.lineWidth = 3;
    ctx.strokeRect(goalPos.x - 18, goalPos.y - 18, 36, 36);

    // 保管庫の中のクッキー模様
    ctx.fillStyle = '#5d4037';
    ctx.fillRect(goalPos.x - 10, goalPos.y - 10, 6, 6);
    ctx.fillRect(goalPos.x + 4, goalPos.y - 4, 6, 6);
    ctx.fillRect(goalPos.x - 6, goalPos.y + 4, 6, 6);
  }

  renderPreview() {
    if (!this.hoverTile || !this.selectedTowerType) return;
    const ctx = this.ctx;
    const x = this.hoverTile.x * this.tileSize;
    const y = this.hoverTile.y * this.tileSize;
    const template = this.towerTemplates[this.selectedTowerType];

    const isOnPath = this.isTileOnPath(this.hoverTile.x, this.hoverTile.y);
    const existing = this.towers.find(t => t.gridX === this.hoverTile.x && t.gridY === this.hoverTile.y);

    const isPlaceable = !isOnPath && !existing;

    // 攻撃範囲プレビュー
    ctx.beginPath();
    ctx.arc(x + this.tileSize / 2, y + this.tileSize / 2, template.range, 0, Math.PI * 2);
    ctx.fillStyle = isPlaceable ? 'rgba(76, 175, 80, 0.2)' : 'rgba(244, 67, 54, 0.2)';
    ctx.fill();
    ctx.strokeStyle = isPlaceable ? '#4caf50' : '#f44336';
    ctx.lineWidth = 1;
    ctx.stroke();

    // タワー自体のプレビュー
    ctx.fillStyle = template.color;
    ctx.globalAlpha = 0.6;
    ctx.fillRect(x + 5, y + 5, this.tileSize - 10, this.tileSize - 10);
    ctx.globalAlpha = 1.0;
  }

  renderTower(t) {
    const ctx = this.ctx;
    const size = this.tileSize - 12;

    // レトロな台座
    ctx.fillStyle = '#cfd8dc';
    ctx.fillRect(t.x - size / 2, t.y - size / 2, size, size);
    ctx.strokeStyle = '#37474f';
    ctx.lineWidth = 2;
    ctx.strokeRect(t.x - size / 2, t.y - size / 2, size, size);

    // タワーの中心核 (カラー)
    ctx.fillStyle = t.color;
    ctx.fillRect(t.x - size / 4, t.y - size / 4, size / 2, size / 2);

    // レベルテキスト
    ctx.fillStyle = '#000';
    ctx.font = '8px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`L${t.level}`, t.x, t.y + 4);
  }

  renderEnemy(e) {
    const ctx = this.ctx;

    // スロー状態なら青っぽくする
    if (e.slowDuration > 0) {
      ctx.fillStyle = '#90caf9';
    } else {
      ctx.fillStyle = e.color;
    }

    // ドット絵的な四角い体
    ctx.fillRect(e.x - e.size / 2, e.y - e.size / 2, e.size, e.size);
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1;
    ctx.strokeRect(e.x - e.size / 2, e.y - e.size / 2, e.size, e.size);

    // HPバー
    const barWidth = e.size + 4;
    const barHeight = 4;
    const hpRatio = Math.max(0, e.hp / e.maxHp);
    
    ctx.fillStyle = '#f44336';
    ctx.fillRect(e.x - barWidth / 2, e.y - e.size / 2 - 8, barWidth, barHeight);
    
    ctx.fillStyle = '#4caf50';
    ctx.fillRect(e.x - barWidth / 2, e.y - e.size / 2 - 8, barWidth * hpRatio, barHeight);
  }

  renderProjectile(p) {
    const ctx = this.ctx;
    ctx.fillStyle = p.color;
    
    // ドット絵風に四角い弾
    ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
  }

  renderParticle(p) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = p.alpha;

    if (p.type === 'text') {
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 3;
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillText(p.text, p.x, p.y);
    } else if (p.type === 'emoji') {
      ctx.font = `${p.size}px serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.text, p.x, p.y);
    } else if (p.type === 'pixel') {
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }

    ctx.restore();
  }

  formatNumber(num) {
    if (num >= 1000000) {
      return (num / 1000000).toFixed(2) + 'M';
    }
    if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
  }
}

const game = new Game();
window.game = game;
export default game;
