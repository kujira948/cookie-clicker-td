// audio.js - Web Audio API を用いた8-bit風サウンドエンジン

class AudioManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.bgmNode = null;
    this.isPlayingBGM = false;
  }

  init() {
    if (this.ctx) return;
    // ユーザーインタラクションの後に初期化する必要がある
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioContext();
  }

  playTone(frequency, type, duration, volume, slideTo = 0) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    // AudioContextがサスペンドされている場合は再開
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type; // 'sine', 'square', 'sawtooth', 'triangle'
    osc.frequency.setValueAtTime(frequency, this.ctx.currentTime);

    if (slideTo > 0) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, this.ctx.currentTime + duration);
    }

    gain.gain.setValueAtTime(volume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  playNoise(duration, volume, isExplosion = false) {
    if (this.muted) return;
    this.init();
    if (!this.ctx || this.ctx.state === 'suspended') return;

    const bufferSize = this.ctx.sampleRate * duration;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = isExplosion ? 'lowpass' : 'bandpass';
    filter.frequency.value = isExplosion ? 400 : 1000;

    if (isExplosion) {
      filter.frequency.exponentialRampToValueAtTime(10, this.ctx.currentTime + duration);
    }

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);

    noise.start();
    noise.stop(this.ctx.currentTime + duration);
  }

  playClick() {
    // ピコッという短い高音
    this.playTone(800, 'square', 0.08, 0.1, 1200);
  }

  playShoot() {
    // シュッという下降音
    this.playTone(600, 'triangle', 0.15, 0.15, 150);
  }

  playHit() {
    // ドスッという短い低音
    this.playTone(200, 'sawtooth', 0.1, 0.1, 80);
  }

  playExplosion() {
    // ドカーンというノイズの爆発音
    this.playNoise(0.4, 0.3, true);
  }

  playUpgrade() {
    // チャリーンという上昇和音
    const now = this.ctx ? this.ctx.currentTime : 0;
    this.playTone(523.25, 'square', 0.1, 0.1); // C5
    setTimeout(() => this.playTone(659.25, 'square', 0.1, 0.1), 80); // E5
    setTimeout(() => this.playTone(783.99, 'square', 0.15, 0.1), 160); // G5
    setTimeout(() => this.playTone(1046.50, 'square', 0.25, 0.15), 240); // C6
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted && this.isPlayingBGM) {
      this.stopBGM();
    } else if (!this.muted && !this.isPlayingBGM) {
      this.startBGM();
    }
    return this.muted;
  }

  startBGM() {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;
    if (this.isPlayingBGM) return;

    this.isPlayingBGM = true;
    
    // シンプルなレトロBGMのループ
    const notes = [
      261.63, 293.66, 329.63, 349.23, 392.00, 349.23, 329.63, 293.66, // C4 D4 E4 F4 G4 F4 E4 D4
      329.63, 349.23, 392.00, 440.00, 493.88, 440.00, 392.00, 349.23, // E4 F4 G4 A4 B4 A4 G4 F4
      392.00, 261.63, 392.00, 261.63, 440.00, 293.66, 440.00, 293.66, // G4 C4 G4 C4 A4 D4 A4 D4
      493.88, 329.63, 523.25, 392.00, 493.88, 440.00, 392.00, 293.66  // B4 E4 C5 G4 B4 A4 G4 D4
    ];
    let tempo = 150; // ms
    let index = 0;

    const playNextNote = () => {
      if (!this.isPlayingBGM || this.muted) return;
      
      const freq = notes[index];
      // BGMは小さめの音量で、柔らかな三角波を使用
      this.playTone(freq, 'triangle', 0.12, 0.03);

      index = (index + 1) % notes.length;
      this.bgmTimeout = setTimeout(playNextNote, tempo);
    };

    playNextNote();
  }

  stopBGM() {
    this.isPlayingBGM = false;
    if (this.bgmTimeout) {
      clearTimeout(this.bgmTimeout);
    }
  }
}

const audio = new AudioManager();
window.audioManager = audio;
export default audio;
