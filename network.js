// network.js - PeerJS P2P通信 + チャット + 進捗同期 + 素材トレード

class NetworkManager {
  constructor() {
    this.peer = null;
    this.conn = null;
    this.peerId = null;
    this.username = 'オペレーター';
    this.connectedUser = null;

    this.onConnectCallback = null;
    this.onDisconnectCallback = null;
    this.onMessageCallback = null;
    this.onSyncCallback = null;
    this.onTypingCallback = null;
    this.onReactionCallback = null;
    this.onTradeCallback = null;
    this.onErrorCallback = null;
  }

  init(username, onReady) {
    this.username = username || 'オペレーター';
    const randomId = 'fcd-' + Math.floor(1000 + Math.random() * 9000);
    this.peer = new Peer(randomId, { debug: 1 });

    this.peer.on('open', (id) => {
      this.peerId = id;
      if (onReady) onReady(id);
    });

    this.peer.on('connection', (connection) => {
      if (this.conn) {
        connection.on('open', () => {
          connection.send({ type: 'system', text: 'ファクトリーが満員です。' });
          setTimeout(() => connection.close(), 500);
        });
        return;
      }
      this.conn = connection;
      this._setupHandlers();
    });

    this.peer.on('error', (err) => {
      console.error('PeerJS Error:', err);
      if (this.onErrorCallback) this.onErrorCallback(err.type, err.message);
    });
  }

  connectToPeer(targetId) {
    if (!this.peer) {
      if (this.onErrorCallback) this.onErrorCallback('init_error', 'ネットワーク未初期化');
      return;
    }
    this.conn = this.peer.connect(targetId);
    this._setupHandlers();
  }

  _setupHandlers() {
    this.conn.on('open', () => {
      this.send({ type: 'handshake', username: this.username });
      if (this.onConnectCallback) this.onConnectCallback();
    });

    this.conn.on('data', (data) => {
      switch (data.type) {
        case 'handshake':
          this.connectedUser = data.username || '友達';
          if (this.onConnectCallback) this.onConnectCallback();
          break;
        case 'chat':
          if (this.onMessageCallback) this.onMessageCallback(this.connectedUser || '相手', data.text);
          break;
        case 'typing':
          if (this.onTypingCallback) this.onTypingCallback(data.isTyping);
          break;
        case 'reaction':
          if (this.onReactionCallback) this.onReactionCallback(data.emoji);
          break;
        case 'sync':
          if (this.onSyncCallback) this.onSyncCallback(data.data);
          break;
        case 'trade':
          if (this.onTradeCallback) this.onTradeCallback(data);
          break;
        case 'system':
          if (this.onMessageCallback) this.onMessageCallback('SYSTEM', data.text);
          break;
      }
    });

    this.conn.on('close', () => this._handleDisconnect());
    this.conn.on('error', () => this._handleDisconnect());
  }

  _handleDisconnect() {
    this.conn = null;
    this.connectedUser = null;
    if (this.onDisconnectCallback) this.onDisconnectCallback();
  }

  send(data) {
    if (this.conn && this.conn.open) this.conn.send(data);
  }

  sendChat(text) {
    if (!this.conn) return false;
    this.send({ type: 'chat', text });
    return true;
  }

  sendTyping(isTyping) {
    this.send({ type: 'typing', isTyping });
  }

  sendReaction(emoji) {
    this.send({ type: 'reaction', emoji });
  }

  sendSync(data) {
    this.send({ type: 'sync', data });
  }

  sendTrade(itemId, amount) {
    if (!this.conn) return false;
    this.send({ type: 'trade', itemId, amount, sender: this.username });
    return true;
  }

  disconnect() {
    if (this.conn) this.conn.close();
    if (this.peer) { this.peer.destroy(); this.peer = null; }
  }
}

const network = new NetworkManager();
window.networkManager = network;
export default network;
