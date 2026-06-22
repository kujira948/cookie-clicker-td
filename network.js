// network.js - PeerJSを用いたP2P接続とデータ同期

class NetworkManager {
  constructor() {
    this.peer = null;
    this.conn = null;
    this.peerId = null;
    this.username = 'プレイヤー';
    this.connectedUser = null;
    
    // コールバック関数
    this.onConnectCallback = null;
    this.onDisconnectCallback = null;
    this.onMessageCallback = null;
    this.onSyncCallback = null;
    this.onTypingCallback = null;
    this.onReactionCallback = null;
    this.onErrorCallback = null;
  }

  init(username, onReady) {
    this.username = username || 'プレイヤー';
    
    // PeerJSの初期化 (PeerJSのパブリッククラウドシグナリングサーバーを使用)
    // IDをランダムかつ短くするために prefix + ランダム数値にする
    const randomId = 'ccd-' + Math.floor(1000 + Math.random() * 9000);
    
    this.peer = new Peer(randomId, {
      debug: 1
    });

    this.peer.on('open', (id) => {
      this.peerId = id;
      if (onReady) onReady(id);
    });

    this.peer.on('connection', (connection) => {
      // すでに他のユーザーと接続している場合は拒否
      if (this.conn) {
        connection.on('open', () => {
          connection.send({ type: 'system', text: 'ルームが満員です。' });
          setTimeout(() => connection.close(), 500);
        });
        return;
      }
      this.conn = connection;
      this.setupConnectionHandlers();
    });

    this.peer.on('error', (err) => {
      console.error('PeerJS Error:', err);
      if (this.onErrorCallback) this.onErrorCallback(err.type, err.message);
    });
  }

  // 別のピアに接続する (クライアント/ゲスト側)
  connectToPeer(targetId) {
    if (!this.peer) {
      if (this.onErrorCallback) this.onErrorCallback('init_error', 'ネットワークが初期化されていません。');
      return;
    }
    this.conn = this.peer.connect(targetId);
    this.setupConnectionHandlers();
  }

  // 接続完了後のハンドラ設定
  setupConnectionHandlers() {
    this.conn.on('open', () => {
      // 接続成功したらお互いの名前を通知
      this.send({ type: 'handshake', username: this.username });
      
      if (this.onConnectCallback) {
        this.onConnectCallback();
      }
    });

    this.conn.on('data', (data) => {
      if (data.type === 'handshake') {
        this.connectedUser = data.username || '友達';
        if (this.onConnectCallback) {
          this.onConnectCallback();
        }
      } else if (data.type === 'chat') {
        if (this.onMessageCallback) {
          this.onMessageCallback(this.connectedUser || '相手', data.text);
        }
      } else if (data.type === 'typing') {
        if (this.onTypingCallback) {
          this.onTypingCallback(data.isTyping);
        }
      } else if (data.type === 'reaction') {
        if (this.onReactionCallback) {
          this.onReactionCallback(data.emoji);
        }
      } else if (data.type === 'sync') {
        if (this.onSyncCallback) {
          this.onSyncCallback(data.data);
        }
      } else if (data.type === 'system') {
        if (this.onMessageCallback) {
          this.onMessageCallback('システム', data.text);
        }
      }
    });

    this.conn.on('close', () => {
      this.handleDisconnect();
    });

    this.conn.on('error', (err) => {
      console.error('Connection Error:', err);
      this.handleDisconnect();
    });
  }

  handleDisconnect() {
    this.conn = null;
    this.connectedUser = null;
    if (this.onDisconnectCallback) {
      this.onDisconnectCallback();
    }
  }

  // データを送信
  send(data) {
    if (this.conn && this.conn.open) {
      this.conn.send(data);
    }
  }

  // チャットメッセージを送信
  sendChatMessage(text) {
    if (!this.conn) return false;
    this.send({ type: 'chat', text: text });
    return true;
  }

  // 入力中ステータスを送信
  sendTypingStatus(isTyping) {
    if (!this.conn) return;
    this.send({ type: 'typing', isTyping: isTyping });
  }

  // 絵文字スタンプを送信
  sendReaction(emoji) {
    if (!this.conn) return;
    this.send({ type: 'reaction', emoji: emoji });
  }


  // ゲームの進捗状況を送信
  sendSyncData(cookies, cps, wave) {
    if (!this.conn) return;
    this.send({
      type: 'sync',
      data: {
        cookies: cookies,
        cps: cps,
        wave: wave,
        username: this.username
      }
    });
  }

  disconnect() {
    if (this.conn) {
      this.conn.close();
    }
    if (this.peer) {
      this.peer.destroy();
      this.peer = null;
    }
  }
}

const network = new NetworkManager();
window.networkManager = network;
export default network;
