// audio.js - SF工業ファクトリー サウンドエンジン (Web Audio API)
// すべてのサウンドをブラウザ内でリアルタイム合成。外部ファイル読み込み不要。

class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
    this.isPlayingBGM = false;
    this.bgmNodes = [];
    this.bgmInterval = null;
    this.initialized = false;
  }

  init() {
    if (this.initialized) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.6;
    this.masterGain.connect(this.ctx.destination);
    this.initialized = true;
  }

  _ensureResumed() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  // 汎用オシレータ再生
  _playOsc(freq, type, duration, vol, detune, slideTo) {
    if (this.muted || !this.ctx) return;
    this._ensureResumed();
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (detune) osc.detune.setValueAtTime(detune, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + duration);
  }

  // フィルタ付きノイズ生成
  _playNoise(duration, vol, filterType, filterFreq, filterSlide) {
    if (this.muted || !this.ctx) return;
    this._ensureResumed();
    const t = this.ctx.currentTime;
    const sr = this.ctx.sampleRate;
    const len = sr * duration;
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = filterType || 'lowpass';
    flt.frequency.setValueAtTime(filterFreq || 800, t);
    if (filterSlide) flt.frequency.exponentialRampToValueAtTime(filterSlide, t + duration);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.masterGain);
    src.start(t);
    src.stop(t + duration);
  }

  // --- 個別効果音 ---

  // 採掘音: 金属打撃（カン！カン！）
  playMine() {
    this._playOsc(420, 'square', 0.06, 0.12, 0, 220);
    this._playNoise(0.08, 0.08, 'bandpass', 3000, 500);
  }

  // 精錬・加工音: 蒸気排出音（シュゥッ）
  playCraft() {
    this._playNoise(0.25, 0.1, 'bandpass', 4000, 800);
    this._playOsc(180, 'sawtooth', 0.15, 0.06, 0, 80);
  }

  // タワー射撃: 圧縮空気ブロー（プシューッ）
  playShoot() {
    this._playNoise(0.12, 0.12, 'highpass', 2000, 6000);
    this._playOsc(500, 'triangle', 0.1, 0.08, 0, 120);
  }

  // 被弾音: 金属スパーク（ガキン！）
  playHit() {
    this._playOsc(300, 'sawtooth', 0.08, 0.1, 30, 100);
    this._playNoise(0.06, 0.08, 'bandpass', 2500, 400);
  }

  // 爆発: ショートサーキット＋爆裂（バチバチッドカーン）
  playExplosion() {
    this._playNoise(0.5, 0.25, 'lowpass', 600, 20);
    this._playOsc(100, 'sawtooth', 0.4, 0.15, 0, 30);
    setTimeout(() => this._playNoise(0.3, 0.12, 'bandpass', 1200, 100), 50);
  }

  // アップグレード/クラフト完成: 電子チャイム上昇音
  playUpgrade() {
    this._playOsc(440, 'square', 0.08, 0.08, 0, 0);
    setTimeout(() => this._playOsc(554, 'square', 0.08, 0.08), 70);
    setTimeout(() => this._playOsc(659, 'square', 0.1, 0.08), 140);
    setTimeout(() => this._playOsc(880, 'triangle', 0.2, 0.1), 210);
  }

  // チャットメッセージ受信: 短い電子ピ音
  playNotify() {
    this._playOsc(1200, 'sine', 0.06, 0.07, 0, 0);
    setTimeout(() => this._playOsc(1500, 'sine', 0.06, 0.07), 80);
  }

  // トレード成立: コイン風のジャリン
  playTrade() {
    this._playOsc(880, 'triangle', 0.1, 0.1, 0, 0);
    setTimeout(() => this._playOsc(1320, 'triangle', 0.1, 0.1), 80);
    setTimeout(() => this._playOsc(1760, 'triangle', 0.15, 0.1), 160);
  }

  // 警告音: ライフ低下やリソース不足
  playWarning() {
    this._playOsc(220, 'square', 0.15, 0.12, 0, 0);
    setTimeout(() => this._playOsc(220, 'square', 0.15, 0.12), 200);
  }

  // テスラタワー放電: ジジジジッ
  playTesla() {
    for (let i = 0; i < 4; i++) {
      setTimeout(() => {
        this._playNoise(0.04, 0.1, 'highpass', 3000 + Math.random() * 2000, 1000);
      }, i * 30);
    }
  }

  // --- BGM (インダストリアルビート) ---
  startBGM() {
    if (this.muted || this.isPlayingBGM) return;
    this.init();
    this.isPlayingBGM = true;

    // ダーク・インダストリアル・シンセのミニマルループ
    const bassLine = [55, 55, 65.41, 55, 73.42, 65.41, 55, 82.41];
    const lead = [220, 0, 261.63, 220, 293.66, 0, 220, 196];
    const tempo = 220; // ms per step
    let step = 0;

    this.bgmInterval = setInterval(() => {
      if (!this.isPlayingBGM || this.muted) return;
      const idx = step % bassLine.length;

      // ベースラインドローン（低い矩形波）
      if (bassLine[idx] > 0) {
        this._playOsc(bassLine[idx], 'sawtooth', 0.18, 0.025, 0, 0);
      }

      // リード（三角波、控えめ）
      if (lead[idx] > 0 && step % 2 === 0) {
        this._playOsc(lead[idx], 'triangle', 0.12, 0.015, 0, 0);
      }

      // キック的パルス（4ステップに1回）
      if (idx % 4 === 0) {
        this._playOsc(60, 'sine', 0.1, 0.04, 0, 30);
      }

      // ハイハット的ノイズ（2ステップに1回）
      if (idx % 2 === 1) {
        this._playNoise(0.04, 0.015, 'highpass', 8000, 12000);
      }

      step++;
    }, tempo);
  }

  stopBGM() {
    this.isPlayingBGM = false;
    if (this.bgmInterval) {
      clearInterval(this.bgmInterval);
      this.bgmInterval = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) {
      this.stopBGM();
    } else {
      this.startBGM();
    }
    return this.muted;
  }
}

const audio = new AudioManager();
window.audioManager = audio;
export default audio;
